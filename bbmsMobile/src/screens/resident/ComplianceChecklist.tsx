// src/screens/resident/ComplianceChecklist.tsx

import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import residentApi from "../../api/residents";

/* ------------------------------------------------------------------ */
/* Design tokens (same set as ResidentDashboard)                        */
/* ------------------------------------------------------------------ */
const C = {
  ink: "#0F2A3D",
  inkSoft: "#1C4260",
  paper: "#E9EEF0",
  pass: "#F7F9F8",
  line: "#C9D3D8",
  text: "#12222E",
  muted: "#5E7280",
  stamp: "#C8372D",
  mango: "#F2B33D",
  green: "#1F7A5A",
};

const SERIF = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "serif",
}) as string;

type Status = "pending" | "completed" | "overdue";
type Filter = "all" | Status;

interface ComplianceItem {
  id: number;
  name: string;
  description: string;
  zone: string;
  requirement: string;
  penalty: number;
  status: Status;
  due_date: string | null;
  completed_at: string | null;
}

const STATUS_COLOR: Record<Status, string> = {
  pending: "#B7791F", // darker mango so text stays readable on light paper
  completed: C.green,
  overdue: C.stamp,
};

const STATUS_LABEL: Record<Status, string> = {
  pending: "Pending",
  completed: "Completed",
  overdue: "Overdue",
};

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "overdue", label: "Overdue" },
  { key: "completed", label: "Completed" },
];

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const formatDate = (iso: string | null | undefined) => {
  if (!iso) return "No date";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "No date";
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

const peso = (n: number) =>
  "₱" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** "5 days left", "Due today", "3 days late" — or null when it doesn't apply */
const dueNote = (item: ComplianceItem): { text: string; late: boolean } | null => {
  if (item.status === "completed" || !item.due_date) return null;
  const due = new Date(item.due_date);
  if (isNaN(due.getTime())) return null;
  const startOf = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(due) - startOf(new Date())) / 86400000);
  if (days < 0) {
    const n = -days;
    return { text: `${n} day${n > 1 ? "s" : ""} late`, late: true };
  }
  if (days === 0) return { text: "Due today", late: false };
  return { text: `${days} day${days > 1 ? "s" : ""} left`, late: false };
};

const normalize = (response: any): ComplianceItem[] => {
  let raw: any[] = [];
  if (Array.isArray(response)) raw = response;
  else if (Array.isArray(response?.data)) raw = response.data;
  else if (Array.isArray(response?.data?.data)) raw = response.data.data;

  return raw.map((item: any) => ({
    ...item,
    penalty:
      typeof item.penalty === "number"
        ? item.penalty
        : parseFloat(item.penalty) || 0,
    status: item.status || "pending",
    due_date: item.due_date || null,
    completed_at: item.completed_at || null,
  }));
};

