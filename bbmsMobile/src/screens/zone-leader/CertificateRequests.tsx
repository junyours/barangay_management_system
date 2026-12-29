// src/screens/zone-leader/CertificateRequests.tsx

import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  Pressable,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  StatusBar,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import zoneApi from "../../api/zone";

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
/* Types                                                               */
/* ------------------------------------------------------------------ */
interface Request {
  id: number;
  resident_id: number;
  resident_name: string;
  certificate_type: string;
  certification_type_id: number;
  purpose: string;
  status: "pending" | "in review" | "approved" | "rejected";
  requested_at: string;
  household_number: string | null;
  zone: string | null;
  fee: number;

  // ✅ ZL clearance fields
  zl_clearance_status: "cleared" | "flagged" | null;
  zl_clearance_notes: string | null;
  zl_clearance_date: string | null;
}

type FilterType = "pending" | "in review" | "flagged" | "approved" | "rejected" | "all";

const FILTERS: { key: FilterType; label: string }[] = [
  { key: "pending", label: "Needs review" },
  { key: "in review", label: "Cleared" },
  { key: "flagged", label: "Flagged" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
];

const STATUS_STYLE: Record<
  string,
  { label: string; tab: string; bg: string; fg: string }
> = {
  pending: { label: "Needs review", tab: MARIGOLD, bg: "#FBEFD0", fg: "#7A5200" },
  "in review": { label: "Cleared", tab: SEAFOAM, bg: "#DDF3EA", fg: "#1E6B50" },
  approved: { label: "Approved", tab: SEAFOAM, bg: "#DDF3EA", fg: "#1E6B50" },
  rejected: { label: "Rejected", tab: STAMP, bg: "#FBE9E5", fg: "#A8341F" },
};

const unwrapList = (res: any): Request[] => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

const formatDate = (value?: string): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const formatFee = (fee: number | string | undefined): string | null => {
  const n = Number(fee);
  if (!n || isNaN(n) || n <= 0) return null;
  return `₱${n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */
const CertificateRequests: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  const [requests, setRequests] = useState<Request[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterType>("pending");

  const [approvingId, setApprovingId] = useState<number | null>(null);

  const [selectedRequest, setSelectedRequest] = useState<Request | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [flagReason, setFlagReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [reasonFocused, setReasonFocused] = useState(false);
  const [flagging, setFlagging] = useState(false);

  const [notice, setNotice] = useState<{
    text: string;
    tone: "approved" | "rejected";
  } | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = (text: string, tone: "approved" | "rejected") => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice({ text, tone });
    noticeTimer.current = setTimeout(() => setNotice(null), 2600);
  };

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const fetchRequests = useCallback(async () => {
    try {
      const response = await zoneApi.getCertificateRequests();
      setRequests(unwrapList(response));
      setLoadFailed(false);
    } catch (error: any) {
      console.error("Error fetching requests:", error);
      setRequests([]);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchRequests();
    }, [fetchRequests]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchRequests();
    setRefreshing(false);
  };

  /* ---------------------------------------------------------------- */
  /* Actions                                                           */
  /* ---------------------------------------------------------------- */

  const handleApprove = (request: Request) => {
    Alert.alert(
      "Clear request",
      `Clear "${request.certificate_type}" for ${request.resident_name}? ` +
      `It will be forwarded to the Barangay Secretary for final approval.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          onPress: async () => {
            setApprovingId(request.id);
            try {
              await zoneApi.approveCertificateRequest(request.id);
              showNotice("Request cleared, forwarded to Secretary", "approved");
              await fetchRequests();
            } catch (error: any) {
              Alert.alert(
                "Error",
                error.response?.data?.message || "Failed to clear request",
              );
            } finally {
              setApprovingId(null);
            }
          },
        },
      ],
    );
  };

  const openFlagModal = (request: Request) => {
    setSelectedRequest(request);
    setFlagReason("");
    setReasonError("");
    setModalVisible(true);
  };

  const closeModal = () => {
    if (!flagging) setModalVisible(false);
  };

  const handleFlag = async () => {
    if (!selectedRequest) return;

    if (!flagReason.trim()) {
      setReasonError("Enter a reason for flagging this request");
      return;
    }

    setFlagging(true);
    try {
      await zoneApi.flagCertificateRequest(
        selectedRequest.id,
        flagReason.trim(),
      );
      setModalVisible(false);
      setFlagReason("");
      showNotice("Request flagged", "rejected");
      await fetchRequests();
    } catch (error: any) {
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to flag request",
      );
    } finally {
      setFlagging(false);
    }
  };

  /* ---------------------------------------------------------------- */
  /* Derived data                                                      */
  /* ---------------------------------------------------------------- */

  const counts = useMemo(() => {
    return {
      all: requests.length,
      pending: requests.filter((r) => r.status === "pending" && !r.zl_clearance_status).length,
      "in review": requests.filter((r) => r.status === "in review").length,
      flagged: requests.filter((r) => r.zl_clearance_status === "flagged").length,
      approved: requests.filter((r) => r.status === "approved").length,
      rejected: requests.filter((r) => r.status === "rejected").length,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    if (filter === "all") return requests;
    if (filter === "pending") {
      // "Needs review" means: still Pending and no ZL action taken yet
      return requests.filter((r) => r.status === "pending" && !r.zl_clearance_status);
    }
    if (filter === "flagged") {
      return requests.filter((r) => r.zl_clearance_status === "flagged");
    }
    return requests.filter((r) => r.status === filter);
  }, [requests, filter]);

  const subtitle = loading
    ? "Loading…"
    : counts.pending > 0
      ? `${counts.pending} waiting for review`
      : "All caught up";

  /* ---------------------------------------------------------------- */
  /* Render pieces                                                     */
  /* ---------------------------------------------------------------- */

  const renderItem = ({ item, index }: { item: Request; index: number }) => {
    const statusKey = item.zl_clearance_status === "flagged" ? "pending" : item.status;
    const status = STATUS_STYLE[statusKey] || STATUS_STYLE.pending;
    const date = formatDate(item.requested_at);
    const fee = formatFee(item.fee);
    const isApproving = approvingId === item.id;

    const showActions = item.status === "pending" && !item.zl_clearance_status;

    return (
      <View
        style={[
          styles.row,
          index === 0 && styles.rowFirst,
          index === filteredRequests.length - 1 && styles.rowLast,
        ]}
      >
        <View style={[styles.rowTab, { backgroundColor: status.tab }]} />

        <View style={styles.rowTop}>
          <View style={styles.rowTitleBlock}>
            <Text style={styles.name} numberOfLines={1}>
              {item.resident_name}
            </Text>
            <Text style={styles.certType} numberOfLines={1}>
              {item.certificate_type}
            </Text>
          </View>
          <View style={[styles.statusTag, { backgroundColor: status.bg }]}>
            <Text style={[styles.statusTagText, { color: status.fg }]}>
              {status.label}
            </Text>
          </View>
        </View>

        {!!item.purpose && <Text style={styles.purpose}>{item.purpose}</Text>}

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
          {!!date && (
            <View style={styles.metaItem}>
              <Ionicons name="calendar-outline" size={13} color={MUTED} />
              <Text style={styles.metaText}>{date}</Text>
            </View>
          )}
          {!!fee && (
            <View style={styles.metaItem}>
              <Ionicons name="cash-outline" size={13} color={PINE} />
              <Text style={[styles.metaText, styles.feeText]}>{fee}</Text>
            </View>
          )}
        </View>

        {item.zl_clearance_status === "cleared" && (
          <View style={styles.clearedNote}>
            <Ionicons name="checkmark-circle" size={14} color={SEAFOAM} />
            <Text style={styles.clearedNoteText}>
              You cleared this — awaiting Secretary
            </Text>
          </View>
        )}

        {item.zl_clearance_status === "flagged" && (
          <View style={styles.flaggedNote}>
            <Ionicons name="warning-outline" size={14} color="#7A5200" />
            <Text style={styles.flaggedNoteText}>
              You flagged this: {item.zl_clearance_notes || "No notes"}
            </Text>
          </View>
        )}

        {showActions && (
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.rejectButton, isApproving && styles.dimmed]}
              onPress={() => openFlagModal(item)}
              disabled={isApproving}
            >
              <Ionicons name="flag-outline" size={18} color={STAMP} />
              <Text style={styles.rejectButtonText}>Flag</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.approveButton, isApproving && styles.dimmed]}
              onPress={() => handleApprove(item)}
              disabled={isApproving}
              activeOpacity={0.85}
            >
              {isApproving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.approveButtonText}>Clear</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const renderEmpty = () => {
    let icon: any = "document-text-outline";
    let title = "No certificate requests yet";
    let subtitleText = "Requests from residents will appear here.";

    if (loadFailed) {
      icon = "cloud-offline-outline";
      title = "Couldn't load requests";
      subtitleText = "Check your connection and try again.";
    } else if (filter === "pending") {
      icon = "checkmark-done-outline";
      title = "All caught up";
      subtitleText = "No requests are waiting for your review.";
    } else if (filter === "flagged") {
      icon = "flag-outline";
      title = "Nothing flagged";
      subtitleText = "Requests you flag will appear here.";
    } else if (filter !== "all") {
      title = `No ${filter} requests`;
      subtitleText = `Requests you ${filter === "approved" ? "approve" : "reject"} will appear here.`;
    }

    return (
      <View style={styles.empty}>
        <Ionicons name={icon} size={44} color={MUTED} />
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptySubtitle}>{subtitleText}</Text>
        {loadFailed && (
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              setLoading(true);
              fetchRequests();
            }}
          >
            <Text style={styles.retryButtonText}>Try again</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={PINE} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerTop}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.headerButton}
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.headerTitles}>
            <Text style={styles.headerTitle}>Certificate requests</Text>
            <Text style={styles.headerSubtitle}>{subtitle}</Text>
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

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.segments}
        >
          {FILTERS.map((f) => {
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
                  {counts[f.key] ?? 0}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Requests */}
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={PINE} />
          <Text style={styles.loadingText}>Loading requests</Text>
        </View>
      ) : (
        <FlatList
          data={filteredRequests}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          ListEmptyComponent={renderEmpty}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 18,
            paddingBottom: insets.bottom + 40,
            flexGrow: filteredRequests.length === 0 ? 1 : undefined,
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

      {/* Confirmation after clear / flag */}
      {notice && (
        <View
          pointerEvents="none"
          style={[styles.noticeWrap, { bottom: insets.bottom + 24 }]}
        >
          <View style={styles.notice}>
            <Ionicons
              name={
                notice.tone === "approved" ? "checkmark-circle" : "flag"
              }
              size={18}
              color={notice.tone === "approved" ? SEAFOAM : "#FFB4A6"}
            />
            <Text style={styles.noticeText}>{notice.text}</Text>
          </View>
        </View>
      )}

      {/* Flag sheet */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable style={styles.backdrop} onPress={closeModal} />

          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitles}>
                <Text style={styles.sheetTitle}>Flag request</Text>
                {!!selectedRequest && (
                  <Text style={styles.sheetSubtitle} numberOfLines={2}>
                    {selectedRequest.resident_name}, {selectedRequest.certificate_type}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                onPress={closeModal}
                style={styles.closeButton}
                disabled={flagging}
              >
                <Ionicons name="close" size={20} color={INK} />
              </TouchableOpacity>
            </View>

            <View style={styles.formLabelRow}>
              <Text style={styles.formLabel}>Reason</Text>
              <Text style={styles.formRequired}>Required</Text>
            </View>
            <View
              style={[
                styles.inputWrap,
                reasonFocused && styles.inputWrapFocused,
                !!reasonError && styles.inputWrapError,
              ]}
            >
              <TextInput
                style={styles.input}
                placeholder="Explain why this request needs attention"
                placeholderTextColor="#9AA9A1"
                value={flagReason}
                onChangeText={(t) => {
                  setFlagReason(t);
                  if (reasonError) setReasonError("");
                }}
                onFocus={() => setReasonFocused(true)}
                onBlur={() => setReasonFocused(false)}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />
            </View>
            {!!reasonError && <Text style={styles.formError}>{reasonError}</Text>}

            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={closeModal}
                disabled={flagging}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmButton, flagging && styles.dimmed]}
                onPress={handleFlag}
                disabled={flagging}
                activeOpacity={0.85}
              >
                {flagging ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.confirmButtonText}>Flag request</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: MIST },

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

  segments: { flexDirection: "row", gap: 8, marginTop: 16, paddingRight: 8 },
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

  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { marginTop: 12, fontSize: 14, color: MUTED },

  row: {
    backgroundColor: SURFACE,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: LINE,
    paddingTop: 14,
    paddingLeft: 20,
    paddingRight: 16,
    paddingBottom: 14,
    overflow: "hidden",
  },
  rowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  rowLast: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  rowTab: { position: "absolute", left: 0, top: 0, bottom: 0, width: 5 },

  rowTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  rowTitleBlock: { flex: 1 },
  name: { fontSize: 15, fontWeight: "600", color: INK },
  certType: {
    fontFamily: SERIF,
    fontSize: 16,
    fontWeight: "700",
    color: PINE,
    marginTop: 3,
  },
  statusTag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 7 },
  statusTagText: { fontSize: 11, fontWeight: "600" },

  purpose: { fontSize: 14, color: INK, marginTop: 10, lineHeight: 20 },

  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: 5,
    marginTop: 10,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, color: INK },
  metaTextMissing: { color: MUTED, fontStyle: "italic" },
  feeText: { color: PINE, fontWeight: "600" },

  clearedNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
  },
  clearedNoteText: { fontSize: 12, color: "#1E6B50", fontWeight: "600" },

  flaggedNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    marginTop: 10,
    backgroundColor: "#FBEFD0",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  flaggedNoteText: {
    flex: 1,
    fontSize: 12,
    color: "#7A5200",
    fontWeight: "600",
    lineHeight: 17,
  },

  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: LINE,
  },
  rejectButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: STAMP,
  },
  rejectButtonText: { fontSize: 14, fontWeight: "600", color: STAMP },
  approveButton: {
    flex: 1.3,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    height: 44,
    borderRadius: 12,
    backgroundColor: PINE,
  },
  approveButtonText: { fontSize: 14, fontWeight: "600", color: "#FFFFFF" },
  dimmed: { opacity: 0.55 },

  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 56,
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
  retryButton: {
    marginTop: 18,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: PINE,
  },
  retryButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },

  noticeWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: PINE,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 14,
  },
  noticeText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },

  /* Flag sheet */
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15,61,46,0.45)",
    justifyContent: "flex-end",
  },
  backdrop: { flex: 1 },
  sheet: {
    backgroundColor: SURFACE,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 12,
    paddingTop: 22,
    paddingHorizontal: 20,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  sheetTitles: { flex: 1, marginRight: 12 },
  sheetTitle: {
    fontFamily: SERIF,
    fontSize: 22,
    fontWeight: "700",
    color: INK,
  },
  sheetSubtitle: { fontSize: 13, color: MUTED, marginTop: 3 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: MIST,
    alignItems: "center",
    justifyContent: "center",
  },

  formLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 6,
  },
  formLabel: { fontSize: 13, fontWeight: "600", color: INK },
  formRequired: { fontSize: 11, color: MUTED },
  inputWrap: {
    backgroundColor: MIST,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "transparent",
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  inputWrapFocused: { borderColor: PINE, backgroundColor: SURFACE },
  inputWrapError: { borderColor: STAMP, backgroundColor: SURFACE },
  input: { fontSize: 15, color: INK, paddingVertical: 10, minHeight: 100 },
  formError: { fontSize: 12, color: STAMP, marginTop: 5 },

  sheetActions: { flexDirection: "row", gap: 12, marginTop: 20 },
  cancelButton: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: LINE,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButtonText: { fontSize: 15, fontWeight: "600", color: INK },
  confirmButton: {
    flex: 1.4,
    height: 50,
    borderRadius: 14,
    backgroundColor: STAMP,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmButtonText: { fontSize: 15, fontWeight: "600", color: "#FFFFFF" },
});

export default CertificateRequests;