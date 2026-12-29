// src/screens/zone-leader/ZoneLeaderDashboard.tsx

import React, { useState, useCallback, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  StatusBar,
  Animated,
  Easing,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../context/AuthContext";
import { useFocusEffect } from "@react-navigation/native";
import zoneApi from "../../api/zone";
import residentApi from "../../api/residents";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NotificationBell from "../../components/common/NotificationBell";

/* ------------------------------------------------------------------ */
/* Design tokens                                                       */
/* ------------------------------------------------------------------ */
const PINE = "#0F3D2E";
const PINE_SOFT = "#1B5A44";
const MIST = "#EDF1EE";
const SURFACE = "#FFFFFF";
const INK = "#1C2B25";
const MUTED = "#6B7B73";
const LINE = "#DCE4DF";
const MARIGOLD = "#E9A820";
const SEAFOAM = "#5CC8A1";
const STAMP = "#C8452D";

const SERIF = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "serif",
}) as string;

/* ------------------------------------------------------------------ */
/* API response helpers                                                */
/* ------------------------------------------------------------------ */
const unwrapList = (res: any): any[] => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

const unwrapObject = (res: any): any => {
  if (res?.data) return res.data.data ? res.data.data : res.data;
  return res || {};
};

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */
const ZoneLeaderDashboard: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, logout } = useAuth();
  const insets = useSafeAreaInsets();

  const [refreshing, setRefreshing] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  const [stats, setStats] = useState({
    pendingRequests: 0,
    pendingRegistrations: 0,
    totalResidents: 0,
    totalHouseholds: 0,
    totalCompliance: 0,
  });

  const fetchStats = useCallback(async () => {
    try {
      const [
        certRequestsResponse,
        registrationsResponse,
        residentsResponse,
        zoneStatsResponse,
      ] = await Promise.all([
        zoneApi.getCertificateRequests(),
        zoneApi.getPendingRegistrations(),
        zoneApi.getResidents(),
        zoneApi.getStats(),
      ]);

      const certRequests = unwrapList(certRequestsResponse);
      const registrations = unwrapList(registrationsResponse);
      const residents = unwrapList(residentsResponse);
      const zoneStats = unwrapObject(zoneStatsResponse);

      setStats({
        pendingRequests: certRequests.filter((r: any) => r.status === "pending")
          .length,
        pendingRegistrations: registrations.filter(
          (r: any) => r.status === "pending",
        ).length,
        totalResidents: residents.length,
        totalHouseholds: zoneStats.totalHouseholds || 0,
        totalCompliance: zoneStats.totalCompliance || 0,
      });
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
      setHasLoaded(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchStats();
    }, [fetchStats]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchStats();
    setRefreshing(false);
  };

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

  const totalPending = stats.pendingRequests + stats.pendingRegistrations;

  /* One orchestrated moment: the queue bar fills in when data lands. */
  const barFill = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!hasLoaded) return;
    barFill.setValue(0);
    Animated.timing(barFill, {
      toValue: 1,
      duration: 800,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [hasLoaded, totalPending, barFill]);

  const approvals = [
    {
      id: "requests",
      title: "Certificate requests",
      subtitle:
        stats.pendingRequests > 0
          ? `${stats.pendingRequests} waiting for review`
          : "Nothing waiting",
      icon: "document-text-outline",
      tint: MARIGOLD,
      count: stats.pendingRequests,
      onPress: () => navigation.navigate("CertificateRequests"),
    },
    {
      id: "registrations",
      title: "Registration approval",
      subtitle:
        stats.pendingRegistrations > 0
          ? `${stats.pendingRegistrations} waiting for review`
          : "Nothing waiting",
      icon: "person-add-outline",
      tint: SEAFOAM,
      count: stats.pendingRegistrations,
      onPress: () => navigation.navigate("RegistrationApproval"),
    },
  ];

  const tools = [
    {
      id: "clearance",
      title: "Generate clearance",
      subtitle: "Create a clearance for a resident",
      icon: "checkmark-done-outline",
      onPress: () => navigation.navigate("ClearanceGeneration"),
    },
    {
      id: "compliance",
      title: "Compliance management",
      subtitle: "Track resident compliance",
      icon: "clipboard-outline",
      onPress: () => navigation.navigate("ComplianceManagement"),
    },
    {
      id: "residents",
      title: "Resident records",
      subtitle: "Browse the residents in your zone",
      icon: "people-outline",
      onPress: () => navigation.navigate("ResidentRecords"),
    },
  ];

  const firstName = user?.resident?.first_name || "";
  const lastName = user?.resident?.last_name || "";
  const display = (n: number) => (hasLoaded ? String(n) : "–");

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={PINE} />
      <View style={styles.topBackdrop} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#FFFFFF"
            colors={[PINE]}
            progressBackgroundColor="#FFFFFF"
          />
        }
      >
        {/* ---------------------------------------------------------- */}
        {/* Desk: identity + what needs a decision                      */}
        {/* ---------------------------------------------------------- */}
        <View style={[styles.desk, { paddingTop: insets.top + 12 }]}>
          <View style={styles.deskTop}>
            <View style={styles.monogram}>
              <Text style={styles.monogramText}>
                {(firstName[0] || "Z").toUpperCase()}
              </Text>
            </View>
            <View style={styles.identity}>
              <Text style={styles.greeting}>{greeting()}</Text>
              <Text style={styles.name} numberOfLines={1}>
                {firstName} {lastName}
              </Text>
              <Text style={styles.role}>Zone Leader</Text>
            </View>
            <NotificationBell color="#FFFFFF" size={22} />
            <TouchableOpacity onPress={handleLogout} style={styles.iconButton}>
              <Ionicons name="log-out-outline" size={22} color="#FFB4A6" />
            </TouchableOpacity>
          </View>

          {/* Hero */}
          <View style={styles.hero}>
            {hasLoaded && totalPending === 0 ? (
              <>
                <View style={styles.clearRow}>
                  <Ionicons name="checkmark-circle" size={44} color={SEAFOAM} />
                  <Text style={styles.clearText}>All clear</Text>
                </View>
                <Text style={styles.heroLabel}>
                  Nothing is waiting for your decision.
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.heroNumber}>{display(totalPending)}</Text>
                <Text style={styles.heroLabel}>
                  {totalPending === 1 ? "item" : "items"} waiting for your
                  decision
                </Text>

                <View style={styles.barTrack}>
                  <Animated.View
                    style={[
                      styles.barFill,
                      {
                        width: barFill.interpolate({
                          inputRange: [0, 1],
                          outputRange: ["0%", "100%"],
                        }),
                      },
                    ]}
                  >
                    {stats.pendingRequests > 0 && (
                      <View
                        style={{
                          flex: stats.pendingRequests,
                          backgroundColor: MARIGOLD,
                          marginRight: stats.pendingRegistrations > 0 ? 3 : 0,
                        }}
                      />
                    )}
                    {stats.pendingRegistrations > 0 && (
                      <View
                        style={{
                          flex: stats.pendingRegistrations,
                          backgroundColor: SEAFOAM,
                        }}
                      />
                    )}
                  </Animated.View>
                </View>

                <View style={styles.legend}>
                  <TouchableOpacity
                    style={styles.legendItem}
                    onPress={() => navigation.navigate("CertificateRequests")}
                  >
                    <View
                      style={[styles.legendDot, { backgroundColor: MARIGOLD }]}
                    />
                    <Text style={styles.legendText}>
                      {display(stats.pendingRequests)} certificate requests
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.legendItem}
                    onPress={() => navigation.navigate("RegistrationApproval")}
                  >
                    <View
                      style={[styles.legendDot, { backgroundColor: SEAFOAM }]}
                    />
                    <Text style={styles.legendText}>
                      {display(stats.pendingRegistrations)} registrations
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>

        <View style={styles.body}>
          {/* ---------------------------------------------------------- */}
          {/* Zone snapshot                                               */}
          {/* ---------------------------------------------------------- */}
          <Text style={styles.sectionTitle}>Your zone</Text>
          <View style={styles.snapshot}>
            <View style={styles.snapshotItem}>
              <Text style={styles.snapshotNumber}>
                {display(stats.totalResidents)}
              </Text>
              <Text style={styles.snapshotLabel}>Residents</Text>
            </View>
            <View style={styles.snapshotDivider} />
            <View style={styles.snapshotItem}>
              <Text style={styles.snapshotNumber}>
                {display(stats.totalHouseholds)}
              </Text>
              <Text style={styles.snapshotLabel}>Households</Text>
            </View>
            <View style={styles.snapshotDivider} />
            <View style={styles.snapshotItem}>
              <Text style={styles.snapshotNumber}>
                {display(stats.totalCompliance)}
              </Text>
              <Text style={styles.snapshotLabel}>Compliance</Text>
            </View>
          </View>

          {/* ---------------------------------------------------------- */}
          {/* Approvals                                                   */}
          {/* ---------------------------------------------------------- */}
          <Text style={styles.sectionTitle}>Needs your decision</Text>
          {approvals.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.approvalRow}
              activeOpacity={0.7}
              onPress={item.onPress}
            >
              <View style={[styles.rowTab, { backgroundColor: item.tint }]} />
              <View style={styles.approvalIcon}>
                <Ionicons name={item.icon as any} size={22} color={PINE} />
              </View>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{item.title}</Text>
                <Text style={styles.rowSubtitle}>{item.subtitle}</Text>
              </View>
              {item.count > 0 && (
                <View style={styles.countPill}>
                  <Text style={styles.countText}>
                    {item.count > 99 ? "99+" : item.count}
                  </Text>
                </View>
              )}
              <Ionicons name="chevron-forward" size={18} color={MUTED} />
            </TouchableOpacity>
          ))}

          {/* ---------------------------------------------------------- */}
          {/* Tools                                                       */}
          {/* ---------------------------------------------------------- */}
          <Text style={styles.sectionTitle}>Zone tools</Text>
          <View style={styles.toolGroup}>
            {tools.map((item, index) => (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.toolRow,
                  index < tools.length - 1 && styles.toolRowDivider,
                ]}
                activeOpacity={0.7}
                onPress={item.onPress}
              >
                <View style={styles.toolIcon}>
                  <Ionicons name={item.icon as any} size={20} color="#FFFFFF" />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{item.title}</Text>
                  <Text style={styles.rowSubtitle}>{item.subtitle}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={MUTED} />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: MIST },
  topBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 160,
    backgroundColor: PINE,
  },

  /* Desk */
  desk: {
    backgroundColor: PINE,
    paddingHorizontal: 20,
    paddingBottom: 28,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 12,
  },
  deskTop: { flexDirection: "row", alignItems: "center" },
  monogram: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: PINE_SOFT,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  monogramText: {
    fontFamily: SERIF,
    fontSize: 22,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  identity: { flex: 1 },
  greeting: { fontSize: 12, color: "#A9C7BB" },
  name: { fontSize: 17, fontWeight: "600", color: "#FFFFFF" },
  role: { fontSize: 12, color: SEAFOAM, marginTop: 1 },
  iconButton: { padding: 6, marginLeft: 2 },

  /* Hero */
  hero: { marginTop: 28 },
  heroNumber: {
    fontFamily: SERIF,
    fontSize: 84,
    lineHeight: 88,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -2,
  },
  heroLabel: { fontSize: 15, color: "#C9DDD4", marginTop: 2 },
  clearRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  clearText: {
    fontFamily: SERIF,
    fontSize: 44,
    lineHeight: 52,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -1,
  },
  barTrack: {
    height: 10,
    borderRadius: 5,
    backgroundColor: PINE_SOFT,
    overflow: "hidden",
    marginTop: 18,
  },
  barFill: { height: "100%", flexDirection: "row" },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 18, marginTop: 14 },
  legendItem: { flexDirection: "row", alignItems: "center" },
  legendDot: { width: 8, height: 8, borderRadius: 4, marginRight: 7 },
  legendText: { fontSize: 13, color: "#FFFFFF" },

  /* Body */
  body: { paddingHorizontal: 16, paddingTop: 26, paddingBottom: 48 },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: "700",
    color: INK,
    marginBottom: 12,
    marginTop: 4,
  },

  /* Snapshot */
  snapshot: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 26,
    paddingVertical: 4,
  },
  snapshotItem: { flex: 1, alignItems: "flex-start", paddingLeft: 14 },
  snapshotNumber: {
    fontFamily: SERIF,
    fontSize: 30,
    fontWeight: "700",
    color: PINE,
  },
  snapshotLabel: { fontSize: 12, color: MUTED, marginTop: 1 },
  snapshotDivider: { width: 1, height: 36, backgroundColor: LINE },

  /* Approvals */
  approvalRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: SURFACE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: LINE,
    paddingVertical: 16,
    paddingLeft: 20,
    paddingRight: 14,
    marginBottom: 10,
    overflow: "hidden",
  },
  rowTab: { position: "absolute", left: 0, top: 0, bottom: 0, width: 6 },
  approvalIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: MIST,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: "600", color: INK },
  rowSubtitle: { fontSize: 12, color: MUTED, marginTop: 2 },
  countPill: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: STAMP,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    marginRight: 8,
  },
  countText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },

  /* Tools */
  toolGroup: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: LINE,
    overflow: "hidden",
  },
  toolRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  toolRowDivider: { borderBottomWidth: 1, borderBottomColor: LINE },
  toolIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: PINE,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
});

export default ZoneLeaderDashboard;