const ComplianceChecklist: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  const [items, setItems] = useState<ComplianceItem[]>([]);
  const [loading, setLoading] = useState(true); // first load only
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  const fetchCompliance = useCallback(async () => {
    try {
      const response = await residentApi.getComplianceChecklist();
      setItems(normalize(response));
      setFailed(false);
    } catch (error) {
      console.error("Error fetching compliance:", error);
      setItems([]);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  // Runs on mount and every time the screen regains focus
  useFocusEffect(
    useCallback(() => {
      fetchCompliance();
    }, [fetchCompliance])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchCompliance();
    setRefreshing(false);
  };

  const count = (s: Status) => items.filter((i) => i.status === s).length;
  const counts: Record<Filter, number> = {
    all: items.length,
    pending: count("pending"),
    overdue: count("overdue"),
    completed: count("completed"),
  };

  const openPenalties = items
    .filter((i) => i.status !== "completed")
    .reduce((sum, i) => sum + (i.penalty || 0), 0);

  const filtered =
    filter === "all" ? items : items.filter((i) => i.status === filter);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: C.ink }]}>
        <StatusBar barStyle="light-content" backgroundColor={C.ink} />
        <ActivityIndicator size="large" color={C.mango} />
        <Text style={styles.loadingText}>Loading your checklist</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      {/* ---------- Ink header with progress meter ---------- */}
      <View style={[styles.hero, { paddingTop: insets.top + 8 }]}>
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.iconButton}
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.screenTitle}>Compliance checklist</Text>
          <TouchableOpacity
            onPress={onRefresh}
            style={styles.iconButton}
            accessibilityLabel="Refresh checklist"
          >
            <Ionicons name="refresh-outline" size={22} color={C.mango} />
          </TouchableOpacity>
        </View>

        <View style={styles.progressRow}>
          <Text style={styles.progressBig}>{counts.completed}</Text>
          <Text style={styles.progressOf}>
            of {counts.all} requirement{counts.all === 1 ? "" : "s"} complete
          </Text>
        </View>

        {/* Proportional meter: done / pending / overdue */}
        <View style={styles.meter}>
          {counts.all === 0 ? (
            <View style={[styles.meterSeg, { flex: 1, backgroundColor: C.inkSoft }]} />
          ) : (
            <>
              {counts.completed > 0 && (
                <View style={[styles.meterSeg, { flex: counts.completed, backgroundColor: "#4FC59A" }]} />
              )}
              {counts.pending > 0 && (
                <View style={[styles.meterSeg, { flex: counts.pending, backgroundColor: C.mango }]} />
              )}
              {counts.overdue > 0 && (
                <View style={[styles.meterSeg, { flex: counts.overdue, backgroundColor: "#FF8A80" }]} />
              )}
            </>
          )}
        </View>

        <Text style={styles.heroNote}>
          {openPenalties > 0
            ? `${peso(openPenalties)} in penalties tied to open items`
            : counts.all > 0
              ? "No penalties tied to open items"
              : "Nothing assigned to you yet"}
        </Text>
      </View>

      {/* ---------- Filter tabs ---------- */}
      <View style={styles.tabs}>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => setFilter(f.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {f.label}
              </Text>
              <Text
                style={[
                  styles.tabCount,
                  active && styles.tabTextActive,
                  f.key === "overdue" && counts.overdue > 0 && { color: C.stamp },
                ]}
              >
                {counts[f.key]}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ---------- List ---------- */}
      <ScrollView
        style={styles.content}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[C.ink]}
          />
        }
      >
        {filtered.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons
              name={failed ? "cloud-offline-outline" : "leaf-outline"}
              size={22}
              color={failed ? C.stamp : C.green}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.emptyTitle}>
                {failed
                  ? "Couldn't load your checklist"
                  : filter === "all"
                    ? "No requirements assigned"
                    : `No ${filter} items`}
              </Text>
              <Text style={styles.emptyNote}>
                {failed
                  ? "Check your connection, then pull down or tap refresh."
                  : filter === "all"
                    ? "Requirements from your barangay will show up here."
                    : "Try another tab to see the rest."}
              </Text>
            </View>
          </View>
        ) : (
          filtered.map((item) => {
            const color = STATUS_COLOR[item.status] || C.muted;
            const note = dueNote(item);
            const showPenalty = item.penalty > 0 && item.status !== "completed";

            return (
              <View key={item.id} style={[styles.record, { borderLeftColor: color }]}>
                <View style={styles.recordHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recordName}>{item.name}</Text>
                    {!!item.requirement && (
                      <Text style={styles.recordReq}>{item.requirement}</Text>
                    )}
                  </View>
                  <View style={[styles.statusTag, { borderColor: color }]}>
                    <Text style={[styles.statusTagText, { color }]}>
                      {STATUS_LABEL[item.status] || "Pending"}
                    </Text>
                  </View>
                </View>

                {!!item.description && (
                  <Text style={styles.recordDesc}>{item.description}</Text>
                )}

                <View style={styles.metaBlock}>
                  {!!item.zone && (
                    <View style={styles.metaRow}>
                      <Ionicons name="location-outline" size={16} color={C.muted} />
                      <Text style={styles.metaText}>{item.zone}</Text>
                    </View>
                  )}
                  <View style={styles.metaRow}>
                    <Ionicons name="calendar-outline" size={16} color={C.muted} />
                    <Text style={styles.metaText}>
                      Due {formatDate(item.due_date)}
                    </Text>
                    {note && (
                      <Text
                        style={[
                          styles.dueNote,
                          { color: note.late ? C.stamp : C.muted },
                        ]}
                      >
                        {note.text}
                      </Text>
                    )}
                  </View>
                </View>

                {showPenalty && (
                  <View style={styles.fineRow}>
                    <Ionicons name="alert-circle-outline" size={16} color={C.stamp} />
                    <Text style={styles.fineText}>
                      {peso(item.penalty)} penalty if missed
                    </Text>
                  </View>
                )}

                {item.status === "completed" && item.completed_at && (
                  <View style={styles.doneRow}>
                    <Ionicons name="checkmark-circle" size={16} color={C.green} />
                    <Text style={styles.doneText}>
                      Completed {formatDate(item.completed_at)}
                    </Text>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 14, fontSize: 15, color: "#B9C8D2" },

  /* hero */
  hero: {
    backgroundColor: C.ink,
    paddingHorizontal: 16,
    paddingBottom: 22,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  iconButton: { padding: 6 },
  screenTitle: {
    flex: 1,
    marginLeft: 6,
    fontSize: 17,
    fontWeight: "600",
    color: "#fff",
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 10,
    paddingHorizontal: 4,
  },
  progressBig: {
    fontFamily: SERIF,
    fontSize: 52,
    lineHeight: 58,
    fontWeight: "700",
    color: "#fff",
  },
  progressOf: { flex: 1, fontSize: 15, color: "#B9C8D2" },
  meter: {
    flexDirection: "row",
    height: 10,
    gap: 3,
    marginTop: 10,
    marginHorizontal: 4,
  },
  meterSeg: { height: 10, borderRadius: 5 },
  heroNote: {
    marginTop: 12,
    marginHorizontal: 4,
    fontSize: 13,
    color: "#B9C8D2",
  },

  /* tabs */
  tabs: {
    flexDirection: "row",
    paddingHorizontal: 8,
    marginTop: 6,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 8,
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
    marginBottom: -1,
  },
  tabActive: { borderBottomColor: C.ink },
  tabText: { fontSize: 13, color: C.muted },
  tabCount: {
    fontFamily: SERIF,
    fontSize: 18,
    fontWeight: "700",
    color: C.muted,
    marginTop: 1,
  },
  tabTextActive: { color: C.ink, fontWeight: "700" },

  /* list */
  content: { flex: 1 },
  record: {
    backgroundColor: C.pass,
    borderRadius: 14,
    borderLeftWidth: 5,
    padding: 16,
    marginBottom: 12,
  },
  recordHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  recordName: {
    fontFamily: SERIF,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "700",
    color: C.text,
  },
  recordReq: { fontSize: 13, color: C.muted, marginTop: 2 },
  statusTag: {
    borderWidth: 1.5,
    borderRadius: 6,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  statusTagText: { fontSize: 12, fontWeight: "800" },
  recordDesc: {
    fontSize: 14,
    lineHeight: 20,
    color: C.text,
    marginTop: 10,
  },
  metaBlock: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: C.line,
    gap: 6,
  },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { fontSize: 13, color: C.muted },
  dueNote: { fontSize: 13, fontWeight: "700", marginLeft: 4 },
  fineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
  },
  fineText: { fontSize: 13, fontWeight: "600", color: C.stamp },
  doneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
  },
  doneText: { fontSize: 13, fontWeight: "600", color: C.green },

  /* empty */
  emptyBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.line,
  },
  emptyTitle: { fontSize: 15, fontWeight: "600", color: C.text },
  emptyNote: { fontSize: 13, color: C.muted, marginTop: 2 },
});

export default ComplianceChecklist;