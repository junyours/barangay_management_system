// src/screens/bhw/BHWDashboard.tsx

import React, { useState, useCallback, useMemo, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  StatusBar,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../context/AuthContext";
import { useRole } from "../../context/RoleContext";
import { useFocusEffect } from "@react-navigation/native";
import householdApi from "../../api/households";
import residentApi from "../../api/residents";
import api from "../../api/client";
import DataCacheService from "../../services/DataCacheService";
import { isOnline } from "../../services/network";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NotificationBell from "../../components/common/NotificationBell";

// ============================================
// DESIGN TOKENS
// ============================================

const C = {
  ink: "#0E3B33",
  inkSoft: "#1B5246",
  mint: "#D3E9DE",
  paper: "#F2F5F2",
  surface: "#FFFFFF",
  marigold: "#F4B63F",
  marigoldInk: "#4A3300",
  text: "#14211D",
  muted: "#62736C",
  line: "#E1E8E3",
  danger: "#FF8A80",
};

const TALLY_SEGMENTS = 20;

// ============================================
// TYPES
// ============================================

interface ActivityLog {
  id: number;
  encoded_by: number;
  record_id: number;
  record_type: string;
  action: string;
  data_status: string | null;
  details: string | null;
  created_at: string;
  updated_at: string;
  encoder?: {
    id: number;
    email: string;
    resident?: {
      full_name: string;
    };
  };
}

interface DashboardStats {
  totalResidents: number;
  totalHouseholds: number;
  pendingCensus: number;
  geotagged: number;
}

// ============================================
// HELPERS
// ============================================

const formatRelativeTime = (dateString: string): string => {
  if (!dateString) return "";
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "";

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHr = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHr / 24);

    if (diffSec < 60) return "Just now";
    if (diffMin < 60) return `${diffMin} min${diffMin === 1 ? "" : "s"} ago`;
    if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? "" : "s"} ago`;
    if (diffDay === 1) return "Yesterday";
    if (diffDay < 7) return `${diffDay} days ago`;

    return date.toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
      year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
  } catch {
    return "";
  }
};

const getActionStyle = (action: string): { icon: string; color: string } => {
  const a = (action || "").toLowerCase();

  if (a.includes("deleted") || a.includes("rejected")) {
    return { icon: "trash-outline", color: "#E53935" };
  }
  if (a.includes("approved")) {
    return { icon: "checkmark-circle-outline", color: "#2E9E5B" };
  }
  if (a.includes("created") || a.includes("added")) {
    return { icon: "add-circle-outline", color: "#2A7DE1" };
  }
  if (a.includes("updated") || a.includes("edited")) {
    return { icon: "create-outline", color: "#E08A00" };
  }
  if (a.includes("census") || a.includes("survey")) {
    return { icon: "clipboard-outline", color: "#8E44AD" };
  }
  if (a.includes("geotag")) {
    return { icon: "location-outline", color: "#E5532D" };
  }
  if (a.includes("submitted")) {
    return { icon: "send-outline", color: "#0097A7" };
  }
  return { icon: "document-text-outline", color: "#607D8B" };
};

const getGreeting = (): string => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
};

// ============================================
// COMPONENT
// ============================================

const BHWDashboard: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, logout } = useAuth();
  const { isBHW } = useRole();
  const insets = useSafeAreaInsets();

  const [stats, setStats] = useState<DashboardStats>({
    totalResidents: 0,
    totalHouseholds: 0,
    pendingCensus: 0,
    geotagged: 0,
  });

  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingActivities, setLoadingActivities] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // --------------------------------------------
  // ✅ PAINT FROM CACHE ON MOUNT
  // --------------------------------------------
  useEffect(() => {
    (async () => {
      const [statsEntry, activitiesEntry] = await Promise.all([
        DataCacheService.readEntry<any>("censusStats"),
        DataCacheService.readEntry<ActivityLog[]>("recentActivity"),
      ]);

      if (statsEntry) {
        const s: any = statsEntry.data?.data ?? statsEntry.data ?? {};
        setStats({
          totalResidents: s.totalResidents || 0,
          totalHouseholds: s.totalHouseholds || 0,
          pendingCensus: s.pendingCensus || 0,
          geotagged: s.geotagged || 0,
        });
        setLoadingStats(false);
      }

      if (activitiesEntry && Array.isArray(activitiesEntry.data)) {
        const sorted = [...activitiesEntry.data].sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        );
        setActivities(sorted);
        setLoadingActivities(false);
      }
    })();
  }, []);

  // --------------------------------------------
  // FETCH STATS
  // --------------------------------------------
  const fetchStats = useCallback(async () => {
    // Offline: keep showing the cached numbers painted on mount, no API call
    if (!isOnline()) {
      setLoadingStats(false);
      return;
    }
    setLoadingStats(true);
    try {
      const response = await householdApi.getStats();
      let statsData: any = {};
      if (response && response.data) {
        statsData = response.data.data || response.data;
      } else if (response) {
        statsData = response;
      }

      setStats({
        totalResidents: statsData.totalResidents || 0,
        totalHouseholds: statsData.totalHouseholds || 0,
        pendingCensus: statsData.pendingCensus || 0,
        geotagged: statsData.geotagged || 0,
      });

      // ✅ Write back to cache so the next offline open is fresh
      DataCacheService.write("censusStats", { data: statsData }).catch(
        () => {},
      );
    } catch (error: any) {
      console.error("Error fetching stats:", error);
      try {
        const residentStats = await residentApi.getStats();
        setStats((prev) => ({
          ...prev,
          totalResidents: residentStats.totalResidents || prev.totalResidents,
        }));
      } catch (fallbackError) {
        console.error("Fallback error:", fallbackError);
      }
    } finally {
      setLoadingStats(false);
    }
  }, []);

  // --------------------------------------------
  // FETCH ACTIVITIES
  // --------------------------------------------
  const fetchActivities = useCallback(async () => {
    if (!user?.id) return;
    if (!isOnline()) {
      setLoadingActivities(false);
      return;
    }
    setLoadingActivities(true);
    try {
      const response = await api.get(`/activity-logs/encoder/${user.id}`);

      let logsData: ActivityLog[] = [];
      if (response && response.data) {
        if (Array.isArray(response.data)) {
          logsData = response.data;
        } else if (response.data.data && Array.isArray(response.data.data)) {
          logsData = response.data.data;
        }
      } else if (Array.isArray(response)) {
        logsData = response;
      }

      logsData.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );

      setActivities(logsData);

      // ✅ Cache for offline
      DataCacheService.write("recentActivity", logsData).catch(() => {});
    } catch (error: any) {
      console.error("Error fetching activities:", error);
      setActivities([]);
    } finally {
      setLoadingActivities(false);
    }
  }, [user?.id]);

  // --------------------------------------------
  // REFRESH ON FOCUS
  // --------------------------------------------
  useFocusEffect(
    useCallback(() => {
      fetchStats();
      fetchActivities();
    }, [fetchStats, fetchActivities]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchStats(), fetchActivities()]);
    setRefreshing(false);
  };

  // --------------------------------------------
  // LOGOUT
  // --------------------------------------------
  const handleLogout = () => {
    Alert.alert("Logout", "Are you sure you want to logout?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Logout",
        style: "destructive",
        onPress: async () => {
          await logout();
        },
      },
    ]);
  };

  // --------------------------------------------
  // DERIVED
  // --------------------------------------------
  const recentActivities = useMemo(() => activities.slice(0, 5), [activities]);

  const coveragePct = useMemo(() => {
    if (stats.totalHouseholds <= 0) return 0;
    return Math.min(
      100,
      Math.round((stats.geotagged / stats.totalHouseholds) * 100),
    );
  }, [stats.geotagged, stats.totalHouseholds]);

  const filledSegments = Math.round((coveragePct / 100) * TALLY_SEGMENTS);

  const fullName =
    `${user?.resident?.first_name ?? ""} ${user?.resident?.last_name ?? ""}`.trim() ||
    "Health worker";
  const initial = (user?.resident?.first_name?.[0] || "B").toUpperCase();

  // --------------------------------------------
  // LOADING
  // --------------------------------------------
  if (loadingStats && stats.totalResidents === 0 && activities.length === 0) {
    return (
      <View style={[styles.loadingScreen, { paddingTop: insets.top }]}>
        <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
        <ActivityIndicator size="large" color={C.ink} />
        <Text style={styles.loadingText}>Loading your dashboard</Text>
      </View>
    );
  }

  // --------------------------------------------
  // RENDER
  // --------------------------------------------
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.ink}
            colors={[C.ink]}
          />
        }
        contentContainerStyle={styles.scrollContent}
      >
        {/* ---------- Header ---------- */}
        <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
          <View style={styles.headerTop}>
            <View style={styles.userInfo}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initial}</Text>
              </View>
              <View style={styles.userDetails}>
                <Text style={styles.greeting}>{getGreeting()}</Text>
                <Text style={styles.userName} numberOfLines={1}>
                  {fullName}
                </Text>
              </View>
            </View>

            <View style={styles.headerActions}>
              <NotificationBell color="#FFFFFF" size={22} />
              <TouchableOpacity
                onPress={handleLogout}
                style={styles.iconButton}
                accessibilityLabel="Log out"
              >
                <Ionicons name="log-out-outline" size={22} color={C.danger} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.rolePill}>
            <Ionicons name="medkit-outline" size={13} color={C.mint} />
            <Text style={styles.rolePillText}>Barangay Health Worker</Text>
          </View>
        </View>

        {/* ---------- Coverage panel (overlaps header) ---------- */}
        <View style={styles.coveragePanel}>
          <View style={styles.coverageTop}>
            <Text style={styles.coverageLabel}>Households geotagged</Text>
            <Text style={styles.coveragePct}>{coveragePct}%</Text>
          </View>

          <View style={styles.coverageNumberRow}>
            <Text style={styles.coverageNumber}>{stats.geotagged}</Text>
            <Text style={styles.coverageOf}>of {stats.totalHouseholds}</Text>
          </View>

          <View
            style={styles.tally}
            accessible
            accessibilityLabel={`${coveragePct} percent of households geotagged`}
          >
            {Array.from({ length: TALLY_SEGMENTS }).map((_, i) => {
              const filled = i < filledSegments;
              const isEdge = filled && i === filledSegments - 1;
              return (
                <View
                  key={i}
                  style={[
                    styles.tallySegment,
                    filled && styles.tallySegmentFilled,
                    isEdge && styles.tallySegmentEdge,
                  ]}
                />
              );
            })}
          </View>

          <View style={styles.totalsRow}>
            <View style={styles.totalItem}>
              <Text style={styles.totalNumber}>{stats.totalResidents}</Text>
              <Text style={styles.totalLabel}>Residents</Text>
            </View>
            <View style={styles.totalDivider} />
            <View style={styles.totalItem}>
              <Text style={styles.totalNumber}>{stats.totalHouseholds}</Text>
              <Text style={styles.totalLabel}>Households</Text>
            </View>
          </View>
        </View>

        {/* ---------- Pending census ---------- */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => navigation.navigate("HouseholdSurvey")}
          style={[
            styles.pendingTile,
            stats.pendingCensus === 0 && styles.pendingTileDone,
          ]}
        >
          <Text
            style={[
              styles.pendingNumber,
              stats.pendingCensus === 0 && styles.pendingNumberDone,
            ]}
          >
            {stats.pendingCensus}
          </Text>
          <View style={styles.pendingTextWrap}>
            <Text
              style={[
                styles.pendingTitle,
                stats.pendingCensus === 0 && styles.pendingTitleDone,
              ]}
            >
              {stats.pendingCensus === 0
                ? "No pending census"
                : "Pending census"}
            </Text>
            <Text
              style={[
                styles.pendingSub,
                stats.pendingCensus === 0 && styles.pendingSubDone,
              ]}
            >
              {stats.pendingCensus === 0
                ? "Every household is up to date"
                : "Open households to finish them"}
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={20}
            color={stats.pendingCensus === 0 ? C.inkSoft : C.marigoldInk}
          />
        </TouchableOpacity>

        {/* ---------- Quick actions ---------- */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick actions</Text>

          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.primaryAction}
            onPress={() => navigation.navigate("HouseholdSurvey")}
          >
            <View style={styles.primaryActionIcon}>
              <Ionicons name="home-outline" size={24} color={C.ink} />
            </View>
            <View style={styles.actionTextWrap}>
              <Text style={styles.primaryActionTitle}>Manage households</Text>
              <Text style={styles.primaryActionSub}>
                Add or update households and residents
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.mint} />
          </TouchableOpacity>

          <View style={styles.secondaryRow}>
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.secondaryAction}
              onPress={() => navigation.navigate("GeoTagging")}
            >
              <Ionicons name="location-outline" size={22} color={C.ink} />
              <Text style={styles.secondaryTitle}>Geo-tagging</Text>
              <Text style={styles.secondarySub}>Pin household locations</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.secondaryAction}
              onPress={() => navigation.navigate("Records")}
            >
              <Ionicons name="document-text-outline" size={22} color={C.ink} />
              <Text style={styles.secondaryTitle}>View health records</Text>
              <Text style={styles.secondarySub}>Browse what you entered</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ---------- Recent activity (timeline) ---------- */}
        <View style={styles.section}>
          <View style={styles.recentHeader}>
            <Text style={styles.sectionTitle}>Recent activity</Text>
            {activities.length > 0 && (
              <TouchableOpacity onPress={() => navigation.navigate("Records")}>
                <Text style={styles.viewAllText}>View all</Text>
              </TouchableOpacity>
            )}
          </View>

          {loadingActivities && activities.length === 0 ? (
            <View style={styles.activityLoading}>
              <ActivityIndicator size="small" color={C.ink} />
              <Text style={styles.activityLoadingText}>
                Loading your activity
              </Text>
            </View>
          ) : recentActivities.length === 0 ? (
            <View style={styles.emptyActivities}>
              <Ionicons name="time-outline" size={34} color={C.muted} />
              <Text style={styles.emptyActivitiesText}>Nothing logged yet</Text>
              <Text style={styles.emptyActivitiesSubtext}>
                Households you add or update will show up here.
              </Text>
            </View>
          ) : (
            <View>
              {recentActivities.map((activity, index) => {
                const { icon, color } = getActionStyle(activity.action);
                const isLast = index === recentActivities.length - 1;
                return (
                  <View key={activity.id} style={styles.timelineRow}>
                    <View style={styles.timelineRail}>
                      <View
                        style={[
                          styles.timelineNode,
                          { backgroundColor: color + "22" },
                        ]}
                      >
                        <Ionicons name={icon as any} size={14} color={color} />
                      </View>
                      {!isLast && <View style={styles.timelineLine} />}
                    </View>

                    <View
                      style={[
                        styles.timelineContent,
                        isLast && styles.timelineContentLast,
                      ]}
                    >
                      <Text style={styles.activityText} numberOfLines={2}>
                        {activity.details || activity.action}
                      </Text>
                      <View style={styles.activityMeta}>
                        <Text style={[styles.activityAction, { color }]}>
                          {activity.action}
                        </Text>
                        <Text style={styles.activityTime}>
                          {formatRelativeTime(activity.created_at)}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

// ============================================
// STYLES
// ============================================

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  scrollContent: { paddingBottom: 48 },

  loadingScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.paper,
  },
  loadingText: { marginTop: 12, fontSize: 15, color: C.muted },

  // Header
  header: {
    backgroundColor: C.ink,
    paddingHorizontal: 20,
    paddingBottom: 64,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  userInfo: { flexDirection: "row", alignItems: "center", flex: 1 },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  avatarText: { fontSize: 19, fontWeight: "800", color: C.ink },
  userDetails: { flex: 1 },
  greeting: { fontSize: 13, color: C.mint },
  userName: {
    fontSize: 20,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -0.3,
    marginTop: 1,
  },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  iconButton: { padding: 6 },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    marginTop: 16,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  rolePillText: { fontSize: 12, color: C.mint, fontWeight: "500" },

  // Coverage panel
  coveragePanel: {
    marginHorizontal: 16,
    marginTop: -44,
    backgroundColor: C.surface,
    borderRadius: 22,
    padding: 20,
    elevation: 4,
    shadowColor: C.ink,
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  coverageTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  coverageLabel: { fontSize: 14, color: C.muted, fontWeight: "500" },
  coveragePct: { fontSize: 15, fontWeight: "800", color: C.inkSoft },
  coverageNumberRow: {
    flexDirection: "row",
    alignItems: "baseline",
    marginTop: 6,
    marginBottom: 14,
  },
  coverageNumber: {
    fontSize: 46,
    fontWeight: "800",
    color: C.ink,
    letterSpacing: -1.5,
  },
  coverageOf: {
    fontSize: 18,
    color: C.muted,
    marginLeft: 8,
    fontWeight: "500",
  },

  // Tally bar
  tally: { flexDirection: "row", gap: 3, height: 26 },
  tallySegment: { flex: 1, borderRadius: 4, backgroundColor: C.mint },
  tallySegmentFilled: { backgroundColor: C.ink },
  tallySegmentEdge: { backgroundColor: C.marigold },

  totalsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: C.line,
  },
  totalItem: { flex: 1, alignItems: "flex-start", paddingLeft: 4 },
  totalDivider: {
    width: 1,
    height: 32,
    backgroundColor: C.line,
    marginHorizontal: 12,
  },
  totalNumber: {
    fontSize: 22,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.5,
  },
  totalLabel: { fontSize: 13, color: C.muted, marginTop: 1 },

  // Pending census tile
  pendingTile: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 14,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 18,
    backgroundColor: C.marigold,
  },
  pendingTileDone: { backgroundColor: C.mint },
  pendingNumber: {
    fontSize: 34,
    fontWeight: "800",
    color: C.marigoldInk,
    letterSpacing: -1,
    minWidth: 48,
  },
  pendingNumberDone: { color: C.inkSoft },
  pendingTextWrap: { flex: 1, marginLeft: 8 },
  pendingTitle: { fontSize: 16, fontWeight: "700", color: C.marigoldInk },
  pendingTitleDone: { color: C.ink },
  pendingSub: {
    fontSize: 13,
    color: C.marigoldInk,
    marginTop: 2,
    opacity: 0.8,
  },
  pendingSubDone: { color: C.inkSoft },

  // Sections
  section: { paddingHorizontal: 16, paddingTop: 26 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.3,
    marginBottom: 12,
  },

  // Actions
  primaryAction: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.ink,
    borderRadius: 18,
    padding: 16,
  },
  primaryActionIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  actionTextWrap: { flex: 1, marginLeft: 14 },
  primaryActionTitle: { fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
  primaryActionSub: { fontSize: 13, color: C.mint, marginTop: 2 },
  secondaryRow: { flexDirection: "row", gap: 12, marginTop: 12 },
  secondaryAction: {
    flex: 1,
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: C.line,
  },
  secondaryTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: C.text,
    marginTop: 12,
  },
  secondarySub: { fontSize: 12, color: C.muted, marginTop: 2 },

  // Recent activity
  recentHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  viewAllText: {
    fontSize: 14,
    color: C.inkSoft,
    fontWeight: "600",
    marginBottom: 12,
  },
  timelineRow: { flexDirection: "row" },
  timelineRail: { width: 32, alignItems: "center" },
  timelineNode: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: C.line,
    marginVertical: 2,
    borderRadius: 1,
  },
  timelineContent: { flex: 1, paddingLeft: 12, paddingBottom: 20 },
  timelineContentLast: { paddingBottom: 0 },
  activityText: {
    fontSize: 14,
    color: C.text,
    lineHeight: 20,
    fontWeight: "500",
    marginTop: 3,
  },
  activityMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  activityAction: { fontSize: 12, fontWeight: "600" },
  activityTime: { fontSize: 12, color: C.muted },
  activityLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 24,
    gap: 8,
  },
  activityLoadingText: { fontSize: 14, color: C.muted },
  emptyActivities: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 24,
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
  },
  emptyActivitiesText: {
    fontSize: 15,
    fontWeight: "600",
    color: C.text,
    marginTop: 10,
  },
  emptyActivitiesSubtext: {
    fontSize: 13,
    color: C.muted,
    marginTop: 4,
    textAlign: "center",
  },
});

export default BHWDashboard;
