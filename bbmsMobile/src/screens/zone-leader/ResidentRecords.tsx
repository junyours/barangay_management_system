// src/screens/zone-leader/ResidentRecords.tsx

import React, { useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  TextInput,
  TouchableOpacity,
  RefreshControl,
  Alert,
  ActivityIndicator,
  StatusBar,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import zoneApi from "../../api/zone";

/* ------------------------------------------------------------------ */
/* Design tokens (shared with ZoneLeaderDashboard)                     */
/* ------------------------------------------------------------------ */
const PINE = "#0F3D2E";
const PINE_SOFT = "#1B5A44";
const MIST = "#EDF1EE";
const SURFACE = "#FFFFFF";
const INK = "#1C2B25";
const MUTED = "#6B7B73";
const LINE = "#DCE4DF";
const SEAFOAM = "#5CC8A1";
const ACTIVE_DOT = "#2E9E76";
const STAMP = "#C8452D";

const SERIF = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "serif",
}) as string;

/* ------------------------------------------------------------------ */
/* Types and helpers                                                   */
/* ------------------------------------------------------------------ */
interface Resident {
  id: number;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  suffix?: string | null;
  phone_number?: string | null;
  gender: string;
  birth_date: string;
  civil_status: string;
  occupation?: string | null;
  household_number?: string | null;
  zone_name?: string | null;
  status: string;
}

type StatusFilter = "all" | "active" | "inactive";

interface ResidentSection {
  title: string;
  data: Resident[];
}

const unwrapList = (res: any): Resident[] => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

const getStatus = (r: Resident) => (r.status || "active").toLowerCase();

