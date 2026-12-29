// src/screens/resident/OfficialReceipt.tsx

import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Share,
  ActivityIndicator,
  StatusBar,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

/* ------------------------------------------------------------------ */
/* Design tokens (shared with the other resident screens)               */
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

const peso = (n: number) =>
  "₱" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

interface Receipt {
  or_number: string;
  resident_name: string;
  amount: number;
  payment_type: string;
  payment_method: string;
  date: string;
  time: string;
  processed_by: string;
  status: string;
}

interface OfficialReceiptProps {
  navigation: any;
  route?: {
    params?: {
      receipt: Receipt;
    };
  };
}

const generateReceiptText = (r: Receipt) => {
  const amount = Number(r.amount) || 0;
  return `
========================================
         OFFICIAL RECEIPT
========================================

OR Number: ${r.or_number}
Date: ${r.date}
Time: ${r.time}

RESIDENT INFORMATION
----------------------------------------
Name: ${r.resident_name}
Payment Type: ${r.payment_type}
Payment Method: ${r.payment_method}

PAYMENT DETAILS
----------------------------------------
Amount: ₱${amount.toFixed(2)}
Status: ${(r.status || "").toUpperCase()}

Processed By: ${r.processed_by}

========================================
Thank you for your payment!
========================================
    `;
};

/** Torn paper edge: a row of diamonds, the lower halves form the points */
const TornEdge: React.FC = () => (
  <View style={styles.tornWrap} pointerEvents="none">
    <View style={styles.tornRow}>
      {Array.from({ length: 36 }).map((_, i) => (
        <View key={i} style={styles.tornTooth} />
      ))}
    </View>
  </View>
);

const Line: React.FC<{ label: string; value?: string | null }> = ({ label, value }) => (
  <View style={styles.line}>
    <Text style={styles.lineLabel}>{label}</Text>
    <Text style={styles.lineValue}>{value || "N/A"}</Text>
  </View>
);

