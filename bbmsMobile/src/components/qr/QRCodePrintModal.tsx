// src/components/qr/QRCodePrintModal.tsx

import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Dimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import QRCode from "react-native-qrcode-svg";
import ThermalPrinterService, {
  getLabelLines,
  buildQRPayload as buildLabelPayload,
  QRPrintData,
} from "../../services/ThermalPrinterService";

const { width, height } = Dimensions.get("window");

interface PrinterDevice {
  address: string;
  name: string;
  type: string;
  isSaved?: boolean;
}

interface QRCodePrintModalProps {
  visible: boolean;
  onClose: () => void;
  householdData: {
    id: number;
    household_number: string;
    household_tracking_number: string;
    status?: string;
    qr_url?: string | null; // public landing-page link from the server
    address?: {
      street: string;
      subdivision?: string | null;
      barangay_zone?: { name: string };
      barangayZone?: { name: string };
    };
    residents?: Array<{
      id: number;
      full_name: string;
      first_name?: string;
      last_name?: string;
      gender?: string;
      birth_date?: string;
      occupation?: string | null;
      civil_status?: string;
      pivot?: {
        is_primary: boolean | number;
        relationship_to_household?: string;
      };
    }>;
    censusRecords?: Array<any>;
    census_records?: Array<any>;
    geotag?: {
      latitude: number | string;
      longitude: number | string;
    } | null;
  } | null;
  onPrintSuccess?: () => void;
}

