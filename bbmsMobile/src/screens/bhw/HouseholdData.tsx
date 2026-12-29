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
import { Card, Divider, Badge, Button } from "react-native-paper";
import { Ionicons } from "@expo/vector-icons";
import QRCode from "react-native-qrcode-svg";
import { OfflineData } from "../../services/OfflineData";

interface HouseholdDataProps {
  navigation: any;
  route?: {
    params?: {
      householdId?: number;
    };
  };
}

// ---------- helpers ----------

const STATUS_COLORS: Record<string, string> = {
  active: "#4CAF50",
  approved: "#4CAF50",
  pending: "#F9A825",
  saved: "#757575",
  rejected: "#F44336",
  inactive: "#F44336",
};

const statusColor = (s?: string | null) =>
  STATUS_COLORS[String(s ?? "").toLowerCase()] ?? "#757575";

const capitalize = (s?: string | null) =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : "N/A";

const isTrue = (v: any) => v === true || v === 1 || v === "1";

/** null / undefined = the question was never answered */
const yesNo = (v: any) =>
  v === null || v === undefined ? "Not recorded" : isTrue(v) ? "Yes" : "No";

const peso = (v: any) =>
  v === null || v === undefined || v === "" || isNaN(Number(v))
    ? "N/A"
    : `₱${Number(v).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

const fmtDate = (d?: string | null) => {
  if (!d) return "N/A";
  const x = new Date(d);
  return isNaN(x.getTime())
    ? d
    : x.toLocaleDateString("en-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
};

/** Census records, newest first (the API orders them) */
const censusList = (h: any): any[] => h?.census_records ?? h?.censusRecords ?? [];

const sectorTags = (r: any): string[] => {
  const tags: string[] = [];
  if (isTrue(r?.PSC_with_disability))
    tags.push(r?.pwd_type ? `PWD (${r.pwd_type})` : "PWD");
  if (isTrue(r?.is_solo_parent)) tags.push("Solo parent");
  if (isTrue(r?.is_4ps_beneficiary)) tags.push("4Ps");
  if (isTrue(r?.is_indigenous)) tags.push("IP");
  if (isTrue(r?.is_indigent)) tags.push("Indigent");
  return tags;
};

const InfoRow: React.FC<{ label: string; value: any }> = ({ label, value }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>
      {value === null || value === undefined || value === "" ? "N/A" : String(value)}
    </Text>
  </View>
);

const HouseholdData: React.FC<HouseholdDataProps> = ({ navigation, route }) => {
  const householdId = route?.params?.householdId || 0;
  const [loading, setLoading] = useState(true);
  const [household, setHousehold] = useState<any>(null);
  const [expandedSections, setExpandedSections] = useState<string[]>([
    "basic",
    "address",
    "members",
    "census",
  ]);

  useEffect(() => {
    fetchHouseholdData();
  }, []);

  const fetchHouseholdData = async () => {
    try {
      const detail: any = await OfflineData.getHouseholdDetail(householdId);
      setHousehold(detail?.data ?? detail);
    } catch (error) {
      console.error("Error fetching household data:", error);
      Alert.alert("Error", "Failed to load household data");
    } finally {
      setLoading(false);
    }
  };

  const toggleSection = (section: string) => {
    setExpandedSections((prev) =>
      prev.includes(section)
        ? prev.filter((s) => s !== section)
        : [...prev, section],
    );
  };

  const handlePrint = () => {
    Alert.alert("Print", "Sending to printer...");
  };

  const handleShare = async () => {
    try {
      const content = generateHouseholdSummary(household);
      await Share.share({
        message: content,
        title: `Household ${household.household_number}`,
      });
    } catch (error) {
      console.error("Error sharing:", error);
    }
  };

  const generateHouseholdSummary = (h: any) => {
    return `
HOUSEHOLD INFORMATION
========================================
Household Number: ${h.household_number}
Tracking Number: ${h.household_tracking_number}
Zone: ${h.address?.barangay_zone?.name || "N/A"}
Street: ${h.address?.street || "N/A"}

RESIDENTS (${h.residents?.length || 0})
========================================
${h.residents
  ?.map(
    (r: any, i: number) =>
      `${i + 1}. ${r.full_name}
     Role: ${r.pivot?.relationship_to_household || "N/A"}
     Status: ${r.pivot?.status || "N/A"}`,
  )
  .join("\n\n")}

