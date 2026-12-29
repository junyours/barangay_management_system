// src/screens/resident/RequestDetail.tsx

import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  StatusBar,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import residentApi from "../../api/residents";
import {
  downloadAndShareCertificate,
  shareCertificateSummary,
} from "../../utils/downloadCertificate";

/* ------------------------------------------------------------------ */
/* Design tokens                                                       */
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

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const formatDate = (iso?: string | null) => {
  if (!iso) return "N/A";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "N/A";
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

const formatDateTime = (iso?: string | null) => {
  if (!iso) return "N/A";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "N/A";
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${formatDate(iso)}, ${h % 12 || 12}:${m} ${h >= 12 ? "PM" : "AM"}`;
};

const peso = (n: number) =>
  "₱" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

interface RequestDetailProps {
  navigation: any;
  route: {
    params: {
      requestId: number;
    };
  };
}

const RequestDetail: React.FC<RequestDetailProps> = ({ navigation, route }) => {
  const { requestId } = route.params;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState<any>(null);
  const [downloading, setDownloading] = useState(false);

  const fetchRequestDetail = useCallback(async () => {
    setLoading(true);
    try {
      const response = await residentApi.getCertificateDetail(requestId);
      setRequest(response);
    } catch (error) {
      console.error("Error fetching request detail:", error);
      Alert.alert("Error", "Failed to load request details");
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    fetchRequestDetail();
  }, [fetchRequestDetail]);

  const handleDownload = async () => {
    if (!request) return;
    setDownloading(true);
    try {
      await downloadAndShareCertificate(request);
    } finally {
      setDownloading(false);
    }
  };

  const confirmCancel = () => {
    Alert.alert("Cancel request", "Are you sure you want to cancel this request?", [
      { text: "No", style: "cancel" },
      {
        text: "Yes, cancel it",
        style: "destructive",
        onPress: async () => {
          try {
            await residentApi.cancelCertificateRequest(request.id);
            navigation.goBack();
          } catch (error) {
            Alert.alert("Error", "Failed to cancel request");
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: C.ink }]}>
        <StatusBar barStyle="light-content" backgroundColor={C.ink} />
        <ActivityIndicator size="large" color={C.mango} />
      </View>
    );
  }

  if (!request) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
        <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[styles.iconButton, { margin: 10, alignSelf: "flex-start" }]}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color={C.ink} />
        </TouchableOpacity>
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={40} color={C.muted} />
          <Text style={styles.errorTitle}>Request not found</Text>
          <Text style={styles.errorNote}>It may have been cancelled or removed.</Text>
          <TouchableOpacity style={styles.retry} onPress={fetchRequestDetail}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const status: string = String(request.status || "").toLowerCase();
  const statusColor =
    request.zl_clearance_status === "flagged"
      ? "#B7791F"
      : STATUS_COLOR[status] || C.muted;

  const isReleased = status === "released";
  const isApproved = status === "approved";
  const isPending = status === "pending" || status === "in review";
  const isZlFlagged = request.zl_clearance_status === "flagged";
  const isZlCleared = request.zl_clearance_status === "cleared";

  const hasFooter = isReleased || isApproved || isPending;

  const rawPaymentStatus: string = String(request.payment_status || "").toLowerCase();
  const hasRealOr = !!request.payment_reference;
  const paymentStatus =
    rawPaymentStatus === "pending" && !hasRealOr ? "" : rawPaymentStatus;

  const isPaymentPending = paymentStatus === "pending";
  const isPaymentPaid = paymentStatus === "paid";
  const isPaymentFailed = paymentStatus === "failed" || paymentStatus === "inreview";

  const events: { id: string; title: string; at: string; color: string }[] = [
    { id: "sub", title: "Request submitted", at: request.requested_at, color: C.muted },
  ];
  if (request.zl_clearance_date) {
    events.push({
      id: "zl",
      title: isZlFlagged ? "Flagged by Zone Leader" : "Cleared by Zone Leader",
      at: request.zl_clearance_date,
      color: isZlFlagged ? "#B7791F" : C.inkSoft,
    });
  }
  if (request.approved_at) {
    events.push({ id: "app", title: "Approved", at: request.approved_at, color: "#B7791F" });
  }
  if (request.released_at) {
    events.push({ id: "rel", title: "Released", at: request.released_at, color: C.green });
  }
  if (request.received_at) {
    events.push({ id: "rec", title: "Received", at: request.received_at, color: C.inkSoft });
  }

  const fee =
    typeof request.fee === "number" ? request.fee : parseFloat(request.fee) || 0;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: hasFooter ? 24 : insets.bottom + 32,
        }}
      >
        {/* Hero */}
        <View style={[styles.hero, { paddingTop: insets.top + 8 }]}>
          <View style={styles.topBar}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.iconButton}
              accessibilityLabel="Go back"
            >
              <Ionicons name="arrow-back" size={24} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.screenTitle}>Request details</Text>
            <TouchableOpacity
              onPress={() => shareCertificateSummary(request, { withTime: true })}
              style={styles.iconButton}
              accessibilityLabel="Share request details"
            >
              <Ionicons name="share-outline" size={22} color={C.mango} />
            </TouchableOpacity>
          </View>

          <View style={styles.pass}>
            <View style={styles.passMain}>
              <View style={{ flex: 1 }}>
                <Text style={styles.passKind}>Certificate request</Text>
                <Text style={styles.passType}>
                  {request.certificate_type || "Certificate"}
                </Text>
                <Text style={styles.passRef}>
                  Ref {request.reference_number || "N/A"}
                </Text>
              </View>
              <View style={[styles.stamp, { borderColor: statusColor }]}>
                <Text style={[styles.stampText, { color: statusColor }]}>
                  {isZlFlagged
                    ? "Flagged"
                    : STATUS_LABEL[status] || request.status_label || status}
                </Text>
              </View>
            </View>

            <View style={styles.perforation}>
              <View style={[styles.notch, styles.notchLeft]} />
              <View style={styles.dashes} />
              <View style={[styles.notch, styles.notchRight]} />
            </View>

            <View style={styles.passStub}>
              <View style={styles.stubCell}>
                <Text style={styles.stubLabel}>Requested</Text>
                <Text style={styles.stubValue}>
                  {formatDate(request.requested_at)}
                </Text>
              </View>
              <View style={styles.stubDivider} />
              <View style={styles.stubCell}>
                <Text style={styles.stubLabel}>Fee</Text>
                <Text style={styles.stubValue}>
                  {fee > 0 ? peso(fee) : "None"}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Flagged banner */}
        {isZlFlagged && (
          <View style={styles.section}>
            <View style={[styles.remarks, { borderLeftColor: C.mango }]}>
              <Text style={styles.fieldLabel}>Flagged by Zone Leader</Text>
              <Text style={styles.body}>
                {request.zl_clearance_notes ||
                  "Your request needs attention before it can be approved."}
              </Text>
              {!!request.zl_clearance_date && (
                <Text style={styles.fieldLabel}>
                  {formatDate(request.zl_clearance_date)}
                </Text>
              )}
            </View>
          </View>
        )}

        {/* Purpose / details */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Purpose</Text>
          <Text style={styles.body}>
            {request.purpose || "No purpose specified"}
          </Text>

          {!!request.details && (
            <>
              <Text style={styles.fieldLabel}>Details</Text>
              <Text style={styles.body}>{request.details}</Text>
            </>
          )}
        </View>

        {/* Timeline */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Progress</Text>
          {events.map((e, i) => (
            <View key={e.id} style={styles.tlRow}>
              <View style={styles.tlRail}>
                <View style={[styles.tlDot, { backgroundColor: e.color }]} />
                {i < events.length - 1 && <View style={styles.tlLine} />}
              </View>
              <View style={styles.tlBody}>
                <Text style={styles.tlTitle}>{e.title}</Text>
                <Text style={styles.tlDate}>{formatDateTime(e.at)}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* Payment status (only when approved) */}
        {isApproved && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Payment</Text>
            <View
              style={[
                styles.remarks,
                isPaymentFailed && { borderLeftColor: C.stamp },
                isPaymentPending && { borderLeftColor: C.mango },
                isPaymentPaid && { borderLeftColor: C.green },
              ]}
            >
              <Text style={styles.fieldLabel}>
                {!paymentStatus
                  ? "Not yet paid"
                  : isPaymentPending
                    ? "Waiting for Treasurer"
                    : isPaymentPaid
                      ? "Payment confirmed"
                      : "Payment was not confirmed"}
              </Text>
              <Text style={styles.body}>
                {!paymentStatus
                  ? "Submit a payment request to pay in cash at the Barangay Hall. The Treasurer will confirm it and your certificate will move to Ready for Release."
                  : isPaymentPending
                    ? "Your cash payment request has been submitted. Please pay at the Barangay Hall. The Treasurer will confirm it and your certificate will move to Ready for Release."
                    : isPaymentPaid
                      ? "The Treasurer has confirmed your payment. Your certificate will be released shortly."
                      : "Your previous payment request was not confirmed by the Treasurer. You can submit a new payment request below."}
              </Text>
              {!!request.payment_reference && (
                <Text style={styles.fieldLabel}>
                  Reference: {request.payment_reference}
                </Text>
              )}
            </View>
          </View>
        )}

        {/* Remarks */}
        {!!request.remarks && (
          <View style={styles.section}>
            <View
              style={[
                styles.remarks,
                status === "rejected" && { borderLeftColor: C.stamp },
              ]}
            >
              <Text style={styles.fieldLabel}>Remarks from the barangay</Text>
              <Text style={styles.body}>{request.remarks}</Text>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Footer */}
      {hasFooter && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {isReleased && (
            <TouchableOpacity
              style={[styles.btn, styles.btnInk]}
              onPress={handleDownload}
              disabled={downloading}
              accessibilityLabel="Download certificate"
            >
              {downloading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="download-outline" size={20} color="#fff" />
                  <Text style={styles.btnInkText}>Download certificate</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          {isApproved && (
            isPaymentPending ? (
              <View style={[styles.btn, styles.btnPending]}>
                <Ionicons name="hourglass-outline" size={20} color={C.muted} />
                <Text style={styles.btnPendingText}>
                  Awaiting Treasurer confirmation
                </Text>
              </View>
            ) : isPaymentPaid ? (
              <View style={[styles.btn, styles.btnPaid]}>
                <Ionicons name="checkmark-circle" size={20} color={C.green} />
                <Text style={styles.btnPaidText}>Payment confirmed</Text>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.btn, styles.btnMango]}
                onPress={() =>
                  navigation.navigate("Payment", {
                    requestId: request.id,
                    amount: fee,
                  })
                }
                accessibilityLabel={
                  isPaymentFailed
                    ? "Retry payment for this certificate"
                    : "Pay in cash for this certificate"
                }
              >
                <Ionicons
                  name={isPaymentFailed ? "refresh-outline" : "cash-outline"}
                  size={20}
                  color={C.ink}
                />
                <Text style={styles.btnMangoText}>
                  {isPaymentFailed
                    ? "Resend payment request"
                    : fee > 0
                      ? `Pay ${peso(fee)} in cash`
                      : "Pay in cash"}
                </Text>
              </TouchableOpacity>
            )
          )}

          {isPending && (
            <TouchableOpacity
              style={[styles.btn, styles.btnDanger]}
              onPress={confirmCancel}
              accessibilityLabel="Cancel this request"
            >
              <Ionicons name="close-circle-outline" size={20} color={C.stamp} />
              <Text style={styles.btnDangerText}>Cancel request</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  iconButton: { padding: 6 },

  errorTitle: { fontSize: 17, fontWeight: "600", color: C.text, marginTop: 12 },
  errorNote: { fontSize: 14, color: C.muted, marginTop: 4, textAlign: "center" },
  retry: {
    marginTop: 16,
    backgroundColor: C.ink,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 20,
  },
  retryText: { color: "#fff", fontSize: 14, fontWeight: "700" },

  hero: {
    backgroundColor: C.ink,
    paddingHorizontal: 16,
    paddingBottom: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topBar: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  screenTitle: {
    flex: 1,
    marginLeft: 6,
    fontSize: 17,
    fontWeight: "600",
    color: "#fff",
  },

  pass: { backgroundColor: C.pass, borderRadius: 18, overflow: "hidden" },
  passMain: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: 18,
    gap: 12,
  },
  passKind: { fontSize: 12, color: C.muted },
  passType: {
    fontFamily: SERIF,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: "700",
    color: C.text,
    marginTop: 2,
  },
  passRef: { fontSize: 13, color: C.muted, marginTop: 4 },
  stamp: {
    borderWidth: 2,
    borderRadius: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    marginTop: 4,
    transform: [{ rotate: "-8deg" }],
  },
  stampText: { fontSize: 14, fontWeight: "800" },
  perforation: { height: 16, justifyContent: "center" },
  dashes: {
    marginHorizontal: 14,
    borderTopWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.line,
  },
  notch: {
    position: "absolute",
    top: 0,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: C.ink,
  },
  notchLeft: { left: -8 },
  notchRight: { right: -8 },
  passStub: { flexDirection: "row", paddingVertical: 14, paddingHorizontal: 8 },
  stubCell: { flex: 1, alignItems: "center" },
  stubDivider: { width: 1, backgroundColor: C.line, marginVertical: 2 },
  stubLabel: { fontSize: 12, color: C.muted },
  stubValue: {
    fontFamily: SERIF,
    fontSize: 18,
    fontWeight: "700",
    color: C.text,
    marginTop: 3,
  },

  section: { paddingHorizontal: 20, paddingTop: 26 },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: "700",
    color: C.text,
    marginBottom: 10,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: C.muted,
    marginTop: 14,
    marginBottom: 2,
  },
  body: { fontSize: 15, lineHeight: 22, color: C.text },
  remarks: { paddingLeft: 12, borderLeftWidth: 3, borderLeftColor: C.line },

  tlRow: { flexDirection: "row" },
  tlRail: { width: 22, alignItems: "center" },
  tlDot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
  tlLine: { flex: 1, width: 2, backgroundColor: C.line, marginVertical: 3 },
  tlBody: { flex: 1, paddingLeft: 10, paddingBottom: 18 },
  tlTitle: { fontSize: 15, fontWeight: "600", color: C.text },
  tlDate: { fontSize: 13, color: C.muted, marginTop: 2 },

  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: C.pass,
    borderTopWidth: 1,
    borderTopColor: C.line,
  },
  btn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 50,
    borderRadius: 12,
  },
  btnInk: { backgroundColor: C.ink },
  btnInkText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  btnMango: { backgroundColor: C.mango },
  btnMangoText: { color: C.ink, fontSize: 16, fontWeight: "800" },
  btnDanger: { borderWidth: 1.5, borderColor: C.stamp },
  btnDangerText: { color: C.stamp, fontSize: 16, fontWeight: "700" },

  btnPending: {
    backgroundColor: C.paper,
    borderWidth: 1.5,
    borderColor: C.line,
    borderStyle: "dashed",
  },
  btnPendingText: { color: C.muted, fontSize: 15, fontWeight: "600" },
  btnPaid: {
    backgroundColor: "#E3F3EB",
    borderWidth: 1.5,
    borderColor: C.green,
  },
  btnPaidText: { color: C.green, fontSize: 15, fontWeight: "700" },
});

export default RequestDetail;