const getAge = (birthDate?: string | null): number | null => {
  if (!birthDate) return null;
  const birth = new Date(birthDate);
  if (isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const monthDiff = now.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 ? age : null;
};

const getInitials = (r: Resident) =>
  `${(r.first_name || "")[0] || ""}${(r.last_name || "")[0] || ""}`.toUpperCase() ||
  "?";

const getSectionKey = (r: Resident) => {
  const letter = (r.last_name || "").trim()[0]?.toUpperCase() || "#";
  return /[A-Z]/.test(letter) ? letter : "#";
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */
const ResidentRecords: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  const [residents, setResidents] = useState<Resident[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");

  const fetchResidents = useCallback(async () => {
    try {
      const response = await zoneApi.getResidents();
      setResidents(unwrapList(response));
    } catch (error: any) {
      console.error("Error fetching residents:", error);
      setResidents([]);
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to load residents",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // Runs on mount and every time the screen regains focus.
  useFocusEffect(
    useCallback(() => {
      fetchResidents();
    }, [fetchResidents]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchResidents();
    setRefreshing(false);
  };

  const counts = useMemo(
    () => ({
      all: residents.length,
      active: residents.filter((r) => getStatus(r) === "active").length,
      inactive: residents.filter((r) => getStatus(r) === "inactive").length,
    }),
    [residents],
  );

  const zoneName = useMemo(
    () => residents.find((r) => r.zone_name)?.zone_name || null,
    [residents],
  );

  const sections = useMemo<ResidentSection[]>(() => {
    const query = searchQuery.toLowerCase().trim();

    const filtered = residents.filter((r) => {
      if (filter !== "all" && getStatus(r) !== filter) return false;
      if (!query) return true;

      const first = (r.first_name || "").toLowerCase();
      const middle = (r.middle_name || "").toLowerCase();
      const last = (r.last_name || "").toLowerCase();
      const household = (r.household_number || "").toLowerCase();
      const fullName = `${first} ${middle} ${last}`.trim();

      return (
        first.includes(query) ||
        middle.includes(query) ||
        last.includes(query) ||
        household.includes(query) ||
        fullName.includes(query)
      );
    });

    filtered.sort(
      (a, b) =>
        (a.last_name || "").localeCompare(b.last_name || "") ||
        (a.first_name || "").localeCompare(b.first_name || ""),
    );

    const grouped: Record<string, Resident[]> = {};
    filtered.forEach((r) => {
      const key = getSectionKey(r);
      (grouped[key] = grouped[key] || []).push(r);
    });

    return Object.keys(grouped)
      .sort((a, b) => {
        if (a === "#") return 1;
        if (b === "#") return -1;
        return a.localeCompare(b);
      })
      .map((key) => ({ title: key, data: grouped[key] }));
  }, [residents, searchQuery, filter]);

  const matchCount = sections.reduce((sum, s) => sum + s.data.length, 0);

  /* ---------------------------------------------------------------- */
  /* Render pieces                                                     */
  /* ---------------------------------------------------------------- */
  const filters: { key: StatusFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "active", label: "Active" },
    { key: "inactive", label: "Inactive" },
  ];

  const renderItem = ({
    item,
    index,
    section,
  }: {
    item: Resident;
    index: number;
    section: ResidentSection;
  }) => {
    const status = getStatus(item);
    const isInactive = status === "inactive";
    const age = getAge(item.birth_date);
    const fullName = `${item.first_name || ""} ${item.last_name || ""}${item.suffix ? ` ${item.suffix}` : ""
      }`.trim();

    return (
      <TouchableOpacity
        activeOpacity={0.7}
        style={[
          styles.row,
          index === 0 && styles.rowFirst,
          index === section.data.length - 1 && styles.rowLast,
        ]}
        onPress={() =>
          navigation.navigate("ResidentDetail", { residentId: item.id })
        }
      >
        <View style={styles.monogram}>
          <Text style={styles.monogramText}>{getInitials(item)}</Text>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: isInactive ? STAMP : ACTIVE_DOT },
            ]}
          />
        </View>

        <View style={styles.rowBody}>
          <View style={styles.nameLine}>
            <Text style={styles.name} numberOfLines={1}>
              {fullName}
            </Text>
            {isInactive && <Text style={styles.inactiveTag}>Inactive</Text>}
          </View>
          <Text style={styles.occupation} numberOfLines={1}>
            {item.occupation || "No occupation listed"}
          </Text>

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Ionicons name="home-outline" size={13} color={MUTED} />
              <Text
                style={[
                  styles.metaText,
                  !item.household_number && styles.metaTextMissing,
                ]}
              >
                {item.household_number
                  ? `Household ${item.household_number}`
                  : "No household"}
              </Text>
            </View>
            {age !== null && (
              <View style={styles.metaItem}>
                <Ionicons name="calendar-outline" size={13} color={MUTED} />
                <Text style={styles.metaText}>{age} yrs</Text>
              </View>
            )}
            {!!item.civil_status && (
              <View style={styles.metaItem}>
                <Ionicons name="heart-outline" size={13} color={MUTED} />
                <Text style={styles.metaText}>{item.civil_status}</Text>
              </View>
            )}
            {!!item.phone_number && (
              <View style={styles.metaItem}>
                <Ionicons name="call-outline" size={13} color={MUTED} />
                <Text style={styles.metaText}>{item.phone_number}</Text>
              </View>
            )}
          </View>
        </View>

        <Ionicons name="chevron-forward" size={18} color={MUTED} />
      </TouchableOpacity>
    );
  };

  const renderEmpty = () => {
    let title = "No residents yet";
    let subtitle = "Residents approved in your zone will appear here.";

    if (searchQuery.trim()) {
      title = `No matches for “${searchQuery.trim()}”`;
      subtitle = "Check the spelling, or search by household number.";
    } else if (filter !== "all") {
      title = `No ${filter} residents`;
      subtitle = "Switch to All to see everyone in your zone.";
    }

    return (
      <View style={styles.empty}>
        <Ionicons name="people-outline" size={44} color={MUTED} />
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptySubtitle}>{subtitle}</Text>
      </View>
    );
  };

  const showSpinner = loading && residents.length === 0;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={PINE} />

      {/* ------------------------------------------------------------ */}
      {/* Header: title, search and status filter in one pine block     */}
      {/* ------------------------------------------------------------ */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerTop}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.headerButton}
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.headerTitles}>
            <Text style={styles.headerTitle}>Resident records</Text>
            <Text style={styles.headerSubtitle}>
              {showSpinner
                ? "Loading…"
                : `${counts.all} ${counts.all === 1 ? "resident" : "residents"}${zoneName ? ` in ${zoneName}` : ""
                }`}
            </Text>
          </View>
          <TouchableOpacity onPress={onRefresh} style={styles.headerButton}>
            <Ionicons name="refresh-outline" size={22} color={SEAFOAM} />
          </TouchableOpacity>
        </View>

        <View style={styles.search}>
          <Ionicons name="search-outline" size={18} color="#8FB0A3" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name or household"
            placeholderTextColor="#8FB0A3"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery("")}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close-circle" size={18} color="#8FB0A3" />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.segments}>
          {filters.map((f) => {
            const selected = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                style={[styles.segment, selected && styles.segmentSelected]}
                onPress={() => setFilter(f.key)}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    selected && styles.segmentLabelSelected,
                  ]}
                >
                  {f.label}
                </Text>
                <Text
                  style={[
                    styles.segmentCount,
                    selected && styles.segmentCountSelected,
                  ]}
                >
                  {counts[f.key]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* ------------------------------------------------------------ */}
      {/* Directory, grouped by last-name initial                       */}
      {/* ------------------------------------------------------------ */}
      {showSpinner ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={PINE} />
          <Text style={styles.loadingText}>Loading residents</Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionLetter}>{section.title}</Text>
            </View>
          )}
          ListHeaderComponent={
            searchQuery.trim() && matchCount > 0 ? (
              <Text style={styles.matchCount}>
                {matchCount} {matchCount === 1 ? "match" : "matches"}
              </Text>
            ) : null
          }
          ListEmptyComponent={renderEmpty}
          stickySectionHeadersEnabled
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: insets.bottom + 32,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={PINE}
              colors={[PINE]}
            />
          }
        />
      )}
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: MIST },

  /* Header */
  header: {
    backgroundColor: PINE,
    paddingHorizontal: 16,
    paddingBottom: 18,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 12,
  },
  headerTop: { flexDirection: "row", alignItems: "center" },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: PINE_SOFT,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitles: { flex: 1, marginHorizontal: 12 },
  headerTitle: {
    fontFamily: SERIF,
    fontSize: 22,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  headerSubtitle: { fontSize: 12, color: "#A9C7BB", marginTop: 1 },

  search: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PINE_SOFT,
    borderRadius: 14,
    paddingHorizontal: 12,
    marginTop: 16,
    height: 46,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: "#FFFFFF", paddingVertical: 0 },

  segments: { flexDirection: "row", gap: 8, marginTop: 12 },
  segment: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
  },
  segmentSelected: { backgroundColor: "#FFFFFF" },
  segmentLabel: { fontSize: 13, fontWeight: "600", color: "#C9DDD4" },
  segmentLabelSelected: { color: PINE },
  segmentCount: { fontSize: 12, color: "#8FB0A3" },
  segmentCountSelected: { color: MUTED },

  /* Loading */
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { marginTop: 12, fontSize: 14, color: MUTED },

  /* List */
  matchCount: { fontSize: 13, color: MUTED, marginTop: 14 },
  sectionHeader: {
    backgroundColor: MIST,
    paddingTop: 16,
    paddingBottom: 6,
  },
  sectionLetter: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: "700",
    color: PINE,
    paddingLeft: 4,
  },

  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: SURFACE,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: LINE,
    paddingVertical: 14,
    paddingLeft: 14,
    paddingRight: 12,
  },
  rowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  rowLast: {
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },

  monogram: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: MIST,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  monogramText: {
    fontFamily: SERIF,
    fontSize: 16,
    fontWeight: "700",
    color: PINE,
  },
  statusDot: {
    position: "absolute",
    right: -3,
    bottom: -3,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: SURFACE,
  },

  rowBody: { flex: 1 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { fontSize: 15, fontWeight: "600", color: INK, flexShrink: 1 },
  inactiveTag: {
    fontSize: 11,
    fontWeight: "600",
    color: STAMP,
    backgroundColor: "#FBE9E5",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: "hidden",
  },
  occupation: { fontSize: 12, color: MUTED, marginTop: 2 },

  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 4,
    marginTop: 8,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, color: INK },
  metaTextMissing: { color: MUTED, fontStyle: "italic" },

  /* Empty */
  empty: { alignItems: "center", paddingVertical: 64, paddingHorizontal: 32 },
  emptyTitle: {
    fontFamily: SERIF,
    fontSize: 18,
    fontWeight: "700",
    color: INK,
    marginTop: 14,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 13,
    color: MUTED,
    marginTop: 6,
    textAlign: "center",
  },
});

export default ResidentRecords;