Total Household Members: ${h.residents?.length || 0}
${censusSummary(h)}    `;
  };

  const censusSummary = (h: any) => {
    const c = censusList(h)[0];
    if (!c) return "";
    const e = c.household_environment;
    const food = (c.food_production_types || []).map((t: any) => t.name).join(", ");
    return `
LATEST CENSUS (${c.census_year}) - ${c.data_status || "N/A"}
========================================
Census Date: ${fmtDate(c.census_date)}
Monthly Income: ${peso(c.monthly_income)}
${
  e
    ? `Toilet: ${e.toilet_type}
Water Source: ${e.water_source}
Garbage Disposal: ${e.garbage_disposal}
Tenure: ${e.tenure_status}
Dwelling: ${e.type_of_dwelling_unit}
Electricity: ${yesNo(e.has_electricity)}
Family Planning: ${yesNo(e.couple_practices_family_planning)}
Iodized Salt: ${e.uses_iodized_salt}
OSY / ISY: ${e.OSY_count} / ${e.ISY_count}
`
    : ""
}Food Production: ${food || "None recorded"}
`;
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2E7D32" />
          <Text style={styles.loadingText}>Loading household data...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!household) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Ionicons
            name="alert-circle-outline"
            size={64}
            color="#ccc"
          />
          <Text style={styles.errorText}>Household not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  const allCensus = censusList(household);
  const latestCensus: any = allCensus[0];
  const pastCensus = allCensus.slice(1);
  const env: any = latestCensus?.household_environment;

  // Real QR: the public household link, falling back to the same JSON
  // payload the QR Management screen prints.
  const qrValue: string =
    household.qr_url ||
    JSON.stringify({
      household_id: household.id,
      household_number: household.household_number,
      tracking_number: household.household_tracking_number,
    });

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Household Data</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity onPress={handleShare} style={styles.headerAction}>
            <Ionicons name="share-outline" size={22} color="#2E7D32" />
          </TouchableOpacity>
          <TouchableOpacity onPress={handlePrint} style={styles.headerAction}>
            <Ionicons name="print-outline" size={22} color="#2E7D32" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.content}>
        {/* Household ID Card */}
        <Card style={styles.idCard}>
          <Card.Content>
            <View style={styles.idHeader}>
              <View>
                <Text style={styles.idTitle}>Household</Text>
                <Text style={styles.idNumber}>
                  {household.household_number}
                </Text>
              </View>
              <Badge
                style={[
                  styles.idBadge,
                  { backgroundColor: statusColor(household.status) },
                ]}
              >
                {capitalize(household.status || "active")}
              </Badge>
            </View>
            <Text style={styles.idTracking}>
              Tracking: {household.household_tracking_number}
            </Text>
          </Card.Content>
        </Card>

        {/* Basic Information */}
        <Card style={styles.sectionCard}>
          <TouchableOpacity
            style={styles.sectionHeader}
            onPress={() => toggleSection("basic")}
          >
            <Text style={styles.sectionTitle}>Basic Information</Text>
            <Ionicons
              name={
                expandedSections.includes("basic")
                  ? "chevron-up"
                  : "chevron-down"
              }
              size={24}
              color="#666"
            />
          </TouchableOpacity>
          {expandedSections.includes("basic") && (
            <Card.Content>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Household Number</Text>
                <Text style={styles.infoValue}>
                  {household.household_number}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Tracking Number</Text>
                <Text style={styles.infoValue}>
                  {household.household_tracking_number}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Total Members</Text>
                <Text style={styles.infoValue}>
                  {household.residents?.length || 0}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Census Records</Text>
                <Text style={styles.infoValue}>
                  {household.census_records?.length || 0}
                </Text>
              </View>
            </Card.Content>
          )}
        </Card>

        {/* Address Information */}
        <Card style={styles.sectionCard}>
          <TouchableOpacity
            style={styles.sectionHeader}
            onPress={() => toggleSection("address")}
          >
            <Text style={styles.sectionTitle}>Address Information</Text>
            <Ionicons
              name={
                expandedSections.includes("address")
                  ? "chevron-up"
                  : "chevron-down"
              }
              size={24}
              color="#666"
            />
          </TouchableOpacity>
          {expandedSections.includes("address") && (
            <Card.Content>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Zone</Text>
                <Text style={styles.infoValue}>
                  {household.address?.barangay_zone?.name || "N/A"}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Street</Text>
                <Text style={styles.infoValue}>
                  {household.address?.street || "N/A"}
                </Text>
              </View>
              {household.geotag && (
                <View style={styles.geotagInfo}>
                  <Ionicons name="location" size={16} color="#2E7D32" />
                  <Text style={styles.geotagText}>
                    {household.geotag.latitude}, {household.geotag.longitude}
                  </Text>
                </View>
              )}
            </Card.Content>
          )}
        </Card>

        {/* Members */}
        <Card style={styles.sectionCard}>
          <TouchableOpacity
            style={styles.sectionHeader}
            onPress={() => toggleSection("members")}
          >
            <Text style={styles.sectionTitle}>
              Members ({household.residents?.length || 0})
            </Text>
            <Ionicons
              name={
                expandedSections.includes("members")
                  ? "chevron-up"
                  : "chevron-down"
              }
              size={24}
              color="#666"
            />
          </TouchableOpacity>
          {expandedSections.includes("members") && (
            <Card.Content>
              {household.residents?.map((resident: any, index: number) => (
                <View key={resident.id}>
                  <View style={styles.memberItem}>
                    <View style={styles.memberInfo}>
                      <Text style={styles.memberName}>
                        {resident.full_name}
                      </Text>
                      <Text style={styles.memberRole}>
                        {resident.pivot?.relationship_to_household || "N/A"}
                        {isTrue(resident.pivot?.is_primary) && " (Primary)"}
                        {resident.age !== undefined && resident.age !== null
                          ? ` • ${resident.age} yrs`
                          : ""}
                        {resident.pivot?.start_date
                          ? ` • since ${fmtDate(resident.pivot.start_date)}`
                          : ""}
                      </Text>
                      {sectorTags(resident).length > 0 && (
                        <View style={styles.tagRow}>
                          {sectorTags(resident).map((tag) => (
                            <View key={tag} style={styles.tag}>
                              <Text style={styles.tagText}>{tag}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                    <Badge
                      style={[
                        styles.memberStatus,
                        {
                          backgroundColor:
                            resident.pivot?.status === "active"
                              ? "#4CAF50"
                              : "#F44336",
                        },
                      ]}
                    >
                      {resident.pivot?.status || "N/A"}
                    </Badge>
                  </View>
                  {index < household.residents.length - 1 && (
                    <Divider style={styles.memberDivider} />
                  )}
                </View>
              ))}
            </Card.Content>
          )}
        </Card>

        {/* Census */}
        <Card style={styles.sectionCard}>
          <TouchableOpacity
            style={styles.sectionHeader}
            onPress={() => toggleSection("census")}
          >
            <Text style={styles.sectionTitle}>
              Census{latestCensus ? ` (${latestCensus.census_year})` : ""}
            </Text>
            <Ionicons
              name={
                expandedSections.includes("census")
                  ? "chevron-up"
                  : "chevron-down"
              }
              size={24}
              color="#666"
            />
          </TouchableOpacity>
          {expandedSections.includes("census") && (
            <Card.Content>
              {!latestCensus ? (
                <Text style={styles.emptyText}>No census record yet.</Text>
              ) : (
                <>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Status</Text>
                    <Badge
                      style={{
                        backgroundColor: statusColor(latestCensus.data_status),
                      }}
                    >
                      {latestCensus.data_status || "N/A"}
                    </Badge>
                  </View>
                  <InfoRow
                    label="Census Date"
                    value={fmtDate(latestCensus.census_date)}
                  />
                  <InfoRow
                    label="Monthly Income"
                    value={peso(latestCensus.monthly_income)}
                  />

                  {env ? (
                    <>
                      <Divider style={styles.memberDivider} />
                      <InfoRow label="Toilet" value={env.toilet_type} />
                      <InfoRow label="Water Source" value={env.water_source} />
                      <InfoRow
                        label="Garbage Disposal"
                        value={env.garbage_disposal}
                      />
                      <InfoRow label="Tenure Status" value={env.tenure_status} />
                      <InfoRow
                        label="Dwelling Unit"
                        value={env.type_of_dwelling_unit}
                      />
                      <InfoRow
                        label="Electricity"
                        value={yesNo(env.has_electricity)}
                      />
                      <InfoRow
                        label="Family Planning"
                        value={yesNo(env.couple_practices_family_planning)}
                      />
                      <InfoRow
                        label="Uses Iodized Salt"
                        value={env.uses_iodized_salt}
                      />
                      <InfoRow label="OSY Count" value={env.OSY_count} />
                      <InfoRow label="ISY Count" value={env.ISY_count} />
                    </>
                  ) : (
                    <Text style={styles.emptyText}>
                      No living-conditions data recorded.
                    </Text>
                  )}

                  <Divider style={styles.memberDivider} />
                  <Text style={styles.infoLabel}>Food Production</Text>
                  {(latestCensus.food_production_types || []).length > 0 ? (
                    <View style={styles.tagRow}>
                      {latestCensus.food_production_types.map((t: any) => (
                        <View key={t.id} style={styles.tag}>
                          <Text style={styles.tagText}>{t.name}</Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.emptyText}>None recorded</Text>
                  )}

                  {pastCensus.length > 0 && (
                    <>
                      <Divider style={styles.memberDivider} />
                      <Text style={styles.infoLabel}>Earlier records</Text>
                      {pastCensus.map((c: any) => (
                        <View key={c.id} style={styles.infoRow}>
                          <Text style={styles.infoValue}>
                            {c.census_year} • {fmtDate(c.census_date)}
                          </Text>
                          <Badge
                            style={{ backgroundColor: statusColor(c.data_status) }}
                          >
                            {c.data_status || "N/A"}
                          </Badge>
                        </View>
                      ))}
                    </>
                  )}
                </>
              )}
            </Card.Content>
          )}
        </Card>

        {/* QR Code */}
        <Card style={styles.qrCard}>
          <Card.Content>
            <View style={styles.qrContainer}>
              <View style={styles.qrFrame}>
                <QRCode
                  value={qrValue}
                  size={140}
                  color="#1a1a1a"
                  backgroundColor="#fff"
                />
              </View>
              <Text style={styles.qrText}>Scan to view household data</Text>
              <Button
                mode="outlined"
                onPress={() => navigation.navigate("QRManagement")}
                style={styles.qrButton}
              >
                {household.geotag?.qr_generated_at ? "Manage QR Code" : "Generate QR Code"}
              </Button>
            </View>
          </Card.Content>
        </Card>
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
  headerActions: {
    flexDirection: "row",
    gap: 12,
  },
  headerAction: {
    padding: 4,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  idCard: {
    backgroundColor: "#E8F5E9",
    marginBottom: 16,
    elevation: 2,
  },
  idHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  idTitle: {
    fontSize: 12,
    color: "#666",
  },
  idNumber: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#1a1a1a",
  },
  idBadge: {
    backgroundColor: "#2E7D32",
  },
  idTracking: {
    fontSize: 14,
    color: "#666",
    marginTop: 4,
  },
  sectionCard: {
    marginBottom: 12,
    backgroundColor: "#fff",
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1a1a1a",
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  infoLabel: {
    fontSize: 14,
    color: "#666",
  },
  infoValue: {
    fontSize: 14,
    color: "#1a1a1a",
    fontWeight: "500",
  },
  geotagInfo: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    gap: 8,
  },
  geotagText: {
    fontSize: 12,
    color: "#666",
    fontFamily: "monospace",
  },
  memberItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 14,
    fontWeight: "500",
    color: "#1a1a1a",
  },
  memberRole: {
    fontSize: 12,
    color: "#666",
    marginTop: 2,
  },
  memberStatus: {
    marginLeft: 8,
  },
  memberDivider: {
    marginVertical: 4,
  },
  qrCard: {
    marginBottom: 40,
    backgroundColor: "#fff",
    elevation: 2,
  },
  qrContainer: {
    alignItems: "center",
    paddingVertical: 16,
  },
  qrFrame: {
    padding: 10,
    backgroundColor: "#fff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  emptyText: {
    fontSize: 13,
    color: "#999",
    fontStyle: "italic",
    paddingVertical: 4,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
  },
  tag: {
    backgroundColor: "#E8F5E9",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  tagText: {
    fontSize: 12,
    color: "#2E7D32",
    fontWeight: "600",
  },
  qrPlaceholder: {
    width: 120,
    height: 120,
    backgroundColor: "#E8F5E9",
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  qrText: {
    fontSize: 14,
    color: "#666",
    marginTop: 12,
  },
  qrButton: {
    marginTop: 12,
    borderColor: "#2E7D32",
  },
});

export default HouseholdData;