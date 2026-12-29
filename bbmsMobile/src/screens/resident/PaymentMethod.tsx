// src/screens/resident/PaymentMethod.tsx

import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  ActivityIndicator,
  StatusBar,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import residentApi from "../../api/residents";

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

const peso = (n: number) =>
  "₱" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

interface PaymentMethodProps {
  navigation: any;
  route?: {
    params?: {
      requestId?: number;
      amount?: number;
    };
  };
}

const CASH_NOTES = [
  { icon: "business-outline", text: "Pay in cash at the Barangay Hall." },
  { icon: "time-outline", text: "Open 8:00 AM – 5:00 PM, Monday to Friday." },
  { icon: "people-outline", text: "Ask for the Barangay Treasurer." },
  { icon: "document-text-outline", text: "Bring your valid ID and reference number." },
];

const PaymentMethod: React.FC<PaymentMethodProps> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(false);

  const requestId = route?.params?.requestId || 0;
  const amount = Number(route?.params?.amount) || 0;

  const hasRequest = requestId > 0;
  const canPay = hasRequest && !loading;

  const handlePayment = async () => {
    if (!hasRequest) {
      Alert.alert("Error", "Please open an approved request first.");
      return;
    }

    setLoading(true);
    try {
      const response = await residentApi.processPayment({
        request_id: requestId,
        payment_method: "Cash",
        amount,
      });

      // Backend returns { payment, receipt: null, message }
      Alert.alert(
        "Payment request submitted",
        response?.message ||
        "Please pay in cash at the Barangay Hall. The Treasurer will confirm your payment.",
        [
          {
            text: "OK",
            onPress: () => navigation.navigate("RequestStatus"),
          },
        ],
      );
    } catch (error: any) {
      console.error("Process payment error:", error);
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to submit payment request",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        {/* Hero: amount due */}
        <View style={[styles.hero, { paddingTop: insets.top + 8 }]}>
          <View style={styles.topBar}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.iconButton}
              accessibilityLabel="Go back"
            >
              <Ionicons name="arrow-back" size={24} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.screenTitle}>Pay in cash</Text>
          </View>

          <View style={styles.amountBlock}>
            <Text style={styles.amountLabel}>Amount due</Text>
            <Text style={styles.amountValue}>{peso(amount)}</Text>
          </View>
        </View>

        {/* No request selected */}
        {!hasRequest && (
          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={22} color={C.inkSoft} />
            <View style={{ flex: 1 }}>
              <Text style={styles.noticeTitle}>No request selected</Text>
              <Text style={styles.noticeText}>
                Payments start from an approved request. Open it and tap Pay now.
              </Text>
              <TouchableOpacity
                style={styles.noticeButton}
                onPress={() => navigation.navigate("RequestStatus")}
              >
                <Text style={styles.noticeButtonText}>Go to my requests</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* What happens next */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>How cash payment works</Text>

          <View style={styles.guide}>
            {CASH_NOTES.map((n, i) => (
              <View key={i} style={styles.guideRow}>
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText}>{i + 1}</Text>
                </View>
                <Ionicons name={n.icon as any} size={18} color={C.inkSoft} />
                <Text style={styles.guideText}>{n.text}</Text>
              </View>
            ))}
          </View>

          <View style={styles.infoBox}>
            <Ionicons name="shield-checkmark-outline" size={20} color={C.green} />
            <Text style={styles.infoBoxText}>
              After you tap <Text style={styles.bold}>Continue</Text>, the
              Barangay Treasurer will be notified. Once they confirm the cash
              payment, your certificate moves to{" "}
              <Text style={styles.bold}>Ready for Release</Text>.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Sticky pay bar */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity
          style={[styles.pay, !canPay && styles.payDisabled]}
          onPress={handlePayment}
          disabled={!canPay}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canPay }}
        >
          {loading ? (
            <ActivityIndicator size="small" color={C.ink} />
          ) : (
            <Text style={[styles.payText, !canPay && styles.payTextDisabled]}>
              Continue
            </Text>
          )}
        </TouchableOpacity>
        {!loading && (
          <Text style={styles.footNote}>
            {hasRequest
              ? `You'll pay ${peso(amount)} in cash at the Barangay Hall`
              : "Open an approved request to pay"}
          </Text>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  iconButton: { padding: 6 },

  hero: {
    backgroundColor: C.ink,
    paddingHorizontal: 16,
    paddingBottom: 26,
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
  amountBlock: { paddingHorizontal: 4 },
  amountLabel: { fontSize: 14, color: "#B9C8D2" },
  amountValue: {
    fontFamily: SERIF,
    fontSize: 52,
    lineHeight: 60,
    fontWeight: "700",
    color: "#fff",
    marginTop: 2,
  },

  notice: {
    flexDirection: "row",
    gap: 12,
    marginHorizontal: 16,
    marginTop: 18,
    padding: 14,
    borderRadius: 14,
    backgroundColor: C.pass,
    borderLeftWidth: 5,
    borderLeftColor: C.mango,
  },
  noticeTitle: { fontSize: 15, fontWeight: "700", color: C.text },
  noticeText: { fontSize: 13, lineHeight: 19, color: C.muted, marginTop: 2 },
  noticeButton: {
    alignSelf: "flex-start",
    marginTop: 10,
    backgroundColor: C.ink,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  noticeButtonText: { color: "#fff", fontSize: 13, fontWeight: "700" },

  section: { paddingHorizontal: 16, paddingTop: 26 },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: "700",
    color: C.text,
    marginBottom: 12,
  },

  guide: {
    backgroundColor: C.pass,
    borderRadius: 14,
    padding: 16,
    borderLeftWidth: 5,
    borderLeftColor: C.inkSoft,
  },
  guideRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 12,
  },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: C.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  guideText: { flex: 1, fontSize: 14, lineHeight: 20, color: C.text },

  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 14,
    padding: 14,
    borderRadius: 14,
    backgroundColor: "#E3F3EB",
  },
  infoBoxText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: C.text,
  },
  bold: { fontWeight: "800" },

  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: C.pass,
    borderTopWidth: 1,
    borderTopColor: C.line,
  },
  pay: {
    minHeight: 50,
    borderRadius: 12,
    backgroundColor: C.mango,
    alignItems: "center",
    justifyContent: "center",
  },
  payDisabled: { backgroundColor: C.line },
  payText: { fontSize: 16, fontWeight: "800", color: C.ink },
  payTextDisabled: { color: C.muted },
  footNote: { fontSize: 12, color: C.muted, textAlign: "center", marginTop: 8 },
});

export default PaymentMethod;