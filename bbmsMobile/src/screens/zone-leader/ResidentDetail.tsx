// src/screens/zone-leader/ResidentDetail.tsx

import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Share,
  StatusBar,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import zoneApi from "../../api/zone";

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
const SEAFOAM = "#5CC8A1";

const SERIF = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "serif",
}) as string;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
interface ResidentDetailProps {
  navigation: any;
  route: {
    params: {
      residentId: number;
    };
  };
}

const computeAge = (birthDate?: string | null): number | null => {
  if (!birthDate) return null;
  const birth = new Date(birthDate);
  if (isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const monthDiff = now.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 ? age : null;
};

const formatDate = (value?: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  if (isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

const formatIncome = (value: any): string | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isNaN(n) ? `₱${value}` : `₱${n.toLocaleString("en-US")}`;
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* A single labelled value. Missing values read as "Not provided". */
const Field: React.FC<{
  label: string;
  value?: string | number | null;
  last?: boolean;
}> = ({ label, value, last }) => {
  const missing = value === null || value === undefined || value === "";
  return (
    <View style={[styles.field, !last && styles.fieldDivider]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text
        style={[styles.fieldValue, missing && styles.fieldValueMissing]}
      >
        {missing ? "Not provided" : value}
      </Text>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */
const ResidentDetail: React.FC<ResidentDetailProps> = ({
  navigation,
  route,
}) => {
  const { residentId } = route.params;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [resident, setResident] = useState<any>(null);

  const fetchResidentDetail = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const response = await zoneApi.getResidentDetail(residentId);
      setResident(response?.data || response || null);
    } catch (error: any) {
      console.error("Error fetching resident detail:", error);
      setFailed(true);
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to load resident details",
      );
    } finally {
      setLoading(false);
    }
  }, [residentId]);

  useEffect(() => {
    fetchResidentDetail();
  }, [fetchResidentDetail]);

  /* ---------------------------------------------------------------- */
  /* Shared top bar                                                    */
  /* ---------------------------------------------------------------- */
  const fullName = resident
    ? resident.full_name ||
    `${resident.first_name || ""} ${resident.last_name || ""}`.trim()
    : "";

  const handleShare = async () => {
    if (!resident) return;
    const show = (v: any) => (v ? String(v) : "Not provided");
    try {
      const message = [
        "Resident information",
        `Name: ${show(fullName)}`,
        `Gender: ${show(resident.gender)}`,
        `Birth date: ${show(formatDate(resident.birth_date))}`,
        `Civil status: ${show(resident.civil_status)}`,
        `Household: ${show(resident.household_number)}`,
        `Zone: ${show(resident.zone_name)}`,
        `Status: ${capitalize(resident.status || "active")}`,
      ].join("\n");

      await Share.share({
        message,
        title: `Resident ${fullName || "details"}`,
      });
    } catch (error) {
      console.error("Error sharing:", error);
    }
  };

  const renderTopBar = (showShare: boolean) => (
    <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
      <TouchableOpacity
        onPress={() => navigation.goBack()}
        style={styles.topButton}
      >
        <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
      </TouchableOpacity>
      <Text style={styles.topTitle}>Resident record</Text>
      {showShare ? (
        <TouchableOpacity onPress={handleShare} style={styles.topButton}>
          <Ionicons name="share-outline" size={22} color={SEAFOAM} />
        </TouchableOpacity>
      ) : (
        <View style={styles.topButtonSpacer} />
      )}
    </View>
  );

  /* ---------------------------------------------------------------- */
  /* Loading and error states                                          */
  /* ---------------------------------------------------------------- */
  if (loading) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={PINE} />
        {renderTopBar(false)}
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={PINE} />
          <Text style={styles.centeredText}>Loading resident</Text>
        </View>
      </View>
    );
  }

  if (!resident) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={PINE} />
        {renderTopBar(false)}
        <View style={styles.centered}>
          <Ionicons name="person-outline" size={44} color={MUTED} />
          <Text style={styles.errorTitle}>
            {failed ? "Couldn't load this resident" : "Resident not found"}
          </Text>
          <Text style={styles.errorSubtitle}>
            {failed
              ? "Check your connection and try again."
              : "This record may have been removed."}
          </Text>
          <View style={styles.errorActions}>
            {failed && (
              <TouchableOpacity
                style={styles.primaryButtonSmall}
                onPress={fetchResidentDetail}
              >
                <Text style={styles.primaryButtonSmallText}>Try again</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.secondaryButtonSmall}
              onPress={() => navigation.goBack()}
            >
              <Text style={styles.secondaryButtonSmallText}>Go back</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  /* ---------------------------------------------------------------- */
  /* Loaded                                                            */
  /* ---------------------------------------------------------------- */
  const age =
    resident.age !== null && resident.age !== undefined && resident.age !== ""
      ? resident.age
      : computeAge(resident.birth_date);

  const subline = [
    resident.gender || null,
    age !== null && age !== undefined ? `${age} years old` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const status = (resident.status || "active").toLowerCase();
  const isActive = status === "active";

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={PINE} />
      <View style={[styles.topBackdrop, { height: insets.top + 160 }]} />

      {renderTopBar(true)}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        {/* Profile */}
        <View style={styles.hero}>
          <View style={styles.monogram}>
            <Text style={styles.monogramText}>
              {(fullName.charAt(0) || "R").toUpperCase()}
            </Text>
          </View>
          <View style={styles.heroText}>
            <Text style={styles.heroName} numberOfLines={2}>
              {fullName || "Unknown"}
            </Text>
            {!!subline && <Text style={styles.heroSubline}>{subline}</Text>}
            <View
              style={[
                styles.statusTag,
                isActive ? styles.statusTagActive : styles.statusTagInactive,
              ]}
            >
              {isActive && <View style={styles.statusDot} />}
              <Text
                style={[
                  styles.statusTagText,
                  isActive
                    ? styles.statusTagTextActive
                    : styles.statusTagTextInactive,
                ]}
              >
                {capitalize(status)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <Text style={styles.sectionTitle}>Personal information</Text>
          <View style={styles.sheet}>
            <Field label="Full name" value={fullName} />
            <Field label="Gender" value={resident.gender} />
            <Field label="Birth date" value={formatDate(resident.birth_date)} />
            <Field label="Age" value={age} />
            <Field label="Civil status" value={resident.civil_status} />
            <Field label="Citizenship" value={resident.citizenship} last />
          </View>

          <Text style={styles.sectionTitle}>Contact and location</Text>
          <View style={styles.sheet}>
            <Field label="Phone number" value={resident.phone_number} />
            <Field label="Household" value={resident.household_number} />
            <Field label="Zone" value={resident.zone_name} />
            <Field label="Address" value={resident.address} last />
          </View>

          <Text style={styles.sectionTitle}>Other details</Text>
          <View style={styles.sheet}>
            <Field label="Occupation" value={resident.occupation} />
            <Field
              label="Education"
              value={resident.education_attainment}
            />
            <Field label="Voter status" value={resident.voter_status} />
            <Field
              label="Monthly income"
              value={formatIncome(resident.monthly_income)}
              last
            />
          </View>
        </View>
      </ScrollView>

      {/* Primary action stays in reach while scrolling */}
      <View style={[styles.actionBar, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity
          style={styles.primaryButton}
          activeOpacity={0.85}
          onPress={() =>
            navigation.navigate("ClearanceGeneration", {
              residentId: resident.id,
              residentName: fullName,
            })
          }
        >
          <Ionicons name="document-text-outline" size={20} color="#FFFFFF" />
          <Text style={styles.primaryButtonText}>Generate clearance</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: MIST },
  topBackdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: PINE,
  },

  /* Top bar */
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: PINE,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  topButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: PINE_SOFT,
    alignItems: "center",
    justifyContent: "center",
  },
  topButtonSpacer: { width: 40, height: 40 },
  topTitle: {
    flex: 1,
    marginHorizontal: 12,
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  /* Loading and error */
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  centeredText: { marginTop: 12, fontSize: 14, color: MUTED },
  errorTitle: {
    fontFamily: SERIF,
    fontSize: 18,
    fontWeight: "700",
    color: INK,
    marginTop: 14,
    textAlign: "center",
  },
  errorSubtitle: {
    fontSize: 13,
    color: MUTED,
    marginTop: 6,
    textAlign: "center",
  },
  errorActions: { flexDirection: "row", gap: 10, marginTop: 20 },
  primaryButtonSmall: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: PINE,
  },
  primaryButtonSmallText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  secondaryButtonSmall: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: LINE,
    backgroundColor: SURFACE,
  },
  secondaryButtonSmallText: { color: INK, fontSize: 13, fontWeight: "600" },

  /* Hero */
  hero: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PINE,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 30,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 12,
  },
  monogram: {
    width: 76,
    height: 76,
    borderRadius: 22,
    backgroundColor: PINE_SOFT,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 16,
  },
  monogramText: {
    fontFamily: SERIF,
    fontSize: 34,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  heroText: { flex: 1 },
  heroName: {
    fontFamily: SERIF,
    fontSize: 26,
    lineHeight: 31,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  heroSubline: { fontSize: 14, color: "#C9DDD4", marginTop: 4 },

  statusTag: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusTagActive: { backgroundColor: PINE_SOFT },
  statusTagInactive: { backgroundColor: "#FBE9E5" },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: SEAFOAM,
  },
  statusTagText: { fontSize: 12, fontWeight: "600" },
  statusTagTextActive: { color: "#FFFFFF" },
  statusTagTextInactive: { color: "#A8341F" },

  /* Body */
  body: { paddingHorizontal: 16, paddingTop: 24 },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: "700",
    color: INK,
    marginBottom: 10,
    marginTop: 4,
  },
  sheet: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: LINE,
    paddingHorizontal: 16,
    marginBottom: 22,
  },
  field: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 13,
  },
  fieldDivider: { borderBottomWidth: 1, borderBottomColor: LINE },
  fieldLabel: { fontSize: 13, color: MUTED, width: 118 },
  fieldValue: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    color: INK,
    textAlign: "right",
  },
  fieldValueMissing: {
    color: MUTED,
    fontWeight: "400",
    fontStyle: "italic",
    fontSize: 14,
  },

  /* Action bar */
  actionBar: {
    backgroundColor: SURFACE,
    borderTopWidth: 1,
    borderTopColor: LINE,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    borderRadius: 14,
    backgroundColor: PINE,
  },
  primaryButtonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
});

export default ResidentDetail;