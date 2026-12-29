// src/screens/zone-leader/RegistrationApproval.tsx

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
import zoneApi, { Registration } from "../../api/zone";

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

const SERIF = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "serif",
}) as string;

/* ------------------------------------------------------------------ */
/* Types and helpers                                                   */
/* ------------------------------------------------------------------ */
type FilterType = "all" | "pending" | "approved" | "rejected";

const FILTERS: { key: FilterType; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
];

const STATUS_STYLE: Record<
  string,
  { label: string; tab: string; bg: string; fg: string }
> = {
  pending: { label: "Pending", tab: MARIGOLD, bg: "#FBEFD0", fg: "#7A5200" },
  approved: { label: "Approved", tab: SEAFOAM, bg: "#DDF3EA", fg: "#1E6B50" },
  rejected: { label: "Rejected", tab: STAMP, bg: "#FBE9E5", fg: "#A8341F" },
};

const unwrapList = (res: any): Registration[] => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

const formatDate = (value?: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */
const RegistrationApproval: React.FC<{ navigation: any }> = ({
  navigation,
}) => {
  const insets = useSafeAreaInsets();

  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterType>("pending");

  const [approvingId, setApprovingId] = useState<number | null>(null);

  const [selectedRegistration, setSelectedRegistration] =
    useState<Registration | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [reasonFocused, setReasonFocused] = useState(false);
  const [rejecting, setRejecting] = useState(false);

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

  const fetchRegistrations = useCallback(async () => {
    try {
      const response = await zoneApi.getPendingRegistrations();
      setRegistrations(unwrapList(response));
      setLoadFailed(false);
    } catch (error: any) {
      console.error(
        "[RegistrationApproval] fetch error:",
        error?.response?.data || error?.message,
      );
      setRegistrations([]);
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  // Runs on mount and every time the screen regains focus.
  useFocusEffect(
    useCallback(() => {
      fetchRegistrations();
    }, [fetchRegistrations]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchRegistrations();
    setRefreshing(false);
  };

  /* ---------------------------------------------------------------- */
  /* Actions                                                           */
  /* ---------------------------------------------------------------- */
  const handleApprove = (registration: Registration) => {
    Alert.alert(
      "Approve registration",
      `Approve registration for ${registration.resident_name}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Approve",
          onPress: async () => {
            setApprovingId(registration.id);
            try {
              await zoneApi.approveRegistration(registration.id);
              showNotice("Registration approved", "approved");
              await fetchRegistrations();
            } catch (error: any) {
              Alert.alert(
                "Error",
                error.response?.data?.message ||
                "Failed to approve registration",
              );
            } finally {
              setApprovingId(null);
            }
          },
        },
      ],
    );
  };

  const openRejectModal = (registration: Registration) => {
    setSelectedRegistration(registration);
    setRejectionReason("");
    setReasonError("");
    setModalVisible(true);
  };

  const closeModal = () => {
    if (!rejecting) setModalVisible(false);
  };

  const handleReject = async () => {
    if (!selectedRegistration) return;

    if (!rejectionReason.trim()) {
      setReasonError("Enter a reason for rejecting this registration");
      return;
    }

    setRejecting(true);
    try {
      await zoneApi.rejectRegistration(
        selectedRegistration.id,
        rejectionReason.trim(),
      );
      setModalVisible(false);
      setRejectionReason("");
      setSelectedRegistration(null);
      showNotice("Registration rejected", "rejected");
      await fetchRegistrations();
    } catch (error: any) {
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to reject registration",
      );
    } finally {
      setRejecting(false);
    }
  };

  /* ---------------------------------------------------------------- */
  /* Derived data                                                      */
  /* ---------------------------------------------------------------- */
  const counts = useMemo(
    () => ({
      all: registrations.length,
      pending: registrations.filter((r) => r.status === "pending").length,
      approved: registrations.filter((r) => r.status === "approved").length,
      rejected: registrations.filter((r) => r.status === "rejected").length,
    }),
    [registrations],
  );

  // The pending endpoint normally returns only pending registrations, so
  // the filter pills only appear when there is something else to filter.
  const hasHistory = registrations.some((r) => r.status !== "pending");
  const activeFilter: FilterType = hasHistory ? filter : "pending";

  const filteredRegistrations = useMemo(
    () =>
      registrations.filter(
        (r) => activeFilter === "all" || r.status === activeFilter,
      ),
    [registrations, activeFilter],
  );

  const subtitle = loading
    ? "Loading…"
    : counts.pending > 0
      ? `${counts.pending} waiting for review`
      : "All caught up";

  /* ---------------------------------------------------------------- */
  /* Render pieces                                                     */
  /* ---------------------------------------------------------------- */
  const renderItem = ({
    item,
    index,
  }: {
    item: Registration;
    index: number;
  }) => {
    const status = STATUS_STYLE[item.status] || STATUS_STYLE.pending;
    const date = formatDate(item.submitted_at);
    const isApproving = approvingId === item.id;

    return (
      <View
        style={[
          styles.row,
          index === 0 && styles.rowFirst,
          index === filteredRegistrations.length - 1 && styles.rowLast,
        ]}
      >
        <View style={[styles.rowTab, { backgroundColor: status.tab }]} />

        <View style={styles.rowTop}>
          <View style={styles.rowTitleBlock}>
            <Text style={styles.name} numberOfLines={2}>
              {item.resident_name}
            </Text>
            <Text
              style={[
                styles.household,
                !item.household_number && styles.householdMissing,
              ]}
            >
              {item.household_number
                ? `Household ${item.household_number}`
                : "No household assigned"}
            </Text>
          </View>
          <View style={[styles.statusTag, { backgroundColor: status.bg }]}>
            <Text style={[styles.statusTagText, { color: status.fg }]}>
              {status.label}
            </Text>
          </View>
        </View>

        {(!!item.zone_name || !!date) && (
          <View style={styles.metaRow}>
            {!!item.zone_name && (
              <View style={styles.metaItem}>
                <Ionicons name="location-outline" size={13} color={MUTED} />
                <Text style={styles.metaText}>{item.zone_name}</Text>
              </View>
            )}
            {!!date && (
              <View style={styles.metaItem}>
                <Ionicons name="calendar-outline" size={13} color={MUTED} />
                <Text style={styles.metaText}>Submitted {date}</Text>
              </View>
            )}
          </View>
        )}

        {!!item.address && (
          <View style={[styles.metaItem, styles.addressRow]}>
            <Ionicons name="home-outline" size={13} color={MUTED} />
            <Text style={[styles.metaText, styles.addressText]}>
              {item.address}
            </Text>
          </View>
        )}

        {(!!item.phone_number || !!item.email) && (
          <View style={styles.contactRow}>
            {!!item.phone_number && (
              <View style={styles.metaItem}>
                <Ionicons name="call-outline" size={13} color={PINE} />
                <Text style={styles.contactText}>{item.phone_number}</Text>
              </View>
            )}
            {!!item.email && (
              <View style={styles.metaItem}>
                <Ionicons name="mail-outline" size={13} color={PINE} />
                <Text style={styles.contactText}>{item.email}</Text>
              </View>
            )}
          </View>
        )}

        {!!item.notes && (
          <View style={styles.notes}>
            <Text style={styles.notesLabel}>Notes</Text>
            <Text style={styles.notesText}>{item.notes}</Text>
          </View>
        )}

        {item.status === "pending" && (
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.rejectButton, isApproving && styles.dimmed]}
              onPress={() => openRejectModal(item)}
              disabled={isApproving}
            >
              <Ionicons name="close-outline" size={18} color={STAMP} />
              <Text style={styles.rejectButtonText}>Reject</Text>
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
                  <Text style={styles.approveButtonText}>Approve</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const renderEmpty = () => {
    let icon: any = "person-add-outline";
    let title = "No registrations yet";
    let subtitleText = "New resident registrations will appear here.";
    let buttonLabel = "Refresh";

    if (loadFailed) {
      icon = "cloud-offline-outline";
      title = "Couldn't load registrations";
      subtitleText = "Check your connection and try again.";
      buttonLabel = "Try again";
    } else if (activeFilter === "pending") {
      icon = "checkmark-done-outline";
      title = "All caught up";
      subtitleText = "No registrations are waiting for review.";
    } else if (activeFilter !== "all") {
      title = `No ${activeFilter} registrations`;
      subtitleText = `Registrations you ${activeFilter === "approved" ? "approve" : "reject"
        } will appear here.`;
    }

    return (
      <View style={styles.empty}>
        <Ionicons name={icon} size={44} color={MUTED} />
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptySubtitle}>{subtitleText}</Text>
        <TouchableOpacity style={styles.emptyButton} onPress={onRefresh}>
          <Ionicons name="refresh" size={16} color="#FFFFFF" />
          <Text style={styles.emptyButtonText}>{buttonLabel}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={PINE} />

      {/* ------------------------------------------------------------ */}
      {/* Header                                                        */}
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
            <Text style={styles.headerTitle}>Registration approval</Text>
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

        {hasHistory && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.segments}
          >
            {FILTERS.map((f) => {
              const selected = activeFilter === f.key;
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
          </ScrollView>
        )}
      </View>

      {/* ------------------------------------------------------------ */}
      {/* Registrations                                                 */}
      {/* ------------------------------------------------------------ */}
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={PINE} />
          <Text style={styles.loadingText}>Loading registrations</Text>
        </View>
      ) : (
        <FlatList
          data={filteredRegistrations}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          ListEmptyComponent={renderEmpty}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 18,
            paddingBottom: insets.bottom + 40,
            flexGrow: filteredRegistrations.length === 0 ? 1 : undefined,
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

      {/* Confirmation after approve or reject */}
      {notice && (
        <View
          pointerEvents="none"
          style={[styles.noticeWrap, { bottom: insets.bottom + 24 }]}
        >
          <View style={styles.notice}>
            <Ionicons
              name={
                notice.tone === "approved" ? "checkmark-circle" : "close-circle"
              }
              size={18}
              color={notice.tone === "approved" ? SEAFOAM : "#FFB4A6"}
            />
            <Text style={styles.noticeText}>{notice.text}</Text>
          </View>
        </View>
      )}

      {/* ------------------------------------------------------------ */}
      {/* Reject sheet                                                  */}
      {/* ------------------------------------------------------------ */}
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
                <Text style={styles.sheetTitle}>Reject registration</Text>
                {!!selectedRegistration && (
                  <Text style={styles.sheetSubtitle} numberOfLines={2}>
                    {selectedRegistration.resident_name}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                onPress={closeModal}
                style={styles.closeButton}
                disabled={rejecting}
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
                placeholder="Explain why this registration is being rejected"
                placeholderTextColor="#9AA9A1"
                value={rejectionReason}
                onChangeText={(t) => {
                  setRejectionReason(t);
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
                disabled={rejecting}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmButton, rejecting && styles.dimmed]}
                onPress={handleReject}
                disabled={rejecting}
                activeOpacity={0.85}
              >
                {rejecting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.confirmButtonText}>
                    Reject registration
                  </Text>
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

  /* Loading */
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { marginTop: 12, fontSize: 14, color: MUTED },

  /* Rows */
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
  rowTab: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },

  rowTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  rowTitleBlock: { flex: 1 },
  name: { fontSize: 16, fontWeight: "600", color: INK },
  household: { fontSize: 13, color: PINE, fontWeight: "600", marginTop: 3 },
  householdMissing: { color: MUTED, fontWeight: "400", fontStyle: "italic" },
  statusTag: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 7 },
  statusTagText: { fontSize: 11, fontWeight: "600" },

  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: 5,
    marginTop: 10,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, color: INK },
  addressRow: { alignItems: "flex-start", marginTop: 6 },
  addressText: { flex: 1, lineHeight: 17 },

  contactRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: 5,
    marginTop: 8,
  },
  contactText: { fontSize: 12, color: INK, fontWeight: "500" },

  notes: {
    backgroundColor: MIST,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  notesLabel: { fontSize: 12, fontWeight: "600", color: MUTED },
  notesText: { fontSize: 14, color: INK, marginTop: 3, lineHeight: 20 },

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

  /* Empty */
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
  emptyButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 18,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: PINE,
  },
  emptyButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },

  /* Notice */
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

  /* Reject sheet */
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

export default RegistrationApproval;