const OfficialReceipt: React.FC<OfficialReceiptProps> = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const receipt = route?.params?.receipt;

  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    if (!receipt) return;
    setDownloading(true);
    try {
      const dir = FileSystem.documentDirectory || FileSystem.cacheDirectory;
      if (!dir) {
        Alert.alert("Error", "Cannot access device storage");
        return;
      }

      const safeNumber = String(receipt.or_number).replace(/[^a-zA-Z0-9_-]/g, "_");
      const filePath = `${dir}receipt_${safeNumber}.txt`;

      await FileSystem.writeAsStringAsync(filePath, generateReceiptText(receipt));

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(filePath, {
          mimeType: "text/plain",
          dialogTitle: `Official Receipt ${receipt.or_number}`,
        });
      } else {
        Alert.alert("Error", "Sharing is not available");
      }
    } catch (error) {
      console.error("Error downloading receipt:", error);
      Alert.alert("Error", "Failed to download receipt");
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    if (!receipt) return;
    try {
      await Share.share({
        message: generateReceiptText(receipt),
        title: `Official Receipt ${receipt.or_number}`,
      });
    } catch (error) {
      console.error("Error sharing receipt:", error);
    }
  };

  /* ---------- No receipt passed in ---------- */
  if (!receipt) {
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
          <Ionicons name="receipt-outline" size={40} color={C.muted} />
          <Text style={styles.errorTitle}>No receipt to show</Text>
          <Text style={styles.errorNote}>
            Receipts appear here after a payment is processed.
          </Text>
          <TouchableOpacity
            style={styles.retry}
            onPress={() => navigation.navigate("RequestStatus")}
          >
            <Text style={styles.retryText}>Go to my requests</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const amount = Number(receipt.amount) || 0;
  const completed = receipt.status === "completed";
  const statusColor = completed ? C.green : "#B7791F";
  const statusText = receipt.status
    ? receipt.status.charAt(0).toUpperCase() + receipt.status.slice(1)
    : "Pending";

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        {/* ---------- Hero ---------- */}
        <View style={[styles.hero, { paddingTop: insets.top + 8 }]}>
          <View style={styles.topBar}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.iconButton}
              accessibilityLabel="Go back"
            >
              <Ionicons name="arrow-back" size={24} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.screenTitle}>Official receipt</Text>
          </View>
        </View>

        {/* ---------- The slip ---------- */}
        <View style={styles.slipWrap}>
          <View style={styles.slip}>
            <Text style={styles.slipKind}>Official receipt</Text>
            <Text style={styles.orNumber}>{receipt.or_number}</Text>

            <View style={styles.amountRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.amountLabel}>Total amount</Text>
                <Text style={styles.amountValue}>{peso(amount)}</Text>
              </View>
              <View style={[styles.stamp, { borderColor: statusColor }]}>
                <Text style={[styles.stampText, { color: statusColor }]}>{statusText}</Text>
              </View>
            </View>

            <View style={styles.dashes} />

            <Line label="Resident" value={receipt.resident_name} />
            <Line label="Payment for" value={receipt.payment_type} />
            <Line label="Method" value={receipt.payment_method} />

            <View style={styles.dashes} />

            <Line label="Date" value={receipt.date} />
            <Line label="Time" value={receipt.time} />
            <Line label="Processed by" value={receipt.processed_by} />

            <Text style={styles.thanks}>Thank you for your payment.</Text>
          </View>
          <TornEdge />
        </View>

        <TouchableOpacity
          style={styles.doneLink}
          onPress={() => navigation.navigate("RequestStatus")}
          accessibilityRole="button"
        >
          <Text style={styles.doneLinkText}>Back to my requests</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* ---------- Actions ---------- */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity
          style={[styles.btn, styles.btnInk, { flex: 1.3 }]}
          onPress={handleDownload}
          disabled={downloading}
          accessibilityLabel="Save receipt as a text file"
        >
          {downloading ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Ionicons name="download-outline" size={20} color="#fff" />
              <Text style={styles.btnInkText}>Save receipt</Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, styles.btnOutline, { flex: 1 }]}
          onPress={handleShare}
          accessibilityLabel="Share receipt"
        >
          <Ionicons name="share-outline" size={20} color={C.ink} />
          <Text style={styles.btnOutlineText}>Share</Text>
        </TouchableOpacity>
      </View>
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

  /* hero */
  hero: {
    backgroundColor: C.ink,
    paddingHorizontal: 16,
    paddingBottom: 70,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topBar: { flexDirection: "row", alignItems: "center" },
  screenTitle: {
    flex: 1,
    marginLeft: 6,
    fontSize: 17,
    fontWeight: "600",
    color: "#fff",
  },

  /* slip */
  slipWrap: { marginHorizontal: 20, marginTop: -48 },
  slip: {
    backgroundColor: C.pass,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
  },
  slipKind: { fontSize: 13, color: C.muted },
  orNumber: {
    fontFamily: SERIF,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "700",
    color: C.text,
    marginTop: 2,
  },
  amountRow: { flexDirection: "row", alignItems: "center", marginTop: 20 },
  amountLabel: { fontSize: 13, color: C.muted },
  amountValue: {
    fontFamily: SERIF,
    fontSize: 38,
    lineHeight: 46,
    fontWeight: "700",
    color: C.ink,
  },
  stamp: {
    borderWidth: 2,
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    transform: [{ rotate: "-8deg" }],
  },
  stampText: { fontSize: 14, fontWeight: "800" },
  dashes: {
    marginVertical: 16,
    borderTopWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.line,
  },
  line: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 5,
  },
  lineLabel: { fontSize: 13, color: C.muted },
  lineValue: {
    flex: 1,
    marginLeft: 16,
    textAlign: "right",
    fontSize: 14,
    fontWeight: "600",
    color: C.text,
  },
  thanks: {
    fontFamily: SERIF,
    fontSize: 15,
    color: C.muted,
    textAlign: "center",
    marginTop: 22,
  },

  /* torn edge */
  tornWrap: { height: 10, overflow: "hidden", marginTop: -1 },
  tornRow: { flexDirection: "row", marginLeft: -4 },
  tornTooth: {
    width: 14,
    height: 14,
    marginTop: -7,
    marginRight: 6,
    backgroundColor: C.pass,
    transform: [{ rotate: "45deg" }],
  },

  doneLink: { alignSelf: "center", padding: 14, marginTop: 14 },
  doneLinkText: {
    fontSize: 15,
    fontWeight: "700",
    color: C.inkSoft,
    textDecorationLine: "underline",
  },

  /* footer */
  footer: {
    flexDirection: "row",
    gap: 10,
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
  btnInkText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  btnOutline: { borderWidth: 1.5, borderColor: C.line },
  btnOutlineText: { color: C.ink, fontSize: 15, fontWeight: "700" },
});

export default OfficialReceipt;