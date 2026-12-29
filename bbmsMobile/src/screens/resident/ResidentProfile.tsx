// src/screens/resident/ResidentProfile.tsx

import React, { useState, useCallback, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  ActivityIndicator,
  Share,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  StatusBar,
  Switch,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useAuth } from "../../context/AuthContext";
import residentApi from "../../api/residents";
import BiometricService from "../../services/BiometricService";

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

const CIVIL_STATUSES = ["Single", "Married", "Widow", "Legally Separated"];

interface ResidentProfileData {
  id: number;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  full_name: string;
  phone_number: string | null;
  gender: "Male" | "Female";
  citizenship: string;
  birth_date: string;
  age: number;
  place_of_birth: string;
  civil_status: "Single" | "Married" | "Widow" | "Legally Separated";
  voter_status: "Registered Local" | "Registered_Outside" | "Not Registered";
  occupation: string | null;
  monthly_income: number | string | null;
  education_attainment: string;
  status: string;
  households?: any[];
}

interface EditProfileData {
  phone_number: string;
  occupation: string;
  monthly_income: string;
  education_attainment: string;
  civil_status: string;
}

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

const formatCurrency = (amount: number | string | null | undefined): string => {
  if (amount === null || amount === undefined || amount === "") return "Not provided";
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (isNaN(num)) return "Not provided";
  return "₱" + num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
};

const formatAge = (age: number | string | null | undefined): string => {
  if (age === null || age === undefined) return "N/A";
  return `${age} years old`;
};

/* ---------- small building blocks ---------- */

const Row: React.FC<{ label: string; value?: string | null; last?: boolean }> = ({
  label,
  value,
  last,
}) => (
  <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={styles.rowValue}>{value || "N/A"}</Text>
  </View>
);

const Section: React.FC<{
  id: string;
  title: string;
  icon: any;
  color: string;
  open: boolean;
  onToggle: (id: string) => void;
  children: React.ReactNode;
}> = ({ id, title, icon, color, open, onToggle, children }) => (
  <View style={styles.section}>
    <TouchableOpacity
      style={styles.sectionHead}
      onPress={() => onToggle(id)}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={title}
    >
      <View style={[styles.sectionIcon, { backgroundColor: color + "22" }]}>
        <Ionicons name={icon} size={19} color={color} />
      </View>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color={C.muted} />
    </TouchableOpacity>
    {open && <View style={styles.sectionBody}>{children}</View>}
  </View>
);

