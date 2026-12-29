// src/components/qr/QRScanner.tsx

import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Dimensions,
  Alert,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Camera, CameraView } from "expo-camera";
import * as Haptics from "expo-haptics";
import api from "../../api/client";
import QRHouseholdDetail from "./QRHouseholdDetail";

interface QRScannerProps {
  visible: boolean;
  onClose: () => void;
  onScan: (data: string) => void;
}

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const QRScanner: React.FC<QRScannerProps> = ({ visible, onClose, onScan }) => {
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scanned, setScanned] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  // ✅ Rich detail panel state
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [scannedHousehold, setScannedHousehold] = useState<any>(null);
  const [showDetail, setShowDetail] = useState(false);

  const lastScannedRef = React.useRef<string | null>(null);

  // Allow the camera to scan again (used after a failed lookup)
  const resetScan = () => {
    setScanned(false);
    lastScannedRef.current = null;
  };

  useEffect(() => {
    if (visible) {
      requestCameraPermission();
      // Reset state when reopened
      setScanned(false);
      setShowDetail(false);
      setScannedHousehold(null);
      lastScannedRef.current = null;
    }
  }, [visible]);

  const requestCameraPermission = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    setHasPermission(status === "granted");
  };

  const handleBarCodeScanned = useCallback(
    async ({ data }: { data: string }) => {
      if (scanned) return;
      if (lastScannedRef.current === data) return;

      setScanned(true);
      lastScannedRef.current = data;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // ✅ Debug: show exactly what the camera got
      console.log("═══════════════════════════════════════════");
      console.log("📱 RAW QR SCAN");
      console.log("═══════════════════════════════════════════");
      console.log("Length:", data.length, "bytes");
      console.log("Raw:", data);

      let parsed: any = null;
      try {
        parsed = JSON.parse(data);
      } catch (err) {
        console.warn("⚠️ QR data is not JSON:", err);
      }

      if (parsed && typeof parsed === "object") {
        console.log("───────────────────────────────────────────");
        console.log("📋 Decoded fields:");
        Object.entries(parsed).forEach(([key, value]) => {
          console.log(`  • ${key}:`, value);
        });
        console.log("───────────────────────────────────────────");
        console.log("Payload version:", parsed.v ?? "unknown");
      } else {
        console.log("Decoded value:", parsed);
      }
      console.log("═══════════════════════════════════════════");

      // If it's not JSON at all, try treating it as a household number
      if (!parsed) {
        // Send as { qr_data: data } — backend will fall back to number lookup
        console.log("Falling back to number lookup for:", data);
      }

      setLoadingDetail(true);
      try {
        const response = await api.post("/qr/validate", { qr_data: data });
        const payload = response?.data?.data ?? response?.data ?? response;

        if (payload?.valid && payload?.household) {
          setScannedHousehold(payload.household);
          setShowDetail(true);
          onScan?.(data);
        } else {
          // Re-arm the scanner only after the alert is dismissed, otherwise the
          // camera instantly re-reads the same code and stacks alerts.
          Alert.alert(
            "Not Found",
            "This QR code doesn't match any household.",
            [{ text: "OK", onPress: resetScan }],
          );
        }
      } catch (error: any) {
        const status: number | undefined = error?.response?.status;
        const body = error?.response?.data;
        const isHtml =
          typeof body === "string" && /^\s*<(!doctype|html)/i.test(body);

        console.error("QR validate error:", {
          status,
          message: error?.message,
          url: `${error?.config?.baseURL ?? ""}${error?.config?.url ?? ""}`,
          isHtml,
          body: isHtml ? "(HTML page)" : body,
        });

        let message: string;
        if (!error?.response) {
          message =
            error?.code === "ECONNABORTED"
              ? "The server took too long to respond. Please try again."
              : "Can't reach the server. Check your internet connection.";
        } else if (isHtml) {
          message = `The server returned an unexpected page (HTTP ${status}). The QR endpoint may be missing or blocked.`;
        } else if (status === 401) {
          message = "Your session has expired. Please log in again.";
        } else {
          const firstValidationError =
            body?.errors && typeof body.errors === "object"
              ? (Object.values(body.errors).flat() as string[])[0]
              : undefined;
          message =
            body?.message ||
            body?.error ||
            firstValidationError ||
            `Failed to look up the household (HTTP ${status}).`;
        }

        Alert.alert("Error", message, [{ text: "OK", onPress: resetScan }]);
      } finally {
        setLoadingDetail(false);
      }
    },
    [scanned, onScan],
  );

  const handleClose = () => {
    setScanned(false);
    setShowDetail(false);
    setScannedHousehold(null);
    lastScannedRef.current = null;
    onClose();
  };

  const handleCloseDetail = () => {
    // Go back to scanner so they can scan another
    setShowDetail(false);
    setScannedHousehold(null);
    setScanned(false);
    lastScannedRef.current = null;
  };

  // ============================================
  // PERMISSION STATES
  // ============================================
  if (hasPermission === null) {
    return (
      <Modal visible={visible} transparent={false} animationType="slide">
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>
            Requesting camera permission...
          </Text>
        </View>
      </Modal>
    );
  }

  if (hasPermission === false) {
    return (
      <Modal visible={visible} transparent={false} animationType="slide">
        <View style={styles.permissionContainer}>
          <Ionicons name="camera-off-outline" size={64} color="#ccc" />
          <Text style={styles.permissionTitle}>Camera Access Required</Text>
          <Text style={styles.permissionText}>
            Please enable camera access in your device settings to scan QR
            codes.
          </Text>
          <TouchableOpacity
            style={styles.permissionButton}
            onPress={requestCameraPermission}
          >
            <Text style={styles.permissionButtonText}>Grant Permission</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.closeButton} onPress={handleClose}>
            <Text style={styles.closeButtonText}>Close</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    );
  }

  // ============================================
  // DETAIL VIEW (after successful scan)
  // ============================================
  if (showDetail && scannedHousehold) {
    return (
      <QRHouseholdDetail
        household={scannedHousehold}
        onClose={handleCloseDetail}
        onCloseAll={handleClose}
      />
    );
  }

  // ============================================
  // SCANNER VIEW
  // ============================================
  return (
    <Modal visible={visible} transparent={false} animationType="slide">
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleClose} style={styles.closeIcon}>
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Scan QR Code</Text>
          <TouchableOpacity
            onPress={() => setTorchOn(!torchOn)}
            style={styles.torchButton}
          >
            <Ionicons
              name={torchOn ? "flash" : "flash-outline"}
              size={24}
              color="#fff"
            />
          </TouchableOpacity>
        </View>

        <View style={styles.scannerContainer}>
          <CameraView
            style={styles.scanner}
            facing="back"
            enableTorch={torchOn}
            onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          >
            <View style={styles.overlay}>
              <View style={styles.scannerFrame}>
                <View style={[styles.corner, styles.topLeft]} />
                <View style={[styles.corner, styles.topRight]} />
                <View style={[styles.corner, styles.bottomLeft]} />
                <View style={[styles.corner, styles.bottomRight]} />
              </View>
            </View>
          </CameraView>

          {/* Loading overlay while fetching detail */}
          {loadingDetail && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.loadingOverlayText}>
                Looking up household...
              </Text>
            </View>
          )}
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Position the QR code within the frame
          </Text>
          {scanned && !loadingDetail && (
            <View style={styles.scanningStatus}>
              <Ionicons name="checkmark-circle" size={20} color="#4CAF50" />
              <Text style={styles.scanningText}>QR Code Detected!</Text>
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

// ============================================
// STYLES (unchanged from before)
// ============================================

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#000",
  },
  loadingText: { color: "#fff", fontSize: 16, marginTop: 16 },
  permissionContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
    padding: 24,
  },
  permissionTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#1a1a1a",
    marginTop: 16,
  },
  permissionText: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    marginTop: 8,
    marginBottom: 24,
  },
  permissionButton: {
    backgroundColor: "#2E7D32",
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 8,
  },
  permissionButtonText: { color: "#fff", fontSize: 16, fontWeight: "500" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "rgba(0,0,0,0.8)",
  },
  closeIcon: { padding: 8 },
  headerTitle: { fontSize: 18, fontWeight: "600", color: "#fff" },
  torchButton: { padding: 8 },
  scannerContainer: { flex: 1, position: "relative" },
  scanner: { flex: 1, width: SCREEN_WIDTH },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
  scannerFrame: { width: 250, height: 250, position: "relative" },
  corner: {
    position: "absolute",
    width: 30,
    height: 30,
    borderColor: "#4CAF50",
    borderWidth: 3,
  },
  topLeft: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0 },
  topRight: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0 },
  bottomLeft: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0 },
  bottomRight: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0 },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.75)",
    justifyContent: "center",
    alignItems: "center",
  },
  loadingOverlayText: {
    color: "#fff",
    fontSize: 14,
    marginTop: 12,
    fontWeight: "500",
  },
  footer: {
    padding: 20,
    backgroundColor: "rgba(0,0,0,0.8)",
    alignItems: "center",
  },
  footerText: { color: "#fff", fontSize: 14, textAlign: "center" },
  scanningStatus: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    gap: 8,
  },
  scanningText: { color: "#4CAF50", fontSize: 14 },
  closeButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  closeButtonText: { color: "#666", fontSize: 14 },
});

export default QRScanner;