const QRCodePrintModal: React.FC<QRCodePrintModalProps> = ({
  visible,
  onClose,
  householdData,
  onPrintSuccess,
}) => {
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [devices, setDevices] = useState<PrinterDevice[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<PrinterDevice | null>(
    null,
  );
  const [isConnected, setIsConnected] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [connectingAddress, setConnectingAddress] = useState<string | null>(
    null,
  );
  const [printerStatus, setPrinterStatus] = useState<any>(null);

  const [hasSavedConnection, setHasSavedConnection] = useState(false);
  const [savedDeviceName, setSavedDeviceName] = useState<string | null>(null);
  const [savedDeviceId, setSavedDeviceId] = useState<string | null>(null);

  // Check / restore the saved printer each time the modal opens.
  // Depends on `visible` only - a new householdData object from the parent must
  // not trigger Bluetooth traffic (it could collide with a print in progress).
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    checkSavedConnection(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [visible]);

  // Follow the printer if it turns off / goes out of range / reconnects
  useEffect(() => {
    const unsubscribe = ThermalPrinterService.onConnectionChange(
      (connected) => {
        setIsConnected(connected);
        if (!connected) {
          setPrinterStatus(null);
          setSelectedDevice(null);
        }
      },
    );
    return unsubscribe;
  }, []);

  const checkSavedConnection = async (isCancelled: () => boolean) => {
    await ThermalPrinterService.whenReady();
    if (isCancelled()) return;

    const deviceId = ThermalPrinterService.getSavedDeviceId();
    const deviceName = ThermalPrinterService.getSavedDeviceName();

    if (!deviceId) {
      setHasSavedConnection(false);
      setSavedDeviceId(null);
      setSavedDeviceName(null);
      return;
    }

    setHasSavedConnection(true);
    setSavedDeviceId(deviceId);
    setSavedDeviceName(deviceName || "Niimbot B31");

    if (printing) return; // never poke the printer while a label is printing

    let connected = await ThermalPrinterService.checkConnection();

    if (!connected && !isCancelled()) {
      // Saved printer isn't connected - try to bring it back automatically
      setLoading(true);
      try {
        connected = await ThermalPrinterService.tryAutoReconnect();
      } finally {
        if (!isCancelled()) setLoading(false);
      }
    }

    if (isCancelled()) return;
    setIsConnected(connected);

    if (connected) {
      setSelectedDevice({
        address: deviceId,
        name: deviceName || "Niimbot B31",
        type: "ble",
      });
      try {
        const status = await ThermalPrinterService.getPrinterStatus();
        if (!isCancelled()) setPrinterStatus(status);
      } catch (e) {}
    }
  };

  // ============================================
  // HELPERS — all null-safe
  // ============================================

  const getHeadOfFamily = (): string => {
    if (!householdData?.residents || householdData.residents.length === 0) {
      return "Unknown";
    }
    const head = householdData.residents.find((r) => {
      const isPrimary = r.pivot?.is_primary;
      return isPrimary === true || isPrimary === 1;
    });
    return (
      head?.full_name || householdData.residents[0]?.full_name || "Unknown"
    );
  };

  const getZoneName = (): string => {
    return (
      householdData?.address?.barangay_zone?.name ||
      householdData?.address?.barangayZone?.name ||
      "N/A"
    );
  };

  const getStreet = (): string => {
    return householdData?.address?.street || "N/A";
  };

  const getMembersCount = (): number => {
    return householdData?.residents?.length ?? 0;
  };

  const getHouseholdNumber = (): string => {
    return householdData?.household_number || "N/A";
  };

  const getHouseholdTracking = (): string => {
    return householdData?.household_tracking_number || "N/A";
  };

  // ============================================
  // PRINT DATA + QR PAYLOAD
  // (built by the printer service so the preview, the QR and the printed
  //  label can never disagree)
  // ============================================
  const getPrintData = (): QRPrintData => ({
    householdNumber: getHouseholdNumber(),
    householdId: householdData?.id ?? 0,
    trackingNumber: getHouseholdTracking(),
    zone: getZoneName(),
    street: getStreet(),
    headOfFamily: getHeadOfFamily(),
    membersCount: getMembersCount(),
    qrUrl: householdData?.qr_url ?? null,
  });

  const buildQRPayload = (): string => {
    if (!householdData) {
      return JSON.stringify({
        v: 2,
        error: "no_data",
      });
    }
    return buildLabelPayload(getPrintData());
  };

  // ✅ Memoize so we don't rebuild on every render
  const previewPayload = useMemo(() => buildQRPayload(), [householdData]);

  // Exactly the 5 text lines that will be printed (same folding + shortening)
  const labelLines = useMemo(
    () => (householdData ? getLabelLines(getPrintData()) : []),
    [householdData],
  );

  // ============================================
  // PRINTER FLOW
  // ============================================

  const scanForPrinters = async () => {
    setScanning(true);
    setDevices([]);
    try {
      const deviceList = await ThermalPrinterService.getBluetoothDevices();
      if (deviceList && deviceList.length > 0) {
        setDevices(deviceList);
      } else {
        Alert.alert(
          "No Printers Found",
          "Make sure the printer is turned ON and in pairing mode.",
        );
      }
    } catch (error) {
      console.error("❌ Error scanning for printers:", error);
      Alert.alert("Error", "Failed to scan for printers.");
    } finally {
      setScanning(false);
    }
  };

  const connectToPrinter = async (device: PrinterDevice) => {
    setLoading(true);
    setConnectingAddress(device.address);
    try {
      const connected = await ThermalPrinterService.connectPrinter(
        device.address,
      );
      if (connected) {
        setSelectedDevice(device);
        setIsConnected(true);
        setHasSavedConnection(true);
        setSavedDeviceId(device.address);
        setSavedDeviceName(device.name);
        Alert.alert("Success", `Connected to ${device.name}`);
        try {
          const status = await ThermalPrinterService.getPrinterStatus();
          setPrinterStatus(status);
        } catch {}
      } else {
        Alert.alert(
          "Error",
          ThermalPrinterService.getLastError() ||
            "Failed to connect to printer.",
        );
      }
    } catch (error) {
      console.error("❌ Connection error:", error);
      Alert.alert("Error", "Failed to connect to printer.");
    } finally {
      setLoading(false);
      setConnectingAddress(null);
    }
  };

  const disconnectPrinter = async () => {
    try {
      await ThermalPrinterService.disconnectPrinter();
      setIsConnected(false);
      setSelectedDevice(null);
      setPrinterStatus(null);
      setHasSavedConnection(false);
      setSavedDeviceId(null);
      setSavedDeviceName(null);
      Alert.alert("Disconnected", "Printer disconnected.");
    } catch (error) {
      Alert.alert("Error", "Failed to disconnect printer");
    }
  };

  const reconnectToSavedPrinter = async () => {
    if (!savedDeviceId) return;
    setLoading(true);
    try {
      const connected =
        await ThermalPrinterService.connectPrinter(savedDeviceId);
      if (connected) {
        setIsConnected(true);
        setSelectedDevice({
          address: savedDeviceId,
          name: savedDeviceName || "Niimbot B31",
          type: "ble",
        });
        Alert.alert(
          "Success",
          `Reconnected to ${savedDeviceName || "Printer"}`,
        );
        try {
          const status = await ThermalPrinterService.getPrinterStatus();
          setPrinterStatus(status);
        } catch {}
      } else {
        Alert.alert("Error", "Failed to reconnect. Please scan for printers.");
      }
    } catch (error) {
      Alert.alert("Error", "Failed to reconnect to printer");
    } finally {
      setLoading(false);
    }
  };

  // ============================================
  // PRINT
  // ============================================
  const handlePrint = async () => {
    if (printing) return; // ignore double taps

    // ✅ Guard: null household data
    if (!householdData) {
      Alert.alert("Error", "No household data available to print.");
      return;
    }

    if (!isConnected) {
      Alert.alert("No Printer", "Please connect to a printer first");
      return;
    }

    setPrinting(true);
    try {
      const payload = buildQRPayload();

      console.log("📊 Printing detailed QR label");
      console.log("Payload length:", payload.length);

      const success = await ThermalPrinterService.printHHQrCode(
        getPrintData(),
        payload,
      );

      if (success) {
        Alert.alert("Success", "QR Code printed successfully!", [
          {
            text: "OK",
            onPress: () => {
              if (onPrintSuccess) onPrintSuccess();
              onClose();
            },
          },
        ]);
      } else {
        Alert.alert(
          "Print Failed",
          ThermalPrinterService.getLastError() ||
            "Failed to print. Please check the printer connection.",
        );
        // Refresh the connection state in case the printer dropped
        ThermalPrinterService.checkConnection().then(setIsConnected);
      }
    } catch (error) {
      console.error("❌ Print error:", error);
      Alert.alert("Error", "Failed to print QR Code. Please try again.");
    } finally {
      setPrinting(false);
    }
  };

  // ============================================
  // RENDER — early exit if no household data
  // ============================================
  if (!householdData) {
    return (
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={onClose}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Print QR Code</Text>
              <TouchableOpacity onPress={onClose}>
                <Ionicons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>
            <View style={styles.emptyState}>
              <Ionicons name="alert-circle-outline" size={64} color="#ccc" />
              <Text style={styles.emptyStateTitle}>No household selected</Text>
              <Text style={styles.emptyStateText}>
                Please select a household to print its QR code.
              </Text>
              <TouchableOpacity
                style={styles.emptyStateButton}
                onPress={onClose}
                activeOpacity={0.8}
              >
                <Text style={styles.emptyStateButtonText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  }

  // ============================================
  // MAIN RENDER
  // ============================================
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Print QR Code</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color="#333" />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.modalBody}
            showsVerticalScrollIndicator={true}
            contentContainerStyle={styles.modalBodyContent}
          >
            {/* Household Summary */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>🏠 Household</Text>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Household #</Text>
                <Text style={styles.infoValue}>{getHouseholdNumber()}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Head of Family</Text>
                <Text style={styles.infoValue}>{getHeadOfFamily()}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Zone</Text>
                <Text style={styles.infoValue}>{getZoneName()}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Members</Text>
                <Text style={styles.infoValue}>{getMembersCount()}</Text>
              </View>
            </View>

            {/* QR Preview */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>📱 QR Code Preview</Text>

              <Text style={styles.qrPreviewText}>{labelLines[0]}</Text>
              <Text style={styles.qrPreviewText}>{labelLines[1]}</Text>
              <Text style={styles.qrPreviewText}>{labelLines[2]}</Text>

              <View style={styles.qrContainer}>
                <QRCode
                  value={previewPayload}
                  size={160}
                  color="#000"
                  backgroundColor="#fff"
                />
              </View>

              <Text style={styles.qrPreviewText}>{labelLines[3]}</Text>
              <Text style={styles.qrPreviewText}>{labelLines[4]}</Text>

              {/* Payload preview */}
              <View style={styles.payloadPreview}>
                <Text style={styles.payloadLabel}>
                  Payload ({previewPayload.length} characters)
                </Text>
                <Text style={styles.payloadText} numberOfLines={8}>
                  {previewPayload}
                </Text>
              </View>
            </View>

            {/* Printer Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>🖨️ Printer</Text>

              {!isConnected ? (
                <>
                  {hasSavedConnection && savedDeviceId && (
                    <View style={styles.savedConnectionContainer}>
                      <View style={styles.savedConnectionHeader}>
                        <Ionicons
                          name="save-outline"
                          size={20}
                          color="#FF9800"
                        />
                        <Text style={styles.savedConnectionText}>
                          Previously connected to:
                        </Text>
                      </View>
                      <Text style={styles.savedDeviceName}>
                        {savedDeviceName || "Niimbot B31"}
                      </Text>
                      <TouchableOpacity
                        style={styles.reconnectButton}
                        onPress={reconnectToSavedPrinter}
                        disabled={loading}
                      >
                        {loading ? (
                          <ActivityIndicator size="small" color="#fff" />
                        ) : (
                          <Text style={styles.reconnectButtonText}>
                            🔄 Reconnect
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  )}

                  <TouchableOpacity
                    style={styles.scanButton}
                    onPress={scanForPrinters}
                    disabled={scanning}
                  >
                    {scanning ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <>
                        <Ionicons name="bluetooth" size={20} color="#fff" />
                        <Text style={styles.scanButtonText}>
                          Scan for Printers
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>

                  {devices.length > 0 && (
                    <View style={styles.deviceList}>
                      <Text style={styles.deviceListTitle}>
                        Available Printers:
                      </Text>
                      {devices.map((device, index) => (
                        <TouchableOpacity
                          key={index}
                          style={[
                            styles.deviceItem,
                            device.isSaved && styles.deviceItemSaved,
                          ]}
                          onPress={() => connectToPrinter(device)}
                          disabled={loading}
                        >
                          <Ionicons name="print" size={20} color="#2E7D32" />
                          <View style={styles.deviceInfo}>
                            <Text style={styles.deviceName}>
                              {device.name}
                              {device.isSaved && " ⭐"}
                            </Text>
                            <Text style={styles.deviceAddress}>
                              {device.address}
                            </Text>
                          </View>
                          {loading && connectingAddress === device.address ? (
                            <ActivityIndicator size="small" color="#2E7D32" />
                          ) : (
                            <Ionicons
                              name="chevron-forward"
                              size={20}
                              color="#ccc"
                            />
                          )}
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  {!scanning && devices.length === 0 && !hasSavedConnection && (
                    <Text style={styles.hintText}>
                      Tap "Scan for Printers" to find your printer.
                    </Text>
                  )}
                </>
              ) : (
                <View style={styles.connectedContainer}>
                  <View style={styles.connectedHeader}>
                    <Ionicons
                      name="checkmark-circle"
                      size={24}
                      color="#4CAF50"
                    />
                    <Text style={styles.connectedText}>Connected to:</Text>
                  </View>
                  <Text style={styles.connectedDevice}>
                    {selectedDevice?.name ||
                      selectedDevice?.address ||
                      "Niimbot B31"}
                  </Text>

                  {printerStatus && (
                    <View style={styles.statusContainer}>
                      <View style={styles.statusRow}>
                        <Text style={styles.statusLabel}>Battery:</Text>
                        <Text style={styles.statusValue}>
                          {printerStatus.batteryPercent != null
                            ? `${printerStatus.batteryPercent}%`
                            : "N/A"}
                        </Text>
                      </View>
                      <View style={styles.statusRow}>
                        <Text style={styles.statusLabel}>Connected:</Text>
                        <Text style={styles.statusValue}>
                          {printerStatus.connected ? "✅ Yes" : "❌ No"}
                        </Text>
                      </View>
                    </View>
                  )}

                  <View style={styles.connectedActions}>
                    <TouchableOpacity
                      style={[styles.actionButton, styles.disconnectButton]}
                      onPress={disconnectPrinter}
                    >
                      <Ionicons name="bluetooth-off" size={18} color="#fff" />
                      <Text style={styles.actionButtonText}>Disconnect</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* Print Button */}
            <View style={styles.printButtonsContainer}>
              <TouchableOpacity
                style={[
                  styles.printButton,
                  styles.smallPrintButton,
                  (!isConnected || printing) && styles.printButtonDisabled,
                ]}
                onPress={handlePrint}
                disabled={!isConnected || printing}
              >
                {printing ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="print" size={20} color="#fff" />
                    <Text style={styles.printButtonText}>Print Now</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    backgroundColor: "#fff",
    borderRadius: 16,
    width: width * 0.92,
    height: height * 0.85,
    padding: 20,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
  },
  modalTitle: { fontSize: 20, fontWeight: "bold", color: "#1a1a1a" },
  modalBody: { flex: 1 },
  modalBodyContent: { paddingBottom: 20 },
  section: {
    marginBottom: 16,
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: "#EEEEEE",
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#333",
    marginBottom: 10,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#F5F5F5",
  },
  infoLabel: { fontSize: 14, color: "#666" },
  infoValue: { fontSize: 14, color: "#1a1a1a", fontWeight: "500" },
  qrContainer: {
    alignItems: "center",
    padding: 12,
    backgroundColor: "#fff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    marginTop: 8,
  },
  qrPreviewText: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
    textAlign: "center",
  },
  payloadPreview: {
    marginTop: 12,
    backgroundColor: "#F5F5F5",
    borderRadius: 8,
    padding: 10,
  },
  payloadLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#666",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  payloadText: {
    fontSize: 10,
    color: "#333",
    fontFamily: "monospace",
  },
  savedConnectionContainer: {
    backgroundColor: "#FFF3E0",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#FFE0B2",
  },
  savedConnectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  savedConnectionText: { fontSize: 13, color: "#666" },
  savedDeviceName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1a1a1a",
    marginTop: 4,
    marginLeft: 28,
  },
  reconnectButton: {
    backgroundColor: "#FF9800",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 6,
    marginTop: 8,
    alignItems: "center",
  },
  reconnectButtonText: { color: "#fff", fontSize: 14, fontWeight: "500" },
  scanButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2E7D32",
    paddingVertical: 14,
    borderRadius: 8,
    gap: 8,
  },
  scanButtonText: { color: "#fff", fontSize: 16, fontWeight: "500" },
  deviceList: { marginTop: 12 },
  deviceListTitle: { fontSize: 14, color: "#666", marginBottom: 8 },
  deviceItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: "#FAFAFA",
    borderRadius: 6,
    marginBottom: 6,
    gap: 12,
  },
  deviceItemSaved: {
    backgroundColor: "#FFF3E0",
    borderWidth: 1,
    borderColor: "#FFE0B2",
  },
  deviceInfo: { flex: 1 },
  deviceName: { fontSize: 14, fontWeight: "500", color: "#1a1a1a" },
  deviceAddress: { fontSize: 12, color: "#999" },
  hintText: {
    fontSize: 13,
    color: "#999",
    textAlign: "center",
    marginTop: 12,
    lineHeight: 20,
  },
  connectedContainer: {
    backgroundColor: "#E8F5E9",
    borderRadius: 8,
    padding: 12,
  },
  connectedHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  connectedText: { fontSize: 14, color: "#333" },
  connectedDevice: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1a1a1a",
    marginTop: 4,
    marginLeft: 32,
  },
  statusContainer: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.06)",
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 2,
  },
  statusLabel: { fontSize: 12, color: "#666" },
  statusValue: { fontSize: 12, color: "#1a1a1a", fontWeight: "500" },
  connectedActions: { flexDirection: "row", marginTop: 12, gap: 8 },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    flex: 1,
    gap: 4,
  },
  disconnectButton: { backgroundColor: "#F44336" },
  actionButtonText: { color: "#fff", fontSize: 12, fontWeight: "500" },
  printButtonsContainer: { flexDirection: "row", gap: 10, marginTop: 8 },
  printButton: {
    flex: 1,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 8,
    gap: 4,
    minHeight: 60,
  },
  smallPrintButton: { backgroundColor: "#2E7D32" },
  printButtonDisabled: {
    backgroundColor: "#A5D6A7",
    opacity: 0.6,
  },
  printButtonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },

  // ✅ New — empty state styles
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#666",
    marginTop: 16,
  },
  emptyStateText: {
    fontSize: 14,
    color: "#999",
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
  },
  emptyStateButton: {
    marginTop: 24,
    backgroundColor: "#2E7D32",
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 8,
  },
  emptyStateButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
});

export default QRCodePrintModal;
