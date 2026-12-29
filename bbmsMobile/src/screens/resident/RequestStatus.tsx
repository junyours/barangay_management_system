// src/screens/resident/RequestStatus.tsx

import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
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
import residentApi from "../../api/residents";
import {
  downloadAndShareCertificate,
  shareCertificateSummary,
} from "../../utils/downloadCertificate";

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

type Status = "pending" | "in review" | "approved" | "rejected" | "released";

interface Request {
  id: number;
  reference_number: string;
  certificate_type: string;
  certification_type_id?: number;
  purpose: string;
  status: string;
  requested_at: string;
  updated_at: string;
  remarks?: string;
  file_url?: string;
  document_path?: string;
  document_name?: string;
  fee?: number;

  payment_status?: string | null;
  payment_reference?: string | null;

  // ✅ ZL clearance fields
  zl_clearance_status?: "cleared" | "flagged" | null;
  zl_clearance_notes?: string | null;
  zl_clearance_date?: string | null;
}

const STATUS_COLOR: Record<string, string> = {
  pending: "#B7791F",
  "in review": C.inkSoft,
  approved: C.inkSoft,
  flagged: "#B7791F",
  rejected: C.stamp,
  released: C.green,
  cancelled: C.muted,
};

const STATUS_LABEL: Record<string, string> = {
  pending: "Submitted",
  "in review": "In Review",
  approved: "Approved",
  flagged: "Flagged",
  rejected: "Rejected",
  released: "Released",
  cancelled: "Cancelled",
};

const STEPS: { key: "pending" | "in review" | "approved" | "released"; label: string }[] = [
  { key: "pending", label: "Submitted" },
  { key: "in review", label: "ZL Review" },
  { key: "approved", label: "Approved" },
  { key: "released", label: "Released" },
];

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const formatDate = (iso?: string) => {
  if (!iso) return "N/A";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "N/A";
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

const peso = (n: number) =>
  "₱" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

const normalize = (response: any): Request[] => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  return [];
};

const lowerStatus = (s: any): string =>
  typeof s === "string" ? s.toLowerCase() : "";

