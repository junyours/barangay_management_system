// src/screens/bhw/ViewRecords.tsx

import React, { useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Alert,
  ActivityIndicator,
  FlatList,
  ScrollView,
  TextInput,
  StatusBar,
  Platform,
  Share,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import healthApi from "../../api/health";
import { OfflineData } from "../../services/OfflineData";

/* ------------------------------------------------------------------ */
/* Design tokens (shared with the other zone leader screens)           */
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
const INFO_BLUE = "#3F6C9C";

const SERIF = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "serif",
}) as string;

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */
interface HealthRecord {
  id: number;
  resident_name: string;
  household_number: string;
  gender: string;
  age: number | null;
  birth_date: string;
  pregnancy_status?: string;
  breastfeeding?: boolean;
  nutrition_status?: string;
  zone: string;

  // Optional richer fields — the UI shows them only when present
  last_checkup?: string;
  blood_pressure?: string;
  trimester?: string;
  weight?: number;
  height?: number;
  phone_number?: string;
  patient_type?: string;
}

type FilterType = "all" | "pregnant" | "breastfeeding" | "underweight";

interface ZoneOption {
  value: string; // "" for All
  label: string;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const unwrapList = (res: any): any[] => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

const normalizeRecord = (r: any): HealthRecord => {
  const parsedAge = typeof r.age === "number" ? r.age : parseInt(r.age, 10);
  return {
    id: r.id,
    resident_name: r.resident_name || "Unknown",
    household_number: r.household_number || "",
    gender: r.gender || "",
    age: Number.isNaN(parsedAge) ? null : parsedAge,
    birth_date: r.birth_date || "",
    pregnancy_status: r.pregnancy_status || undefined,
    breastfeeding: r.breastfeeding === true,
    nutrition_status: r.nutrition_status || undefined,
    zone: r.zone || "",
    last_checkup: r.last_checkup || undefined,
    blood_pressure: r.blood_pressure || undefined,
    trimester: r.trimester || undefined,
    weight:
      typeof r.weight === "number"
        ? r.weight
        : r.weight !== undefined && r.weight !== null
          ? parseFloat(r.weight)
          : undefined,
    height:
      typeof r.height === "number"
        ? r.height
        : r.height !== undefined && r.height !== null
          ? parseFloat(r.height)
          : undefined,
    phone_number: r.phone_number || undefined,
    patient_type: r.patient_type || undefined,
  };
};

const getInitials = (name: string) => {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

interface Tag {
  key: string;
  label: string;
  bg: string;
  fg: string;
}

const getTags = (r: HealthRecord): Tag[] => {
  const tags: Tag[] = [];

  if (r.pregnancy_status === "pregnant") {
    tags.push({
      key: "pregnant",
      label: r.trimester ? `Pregnant · ${r.trimester}` : "Pregnant",
      bg: "#FBEFD0",
      fg: "#7A5200",
    });
  } else if (r.pregnancy_status === "postpartum") {
    tags.push({
      key: "postpartum",
      label: "Postpartum",
      bg: "#FBEFD0",
      fg: "#7A5200",
    });
  }

  if (r.breastfeeding) {
    tags.push({
      key: "bf",
      label: "Breastfeeding",
      bg: "#DDF3EA",
      fg: "#1E6B50",
    });
  }

  if (r.nutrition_status === "underweight") {
    tags.push({
      key: "uw",
      label: "Underweight",
      bg: "#FBE9E5",
      fg: "#A8341F",
    });
  } else if (r.nutrition_status === "normal") {
    tags.push({ key: "normal", label: "Normal", bg: MIST, fg: MUTED });
  }

  return tags;
};

const getAttentionColor = (r: HealthRecord): string | null => {
  if (r.nutrition_status === "underweight") return STAMP;
  if (r.pregnancy_status === "pregnant") return MARIGOLD;
  if (r.pregnancy_status === "postpartum" || r.breastfeeding) return SEAFOAM;
  return null;
};

const FILTERS: { key: FilterType; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pregnant", label: "Pregnant" },
  { key: "breastfeeding", label: "Breastfeeding" },
  { key: "underweight", label: "Underweight" },
];

const formatRelativeDay = (iso?: string): string | null => {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  const startOf = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString("en-PH", { month: "short", day: "numeric" });
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */
const ViewRecords: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [zoneFilter, setZoneFilter] = useState<string>(""); // "" = All

  /* ---------------------------------------------------------------- */
  /* Fetch                                                             */
  /* ---------------------------------------------------------------- */
  const fetchRecords = useCallback(async () => {
    try {
      const response = await OfflineData.getHealthRecords();
      setRecords(unwrapList(response).map(normalizeRecord));
    } catch (error: any) {
      console.error("Error fetching records:", error);
      setRecords([]);
      Alert.alert("Error", "Failed to load records");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchRecords();
    }, [fetchRecords]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchRecords();
    setRefreshing(false);
  };

  /* ---------------------------------------------------------------- */
  /* Derived                                                           */
  /* ---------------------------------------------------------------- */
  const zones = useMemo<ZoneOption[]>(() => {
    const set = new Set<string>();
    records.forEach((r) => r.zone && set.add(r.zone));
    const sorted = Array.from(set).sort((a, b) => a.localeCompare(b));
    return [{ value: "", label: "All zones" }].concat(
      sorted.map((z) => ({ value: z, label: z })),
    );
  }, [records]);

  const counts = useMemo(
    () => ({
      all: records.length,
      pregnant: records.filter((r) => r.pregnancy_status === "pregnant").length,
      breastfeeding: records.filter((r) => r.breastfeeding === true).length,
      underweight: records.filter((r) => r.nutrition_status === "underweight")
        .length,
    }),
    [records],
  );

  const filteredRecords = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();

    return records.filter((r) => {
      if (filter === "pregnant" && r.pregnancy_status !== "pregnant")
        return false;
      if (filter === "breastfeeding" && r.breastfeeding !== true) return false;
      if (filter === "underweight" && r.nutrition_status !== "underweight")
        return false;
      if (zoneFilter && r.zone !== zoneFilter) return false;

      if (!query) return true;
      return (
        r.resident_name.toLowerCase().includes(query) ||
        r.household_number.toLowerCase().includes(query) ||
        r.zone.toLowerCase().includes(query)
      );
    });
  }, [records, searchQuery, filter, zoneFilter]);

  const isFiltering =
    searchQuery.trim().length > 0 || filter !== "all" || zoneFilter !== "";
  const showSpinner = loading && records.length === 0;

  /* ---------------------------------------------------------------- */
  /* Actions                                                           */
  /* ---------------------------------------------------------------- */
  const handleShare = async (r: HealthRecord) => {
    try {
      const lines = [
        "HEALTH RECORD",
        "──────────────────────────────",
        `Name: ${r.resident_name}`,
        r.household_number ? `Household: ${r.household_number}` : null,
        r.zone ? `Zone: ${r.zone}` : null,
        r.age !== null ? `Age: ${r.age}` : null,
        r.gender ? `Gender: ${r.gender}` : null,
        r.pregnancy_status ? `Pregnancy: ${r.pregnancy_status}` : null,
        r.breastfeeding ? "Breastfeeding: Yes" : null,
        r.nutrition_status ? `Nutrition: ${r.nutrition_status}` : null,
        r.blood_pressure ? `BP: ${r.blood_pressure}` : null,
        r.last_checkup ? `Last checkup: ${r.last_checkup}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      await Share.share({ message: lines, title: r.resident_name });
    } catch (error) {
      console.error("Share error:", error);
    }
  };

  const clearFilters = () => {
    setSearchQuery("");
    setFilter("all");
    setZoneFilter("");
  };

  /* ---------------------------------------------------------------- */
  /* Render pieces                                                     */
  /* ---------------------------------------------------------------- */
  const renderItem = ({
    item,
    index,
  }: {
    item: HealthRecord;
    index: number;
  }) => {
    const tags = getTags(item);
    const attention = getAttentionColor(item);
    const lastCheckup = formatRelativeDay(item.last_checkup);

    return (
      <TouchableOpacity
        activeOpacity={0.7}
        style={[
          styles.row,
          index === 0 && styles.rowFirst,
          index === filteredRecords.length - 1 && styles.rowLast,
        ]}
        onPress={() =>
          navigation.navigate("RecordDetail", { recordId: item.id })
        }
        onLongPress={() => handleShare(item)}
        delayLongPress={350}
      >
        {attention && (
          <View style={[styles.rowTab, { backgroundColor: attention }]} />
        )}

        <View style={styles.monogram}>
          <Text style={styles.monogramText}>
            {getInitials(item.resident_name)}
          </Text>
        </View>

        <View style={styles.rowBody}>
          <Text style={styles.name} numberOfLines={1}>
            {item.resident_name}
          </Text>

          {/* Meta line 1: household, zone, age */}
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
            {!!item.zone && (
              <View style={styles.metaItem}>
                <Ionicons name="location-outline" size={13} color={MUTED} />
                <Text style={styles.metaText}>{item.zone}</Text>
              </View>
            )}
            {item.age !== null && (
              <View style={styles.metaItem}>
                <Ionicons name="calendar-outline" size={13} color={MUTED} />
                <Text style={styles.metaText}>{item.age} yrs</Text>
              </View>
            )}
          </View>

          {/* Meta line 2: clinical details, only if the API sends them */}
          {(item.blood_pressure ||
            lastCheckup ||
            item.weight !== undefined ||
            item.phone_number) && (
            <View style={[styles.metaRow, { marginTop: 4 }]}>
              {!!item.blood_pressure && (
                <View style={styles.metaItem}>
                  <Ionicons name="pulse-outline" size={13} color={INFO_BLUE} />
                  <Text style={[styles.metaText, styles.metaTextInfo]}>
                    BP {item.blood_pressure}
                  </Text>
                </View>
              )}
              {item.weight !== undefined && (
                <View style={styles.metaItem}>
                  <Ionicons
                    name="fitness-outline"
                    size={13}
                    color={INFO_BLUE}
                  />
                  <Text style={[styles.metaText, styles.metaTextInfo]}>
                    {item.weight} kg
                  </Text>
                </View>
              )}
              {!!lastCheckup && (
                <View style={styles.metaItem}>
                  <Ionicons name="time-outline" size={13} color={MUTED} />
                  <Text style={styles.metaText}>Checkup {lastCheckup}</Text>
                </View>
              )}
              {!!item.phone_number && (
                <View style={styles.metaItem}>
                  <Ionicons name="call-outline" size={13} color={MUTED} />
                  <Text style={styles.metaText}>{item.phone_number}</Text>
                </View>
              )}
            </View>
          )}

          {/* Tags */}
          {tags.length > 0 && (
            <View style={styles.tagRow}>
              {tags.map((tag) => (
                <View
                  key={tag.key}
                  style={[styles.tag, { backgroundColor: tag.bg }]}
                >
                  <Text style={[styles.tagText, { color: tag.fg }]}>
                    {tag.label}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <Ionicons name="chevron-forward" size={18} color={MUTED} />
      </TouchableOpacity>
    );
  };

  const renderEmpty = () => {
    let title = "No records yet";
    let subtitle = "Health records for your area will appear here.";

    if (searchQuery.trim()) {
      title = `No matches for “${searchQuery.trim()}”`;
      subtitle = "Check the spelling, or search by household or zone.";
    } else if (filter !== "all" || zoneFilter) {
      title = "No records match";
      subtitle = "Try a different filter combination.";
    }

    return (
      <View style={styles.empty}>
        <Ionicons name="document-text-outline" size={44} color={MUTED} />
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptySubtitle}>{subtitle}</Text>
        {isFiltering && (
          <TouchableOpacity style={styles.clearButton} onPress={clearFilters}>
            <Text style={styles.clearButtonText}>Clear filters</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  /* ---------------------------------------------------------------- */
  /* Render                                                            */
  /* ---------------------------------------------------------------- */
  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={PINE} />

      {/* ---------- Header ---------- */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerTop}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.headerButton}
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.headerTitles}>
            <Text style={styles.headerTitle}>Health records</Text>
            <Text style={styles.headerSubtitle}>
              {showSpinner
                ? "Loading…"
                : `${counts.all} ${counts.all === 1 ? "record" : "records"}`}
            </Text>
          </View>
          <TouchableOpacity
            onPress={onRefresh}
            style={styles.headerButton}
            disabled={refreshing}
          >
            {refreshing ? (
              <ActivityIndicator size="small" color={SEAFOAM} />
            ) : (
              <Ionicons name="refresh-outline" size={22} color={SEAFOAM} />
            )}
          </TouchableOpacity>
        </View>

        {/* ---------- Summary stats ---------- */}
        <View style={styles.summary}>
          <TouchableOpacity
            style={styles.summaryItem}
            onPress={() => setFilter("all")}
          >
            <Text style={styles.summaryValue}>{counts.all}</Text>
            <Text style={styles.summaryLabel}>Total</Text>
          </TouchableOpacity>
          <View style={styles.summaryDivider} />
          <TouchableOpacity
            style={styles.summaryItem}
            onPress={() => setFilter("pregnant")}
          >
            <Text style={[styles.summaryValue, { color: MARIGOLD }]}>
              {counts.pregnant}
            </Text>
            <Text style={styles.summaryLabel}>Pregnant</Text>
          </TouchableOpacity>
          <View style={styles.summaryDivider} />
          <TouchableOpacity
            style={styles.summaryItem}
            onPress={() => setFilter("breastfeeding")}
          >
            <Text style={[styles.summaryValue, { color: SEAFOAM }]}>
              {counts.breastfeeding}
            </Text>
            <Text style={styles.summaryLabel}>Breastfeeding</Text>
          </TouchableOpacity>
          <View style={styles.summaryDivider} />
          <TouchableOpacity
            style={styles.summaryItem}
            onPress={() => setFilter("underweight")}
          >
            <Text style={[styles.summaryValue, { color: STAMP }]}>
              {counts.underweight}
            </Text>
            <Text style={styles.summaryLabel}>Underweight</Text>
          </TouchableOpacity>
        </View>

        {/* ---------- Search ---------- */}
        <View style={styles.search}>
          <Ionicons name="search-outline" size={18} color="#8FB0A3" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name, household or zone"
            placeholderTextColor="#8FB0A3"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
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
      </View>

      {/* ---------- Filter chips (row 1) ---------- */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.segments}
      >
        {FILTERS.map((f) => {
          const selected = filter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.segment, selected && styles.segmentSelected]}
              onPress={() => setFilter(f.key)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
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
      </ScrollView>

      {/* ---------- Zone chips (row 2, only when more than one zone) ---------- */}
      {zones.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.zoneRow}
        >
          {zones.map((z) => {
            const selected = zoneFilter === z.value;
            return (
              <TouchableOpacity
                key={z.value || "all-zones"}
                style={[styles.zoneChip, selected && styles.zoneChipSelected]}
                onPress={() => setZoneFilter(z.value)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Ionicons
                  name="location-outline"
                  size={12}
                  color={selected ? PINE : "#8FB0A3"}
                />
                <Text
                  style={[
                    styles.zoneChipText,
                    selected && styles.zoneChipTextSelected,
                  ]}
                >
                  {z.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {/* ---------- List ---------- */}
      {showSpinner ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={PINE} />
          <Text style={styles.loadingText}>Loading records</Text>
        </View>
      ) : (
        <FlatList
          data={filteredRecords}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          ListHeaderComponent={
            isFiltering && filteredRecords.length > 0 ? (
              <Text style={styles.resultCount}>
                {filteredRecords.length}{" "}
                {filteredRecords.length === 1 ? "record" : "records"}
              </Text>
            ) : (
              <View style={styles.listTopSpacer} />
            )
          }
          ListEmptyComponent={renderEmpty}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: insets.bottom + 32,
            flexGrow: filteredRecords.length === 0 ? 1 : undefined,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={PINE}
              colors={[PINE]}
            />
          }
          initialNumToRender={15}
          maxToRenderPerBatch={15}
          windowSize={10}
          removeClippedSubviews
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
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

  /* Summary */
  summary: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PINE_SOFT,
    borderRadius: 14,
    marginTop: 16,
    paddingVertical: 10,
  },
  summaryItem: { flex: 1, alignItems: "center" },
  summaryDivider: {
    width: 1,
    height: 26,
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  summaryValue: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  summaryLabel: { fontSize: 11, color: "#A9C7BB", marginTop: 1 },

  /* Search */
  search: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PINE_SOFT,
    borderRadius: 14,
    paddingHorizontal: 12,
    marginTop: 12,
    height: 46,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: "#FFFFFF", paddingVertical: 0 },

  /* Filter chips — row 1 */
  segments: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
    alignItems: "center",
  },
  segment: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: LINE,
  },
  segmentSelected: { backgroundColor: PINE, borderColor: PINE },
  segmentLabel: { fontSize: 13, fontWeight: "600", color: INK },
  segmentLabelSelected: { color: "#FFFFFF" },
  segmentCount: { fontSize: 12, color: MUTED },
  segmentCountSelected: { color: "#A9C7BB" },

  /* Zone chips — row 2 */
  zoneRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 6,
    alignItems: "center",
  },
  zoneChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: LINE,
  },
  zoneChipSelected: { backgroundColor: SEAFOAM, borderColor: SEAFOAM },
  zoneChipText: { fontSize: 12, fontWeight: "600", color: MUTED },
  zoneChipTextSelected: { color: PINE },

  /* Loading */
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { marginTop: 12, fontSize: 14, color: MUTED },

  /* List */
  listTopSpacer: { height: 16 },
  resultCount: {
    fontSize: 13,
    color: MUTED,
    marginTop: 14,
    marginBottom: 10,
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
    paddingLeft: 16,
    paddingRight: 12,
    overflow: "hidden",
  },
  rowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  rowLast: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  rowTab: { position: "absolute", left: 0, top: 0, bottom: 0, width: 5 },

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

  rowBody: { flex: 1 },
  name: { fontSize: 15, fontWeight: "600", color: INK },

  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 4,
    marginTop: 5,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, color: INK },
  metaTextMissing: { color: MUTED, fontStyle: "italic" },
  metaTextInfo: { color: INFO_BLUE, fontWeight: "600" },

  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  tag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 7 },
  tagText: { fontSize: 11, fontWeight: "600" },

  /* Empty */
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 64,
    paddingHorizontal: 32,
  },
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
  clearButton: {
    marginTop: 18,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: PINE,
  },
  clearButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
});

export default ViewRecords;
