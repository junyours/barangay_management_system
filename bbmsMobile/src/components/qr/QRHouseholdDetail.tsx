// src/components/qr/QRHouseholdDetail.tsx

import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

interface QRHouseholdDetailProps {
  household: any;
  onClose: () => void;
  onCloseAll: () => void;
}

// ============================================
// HELPERS — all null-safe
// ============================================

const safeString = (v: any, fallback = "N/A"): string => {
  if (v === null || v === undefined) return fallback;
  if (typeof v === "string") return v.trim() || fallback;
  if (typeof v === "number") return String(v);
  return fallback;
};

const formatCurrency = (value: any): string => {
  if (value === null || value === undefined || value === "") return "N/A";
  const num = typeof value === "string" ? parseFloat(value) : value;
  if (isNaN(num)) return "N/A";
  return `₱${num.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const getInitials = (name: any): string => {
  if (!name || typeof name !== "string") return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const formatDate = (value: any): string => {
  if (!value) return "N/A";
  try {
    const d = new Date(value);
    if (isNaN(d.getTime())) return "N/A";
    return d.toLocaleDateString("en-PH", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return "N/A";
  }
};

// ============================================
// COMPONENT
// ============================================

const QRHouseholdDetail: React.FC<QRHouseholdDetailProps> = ({
  household,
  onClose,
  onCloseAll,
}) => {
  // ✅ Guard: nothing below runs if household is null
  if (!household) {
    return (
      <Modal visible animationType="slide" onRequestClose={onClose}>
        <SafeAreaView style={styles.container}>
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} style={styles.headerBtn}>
              <Ionicons name="arrow-back" size={22} color="#1a1a1a" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Household Details</Text>
            <TouchableOpacity onPress={onCloseAll} style={styles.headerBtn}>
              <Ionicons name="close" size={22} color="#1a1a1a" />
            </TouchableOpacity>
          </View>

          <View style={styles.emptyContainer}>
            <Ionicons name="alert-circle-outline" size={64} color="#ccc" />
            <Text style={styles.emptyTitle}>Household not found</Text>
            <Text style={styles.emptyMessage}>
              The scanned QR code doesn't match any household record.
            </Text>
            <TouchableOpacity style={styles.emptyButton} onPress={onClose}>
              <Ionicons name="scan-outline" size={18} color="#fff" />
              <Text style={styles.emptyButtonText}>Scan Again</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    );
  }

  // ✅ Everything below is now safe — household exists
  const members: any[] = Array.isArray(household.members)
    ? household.members
    : [];
  const census = household.census ?? null;
  const geotag = household.geotag ?? null;

  const householdNumber = safeString(household.household_number);
  const trackingNumber = safeString(household.tracking_number);
  const status = safeString(household.status, "active");
  const headOfFamily = safeString(household.head_of_family, "Unknown");
  const address = household.address ?? {};
  const zone = safeString(address.zone);
  const street = safeString(address.street);
  const totalMembers =
    typeof household.total_members === "number"
      ? household.total_members
      : members.length;

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.headerBtn}>
            <Ionicons name="arrow-back" size={22} color="#1a1a1a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Household Details</Text>
          <TouchableOpacity onPress={onCloseAll} style={styles.headerBtn}>
            <Ionicons name="close" size={22} color="#1a1a1a" />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentPad}
          showsVerticalScrollIndicator={false}
        >
          {/* HERO */}
          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View style={styles.heroIcon}>
                <Ionicons name="home" size={28} color="#fff" />
              </View>
              <View style={styles.heroInfo}>
                <Text style={styles.heroNumber}>{householdNumber}</Text>
                <Text style={styles.heroTracking}>
                  Tracking: {trackingNumber}
                </Text>
              </View>
              <View
                style={[
                  styles.statusBadge,
                  {
                    backgroundColor:
                      status.toLowerCase() === "active" ? "#4CAF50" : "#FF9800",
                  },
                ]}
              >
                <Text style={styles.statusBadgeText}>
                  {status.toUpperCase()}
                </Text>
              </View>
            </View>

            <View style={styles.heroDivider} />

            <View style={styles.heroGrid}>
              <View style={styles.heroGridItem}>
                <Ionicons name="location" size={16} color="#fff" />
                <Text style={styles.heroGridLabel}>Zone</Text>
                <Text style={styles.heroGridValue} numberOfLines={1}>
                  {zone}
                </Text>
              </View>
              <View style={styles.heroGridItem}>
                <Ionicons name="map" size={16} color="#fff" />
                <Text style={styles.heroGridLabel}>Street</Text>
                <Text style={styles.heroGridValue} numberOfLines={1}>
                  {street}
                </Text>
              </View>
              <View style={styles.heroGridItem}>
                <Ionicons name="people" size={16} color="#fff" />
                <Text style={styles.heroGridLabel}>Members</Text>
                <Text style={styles.heroGridValue}>{totalMembers}</Text>
              </View>
            </View>
          </View>

          {/* HEAD OF FAMILY */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="star" size={18} color="#FF9800" />
              <Text style={styles.sectionTitle}>Head of Family</Text>
            </View>
            <View style={styles.headCard}>
              <View style={styles.headAvatar}>
                <Text style={styles.headAvatarText}>
                  {getInitials(headOfFamily)}
                </Text>
              </View>
              <Text style={styles.headName}>{headOfFamily}</Text>
            </View>
          </View>

          {/* MEMBERS */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Ionicons name="people" size={18} color="#2196F3" />
              <Text style={styles.sectionTitle}>
                Household Members ({members.length})
              </Text>
            </View>

            {members.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No members recorded</Text>
              </View>
            ) : (
              members.map((m: any, idx: number) => {
                const mName = safeString(m?.name, "Unknown");
                const mRel = safeString(m?.relationship);
                const mGender = safeString(m?.gender);
                const mAge =
                  m?.age !== null && m?.age !== undefined ? m.age : null;
                const mOcc = m?.occupation ? String(m.occupation) : null;

                return (
                  <View
                    key={m?.id ?? idx}
                    style={[
                      styles.memberRow,
                      idx === 0 && styles.memberRowFirst,
                    ]}
                  >
                    <View
                      style={[
                        styles.memberAvatar,
                        m?.is_primary && styles.memberAvatarPrimary,
                      ]}
                    >
                      <Text
                        style={[
                          styles.memberAvatarText,
                          m?.is_primary && styles.memberAvatarTextPrimary,
                        ]}
                      >
                        {getInitials(mName)}
                      </Text>
                    </View>
                    <View style={styles.memberInfo}>
                      <View style={styles.memberNameRow}>
                        <Text style={styles.memberName}>{mName}</Text>
                        {m?.is_primary && (
                          <View style={styles.primaryBadge}>
                            <Text style={styles.primaryBadgeText}>HEAD</Text>
                          </View>
                        )}
                      </View>
                      <View style={styles.memberMeta}>
                        <Text style={styles.memberMetaText}>{mRel}</Text>
                        <Text style={styles.memberMetaDot}>•</Text>
                        <Text style={styles.memberMetaText}>{mGender}</Text>
                        {mAge !== null && (
                          <>
                            <Text style={styles.memberMetaDot}>•</Text>
                            <Text style={styles.memberMetaText}>
                              {mAge} yrs
                            </Text>
                          </>
                        )}
                      </View>
                      {mOcc ? (
                        <Text style={styles.memberOcc}>{mOcc}</Text>
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </View>

          {/* CENSUS */}
          {census && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="clipboard" size={18} color="#9C27B0" />
                <Text style={styles.sectionTitle}>
                  Census ({safeString(census.year)})
                </Text>
              </View>
              <View style={styles.infoCard}>
                <InfoRow label="Census Date" value={formatDate(census.date)} />
                <InfoRow
                  label="Monthly Income"
                  value={formatCurrency(census.monthly_income)}
                />
                <InfoRow
                  label="Toilet Type"
                  value={safeString(census.toilet_type)}
                />
                <InfoRow
                  label="Water Source"
                  value={safeString(census.water_source)}
                />
                <InfoRow
                  label="Garbage Disposal"
                  value={safeString(census.garbage_disposal)}
                />
                <InfoRow
                  label="Data Status"
                  value={safeString(census.data_status)}
                  valueStyle={{
                    color:
                      census.data_status === "Approved"
                        ? "#4CAF50"
                        : census.data_status === "Pending"
                          ? "#FF9800"
                          : "#666",
                    fontWeight: "700",
                  }}
                />
              </View>
            </View>
          )}

          {/* GEOTAG */}
          {geotag && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="pin" size={18} color="#FF5722" />
                <Text style={styles.sectionTitle}>Location</Text>
              </View>
              <View style={styles.infoCard}>
                <InfoRow
                  label="Latitude"
                  value={
                    geotag.latitude !== null && geotag.latitude !== undefined
                      ? Number(geotag.latitude).toFixed(6)
                      : "N/A"
                  }
                  mono
                />
                <InfoRow
                  label="Longitude"
                  value={
                    geotag.longitude !== null && geotag.longitude !== undefined
                      ? Number(geotag.longitude).toFixed(6)
                      : "N/A"
                  }
                  mono
                />
              </View>
            </View>
          )}

          <TouchableOpacity
            style={styles.scanAnotherBtn}
            onPress={onClose}
            activeOpacity={0.8}
          >
            <Ionicons name="scan-outline" size={20} color="#fff" />
            <Text style={styles.scanAnotherText}>Scan Another QR Code</Text>
          </TouchableOpacity>

          <View style={{ height: 24 }} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

// ============================================
// INFO ROW
// ============================================

const InfoRow: React.FC<{
  label: string;
  value: string;
  mono?: boolean;
  valueStyle?: any;
}> = ({ label, value, mono, valueStyle }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text
      style={[styles.infoValue, mono && styles.infoValueMono, valueStyle]}
      numberOfLines={2}
    >
      {value}
    </Text>
  </View>
);

// ============================================
// STYLES
// ============================================

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F7FA" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#E8ECF0",
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    color: "#1a1a1a",
    textAlign: "center",
  },
  content: { flex: 1 },
  contentPad: { padding: 16 },

  // Empty
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#666",
    marginTop: 16,
  },
  emptyMessage: {
    fontSize: 13,
    color: "#999",
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
  },
  emptyButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 20,
    backgroundColor: "#2E7D32",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  emptyButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },

  // Hero
  heroCard: {
    backgroundColor: "#2E7D32",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    elevation: 4,
    shadowColor: "#2E7D32",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  heroTop: { flexDirection: "row", alignItems: "center" },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "rgba(255,255,255,0.18)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  heroInfo: { flex: 1 },
  heroNumber: {
    fontSize: 20,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 0.3,
  },
  heroTracking: {
    fontSize: 12,
    color: "rgba(255,255,255,0.75)",
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#fff",
    letterSpacing: 0.4,
  },
  heroDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.18)",
    marginVertical: 12,
  },
  heroGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  heroGridItem: { alignItems: "center", flex: 1 },
  heroGridLabel: {
    fontSize: 10,
    color: "rgba(255,255,255,0.7)",
    marginTop: 4,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  heroGridValue: {
    fontSize: 12,
    fontWeight: "700",
    color: "#fff",
    marginTop: 2,
    textAlign: "center",
  },

  // Sections
  section: { marginBottom: 16 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1a1a1a",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  // Head
  headCard: {
    backgroundColor: "#FFF8E1",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#FFE082",
  },
  headAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FF9800",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  headAvatarText: { color: "#fff", fontSize: 16, fontWeight: "800" },
  headName: { flex: 1, fontSize: 16, fontWeight: "700", color: "#1a1a1a" },

  // Members
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#F0F2F5",
  },
  memberRowFirst: {
    borderTopWidth: 0,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#E3F2FD",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  memberAvatarPrimary: { backgroundColor: "#FF9800" },
  memberAvatarText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#2196F3",
  },
  memberAvatarTextPrimary: { color: "#fff" },
  memberInfo: { flex: 1 },
  memberNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  memberName: { fontSize: 14, fontWeight: "600", color: "#1a1a1a" },
  primaryBadge: {
    backgroundColor: "#FF9800",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  primaryBadgeText: {
    color: "#fff",
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  memberMeta: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
    gap: 4,
  },
  memberMetaText: { fontSize: 12, color: "#666" },
  memberMetaDot: { fontSize: 12, color: "#ccc" },
  memberOcc: {
    fontSize: 11,
    color: "#999",
    fontStyle: "italic",
    marginTop: 2,
  },

  // Info
  infoCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F5F5F5",
  },
  infoLabel: { fontSize: 13, color: "#666", flex: 1 },
  infoValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1a1a1a",
    textAlign: "right",
    flex: 1,
  },
  infoValueMono: { fontFamily: "monospace", fontSize: 12 },

  // Empty
  emptyCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
  },
  emptyText: { color: "#999", fontSize: 13 },

  // Scan another
  scanAnotherBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#2E7D32",
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 8,
    elevation: 2,
    shadowColor: "#2E7D32",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  scanAnotherText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
});

export default QRHouseholdDetail;