const Track: React.FC<{ status: string }> = ({ status }) => {
  const s = lowerStatus(status);
  if (s === "rejected" || s === "cancelled") return null;

  // Map the "flagged" state to "pending" visually, since it's still
  // at the Pending stage.
  const displayKey = s === "flagged" ? "pending" : s;
  const current = STEPS.findIndex((step) => step.key === displayKey);
  const color = STATUS_COLOR[s] || C.muted;

  return (
    <View style={styles.track}>
      {STEPS.map((step, i) => {
        const reached = i <= current;
        return (
          <View key={step.key} style={styles.trackStep}>
            <View
              style={[
                styles.trackBar,
                { backgroundColor: reached ? color : C.line },
              ]}
            />
            <Text
              style={[
                styles.trackLabel,
                i === current && { color: C.text, fontWeight: "700" },
              ]}
            >
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
};

const RequestStatus: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  const [requests, setRequests] = useState<Request[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloading, setDownloading] = useState<number | null>(null);

  const fetchRequests = useCallback(async () => {
    try {
      const response = await residentApi.getMyCertificates();
      setRequests(normalize(response));
    } catch (error) {
      console.error("Error fetching requests:", error);
      setRequests([]);
      Alert.alert("Error", "Failed to load requests");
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

  const handleDownload = async (request: Request) => {
    setDownloading(request.id);
    try {
      await downloadAndShareCertificate(request);
    } finally {
      setDownloading(null);
    }
  };

  const confirmCancel = (request: Request) => {
    Alert.alert("Cancel request", "Are you sure you want to cancel this request?", [
      { text: "No", style: "cancel" },
      {
        text: "Yes, cancel it",
        style: "destructive",
        onPress: async () => {
          try {
            await residentApi.cancelCertificateRequest(request.id);
            fetchRequests();
          } catch (error) {
            Alert.alert("Error", "Failed to cancel request");
          }
        },
      },
    ]);
  };

  const count = (s: Status) =>
    requests.filter((r) => lowerStatus(r.status) === s).length;

  const needsPayment = count("approved");
  const readyToDownload = count("released");
  const waiting = count("pending");

  const noteParts: string[] = [];
  if (needsPayment > 0)
    noteParts.push(`${needsPayment} ${needsPayment === 1 ? "needs" : "need"} payment`);
  if (readyToDownload > 0) noteParts.push(`${readyToDownload} ready to download`);
  if (waiting > 0) noteParts.push(`${waiting} awaiting approval`);
  const heroNote =
    requests.length === 0
      ? "No requests yet"
      : noteParts.length > 0
        ? noteParts.join(", ")
        : "Nothing waiting on you";

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: C.ink }]}>
        <StatusBar barStyle="light-content" backgroundColor={C.ink} />
        <ActivityIndicator size="large" color={C.mango} />
        <Text style={styles.loadingText}>Loading your requests</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      <View style={[styles.hero, { paddingTop: insets.top + 8 }]}>
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.iconButton}
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.screenTitle}>My requests</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate("RequestCertificate")}
            style={styles.iconButton}
            accessibilityLabel="Request a certificate"
          >
            <Ionicons name="add-circle" size={30} color={C.mango} />
          </TouchableOpacity>
        </View>

        <View style={styles.heroRow}>
          <Text style={styles.heroBig}>{requests.length}</Text>
          <Text style={styles.heroLabel}>
            certificate request{requests.length === 1 ? "" : "s"}
          </Text>
        </View>
        <Text style={styles.heroNote}>{heroNote}</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[C.ink]} />
        }
      >
        {requests.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="document-text-outline" size={26} color={C.muted} />
            <View style={{ flex: 1 }}>
              <Text style={styles.emptyTitle}>No certificate requests</Text>
              <Text style={styles.emptyNote}>
                Requests you submit will be tracked here.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.emptyButton}
              onPress={() => navigation.navigate("RequestCertificate")}
            >
              <Text style={styles.emptyButtonText}>Request</Text>
            </TouchableOpacity>
          </View>
        ) : (
          requests.map((request) => {
            const status = lowerStatus(request.status);
            const statusColor =
              request.zl_clearance_status === "flagged"
                ? "#B7791F"
                : STATUS_COLOR[status] || C.muted;

            const isDownloading = downloading === request.id;
            const fee = request.fee;

            const rawPaymentStatus = (request.payment_status || "").toLowerCase();
            const hasRealOr = !!request.payment_reference;
            const paymentStatus =
              rawPaymentStatus === "pending" && !hasRealOr ? "" : rawPaymentStatus;

            return (
              <View
                key={request.id}
                style={[styles.ticket, { borderLeftColor: statusColor }]}
              >
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() =>
                    navigation.navigate("RequestDetail", { requestId: request.id })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${request.certificate_type || "Certificate"}, ${STATUS_LABEL[status] || request.status
                    }. Open details`}
                >
                  <View style={styles.ticketHead}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.ticketType}>
                        {request.certificate_type || "Certificate"}
                      </Text>
                      <Text style={styles.ticketRef}>
                        Ref {request.reference_number || "N/A"}
                      </Text>
                    </View>
                    <View style={[styles.tag, { borderColor: statusColor }]}>
                      <Text style={[styles.tagText, { color: statusColor }]}>
                        {request.zl_clearance_status === "flagged"
                          ? "Flagged"
                          : STATUS_LABEL[status] || request.status}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.purpose}>
                    {request.purpose || "No purpose specified"}
                  </Text>

                  <Track status={status} />

                  <Text style={styles.date}>
                    Requested {formatDate(request.requested_at)}
                  </Text>

                  {request.zl_clearance_status === "flagged" && (
                    <View style={styles.flaggedPill}>
                      <Ionicons name="warning-outline" size={12} color="#7A5200" />
                      <Text style={styles.flaggedPillText} numberOfLines={1}>
                        Flagged by Zone Leader
                      </Text>
                    </View>
                  )}

                  {!!request.remarks && (
                    <View
                      style={[
                        styles.remarks,
                        status === "rejected" && { borderLeftColor: C.stamp },
                      ]}
                    >
                      <Text style={styles.remarksLabel}>Remarks</Text>
                      <Text style={styles.remarksText}>{request.remarks}</Text>
                    </View>
                  )}
                </TouchableOpacity>

                {status === "released" && (
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.btn, styles.btnInk, { flex: 1 }]}
                      onPress={() => handleDownload(request)}
                      disabled={isDownloading}
                      accessibilityLabel="Download certificate"
                    >
                      {isDownloading ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <>
                          <Ionicons name="download-outline" size={18} color="#fff" />
                          <Text style={styles.btnInkText}>Download</Text>
                        </>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.btn, styles.btnOutline, { flex: 1 }]}
                      onPress={() => shareCertificateSummary(request)}
                      accessibilityLabel="Share request details"
                    >
                      <Ionicons name="share-outline" size={18} color={C.ink} />
                      <Text style={styles.btnOutlineText}>Share</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {status === "approved" && (
                  <View style={styles.actionRow}>
                    {paymentStatus === "pending" ? (
                      <View style={[styles.btn, styles.btnPending, { flex: 1 }]}>
                        <Ionicons name="hourglass-outline" size={18} color={C.muted} />
                        <Text style={styles.btnPendingText}>
                          Awaiting Treasurer confirmation
                        </Text>
                      </View>
                    ) : paymentStatus === "paid" ? (
                      <View style={[styles.btn, styles.btnPaid, { flex: 1 }]}>
                        <Ionicons name="checkmark-circle" size={18} color={C.green} />
                        <Text style={styles.btnPaidText}>Payment confirmed</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={[styles.btn, styles.btnMango, { flex: 1 }]}
                        onPress={() =>
                          navigation.navigate("Payment", {
                            requestId: request.id,
                            amount: fee || 0,
                          })
                        }
                        accessibilityLabel={
                          paymentStatus === "failed"
                            ? "Retry payment for this certificate"
                            : "Pay for this certificate"
                        }
                      >
                        <Ionicons
                          name={paymentStatus === "failed" ? "refresh-outline" : "wallet-outline"}
                          size={18}
                          color={C.ink}
                        />
                        <Text style={styles.btnMangoText}>
                          {paymentStatus === "failed"
                            ? "Resend payment"
                            : fee && fee > 0
                              ? `Pay ${peso(fee)}`
                              : "Pay now"}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {(status === "pending" || status === "in review") && (
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.btn, styles.btnDanger, { flex: 1 }]}
                      onPress={() => confirmCancel(request)}
                      accessibilityLabel="Cancel this request"
                    >
                      <Ionicons name="close-circle-outline" size={18} color={C.stamp} />
                      <Text style={styles.btnDangerText}>Cancel request</Text>
                    </TouchableOpacity>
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

  hero: {
    backgroundColor: C.ink,
    paddingHorizontal: 16,
    paddingBottom: 22,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topBar: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  iconButton: { padding: 6 },
  screenTitle: {
    flex: 1,
    marginLeft: 6,
    fontSize: 17,
    fontWeight: "600",
    color: "#fff",
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 10,
    paddingHorizontal: 4,
  },
  heroBig: {
    fontFamily: SERIF,
    fontSize: 52,
    lineHeight: 58,
    fontWeight: "700",
    color: "#fff",
  },
  heroLabel: { flex: 1, fontSize: 15, color: "#B9C8D2" },
  heroNote: { marginTop: 6, marginHorizontal: 4, fontSize: 14, color: C.mango },

  ticket: {
    backgroundColor: C.pass,
    borderRadius: 14,
    borderLeftWidth: 5,
    padding: 16,
    marginBottom: 12,
  },
  ticketHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  ticketType: {
    fontFamily: SERIF,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: "700",
    color: C.text,
  },
  ticketRef: { fontSize: 12, color: C.muted, marginTop: 2 },
  tag: {
    borderWidth: 1.5,
    borderRadius: 6,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  tagText: { fontSize: 12, fontWeight: "800" },
  purpose: { fontSize: 14, lineHeight: 20, color: C.text, marginTop: 10 },

  track: { flexDirection: "row", gap: 6, marginTop: 14 },
  trackStep: { flex: 1 },
  trackBar: { height: 6, borderRadius: 3 },
  trackLabel: { fontSize: 11, color: C.muted, marginTop: 5 },

  date: { fontSize: 12, color: C.muted, marginTop: 12 },

  flaggedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
    backgroundColor: "#FBEFD0",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 8,
  },
  flaggedPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#7A5200",
  },

  remarks: {
    marginTop: 12,
    paddingLeft: 10,
    borderLeftWidth: 3,
    borderLeftColor: C.line,
  },
  remarksLabel: { fontSize: 12, fontWeight: "700", color: C.muted },
  remarksText: { fontSize: 14, lineHeight: 20, color: C.text, marginTop: 2 },

  actionRow: { flexDirection: "row", gap: 8, marginTop: 14 },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  btnInk: { backgroundColor: C.ink },
  btnInkText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  btnMango: { backgroundColor: C.mango },
  btnMangoText: { color: C.ink, fontSize: 14, fontWeight: "800" },
  btnOutline: { borderWidth: 1.5, borderColor: C.line },
  btnOutlineText: { color: C.ink, fontSize: 14, fontWeight: "700" },
  btnDanger: { borderWidth: 1.5, borderColor: C.stamp },
  btnDangerText: { color: C.stamp, fontSize: 14, fontWeight: "700" },

  btnPending: {
    backgroundColor: C.paper,
    borderWidth: 1.5,
    borderColor: C.line,
    borderStyle: "dashed",
  },
  btnPendingText: { color: C.muted, fontSize: 14, fontWeight: "600" },
  btnPaid: {
    backgroundColor: "#E3F3EB",
    borderWidth: 1.5,
    borderColor: C.green,
  },
  btnPaidText: { color: C.green, fontSize: 14, fontWeight: "700" },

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
  emptyButton: {
    backgroundColor: C.mango,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  emptyButtonText: { color: C.ink, fontSize: 14, fontWeight: "800" },
});

export default RequestStatus;