const ResidentProfile: React.FC<{ navigation: any }> = ({ navigation }) => {
  const {
    user,
    isBiometricEnabled,
    setBiometricEnabled,
  } = useAuth();
  const insets = useSafeAreaInsets();

  const [profile, setProfile] = useState<ResidentProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedSection, setExpandedSection] = useState<string | null>("personal");

  // Edit sheet state
  const [showEditModal, setShowEditModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState<EditProfileData>({
    phone_number: "",
    occupation: "",
    monthly_income: "",
    education_attainment: "",
    civil_status: "Single",
  });

  // Biometric state
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricLabel, setBiometricLabel] = useState("Biometric unlock");
  const [togglingBiometric, setTogglingBiometric] = useState(false);

  // --------------------------------------------
  // Detect biometric capability on mount
  // --------------------------------------------
  useEffect(() => {
    (async () => {
      const available = await BiometricService.isAvailable();
      const label = await BiometricService.getLabel();
      setBiometricAvailable(available);
      setBiometricLabel(label);
    })();
  }, []);

  // --------------------------------------------
  // Profile fetch (cache-first via the profile endpoint)
  // --------------------------------------------
  const fetchProfile = useCallback(async () => {
    try {
      const response = await residentApi.getProfile();

      let profileData: any = null;
      if (response && response.data) {
        profileData = response.data;
      } else if (response) {
        profileData = response;
      }

      if (profileData) {
        setProfile(profileData);
        setEditForm({
          phone_number: profileData.phone_number || "",
          occupation: profileData.occupation || "",
          monthly_income: profileData.monthly_income
            ? String(profileData.monthly_income)
            : "",
          education_attainment: profileData.education_attainment || "",
          civil_status: profileData.civil_status || "Single",
        });
      }
    } catch (error: any) {
      console.error("Error fetching profile:", error);
      Alert.alert("Error", "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchProfile();
    }, [fetchProfile]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchProfile();
    setRefreshing(false);
  };

  const toggleSection = (section: string) => {
    setExpandedSection((current) => (current === section ? null : section));
  };

  // --------------------------------------------
  // Save profile edits
  // --------------------------------------------
  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      const updateData = {
        phone_number: editForm.phone_number,
        occupation: editForm.occupation,
        monthly_income: editForm.monthly_income
          ? parseFloat(editForm.monthly_income)
          : null,
        education_attainment: editForm.education_attainment,
        civil_status: editForm.civil_status,
      };

      await residentApi.updateProfile(updateData);

      Alert.alert("Saved", "Your profile was updated.");
      setShowEditModal(false);
      await fetchProfile();
    } catch (error: any) {
      console.error("Error updating profile:", error);
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to update profile",
      );
    } finally {
      setSaving(false);
    }
  };

  // --------------------------------------------
  // Biometric toggle
  // --------------------------------------------
  const handleToggleBiometric = async () => {
    setTogglingBiometric(true);
    try {
      await setBiometricEnabled(!isBiometricEnabled);
      Alert.alert(
        "Saved",
        !isBiometricEnabled
          ? `${biometricLabel} unlock is now on.`
          : `${biometricLabel} unlock is now off.`,
      );
    } catch (err: any) {
      Alert.alert(
        "Couldn't change setting",
        err.message || "Please try again.",
      );
    } finally {
      setTogglingBiometric(false);
    }
  };

  // --------------------------------------------
  // Share
  // --------------------------------------------
  const handleShare = async () => {
    if (!profile) return;

    const households = profile.households ?? [];

    try {
      const content = `
========================================
      RESIDENT PROFILE
========================================

Name: ${profile.full_name}
Gender: ${profile.gender}
Birth Date: ${profile.birth_date
          ? new Date(profile.birth_date).toLocaleDateString()
          : "N/A"
        }
Age: ${profile.age || "N/A"}
Civil Status: ${profile.civil_status}
Citizenship: ${profile.citizenship}

CONTACT
----------------------------------------
Phone: ${profile.phone_number || "N/A"}

ADDRESS
----------------------------------------
${households.length > 0
          ? households
            .map(
              (h: any) =>
                `${h.household_number} - ${h.address?.street || "N/A"}, ${h.address?.barangay_zone?.name || "N/A"
                }`,
            )
            .join("\n")
          : "No household information"
        }

PROFESSIONAL
----------------------------------------
Occupation: ${profile.occupation || "N/A"}
Monthly Income: ${formatCurrency(profile.monthly_income)}
Education: ${profile.education_attainment || "N/A"}

Voter Status: ${profile.voter_status}
Status: ${profile.status?.toUpperCase() || "Active"}
      `;

      await Share.share({
        message: content,
        title: `Resident Profile - ${profile.full_name}`,
      });
    } catch (error) {
      console.error("Error sharing profile:", error);
    }
  };

  // --------------------------------------------
  // Loading + not found states
  // --------------------------------------------
  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: C.ink }]}>
        <StatusBar barStyle="light-content" backgroundColor={C.ink} />
        <ActivityIndicator size="large" color={C.mango} />
        <Text style={styles.loadingText}>Loading your profile</Text>
      </View>
    );
  }

  if (!profile) {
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
          <Ionicons name="person-outline" size={40} color={C.muted} />
          <Text style={styles.errorTitle}>Profile not found</Text>
          <Text style={styles.errorNote}>We couldn't load your details.</Text>
          <TouchableOpacity style={styles.retry} onPress={fetchProfile}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const fullName =
    profile.full_name || `${profile.first_name} ${profile.last_name}`;
  const initials =
    `${profile.first_name?.[0] || ""}${profile.last_name?.[0] || ""}`.toUpperCase();
  const household = profile.households?.[0];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.mango}
            colors={[C.ink]}
            progressViewOffset={insets.top}
          />
        }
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
            <Text style={styles.screenTitle}>My profile</Text>
            <TouchableOpacity
              onPress={handleShare}
              style={styles.iconButton}
              accessibilityLabel="Share profile"
            >
              <Ionicons name="share-outline" size={22} color={C.mango} />
            </TouchableOpacity>
          </View>

          <View style={styles.identity}>
            <View style={styles.monogram}>
              <Text style={styles.monogramText}>{initials || "R"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={3}>
                {fullName}
              </Text>
              <View style={styles.tagRow}>
                <View style={styles.tag}>
                  <Text style={styles.tagText}>
                    {profile.status || "Active"}
                  </Text>
                </View>
                <View style={styles.tag}>
                  <Text style={styles.tagText}>{profile.gender}</Text>
                </View>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={styles.editButton}
            onPress={() => setShowEditModal(true)}
            accessibilityLabel="Edit your details"
          >
            <Ionicons name="create-outline" size={18} color={C.ink} />
            <Text style={styles.editButtonText}>Edit my details</Text>
          </TouchableOpacity>
        </View>

        {/* ---------- Record sections ---------- */}
        <View style={styles.sections}>
          <Section
            id="personal"
            title="Personal information"
            icon="person-outline"
            color={C.inkSoft}
            open={expandedSection === "personal"}
            onToggle={toggleSection}
          >
            <Row label="First name" value={profile.first_name} />
            {!!profile.middle_name && (
              <Row label="Middle name" value={profile.middle_name} />
            )}
            <Row label="Last name" value={profile.last_name} />
            {!!profile.suffix && <Row label="Suffix" value={profile.suffix} />}
            <Row label="Gender" value={profile.gender} />
            <Row label="Birth date" value={formatDate(profile.birth_date)} />
            <Row label="Age" value={formatAge(profile.age)} />
            <Row label="Place of birth" value={profile.place_of_birth} />
            <Row label="Civil status" value={profile.civil_status} />
            <Row label="Citizenship" value={profile.citizenship} />
            <Row label="Voter status" value={profile.voter_status} last />
          </Section>

          <Section
            id="contact"
            title="Contact and household"
            icon="call-outline"
            color={C.green}
            open={expandedSection === "contact"}
            onToggle={toggleSection}
          >
            <Row
              label="Phone number"
              value={profile.phone_number || "Not provided"}
            />
            <Row
              label="Email"
              value={user?.email || "Not provided"}
              last={!household}
            />

            {!!household && (
              <>
                <Text style={styles.subTitle}>Household</Text>
                <Row label="Household" value={household.household_number} />
                <Row label="Zone" value={household.address?.barangay_zone?.name} />
                <Row label="Street" value={household.address?.street} />
                <Row
                  label="Relationship"
                  value={household.pivot?.relationship_to_household}
                  last={!household.pivot?.is_primary}
                />
                {!!household.pivot?.is_primary && (
                  <View style={[styles.row, { borderBottomWidth: 0 }]}>
                    <Text style={styles.rowLabel}>Role</Text>
                    <View style={styles.headTag}>
                      <Text style={styles.headTagText}>Head of family</Text>
                    </View>
                  </View>
                )}
              </>
            )}
          </Section>

          <Section
            id="professional"
            title="Work and education"
            icon="briefcase-outline"
            color="#B7791F"
            open={expandedSection === "professional"}
            onToggle={toggleSection}
          >
            <Row
              label="Occupation"
              value={profile.occupation || "Not provided"}
            />
            <Row
              label="Monthly income"
              value={formatCurrency(profile.monthly_income)}
            />
            <Row
              label="Education"
              value={profile.education_attainment || "Not provided"}
              last
            />
          </Section>

          {/* ✅ NEW: Security section with biometric toggle */}
          <Section
            id="security"
            title="Security"
            icon="finger-print-outline"
            color={C.green}
            open={expandedSection === "security"}
            onToggle={toggleSection}
          >
            {biometricAvailable ? (
              <View style={styles.biometricRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.biometricTitle}>
                    Unlock with {biometricLabel.toLowerCase()}
                  </Text>
                  <Text style={styles.biometricSub}>
                    Ask for a fingerprint or face scan every time you open
                    the app. Your biometric data never leaves your device.
                  </Text>
                </View>
                {togglingBiometric ? (
                  <ActivityIndicator size="small" color={C.ink} />
                ) : (
                  <Switch
                    value={isBiometricEnabled}
                    onValueChange={handleToggleBiometric}
                    trackColor={{ false: C.line, true: C.inkSoft }}
                    thumbColor={isBiometricEnabled ? C.mango : "#FFFFFF"}
                  />
                )}
              </View>
            ) : (
              <View style={styles.biometricUnavailable}>
                <Ionicons
                  name="information-circle-outline"
                  size={18}
                  color={C.muted}
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.biometricUnavailableText}>
                  This device doesn't have biometrics set up. Add a
                  fingerprint or face in your device settings to enable
                  this option.
                </Text>
              </View>
            )}
          </Section>

          <Section
            id="account"
            title="Account"
            icon="shield-checkmark-outline"
            color={C.muted}
            open={expandedSection === "account"}
            onToggle={toggleSection}
          >
            <Row label="Email" value={user?.email} />
            <Row
              label="Account status"
              value={user?.account_status?.toUpperCase() || "ACTIVE"}
            />
            <Row
              label="First login"
              value={user?.is_first_login ? "No" : "Yes"}
            />
            <Row
              label="Last login"
              value={
                user?.last_login_at ? formatDate(user.last_login_at) : "N/A"
              }
              last
            />
          </Section>
        </View>

        {/* ---------- Shortcuts ---------- */}
        <View style={styles.links}>
          <TouchableOpacity
            style={styles.link}
            onPress={() => navigation.navigate("RequestStatus")}
            accessibilityRole="button"
          >
            <Ionicons name="document-text-outline" size={22} color={C.ink} />
            <Text style={styles.linkText}>My requests</Text>
            <Ionicons name="chevron-forward" size={20} color={C.muted} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.link}
            onPress={() => navigation.navigate("Compliance")}
            accessibilityRole="button"
          >
            <Ionicons name="checkbox-outline" size={22} color={C.ink} />
            <Text style={styles.linkText}>Compliance checklist</Text>
            <Ionicons name="chevron-forward" size={20} color={C.muted} />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* ---------- Edit sheet ---------- */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEditModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
            <View style={styles.handle} />
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Edit my details</Text>
              <TouchableOpacity
                onPress={() => setShowEditModal(false)}
                style={styles.iconButton}
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={24} color={C.ink} />
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 440 }}
            >
              <Text style={styles.inputLabel}>Phone number</Text>
              <TextInput
                value={editForm.phone_number}
                onChangeText={(t) =>
                  setEditForm({ ...editForm, phone_number: t })
                }
                style={styles.input}
                keyboardType="phone-pad"
                placeholder="e.g., 09123456789"
                placeholderTextColor="#98A7B1"
              />

              <Text style={styles.inputLabel}>Occupation</Text>
              <TextInput
                value={editForm.occupation}
                onChangeText={(t) =>
                  setEditForm({ ...editForm, occupation: t })
                }
                style={styles.input}
                placeholder="e.g., Teacher, Driver"
                placeholderTextColor="#98A7B1"
              />

              <Text style={styles.inputLabel}>Monthly income (₱)</Text>
              <TextInput
                value={editForm.monthly_income}
                onChangeText={(t) =>
                  setEditForm({ ...editForm, monthly_income: t })
                }
                style={styles.input}
                keyboardType="numeric"
                placeholder="0.00"
                placeholderTextColor="#98A7B1"
              />

              <Text style={styles.inputLabel}>Education</Text>
              <TextInput
                value={editForm.education_attainment}
                onChangeText={(t) =>
                  setEditForm({ ...editForm, education_attainment: t })
                }
                style={styles.input}
                placeholder="e.g., College graduate"
                placeholderTextColor="#98A7B1"
              />

              <Text style={styles.inputLabel}>Civil status</Text>
              <View style={styles.chips}>
                {CIVIL_STATUSES.map((status) => {
                  const selected = editForm.civil_status === status;
                  return (
                    <TouchableOpacity
                      key={status}
                      style={[styles.chip, selected && styles.chipSelected]}
                      onPress={() =>
                        setEditForm({ ...editForm, civil_status: status })
                      }
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selected && styles.chipTextSelected,
                        ]}
                      >
                        {status}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={[styles.sheetBtn, styles.sheetBtnOutline]}
                onPress={() => setShowEditModal(false)}
                disabled={saving}
              >
                <Text style={styles.sheetBtnOutlineText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.sheetBtn, styles.sheetBtnPrimary, { flex: 1.4 }]}
                onPress={handleSaveProfile}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.sheetBtnPrimaryText}>Save changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  loadingText: { marginTop: 14, fontSize: 15, color: "#B9C8D2" },
  iconButton: { padding: 6 },

  errorTitle: { fontSize: 17, fontWeight: "600", color: C.text, marginTop: 12 },
  errorNote: { fontSize: 14, color: C.muted, marginTop: 4 },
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
    paddingBottom: 22,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topBar: { flexDirection: "row", alignItems: "center", marginBottom: 18 },
  screenTitle: {
    flex: 1,
    marginLeft: 6,
    fontSize: 17,
    fontWeight: "600",
    color: "#fff",
  },
  identity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 4,
  },
  monogram: {
    width: 72,
    height: 72,
    borderRadius: 14,
    backgroundColor: C.mango,
    alignItems: "center",
    justifyContent: "center",
  },
  monogramText: {
    fontFamily: SERIF,
    fontSize: 30,
    fontWeight: "700",
    color: C.ink,
  },
  name: {
    fontFamily: SERIF,
    fontSize: 26,
    lineHeight: 31,
    fontWeight: "700",
    color: "#fff",
  },
  tagRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  tag: {
    borderWidth: 1.5,
    borderColor: "#6F8A9E",
    borderRadius: 6,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  tagText: { fontSize: 12, fontWeight: "700", color: "#D5E0E8" },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 18,
    marginHorizontal: 4,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: C.mango,
  },
  editButtonText: { fontSize: 15, fontWeight: "800", color: C.ink },

  /* sections */
  sections: { paddingHorizontal: 16, paddingTop: 20, gap: 10 },
  section: { backgroundColor: C.pass, borderRadius: 14, overflow: "hidden" },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
  },
  sectionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    flex: 1,
    fontFamily: SERIF,
    fontSize: 17,
    fontWeight: "700",
    color: C.text,
  },
  sectionBody: { paddingHorizontal: 16, paddingBottom: 6 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  rowLabel: { fontSize: 13, color: C.muted, flexShrink: 0 },
  rowValue: {
    flex: 1,
    marginLeft: 16,
    textAlign: "right",
    fontSize: 14,
    fontWeight: "600",
    color: C.text,
  },
  subTitle: {
    fontFamily: SERIF,
    fontSize: 15,
    fontWeight: "700",
    color: C.text,
    marginTop: 16,
    marginBottom: 2,
  },
  headTag: {
    borderWidth: 1.5,
    borderColor: C.green,
    borderRadius: 6,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  headTagText: { fontSize: 12, fontWeight: "800", color: C.green },

  /* biometric */
  biometricRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
  },
  biometricTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: C.text,
  },
  biometricSub: {
    fontSize: 12,
    color: C.muted,
    marginTop: 3,
    lineHeight: 17,
  },
  biometricUnavailable: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: 14,
  },
  biometricUnavailableText: {
    flex: 1,
    fontSize: 13,
    color: C.muted,
    lineHeight: 19,
  },

  /* links */
  links: { paddingHorizontal: 16, paddingTop: 20, gap: 10 },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: C.line,
  },
  linkText: { flex: 1, fontSize: 15, fontWeight: "600", color: C.text },

  /* edit sheet */
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15,42,61,0.55)",
  },
  sheet: {
    backgroundColor: C.pass,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.line,
    marginBottom: 10,
  },
  sheetHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  sheetTitle: {
    fontFamily: SERIF,
    fontSize: 22,
    fontWeight: "700",
    color: C.text,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: C.muted,
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    borderWidth: 1.5,
    borderColor: C.line,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 15,
    color: C.text,
    backgroundColor: "#fff",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingBottom: 4 },
  chip: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: C.line,
    backgroundColor: "#fff",
  },
  chipSelected: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontSize: 14, fontWeight: "600", color: C.text },
  chipTextSelected: { color: "#fff" },
  sheetActions: { flexDirection: "row", gap: 10, marginTop: 18 },
  sheetBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetBtnOutline: { borderWidth: 1.5, borderColor: C.line },
  sheetBtnOutlineText: { fontSize: 15, fontWeight: "700", color: C.ink },
  sheetBtnPrimary: { backgroundColor: C.ink },
  sheetBtnPrimaryText: { fontSize: 15, fontWeight: "800", color: "#fff" },
});

export default ResidentProfile;