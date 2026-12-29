import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Share,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Divider, Badge } from "react-native-paper";
import { Ionicons } from "@expo/vector-icons";
import residentApi from "../../api/residents";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

interface ClearanceViewProps {
  navigation: any;
  route?: {
    params?: {
      clearanceId?: number;
    };
  };
}

const ClearanceView: React.FC<ClearanceViewProps> = ({ navigation, route }) => {
  const clearanceId = route?.params?.clearanceId || 0;
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [clearance, setClearance] = useState<any>(null);

  useEffect(() => {
    fetchClearance();
  }, []);

  const fetchClearance = async () => {
    try {
      const response = await residentApi.getClearance(clearanceId);
      setClearance(response.data);
    } catch (error) {
      console.error("Error fetching clearance:", error);
      Alert.alert("Error", "Failed to load clearance");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const content = generateClearanceContent(clearance);
      const fileName = `clearance_${clearance.reference_number}.txt`;
      const filePath = `${FileSystem.documentDirectory}${fileName}`;

      await FileSystem.writeAsStringAsync(filePath, content);

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(filePath);
      } else {
        Alert.alert("Error", "Sharing is not available");
      }
    } catch (error) {
      console.error("Error downloading clearance:", error);
      Alert.alert("Error", "Failed to download clearance");
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    try {
      const content = generateClearanceContent(clearance);
      await Share.share({
        message: content,
        title: `Zone Leader Clearance ${clearance.reference_number}`,
      });
    } catch (error) {
      console.error("Error sharing clearance:", error);
    }
  };

  const generateClearanceContent = (c: any) => {
    return `
========================================
      ZONE LEADER CLEARANCE
========================================

Reference Number: ${c.reference_number}
Date Issued: ${new Date(c.issued_at).toLocaleDateString()}
Valid Until: ${new Date(c.valid_until).toLocaleDateString()}

RESIDENT INFORMATION
----------------------------------------
Name: ${c.resident_name}
Address: ${c.resident_address}
Zone: ${c.zone}

CLEARANCE DETAILS
----------------------------------------
Purpose: ${c.purpose}
Status: ${c.status.toUpperCase()}
Amount: ₱${c.amount.toFixed(2)}

ISSUED BY
----------------------------------------
Zone Leader: ${c.zone_leader_name}
Barangay Captain: ${c.barangay_captain}

========================================
This clearance is valid for one year
from the date of issuance.
========================================
    `;
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2E7D32" />
          <Text style={styles.loadingText}>Loading clearance...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!clearance) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Ionicons name="alert-circle-outline" size={64} color="#ccc" />
          <Text style={styles.errorText}>Clearance not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Zone Leader Clearance</Text>
        <TouchableOpacity onPress={handleShare} style={styles.shareButton}>
          <Ionicons name="share-outline" size={24} color="#2E7D32" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        <Card style={styles.clearanceCard}>
          <Card.Content>
            {/* Header */}
            <View style={styles.clearanceHeader}>
              <Text style={styles.clearanceTitle}>ZONE LEADER CLEARANCE</Text>
              <View style={styles.referenceContainer}>
                <Text style={styles.referenceLabel}>Reference:</Text>
                <Text style={styles.referenceValue}>
                  {clearance.reference_number}
                </Text>
              </View>
            </View>

            <Divider style={styles.divider} />

            {/* Resident Info */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Resident Information</Text>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Name:</Text>
                <Text style={styles.infoValue}>{clearance.resident_name}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Address:</Text>
                <Text style={styles.infoValue}>
                  {clearance.resident_address}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Zone:</Text>
                <Text style={styles.infoValue}>{clearance.zone}</Text>
              </View>
            </View>

            <Divider style={styles.divider} />

            {/* Clearance Details */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Clearance Details</Text>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Purpose:</Text>
                <Text style={styles.infoValue}>{clearance.purpose}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Status:</Text>
                <Badge
                  style={[
                    styles.statusBadge,
                    {
                      backgroundColor:
                        clearance.status === "approved"
                          ? "#4CAF50"
                          : clearance.status === "pending"
                            ? "#FF9800"
                            : "#F44336",
                    },
                  ]}
                >
                  {clearance.status.toUpperCase()}
                </Badge>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Amount:</Text>
                <Text style={styles.amountValue}>
                  ₱{clearance.amount.toFixed(2)}
                </Text>
              </View>
            </View>

            <Divider style={styles.divider} />

            {/* Dates */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Validity</Text>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Issued Date:</Text>
                <Text style={styles.infoValue}>
                  {new Date(clearance.issued_at).toLocaleDateString()}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Valid Until:</Text>
                <Text style={styles.infoValue}>
                  {new Date(clearance.valid_until).toLocaleDateString()}
                </Text>
              </View>
            </View>

            <Divider style={styles.divider} />

            {/* Issued By */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Issued By</Text>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Zone Leader:</Text>
                <Text style={styles.infoValue}>
                  {clearance.zone_leader_name}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Barangay Captain:</Text>
                <Text style={styles.infoValue}>
                  {clearance.barangay_captain}
                </Text>
              </View>
            </View>

            {/* QR Code Placeholder */}
            <View style={styles.qrContainer}>
              <View style={styles.qrPlaceholder}>
                <Ionicons name="qr-code" size={80} color="#2E7D32" />
              </View>
              <Text style={styles.qrText}>Scan to verify clearance</Text>
            </View>
          </Card.Content>
        </Card>

        {/* Actions */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleDownload}
            disabled={downloading}
          >
            <Ionicons
              name={downloading ? "time-outline" : "download-outline"}
              size={24}
              color="#fff"
            />
            <Text style={styles.actionButtonText}>
              {downloading ? "Downloading..." : "Download PDF"}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.printButton]}
            onPress={() => Alert.alert("Print", "Sending to printer...")}
          >
            <Ionicons name="print-outline" size={24} color="#fff" />
            <Text style={styles.actionButtonText}>Print</Text>
          </TouchableOpacity>
        </View>

        {clearance.status === "pending" && (
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => {
              Alert.alert(
                "Cancel Clearance",
                "Are you sure you want to cancel this clearance request?",
                [
                  { text: "No", style: "cancel" },
                  {
                    text: "Yes",
                    style: "destructive",
                    onPress: async () => {
                      try {
                        await residentApi.cancelClearance(clearance.id);
                        navigation.goBack();
                      } catch (error) {
                        Alert.alert("Error", "Failed to cancel clearance");
                      }
                    },
                  },
                ],
              );
            }}
          >
            <Ionicons name="close-circle-outline" size={20} color="#F44336" />
            <Text style={styles.cancelButtonText}>Cancel Request</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F5F5",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: "#666",
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  errorText: {
    fontSize: 16,
    color: "#999",
    marginTop: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1a1a1a",
    flex: 1,
    marginLeft: 12,
  },
  shareButton: {
    padding: 4,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  clearanceCard: {
    backgroundColor: "#fff",
    elevation: 2,
    padding: 16,
  },
  clearanceHeader: {
    alignItems: "center",
    marginBottom: 16,
  },
  clearanceTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#1a1a1a",
    letterSpacing: 1,
  },
  referenceContainer: {
    flexDirection: "row",
    marginTop: 8,
  },
  referenceLabel: {
    fontSize: 14,
    color: "#666",
  },
  referenceValue: {
    fontSize: 14,
    fontWeight: "500",
    color: "#1a1a1a",
    marginLeft: 8,
  },
  divider: {
    marginVertical: 12,
  },
  section: {
    marginVertical: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#666",
    marginBottom: 8,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
  },
  infoLabel: {
    fontSize: 14,
    color: "#666",
  },
  infoValue: {
    fontSize: 14,
    color: "#1a1a1a",
    fontWeight: "500",
    flex: 1,
    textAlign: "right",
    marginLeft: 16,
  },
  statusBadge: {
    alignSelf: "flex-end",
  },
  amountValue: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#2E7D32",
  },
  qrContainer: {
    alignItems: "center",
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#E0E0E0",
  },
  qrPlaceholder: {
    width: 100,
    height: 100,
    backgroundColor: "#E8F5E9",
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  qrText: {
    fontSize: 12,
    color: "#999",
    marginTop: 8,
  },
  actionsContainer: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2E7D32",
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
  },
  printButton: {
    backgroundColor: "#2196F3",
  },
  actionButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "500",
  },
  cancelButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#F44336",
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 12,
    marginBottom: 40,
    gap: 8,
  },
  cancelButtonText: {
    color: "#F44336",
    fontSize: 16,
    fontWeight: "500",
  },
});

export default ClearanceView;
