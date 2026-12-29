// src/screens/bhw/OfflineSync.tsx

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  RefreshControl,
  ActivityIndicator,
  StatusBar,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useOffline } from "../../context/OfflineContext";
import { Paths } from "expo-file-system";

// ============================================
// DESIGN TOKENS (same as BHWDashboard)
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
  dangerInk: "#B3261E",
};

const MONO = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
}) as string;

interface OfflineItem {
  id: number;
  endpoint: string;
  data: any;
  timestamp: string;
  retryCount: number;
}

// ============================================
// HELPERS
// ============================================

const formatBytes = (bytes: number) => {
  if (!bytes || bytes <= 0) return "0 B";
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    sizes.length - 1,
  );
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${sizes[i]}`;
};

const formatSaved = (iso: string): string => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const min = Math.floor((Date.now() - d.getTime()) / 60000);
  if (min < 1) return "Saved just now";
  if (min < 60) return `Saved ${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `Saved ${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day === 1) return "Saved yesterday";
  if (day < 7) return `Saved ${day}d ago`;
  return `Saved ${d.toLocaleDateString("en-PH", { month: "short", day: "numeric" })}`;
};

const previewData = (data: any): string => {
  try {
    const text = JSON.stringify(data, null, 2) ?? "";
    return text.length > 800 ? `${text.slice(0, 800)}\n…` : text;
  } catch {
    return "Couldn't display this data.";
  }
};

// ============================================
// TALLY BAR
// ============================================

const TALLY_TOTAL = 16;

/** Segments fill with items synced this session. While syncing, a marigold segment sweeps across. */
const SyncTally: React.FC<{
  filled: number;
  sweep: number | null;
  label: string;
}> = ({ filled, sweep, label }) => (
  <View style={styles.tally} accessible accessibilityLabel={label}>
    {Array.from({ length: TALLY_TOTAL }).map((_, i) => {
      const on = i < filled;
      const edge = sweep === null && on && i === filled - 1 && filled < TALLY_TOTAL;
      const sweeping = sweep !== null && i === sweep;
      return (
        <View
          key={i}
          style={[
            styles.tallySegment,
            on && styles.tallySegmentOn,
            (edge || sweeping) && styles.tallySegmentEdge,
          ]}
        />
      );
    })}
  </View>
);

// ============================================
// SCREEN
// ============================================

const OfflineSync: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { isConnected, pendingSync, syncData, getQueue, clearQueue } =
    useOffline();

  const [queue, setQueue] = useState<OfflineItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [storageInfo, setStorageInfo] = useState({ used: 0, free: 0, total: 0 });
  const [syncedCount, setSyncedCount] = useState(0); // items uploaded this session
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [sweep, setSweep] = useState(0);

  const canGoBack = !!navigation?.canGoBack?.();

  // --------------------------------------------
  // LOAD
  // --------------------------------------------
  /** Returns how many items are in the queue after loading. */
  const loadQueue = useCallback(async (): Promise<number> => {
    try {
      const queueData = await getQueue();
      const list: OfflineItem[] = Array.isArray(queueData) ? queueData : [];
      setQueue(list);
      return list.length;
    } catch (error) {
      console.error("Error loading queue:", error);
      setQueue([]);
      return 0;
    } finally {
      setLoading(false);
    }
  }, [getQueue]);

  const getStorageInfo = useCallback(() => {
    try {
      const total = Paths.totalDiskSpace || 0;
      const free = Paths.availableDiskSpace || 0;
      setStorageInfo({ total, free, used: Math.max(total - free, 0) });
    } catch (error) {
      console.error("Error getting storage info:", error);
      setStorageInfo({ total: 0, free: 0, used: 0 });
    }
  }, []);

  // Reload whenever the screen is focused
  useFocusEffect(
    useCallback(() => {
      loadQueue();
      getStorageInfo();
    }, [loadQueue, getStorageInfo]),
  );

  // When a sync (manual or automatic) finishes, refresh the list
  const prevPending = useRef(pendingSync);
  useEffect(() => {
    if (prevPending.current && !pendingSync) {
      loadQueue();
    }
    prevPending.current = pendingSync;
  }, [pendingSync, loadQueue]);

  // Sweep animation while syncing
  useEffect(() => {
    if (!pendingSync) return;
    const timer = setInterval(
      () => setSweep((s) => (s + 1) % TALLY_TOTAL),
      110,
    );
    return () => clearInterval(timer);
  }, [pendingSync]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadQueue();
    getStorageInfo();
    setRefreshing(false);
  };

  // --------------------------------------------
  // ACTIONS
  // --------------------------------------------
  const handleSync = async () => {
    if (!isConnected) {
      Alert.alert("No connection", "Connect to the internet to sync.");
      return;
    }
    if (queue.length === 0) return;

    const before = queue.length;
    try {
      await syncData();
      const after = await loadQueue();
      setSyncedCount((prev) => prev + Math.max(before - after, 0));

      if (after === 0) {
        Alert.alert("Synced", "Everything has been uploaded.");
      } else {
        Alert.alert(
          "Partly synced",
          `${after} item${after > 1 ? "s" : ""} couldn't upload and will stay in the queue. Try again in a moment.`,
        );
      }
    } catch (error) {
      console.error("Sync error:", error);
      await loadQueue();
      Alert.alert("Sync failed", "Your items are still saved. Please try again.");
    }
  };

  const handleClearQueue = () => {
    if (queue.length === 0) return;

    Alert.alert(
      "Delete unsynced items?",
      `${queue.length} item${queue.length > 1 ? "s haven't" : " hasn't"} been uploaded yet. Clearing the queue deletes ${queue.length > 1 ? "them" : "it"} permanently.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await clearQueue();
              await loadQueue();
              setExpandedId(null);
            } catch (error) {
              console.error("Error clearing queue:", error);
              Alert.alert("Couldn't clear", "Failed to clear the queue.");
            }
          },
        },
      ],
    );
  };

  // --------------------------------------------
  // DERIVED
  // --------------------------------------------
  const itemCount = queue.length;
  const sessionTotal = syncedCount + itemCount;
  const filled =
    sessionTotal === 0
      ? TALLY_TOTAL
      : Math.round((syncedCount / sessionTotal) * TALLY_TOTAL);

  const usedPct =
    storageInfo.total > 0
      ? Math.min((storageInfo.used / storageInfo.total) * 100, 100)
      : 0;

  const syncDisabled = pendingSync || itemCount === 0 || !isConnected;
  const syncLabel = pendingSync
    ? "Syncing…"
    : !isConnected && itemCount > 0
      ? "Waiting for connection"
      : "Sync now";

  const statusLine = pendingSync
    ? "Uploading your saved changes…"
    : itemCount === 0
      ? "Everything is uploaded."
      : isConnected
        ? "These sync automatically when online. You can also sync now."
        : "No connection. Changes are saved on this device.";

  // --------------------------------------------
  // LOADING
  // --------------------------------------------
  if (loading) {
    return (
      <View style={[styles.centerScreen, { paddingTop: insets.top }]}>
        <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
        <ActivityIndicator size="large" color={C.ink} />
        <Text style={styles.centerText}>Checking the queue</Text>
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
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.mint}
            colors={[C.ink]}
            progressBackgroundColor={C.surface}
          />
        }
      >
        {/* ---------- Header ---------- */}
        <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
          <View style={styles.headerTop}>
            {canGoBack ? (
              <TouchableOpacity
                onPress={() => navigation.goBack()}
                style={styles.roundButton}
                accessibilityLabel="Go back"
              >
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            ) : null}

            <View style={[styles.headerTitles, !canGoBack && { marginLeft: 0 }]}>
              <Text style={styles.headerTitle}>Offline sync</Text>
              <Text style={styles.headerSubtitle}>
                Keep field work safe without signal
              </Text>
            </View>

            <View
              style={[styles.statusPill, !isConnected && styles.statusPillOffline]}
            >
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: isConnected ? C.marigold : C.danger },
                ]}
              />
              <Text style={styles.statusText}>
                {isConnected ? "Online" : "Offline"}
              </Text>
            </View>
          </View>
        </View>

        {/* ---------- Sync panel (overlaps header) ---------- */}
        <View style={styles.panel}>
          <Text style={styles.panelLabel}>Waiting to sync</Text>
          <View style={styles.countRow}>
            <Text style={styles.countNumber}>{itemCount}</Text>
            <Text style={styles.countUnit}>
              {itemCount === 1 ? "item" : "items"}
            </Text>
          </View>

          <SyncTally
            filled={filled}
            sweep={pendingSync ? sweep : null}
            label={`${syncedCount} synced, ${itemCount} waiting`}
          />
          <View style={styles.tallyLabels}>
            <Text style={styles.tallyLabel}>{syncedCount} synced this session</Text>
            <Text style={styles.tallyLabel}>{itemCount} waiting</Text>
          </View>

          <Text style={styles.statusLine}>{statusLine}</Text>

          <TouchableOpacity
            activeOpacity={0.88}
            onPress={handleSync}
            disabled={syncDisabled}
            style={[styles.syncButton, syncDisabled && styles.syncButtonDisabled]}
          >
            {pendingSync ? (
              <ActivityIndicator size="small" color={C.marigoldInk} />
            ) : (
              <Ionicons
                name={isConnected ? "sync-outline" : "cloud-offline-outline"}
                size={20}
                color={C.marigoldInk}
              />
            )}
            <Text style={styles.syncButtonText}>{syncLabel}</Text>
          </TouchableOpacity>
        </View>

        {/* ---------- Queue ---------- */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Waiting to upload</Text>
            {itemCount > 0 && (
              <TouchableOpacity onPress={handleClearQueue} disabled={pendingSync}>
                <Text style={[styles.clearText, pendingSync && { opacity: 0.4 }]}>
                  Clear all
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {itemCount === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <Ionicons name="checkmark-done" size={26} color={C.inkSoft} />
              </View>
              <Text style={styles.emptyTitle}>All caught up</Text>
              <Text style={styles.emptySub}>
                Anything you save while offline will appear here until it's
                uploaded.
              </Text>
            </View>
          ) : (
            queue.map((item) => {
              const open = expandedId === item.id;
              const retried = item.retryCount > 0;
              return (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.85}
                  style={styles.queueItem}
                  onPress={() => setExpandedId(open ? null : item.id)}
                >
                  <View style={styles.queueRow}>
                    <View style={styles.queueTile}>
                      <Ionicons
                        name="cloud-upload-outline"
                        size={20}
                        color={C.inkSoft}
                      />
                    </View>

                    <View style={styles.queueInfo}>
                      <Text style={styles.queueEndpoint} numberOfLines={1}>
                        {item.endpoint}
                      </Text>
                      <Text style={styles.queueTime}>
                        {formatSaved(item.timestamp)}
                      </Text>
                    </View>

                    <View style={[styles.retryPill, retried && styles.retryPillWarn]}>
                      <Text
                        style={[styles.retryText, retried && styles.retryTextWarn]}
                      >
                        {retried
                          ? `Retried ${item.retryCount}×`
                          : "Waiting"}
                      </Text>
                    </View>

                    <Ionicons
                      name={open ? "chevron-up" : "chevron-down"}
                      size={16}
                      color={C.muted}
                      style={{ marginLeft: 8 }}
                    />
                  </View>

                  {open && (
                    <View style={styles.dataBox}>
                      <Text style={styles.dataText}>{previewData(item.data)}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })
          )}
        </View>

        {/* ---------- Device storage ---------- */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Device storage</Text>

          <View style={styles.card}>
            <View style={styles.storageRow}>
              <View style={styles.storageItem}>
                <Text style={styles.storageLabel}>Used</Text>
                <Text style={styles.storageValue}>
                  {formatBytes(storageInfo.used)}
                </Text>
              </View>
              <View style={styles.storageDivider} />
              <View style={styles.storageItem}>
                <Text style={styles.storageLabel}>Free</Text>
                <Text style={styles.storageValue}>
                  {formatBytes(storageInfo.free)}
                </Text>
              </View>
              <View style={styles.storageDivider} />
              <View style={styles.storageItem}>
                <Text style={styles.storageLabel}>Total</Text>
                <Text style={styles.storageValue}>
                  {formatBytes(storageInfo.total)}
                </Text>
              </View>
            </View>

            {storageInfo.total > 0 && (
              <>
                <View style={styles.storageBar}>
                  <View
                    style={[
                      styles.storageBarFill,
                      {
                        width: `${usedPct}%`,
                        backgroundColor: usedPct > 90 ? C.marigold : C.ink,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.storageNote}>
                  {usedPct > 90
                    ? "Your phone is almost full. Free up space so offline work can save."
                    : `${Math.round(usedPct)}% of your phone's storage is in use.`}
                </Text>
              </>
            )}
          </View>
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

  centerScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.paper,
  },
  centerText: { marginTop: 12, fontSize: 15, color: C.muted },

  // Header
  header: {
    backgroundColor: C.ink,
    paddingHorizontal: 16,
    paddingBottom: 72,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerTop: { flexDirection: "row", alignItems: "center" },
  roundButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitles: { flex: 1, marginHorizontal: 12 },
  headerTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.6,
  },
  headerSubtitle: { fontSize: 13, color: C.mint, marginTop: 2 },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  statusPillOffline: { backgroundColor: "rgba(255,138,128,0.2)" },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 12, color: C.mint, fontWeight: "500" },

  // Sync panel
  panel: {
    marginHorizontal: 16,
    marginTop: -48,
    backgroundColor: C.surface,
    borderRadius: 22,
    padding: 20,
    elevation: 4,
    shadowColor: C.ink,
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  panelLabel: { fontSize: 14, color: C.muted, fontWeight: "500" },
  countRow: {
    flexDirection: "row",
    alignItems: "baseline",
    marginTop: 4,
    marginBottom: 16,
  },
  countNumber: {
    fontSize: 46,
    fontWeight: "800",
    color: C.ink,
    letterSpacing: -1.5,
  },
  countUnit: { fontSize: 18, color: C.muted, marginLeft: 8, fontWeight: "500" },

  tally: { flexDirection: "row", gap: 3, height: 10 },
  tallySegment: { flex: 1, borderRadius: 3, backgroundColor: C.mint },
  tallySegmentOn: { backgroundColor: C.ink },
  tallySegmentEdge: { backgroundColor: C.marigold },
  tallyLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  tallyLabel: { fontSize: 12, color: C.muted },

  statusLine: {
    fontSize: 13,
    lineHeight: 19,
    color: C.muted,
    marginTop: 16,
    marginBottom: 16,
  },
  syncButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 54,
    borderRadius: 16,
    backgroundColor: C.marigold,
  },
  syncButtonDisabled: { opacity: 0.4 },
  syncButtonText: { fontSize: 16, fontWeight: "700", color: C.marigoldInk },

  // Sections
  section: { paddingHorizontal: 16, marginTop: 26 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.3,
    marginBottom: 12,
  },
  clearText: {
    fontSize: 14,
    fontWeight: "700",
    color: C.dangerInk,
    marginBottom: 12,
  },

  // Queue
  queueItem: {
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
    padding: 14,
    marginBottom: 10,
  },
  queueRow: { flexDirection: "row", alignItems: "center" },
  queueTile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  queueInfo: { flex: 1 },
  queueEndpoint: { fontSize: 14, fontWeight: "700", color: C.text },
  queueTime: { fontSize: 12, color: C.muted, marginTop: 2 },
  retryPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: C.paper,
    marginLeft: 8,
  },
  retryPillWarn: { backgroundColor: C.marigold },
  retryText: { fontSize: 11, fontWeight: "700", color: C.muted },
  retryTextWarn: { color: C.marigoldInk },
  dataBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: C.paper,
  },
  dataText: { fontFamily: MONO, fontSize: 12, lineHeight: 17, color: C.text },

  emptyCard: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 24,
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: C.text,
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    lineHeight: 19,
    color: C.muted,
    marginTop: 4,
    textAlign: "center",
  },

  // Storage
  card: {
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
    padding: 18,
  },
  storageRow: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  storageItem: { flex: 1, alignItems: "center" },
  storageDivider: { width: 1, height: 32, backgroundColor: C.line },
  storageLabel: { fontSize: 12, color: C.muted },
  storageValue: {
    fontSize: 16,
    fontWeight: "700",
    color: C.text,
    marginTop: 3,
  },
  storageBar: {
    height: 8,
    backgroundColor: C.mint,
    borderRadius: 4,
    overflow: "hidden",
  },
  storageBarFill: { height: "100%", borderRadius: 4 },
  storageNote: { fontSize: 12, color: C.muted, marginTop: 10 },
});

export default OfflineSync;