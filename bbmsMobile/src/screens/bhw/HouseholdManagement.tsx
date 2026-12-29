// src/screens/bhw/HouseholdManagement.tsx

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  FlatList,
  StatusBar,
  TextInput as RNTextInput,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Button,
  Searchbar,
  TextInput,
  RadioButton,
  Switch,
} from "react-native-paper";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import householdApi from "../../api/households";
import residentApi from "../../api/residents";
import DataCacheService from "../../services/DataCacheService";
import { useOffline } from "../../context/OfflineContext";
import { OfflineData } from "../../services/OfflineData";
import { OfflineActions, shouldQueue } from "../../services/OfflineActions";
import QRScanner from "../../components/qr/QRScanner";

// ============================================
// DESIGN TOKENS
// ============================================

const C = {
  ink: "#0E3B33",
  inkSoft: "#1B5246",
  mint: "#D3E9DE",
  paper: "#F2F5F2",
  surface: "#FFFFFF",
  marigold: "#F4B63F",
  marigoldInk: "#4A3300",
  text: "#14211D",
  muted: "#62736C",
  line: "#E1E8E3",
  danger: "#C0392B",
};

type StatusFilter = "all" | "active" | "pending";

const getStatusMeta = (
  status?: string,
): { label: string; bg: string; fg: string } => {
  const s = (status || "").toLowerCase();
  if (s === "active") return { label: "Active", bg: "#DDF1E4", fg: "#1F6B40" };
  if (s === "pending")
    return { label: "Pending", bg: "#FCEBC5", fg: "#6B4A00" };
  if (!s || s === "n/a") return { label: "No status", bg: C.line, fg: C.muted };
  return {
    label: s.charAt(0).toUpperCase() + s.slice(1),
    bg: "#FBDAD7",
    fg: "#9B2C25",
  };
};

// One dot per member (up to 6), like tally marks
const MemberDots: React.FC<{ count: number }> = ({ count }) => {
  if (count <= 0) {
    return (
      <View style={styles.dotsRow}>
        <View style={[styles.dot, styles.dotEmpty]} />
      </View>
    );
  }
  const shown = Math.min(count, 6);
  return (
    <View style={styles.dotsRow}>
      {Array.from({ length: shown }).map((_, i) => (
        <View key={i} style={styles.dot} />
      ))}
      {count > 6 && <Text style={styles.dotsMore}>+{count - 6}</Text>}
    </View>
  );
};

const FactRow: React.FC<{ label: string; value: string; last?: boolean }> = ({
  label,
  value,
  last,
}) => (
  <View style={[styles.factRow, !last && styles.factRowBorder]}>
    <Text style={styles.factLabel}>{label}</Text>
    <Text style={styles.factValue} numberOfLines={2}>
      {value}
    </Text>
  </View>
);

// ============================================
// ADD RESIDENT MODAL
// ============================================

interface AddResidentModalProps {
  visible: boolean;
  householdId: number;
  householdNumber: string;
  onClose: () => void;
  onSuccess: (updatedHousehold?: any) => void;
}

const AddResidentModal: React.FC<AddResidentModalProps> = ({
  visible,
  householdId,
  householdNumber,
  onClose,
  onSuccess,
}) => {
  const [tab, setTab] = useState<"existing" | "new">("existing");
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [residents, setResidents] = useState<any[]>([]);
  const [selectedResident, setSelectedResident] = useState<any>(null);
  const [relationship, setRelationship] = useState("");
  const [isPrimary, setIsPrimary] = useState(false);
  const { addToQueue } = useOffline();

  // New resident form state
  const [newResidentForm, setNewResidentForm] = useState({
    first_name: "",
    middle_name: "",
    last_name: "",
    suffix: "",
    phone_number: "",
    gender: "Male",
    citizenship: "Filipino",
    birth_date: new Date("1995-01-01"),
    place_of_birth: "Opol, Misamis Oriental",
    civil_status: "Single",
    voter_status: "Not Registered",
    occupation: "",
    monthly_income: "",
    education_attainment: "N/A",
    // Vulnerable-sector flags (all optional)
    PSC_with_disability: false,
    pwd_type: "",
    is_solo_parent: false,
    is_4ps_beneficiary: false,
    is_indigenous: false,
    is_indigent: false,
  });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (visible) {
      setTab("existing");
      setSearchQuery("");
      setResidents([]);
      setSelectedResident(null);
      setRelationship("");
      setIsPrimary(false);
      resetNewResidentForm();
      searchResidents("");
    }
  }, [visible]);

  const resetNewResidentForm = () => {
    setNewResidentForm({
      first_name: "",
      middle_name: "",
      last_name: "",
      suffix: "",
      phone_number: "",
      gender: "Male",
      citizenship: "Filipino",
      birth_date: new Date("1995-01-01"),
      place_of_birth: "Opol, Misamis Oriental",
      civil_status: "Single",
      voter_status: "Not Registered",
      occupation: "",
      monthly_income: "",
      education_attainment: "N/A",
      // Vulnerable-sector flags (all optional)
      PSC_with_disability: false,
      pwd_type: "",
      is_solo_parent: false,
      is_4ps_beneficiary: false,
      is_indigenous: false,
      is_indigent: false,
    });
    setFormErrors({});
  };

  const searchResidents = async (query: string) => {
    setLoading(true);
    try {
      const data: any[] = await OfflineData.searchResidents(query); // live when online, local cache when offline

      const filtered = data.filter((r: any) => {
        if (r.households && Array.isArray(r.households)) {
          return !r.households.some((h: any) => h.id === householdId);
        }
        return true;
      });

      setResidents(filtered);
    } catch (error) {
      console.error("Error searching residents:", error);
      setResidents([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    if (query.length > 1) {
      searchResidents(query);
    } else {
      setResidents([]);
    }
  };

  const validateNewResidentForm = () => {
    const errors: Record<string, string> = {};
    if (!newResidentForm.first_name.trim()) {
      errors.first_name = "First name is required";
    }
    if (!newResidentForm.last_name.trim()) {
      errors.last_name = "Last name is required";
    }
    if (!newResidentForm.birth_date) {
      errors.birth_date = "Birth date is required";
    }
    if (!relationship.trim()) {
      errors.relationship = "Relationship is required";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAddExistingResident = async () => {
    if (!selectedResident) {
      Alert.alert("Error", "Please select a resident");
      return;
    }
    if (!relationship.trim()) {
      Alert.alert("Error", "Please enter relationship to household");
      return;
    }

    setLoading(true);
    try {
      if (shouldQueue(householdId, selectedResident.id)) {
        await OfflineActions.linkResident(addToQueue, {
          householdId,
          resident: selectedResident,
          relationship: relationship.trim(),
          isPrimary,
        });
        Alert.alert(
          "Saved offline",
          "Resident will be added to the household when you are back online.",
        );
        onSuccess(null);
        onClose();
        return;
      }
      const response = await residentApi.addResidentToHousehold({
        resident_id: selectedResident.id,
        household_id: householdId,
        relationship_to_household: relationship.trim(),
        is_primary: isPrimary,
      });

      Alert.alert("Success", "Resident added to household successfully");
      onSuccess(response?.data || null);
      onClose();
    } catch (error: any) {
      console.error("Error adding existing resident:", error);
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to add resident",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAndAdd = async () => {
    if (!validateNewResidentForm()) {
      const errorMessages = Object.values(formErrors).filter((msg) => msg);
      if (errorMessages.length > 0) {
        Alert.alert("Validation Error", errorMessages[0]);
      }
      return;
    }

    setLoading(true);
    try {
      const residentData = {
        first_name: newResidentForm.first_name.trim(),
        middle_name: newResidentForm.middle_name.trim() || null,
        last_name: newResidentForm.last_name.trim(),
        suffix: newResidentForm.suffix.trim() || null,
        phone_number: newResidentForm.phone_number.trim() || null,
        gender: newResidentForm.gender,
        citizenship: newResidentForm.citizenship || "Filipino",
        birth_date: newResidentForm.birth_date.toISOString().split("T")[0],
        place_of_birth:
          newResidentForm.place_of_birth || "Opol, Misamis Oriental",
        civil_status: newResidentForm.civil_status || "Single",
        voter_status: newResidentForm.voter_status || "Not Registered",
        occupation: newResidentForm.occupation || null,
        monthly_income: newResidentForm.monthly_income
          ? parseFloat(newResidentForm.monthly_income)
          : null,
        education_attainment: newResidentForm.education_attainment || "N/A",
        relationship_to_head: relationship.trim() || null,
        PSC_with_disability: newResidentForm.PSC_with_disability,
        pwd_type: newResidentForm.PSC_with_disability
          ? newResidentForm.pwd_type || null
          : null,
        is_solo_parent: newResidentForm.is_solo_parent,
        is_4ps_beneficiary: newResidentForm.is_4ps_beneficiary,
        is_indigenous: newResidentForm.is_indigenous,
        is_indigent: newResidentForm.is_indigent,
      };

      if (shouldQueue(householdId)) {
        await OfflineActions.createResidentAndLink(addToQueue, {
          residentData,
          householdId,
          relationship: relationship.trim(),
          isPrimary,
        });
        Alert.alert(
          "Saved offline",
          "New resident will be created and added when you are back online.",
        );
        onSuccess(null);
        onClose();
        return;
      }

      console.log("Creating new resident:", residentData);
      const response = await residentApi.create(residentData);
      const newResident = response.data || response;

      console.log("New resident created:", newResident);

      if (newResident && newResident.id) {
        const addResponse = await residentApi.addResidentToHousehold({
          resident_id: newResident.id,
          household_id: householdId,
          relationship_to_household: relationship.trim(),
          is_primary: isPrimary,
        });

        Alert.alert(
          "Success",
          "New resident created and added to household successfully",
        );

        onSuccess(addResponse?.data || newResident);
        onClose();
      } else {
        Alert.alert("Error", "Failed to create resident. Please try again.");
      }
    } catch (error: any) {
      console.error("Create and add error:", error);
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to create and add resident",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Add Resident</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color="#333" />
            </TouchableOpacity>
          </View>

          <Text style={styles.modalSubtitle}>
            Household:{" "}
            <Text style={styles.modalHouseholdNumber}>{householdNumber}</Text>
          </Text>

          {/* Tab Switcher */}
          <View style={styles.tabContainer}>
            <TouchableOpacity
              style={[
                styles.tabButton,
                tab === "existing" && styles.tabButtonActive,
              ]}
              onPress={() => setTab("existing")}
            >
              <Ionicons
                name="search"
                size={18}
                color={tab === "existing" ? "#fff" : "#666"}
              />
              <Text
                style={[
                  styles.tabButtonText,
                  tab === "existing" && styles.tabButtonTextActive,
                ]}
              >
                Existing Resident
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.tabButton,
                tab === "new" && styles.tabButtonActive,
              ]}
              onPress={() => setTab("new")}
            >
              <Ionicons
                name="person-add"
                size={18}
                color={tab === "new" ? "#fff" : "#666"}
              />
              <Text
                style={[
                  styles.tabButtonText,
                  tab === "new" && styles.tabButtonTextActive,
                ]}
              >
                New Resident
              </Text>
            </TouchableOpacity>
          </View>

          {/* Relationship Input - Shared */}
          <RNTextInput
            style={[
              styles.modalInput,
              formErrors.relationship && styles.inputError,
            ]}
            placeholder="Relationship to Household *"
            value={relationship}
            onChangeText={(text) => {
              setRelationship(text);
              setFormErrors({ ...formErrors, relationship: "" });
            }}
            placeholderTextColor="#999"
          />
          {formErrors.relationship ? (
            <Text style={styles.errorText}>{formErrors.relationship}</Text>
          ) : null}

          {/* Is Primary Toggle - Shared */}
          <View style={styles.modalBooleanContainer}>
            <Text style={styles.modalBooleanLabel}>Is Head of Family?</Text>
            <View style={styles.modalBooleanOptions}>
              <TouchableOpacity
                style={[
                  styles.modalBooleanOption,
                  isPrimary === true && styles.modalBooleanOptionSelected,
                ]}
                onPress={() => setIsPrimary(true)}
              >
                <Ionicons
                  name={
                    isPrimary === true
                      ? "checkmark-circle"
                      : "radio-button-off-outline"
                  }
                  size={24}
                  color={isPrimary === true ? "#4CAF50" : "#999"}
                />
                <Text style={styles.modalBooleanText}>Yes</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalBooleanOption,
                  isPrimary === false && styles.modalBooleanOptionSelected,
                ]}
                onPress={() => setIsPrimary(false)}
              >
                <Ionicons
                  name={
                    isPrimary === false
                      ? "checkmark-circle"
                      : "radio-button-off-outline"
                  }
                  size={24}
                  color={isPrimary === false ? "#F44336" : "#999"}
                />
                <Text style={styles.modalBooleanText}>No</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Tab Content */}
          {tab === "existing" ? (
            <>
              <Searchbar
                placeholder="Search resident by name..."
                onChangeText={handleSearch}
                value={searchQuery}
                style={styles.modalSearchBar}
                inputStyle={styles.modalSearchInput}
              />

              {loading ? (
                <ActivityIndicator
                  size="large"
                  color={C.inkSoft}
                  style={styles.loader}
                />
              ) : (
                <ScrollView
                  style={styles.modalResidentList}
                  keyboardShouldPersistTaps="handled"
                >
                  {residents.length > 0 ? (
                    residents.map((resident) => (
                      <TouchableOpacity
                        key={resident.id}
                        style={[
                          styles.modalResidentItem,
                          selectedResident?.id === resident.id &&
                            styles.modalResidentItemSelected,
                        ]}
                        onPress={() => setSelectedResident(resident)}
                      >
                        <View style={styles.modalResidentAvatar}>
                          <Text style={styles.modalResidentAvatarText}>
                            {resident.first_name?.[0]}
                            {resident.last_name?.[0]}
                          </Text>
                        </View>
                        <View style={styles.modalResidentInfo}>
                          <Text style={styles.modalResidentName}>
                            {resident.first_name} {resident.last_name}
                          </Text>
                          <Text style={styles.modalResidentDetails}>
                            {resident.gender} • {resident.civil_status || "N/A"}
                          </Text>
                        </View>
                        {selectedResident?.id === resident.id && (
                          <Ionicons
                            name="checkmark-circle"
                            size={24}
                            color={C.inkSoft}
                          />
                        )}
                      </TouchableOpacity>
                    ))
                  ) : searchQuery.length > 1 ? (
                    <View style={styles.modalEmptyContainer}>
                      <Text style={styles.modalEmptyText}>
                        No residents found
                      </Text>
                      <TouchableOpacity
                        style={styles.switchToNewButton}
                        onPress={() => setTab("new")}
                      >
                        <Ionicons name="person-add" size={16} color="#fff" />
                        <Text style={styles.switchToNewText}>
                          Create New Resident
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.modalEmptyContainer}>
                      <Text style={styles.modalEmptyText}>
                        Type to search for residents
                      </Text>
                    </View>
                  )}
                </ScrollView>
              )}

              <Button
                mode="contained"
                onPress={handleAddExistingResident}
                loading={loading}
                disabled={loading || !selectedResident || !relationship.trim()}
                style={styles.modalAddButton}
                contentStyle={styles.modalAddButtonContent}
              >
                Add to Household
              </Button>
            </>
          ) : (
            <ScrollView
              style={styles.newResidentForm}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.formSection}>
                <Text style={styles.formSectionTitle}>
                  Personal Information
                </Text>

                <TextInput
                  mode="outlined"
                  label="First Name *"
                  value={newResidentForm.first_name}
                  onChangeText={(text) => {
                    setNewResidentForm({
                      ...newResidentForm,
                      first_name: text,
                    });
                    setFormErrors({ ...formErrors, first_name: "" });
                  }}
                  style={styles.formInput}
                  outlineColor={formErrors.first_name ? "#F44336" : "#E0E0E0"}
                  activeOutlineColor={C.inkSoft}
                  error={!!formErrors.first_name}
                />
                {formErrors.first_name && (
                  <Text style={styles.errorText}>{formErrors.first_name}</Text>
                )}

                <TextInput
                  mode="outlined"
                  label="Middle Name"
                  value={newResidentForm.middle_name}
                  onChangeText={(text) =>
                    setNewResidentForm({
                      ...newResidentForm,
                      middle_name: text,
                    })
                  }
                  style={styles.formInput}
                  outlineColor="#E0E0E0"
                  activeOutlineColor={C.inkSoft}
                />

                <TextInput
                  mode="outlined"
                  label="Last Name *"
                  value={newResidentForm.last_name}
                  onChangeText={(text) => {
                    setNewResidentForm({ ...newResidentForm, last_name: text });
                    setFormErrors({ ...formErrors, last_name: "" });
                  }}
                  style={styles.formInput}
                  outlineColor={formErrors.last_name ? "#F44336" : "#E0E0E0"}
                  activeOutlineColor={C.inkSoft}
                  error={!!formErrors.last_name}
                />
                {formErrors.last_name && (
                  <Text style={styles.errorText}>{formErrors.last_name}</Text>
                )}

                <TextInput
                  mode="outlined"
                  label="Suffix (e.g., Jr., Sr., III)"
                  value={newResidentForm.suffix}
                  onChangeText={(text) =>
                    setNewResidentForm({ ...newResidentForm, suffix: text })
                  }
                  style={styles.formInput}
                  outlineColor="#E0E0E0"
                  activeOutlineColor={C.inkSoft}
                  placeholder="Optional"
                />

                <View style={styles.formRadioGroup}>
                  <Text style={styles.formLabel}>Gender *</Text>
                  <RadioButton.Group
                    value={newResidentForm.gender}
                    onValueChange={(value) =>
                      setNewResidentForm({ ...newResidentForm, gender: value })
                    }
                  >
                    <View style={styles.radioRow}>
                      <View style={styles.radioItem}>
                        <RadioButton color={C.inkSoft} value="Male" />
                        <Text style={styles.radioLabel}>Male</Text>
                      </View>
                      <View style={styles.radioItem}>
                        <RadioButton color={C.inkSoft} value="Female" />
                        <Text style={styles.radioLabel}>Female</Text>
                      </View>
                    </View>
                  </RadioButton.Group>
                </View>

                <View style={styles.formInputContainer}>
                  <Text style={styles.formLabel}>Birth Date *</Text>
                  <TouchableOpacity
                    style={[
                      styles.datePickerButton,
                      formErrors.birth_date && styles.inputError,
                    ]}
                    onPress={() => setShowDatePicker(true)}
                  >
                    <Text style={styles.dateText}>
                      {newResidentForm.birth_date.toLocaleDateString()}
                    </Text>
                    <Ionicons name="calendar-outline" size={20} color="#666" />
                  </TouchableOpacity>
                  {formErrors.birth_date && (
                    <Text style={styles.errorText}>
                      {formErrors.birth_date}
                    </Text>
                  )}
                  {showDatePicker && (
                    <DateTimePicker
                      value={newResidentForm.birth_date}
                      mode="date"
                      display="default"
                      maximumDate={new Date()}
                      onChange={(event, selectedDate) => {
                        setShowDatePicker(false);
                        if (selectedDate) {
                          setNewResidentForm({
                            ...newResidentForm,
                            birth_date: selectedDate,
                          });
                          setFormErrors({ ...formErrors, birth_date: "" });
                        }
                      }}
                    />
                  )}
                </View>

                <TextInput
                  mode="outlined"
                  label="Phone Number"
                  value={newResidentForm.phone_number}
                  onChangeText={(text) =>
                    setNewResidentForm({
                      ...newResidentForm,
                      phone_number: text,
                    })
                  }
                  style={styles.formInput}
                  keyboardType="phone-pad"
                  outlineColor="#E0E0E0"
                  activeOutlineColor={C.inkSoft}
                  placeholder="e.g., 09123456789"
                />

                <TextInput
                  mode="outlined"
                  label="Place of Birth"
                  value={newResidentForm.place_of_birth}
                  onChangeText={(text) =>
                    setNewResidentForm({
                      ...newResidentForm,
                      place_of_birth: text,
                    })
                  }
                  style={styles.formInput}
                  outlineColor="#E0E0E0"
                  activeOutlineColor={C.inkSoft}
                />

                <View style={styles.formRadioGroup}>
                  <Text style={styles.formLabel}>Civil Status *</Text>
                  <RadioButton.Group
                    value={newResidentForm.civil_status}
                    onValueChange={(value) =>
                      setNewResidentForm({
                        ...newResidentForm,
                        civil_status: value,
                      })
                    }
                  >
                    <View style={styles.radioRowWrap}>
                      {["Single", "Married", "Widow", "Legally Separated"].map(
                        (status) => (
                          <View key={status} style={styles.radioItem}>
                            <RadioButton color={C.inkSoft} value={status} />
                            <Text style={styles.radioLabel}>{status}</Text>
                          </View>
                        ),
                      )}
                    </View>
                  </RadioButton.Group>
                </View>

                <View style={styles.formRadioGroup}>
                  <Text style={styles.formLabel}>Voter Status</Text>
                  <RadioButton.Group
                    value={newResidentForm.voter_status}
                    onValueChange={(value) =>
                      setNewResidentForm({
                        ...newResidentForm,
                        voter_status: value,
                      })
                    }
                  >
                    <View style={styles.radioRowWrap}>
                      {[
                        "Registered Local",
                        "Registered_Outside",
                        "Not Registered",
                      ].map((status) => (
                        <View key={status} style={styles.radioItem}>
                          <RadioButton color={C.inkSoft} value={status} />
                          <Text style={styles.radioLabel}>{status}</Text>
                        </View>
                      ))}
                    </View>
                  </RadioButton.Group>
                </View>

                <TextInput
                  mode="outlined"
                  label="Citizenship"
                  value={newResidentForm.citizenship}
                  onChangeText={(text) =>
                    setNewResidentForm({
                      ...newResidentForm,
                      citizenship: text,
                    })
                  }
                  style={styles.formInput}
                  outlineColor="#E0E0E0"
                  activeOutlineColor={C.inkSoft}
                />

                <TextInput
                  mode="outlined"
                  label="Occupation"
                  value={newResidentForm.occupation}
                  onChangeText={(text) =>
                    setNewResidentForm({ ...newResidentForm, occupation: text })
                  }
                  style={styles.formInput}
                  outlineColor="#E0E0E0"
                  activeOutlineColor={C.inkSoft}
                />

                <TextInput
                  mode="outlined"
                  label="Monthly Income"
                  value={newResidentForm.monthly_income}
                  onChangeText={(text) =>
                    setNewResidentForm({
                      ...newResidentForm,
                      monthly_income: text,
                    })
                  }
                  style={styles.formInput}
                  keyboardType="numeric"
                  outlineColor="#E0E0E0"
                  activeOutlineColor={C.inkSoft}
                  placeholder="0.00"
                />

                <TextInput
                  mode="outlined"
                  label="Education Attainment"
                  value={newResidentForm.education_attainment}
                  onChangeText={(text) =>
                    setNewResidentForm({
                      ...newResidentForm,
                      education_attainment: text,
                    })
                  }
                  style={styles.formInput}
                  outlineColor="#E0E0E0"
                  activeOutlineColor={C.inkSoft}
                  placeholder="e.g., High School Graduate"
                />

                <Text style={styles.sectorHeading}>Sector (optional)</Text>

                <View style={styles.sectorRow}>
                  <Text style={styles.sectorLabel}>Person with disability</Text>
                  <Switch
                    value={newResidentForm.PSC_with_disability}
                    color={C.inkSoft}
                    onValueChange={(value) =>
                      setNewResidentForm({
                        ...newResidentForm,
                        PSC_with_disability: value,
                        pwd_type: value ? newResidentForm.pwd_type : "",
                      })
                    }
                  />
                </View>
                {newResidentForm.PSC_with_disability && (
                  <View style={styles.sectorChips}>
                    {[
                      "Physical",
                      "Visual",
                      "Hearing",
                      "Speech",
                      "Intellectual",
                      "Psychosocial",
                    ].map((type) => {
                      const selected = newResidentForm.pwd_type === type;
                      return (
                        <TouchableOpacity
                          key={type}
                          style={[
                            styles.sectorChip,
                            selected && styles.sectorChipSelected,
                          ]}
                          onPress={() =>
                            setNewResidentForm({
                              ...newResidentForm,
                              pwd_type: type,
                            })
                          }
                          activeOpacity={0.8}
                        >
                          <Text
                            style={[
                              styles.sectorChipText,
                              selected && styles.sectorChipTextSelected,
                            ]}
                          >
                            {type}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
                <View style={styles.sectorRow}>
                  <Text style={styles.sectorLabel}>Solo parent</Text>
                  <Switch
                    value={newResidentForm.is_solo_parent}
                    color={C.inkSoft}
                    onValueChange={(value) =>
                      setNewResidentForm({
                        ...newResidentForm,
                        is_solo_parent: value,
                      })
                    }
                  />
                </View>
                <View style={styles.sectorRow}>
                  <Text style={styles.sectorLabel}>4Ps beneficiary</Text>
                  <Switch
                    value={newResidentForm.is_4ps_beneficiary}
                    color={C.inkSoft}
                    onValueChange={(value) =>
                      setNewResidentForm({
                        ...newResidentForm,
                        is_4ps_beneficiary: value,
                      })
                    }
                  />
                </View>
                <View style={styles.sectorRow}>
                  <Text style={styles.sectorLabel}>Indigenous people</Text>
                  <Switch
                    value={newResidentForm.is_indigenous}
                    color={C.inkSoft}
                    onValueChange={(value) =>
                      setNewResidentForm({
                        ...newResidentForm,
                        is_indigenous: value,
                      })
                    }
                  />
                </View>
                <View style={styles.sectorRow}>
                  <Text style={styles.sectorLabel}>Indigent</Text>
                  <Switch
                    value={newResidentForm.is_indigent}
                    color={C.inkSoft}
                    onValueChange={(value) =>
                      setNewResidentForm({
                        ...newResidentForm,
                        is_indigent: value,
                      })
                    }
                  />
                </View>
              </View>

              <Button
                mode="contained"
                onPress={handleCreateAndAdd}
                loading={loading}
                disabled={loading || !relationship.trim()}
                style={styles.modalAddButton}
                contentStyle={styles.modalAddButtonContent}
              >
                Create & Add to Household
              </Button>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

// ============================================
// EDIT HOUSEHOLD MODAL
// ============================================

interface EditHouseholdModalProps {
  visible: boolean;
  household: any;
  onClose: () => void;
  onSuccess: () => void;
}

const EditHouseholdModal: React.FC<EditHouseholdModalProps> = ({
  visible,
  household,
  onClose,
  onSuccess,
}) => {
  const { addToQueue } = useOffline();
  const [loading, setLoading] = useState(false);
  const [zones, setZones] = useState<any[]>([]);
  const [formData, setFormData] = useState({
    zone: "",
    street: "",
    household_number: "",
    household_tracking_number: "",
  });

  useEffect(() => {
    if (visible && household) {
      setFormData({
        zone: household.address?.zone || "",
        street: household.address?.street || "",
        household_number: household.household_number || "",
        household_tracking_number: household.household_tracking_number || "",
      });
      fetchZones();
    }
  }, [visible, household]);

  const fetchZones = async () => {
    try {
      // ✅ Cache-first for zones
      const cached = await DataCacheService.read<any[]>("zones");
      if (cached && Array.isArray(cached)) {
        setZones(cached);
      }
      const response = await OfflineData.getZones();
      const list = response || [];
      setZones(list);
      DataCacheService.write("zones", list).catch(() => {});
    } catch (error) {
      console.error("Error fetching zones:", error);
    }
  };

  const handleSubmit = async () => {
    if (!formData.zone || !formData.street || !formData.household_number) {
      Alert.alert("Error", "Please fill in all required fields");
      return;
    }

    setLoading(true);
    try {
      if (shouldQueue(household.id)) {
        await OfflineActions.updateHousehold(
          addToQueue,
          household.id,
          formData,
        );
        Alert.alert(
          "Saved offline",
          "Changes will be uploaded when you are back online.",
        );
        onSuccess();
        onClose();
        return;
      }
      await residentApi.updateHousehold(household.id, formData);
      Alert.alert("Success", "Household updated successfully");
      onSuccess();
      onClose();
    } catch (error: any) {
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to update household",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Edit Household</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color="#333" />
            </TouchableOpacity>
          </View>

          <Text style={styles.modalSubtitle}>
            Household:{" "}
            <Text style={styles.modalHouseholdNumber}>
              {household?.household_number}
            </Text>
          </Text>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.modalInputContainer}>
              <Text style={styles.modalLabel}>Zone *</Text>
              <View style={styles.modalZoneContainer}>
                {zones.map((zone) => (
                  <TouchableOpacity
                    key={zone.id}
                    style={[
                      styles.modalZoneChip,
                      formData.zone === zone.id && styles.modalZoneChipSelected,
                    ]}
                    onPress={() => setFormData({ ...formData, zone: zone.id })}
                  >
                    <Text
                      style={[
                        styles.modalZoneChipText,
                        formData.zone === zone.id &&
                          styles.modalZoneChipTextSelected,
                      ]}
                    >
                      {zone.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <RNTextInput
              style={styles.modalInput}
              placeholder="Street *"
              value={formData.street}
              onChangeText={(text) =>
                setFormData({ ...formData, street: text })
              }
              placeholderTextColor="#999"
            />

            <RNTextInput
              style={styles.modalInput}
              placeholder="Household Number *"
              value={formData.household_number}
              onChangeText={(text) =>
                setFormData({ ...formData, household_number: text })
              }
              placeholderTextColor="#999"
            />

            <RNTextInput
              style={styles.modalInput}
              placeholder="Tracking Number"
              value={formData.household_tracking_number}
              onChangeText={(text) =>
                setFormData({ ...formData, household_tracking_number: text })
              }
              placeholderTextColor="#999"
            />

            <Button
              mode="contained"
              onPress={handleSubmit}
              loading={loading}
              disabled={loading}
              style={styles.modalAddButton}
              contentStyle={styles.modalAddButtonContent}
            >
              Update
            </Button>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

// ============================================
// HOUSEHOLD DETAIL VIEW
// ============================================

interface HouseholdDetailProps {
  household: any;
  onBack: () => void;
  onEdit: () => void;
  onAddResident: () => void;
  onRefresh: () => void;
  onRemoveResident: (residentId: number, residentName: string) => void;
  navigation: any;
}

const HouseholdDetail: React.FC<HouseholdDetailProps> = ({
  household,
  onBack,
  onEdit,
  onAddResident,
  onRefresh,
  onRemoveResident,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const [removingResident, setRemovingResident] = useState<number | null>(null);
  const { addToQueue } = useOffline();

  const totalResidents = useMemo(() => {
    return household?.residents?.length || 0;
  }, [household?.residents]);

  const handleRemoveResident = async (
    residentId: number,
    residentName: string,
  ) => {
    Alert.alert(
      "Remove Resident",
      `Are you sure you want to remove ${residentName} from this household?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            setRemovingResident(residentId);
            try {
              if (shouldQueue(household.id, residentId)) {
                await OfflineActions.removeResident(addToQueue, {
                  householdId: household.id,
                  residentId,
                });
                Alert.alert(
                  "Saved offline",
                  "Removal will be uploaded when you are back online.",
                );
                onRemoveResident(residentId, residentName);
                return;
              }
              await residentApi.removeResidentFromHousehold({
                resident_id: residentId,
                household_id: household.id,
              });
              Alert.alert("Success", "Resident removed successfully");
              onRemoveResident(residentId, residentName);
            } catch (error: any) {
              Alert.alert(
                "Error",
                error.response?.data?.message || "Failed to remove resident",
              );
            } finally {
              setRemovingResident(null);
            }
          },
        },
      ],
    );
  };

  const statusMeta = getStatusMeta(household?.status);
  const members: any[] = household?.residents || [];
  const hasHead = members.some((r: any) => r.pivot?.is_primary);

  return (
    <View style={styles.detailContainer}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      <View style={[styles.detailHeader, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.headerIconButton}
          accessibilityLabel="Back to households"
        >
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.detailHeaderTitle} numberOfLines={1}>
          Household
        </Text>
        <TouchableOpacity
          onPress={onEdit}
          style={styles.headerIconButton}
          accessibilityLabel="Edit household"
        >
          <Ionicons name="pencil-outline" size={21} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.detailScroll}
      >
        <View style={styles.summaryBand} />

        <View style={styles.summaryPanel}>
          <View style={styles.summaryTop}>
            <View style={styles.plateLarge}>
              <Text
                style={styles.plateLargeText}
                numberOfLines={2}
                adjustsFontSizeToFit
              >
                {household?.household_number}
              </Text>
            </View>
            <View style={styles.summaryTopRight}>
              <View style={[styles.pill, { backgroundColor: statusMeta.bg }]}>
                <Text style={[styles.pillText, { color: statusMeta.fg }]}>
                  {statusMeta.label}
                </Text>
              </View>
              <View style={styles.membersLine}>
                <MemberDots count={totalResidents} />
                <Text style={styles.membersLineText}>
                  {totalResidents} {totalResidents === 1 ? "member" : "members"}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.factList}>
            <FactRow
              label="Address"
              value={household?.address?.street || "N/A"}
            />
            <FactRow
              label="Zone"
              value={household?.address?.barangay_zone?.name || "N/A"}
            />
            <FactRow
              label="Tracking number"
              value={household?.household_tracking_number || "N/A"}
              last
            />
          </View>
        </View>

        <View style={styles.detailSection}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderText}>
              <Text style={styles.sectionTitle}>Members</Text>
              {totalResidents > 0 && !hasHead && (
                <Text style={styles.sectionHint}>
                  No head of family set yet
                </Text>
              )}
            </View>
            <TouchableOpacity
              onPress={onAddResident}
              style={styles.addMemberButton}
              accessibilityLabel="Add a member to this household"
            >
              <Ionicons name="person-add" size={15} color={C.marigoldInk} />
              <Text style={styles.addMemberText}>Add member</Text>
            </TouchableOpacity>
          </View>

          {totalResidents === 0 ? (
            <View style={styles.membersEmpty}>
              <Ionicons name="people-outline" size={36} color={C.muted} />
              <Text style={styles.membersEmptyTitle}>No members yet</Text>
              <Text style={styles.membersEmptySub}>
                Use Add member to put the first resident in this household.
              </Text>
            </View>
          ) : (
            <View style={styles.membersPanel}>
              {members.map((resident: any, index: number) => {
                const isHead = !!resident.pivot?.is_primary;
                const memberStatus = getStatusMeta(resident.pivot?.status);
                const fullName = `${resident.first_name ?? ""} ${
                  resident.last_name ?? ""
                }`.trim();
                return (
                  <View
                    key={resident.id}
                    style={[
                      styles.memberRow,
                      index < members.length - 1 && styles.memberRowBorder,
                    ]}
                  >
                    <View
                      style={[
                        styles.memberAvatar,
                        isHead && styles.memberAvatarHead,
                      ]}
                    >
                      <Text
                        style={[
                          styles.memberAvatarText,
                          isHead && styles.memberAvatarTextHead,
                        ]}
                      >
                        {resident.first_name?.[0]}
                        {resident.last_name?.[0]}
                      </Text>
                    </View>

                    <View style={styles.memberInfo}>
                      <View style={styles.memberNameRow}>
                        <Text style={styles.memberName} numberOfLines={1}>
                          {fullName}
                        </Text>
                        {(resident.gender === "Male" ||
                          resident.gender === "Female") && (
                          <Ionicons
                            name={
                              resident.gender === "Female" ? "female" : "male"
                            }
                            size={13}
                            color={C.muted}
                          />
                        )}
                      </View>
                      <View style={styles.memberSubRow}>
                        <Text style={styles.memberRelation} numberOfLines={1}>
                          {resident.pivot?.relationship_to_household || "N/A"}
                        </Text>
                        {isHead && (
                          <View style={styles.headPill}>
                            <Ionicons
                              name="star"
                              size={10}
                              color={C.marigoldInk}
                            />
                            <Text style={styles.headPillText}>Head</Text>
                          </View>
                        )}
                      </View>
                    </View>

                    <View style={styles.memberRight}>
                      <View
                        style={[
                          styles.pill,
                          styles.pillSmall,
                          { backgroundColor: memberStatus.bg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            styles.pillTextSmall,
                            { color: memberStatus.fg },
                          ]}
                        >
                          {memberStatus.label}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() =>
                          handleRemoveResident(resident.id, fullName)
                        }
                        disabled={removingResident === resident.id}
                        style={styles.removeButton}
                        accessibilityLabel={`Remove ${fullName} from this household`}
                      >
                        {removingResident === resident.id ? (
                          <ActivityIndicator size="small" color={C.danger} />
                        ) : (
                          <Ionicons
                            name="trash-outline"
                            size={17}
                            color={C.danger}
                          />
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        <TouchableOpacity
          style={styles.geotagTile}
          activeOpacity={0.85}
          onPress={() => {
            navigation.navigate("GeoTagging", {
              householdId: household?.id,
            });
          }}
        >
          <View style={styles.geotagIcon}>
            <Ionicons name="location-outline" size={22} color={C.ink} />
          </View>
          <View style={styles.geotagText}>
            <Text style={styles.geotagTitle}>Geotag this household</Text>
            <Text style={styles.geotagSub}>Pin its location on the map</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.muted} />
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

// ============================================
// MAIN HOUSEHOLD MANAGEMENT SCREEN
// ============================================

const HouseholdManagement: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [households, setHouseholds] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedHousehold, setSelectedHousehold] = useState<any>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [showAddResidentModal, setShowAddResidentModal] = useState(false);
  const [showEditHouseholdModal, setShowEditHouseholdModal] = useState(false);
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  // ✅ Normalize a raw household into the shape the list expects
  const formatHouseholds = useCallback((raw: any[]) => {
    return (raw || []).map((h: any) => ({
      id: h.id,
      household_number: h.household_number || "N/A",
      household_tracking_number: h.household_tracking_number || "N/A",
      status: h.status || "N/A",
      address: h.address || null,
      address_string: h.address?.street || "No address",
      zone_name:
        h.address?.barangay_zone?.name ||
        h.address?.barangayZone?.name ||
        "N/A",
      members_count: h.residents?.length || 0,
      residents: h.residents || [],
    }));
  }, []);

  // --------------------------------------------
  // ✅ PAINT FROM CACHE ON MOUNT
  // --------------------------------------------
  useEffect(() => {
    (async () => {
      const cached = await DataCacheService.read<any[]>("households");
      if (cached && Array.isArray(cached)) {
        const formatted = formatHouseholds(cached);
        setHouseholds(formatted);
        setLoading(false);
      }
    })();
  }, [formatHouseholds]);

  // --------------------------------------------
  // FETCH ALL HOUSEHOLDS
  // --------------------------------------------
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const response = await OfflineData.getHouseholds();

      let householdsData = [];
      if (response && response.data) {
        if (Array.isArray(response.data)) {
          householdsData = response.data;
        } else if (response.data.data && Array.isArray(response.data.data)) {
          householdsData = response.data.data;
        }
      } else if (Array.isArray(response)) {
        householdsData = response;
      }

      const formattedHouseholds = formatHouseholds(householdsData);
      setHouseholds(formattedHouseholds);

      // ✅ Cache the raw payload
      DataCacheService.write("households", householdsData).catch(() => {});

      // Update selected household if it exists
      if (selectedHousehold) {
        const updatedHousehold = formattedHouseholds.find(
          (h: any) => h.id === selectedHousehold.id,
        );
        if (updatedHousehold) {
          setSelectedHousehold(updatedHousehold);
        }
      }
    } catch (error) {
      console.error("Error fetching households:", error);
      // Only clear the list if the cache is also empty
      setHouseholds((prev) => (prev.length > 0 ? prev : []));
    } finally {
      setLoading(false);
    }
  }, [selectedHousehold, formatHouseholds]);

  // --------------------------------------------
  // LOAD ON MOUNT
  // --------------------------------------------
  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --------------------------------------------
  // REFRESH
  // --------------------------------------------
  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  // --------------------------------------------
  // HOUSEHOLD UPDATED AFTER ADD RESIDENT
  // --------------------------------------------
  const handleHouseholdUpdated = useCallback(async () => {
    try {
      const response = await OfflineData.getHouseholds();

      let householdsData = [];
      if (response && response.data) {
        if (Array.isArray(response.data)) {
          householdsData = response.data;
        } else if (response.data.data && Array.isArray(response.data.data)) {
          householdsData = response.data.data;
        }
      } else if (Array.isArray(response)) {
        householdsData = response;
      }

      const formattedHouseholds = formatHouseholds(householdsData);
      setHouseholds(formattedHouseholds);

      // ✅ Refresh cache
      DataCacheService.write("households", householdsData).catch(() => {});

      if (selectedHousehold) {
        const updatedHousehold = formattedHouseholds.find(
          (h: any) => h.id === selectedHousehold.id,
        );
        if (updatedHousehold) {
          setSelectedHousehold(updatedHousehold);
        }
      }
    } catch (error) {
      console.error("Error refreshing household data:", error);
    }
  }, [selectedHousehold, formatHouseholds]);

  // --------------------------------------------
  // REMOVE RESIDENT
  // --------------------------------------------
  const handleRemoveResident = useCallback(
    async (residentId: number, residentName: string) => {
      try {
        await handleHouseholdUpdated();
        Alert.alert("Success", `${residentName} removed successfully`);
      } catch (error) {
        console.error("Error removing resident:", error);
      }
    },
    [handleHouseholdUpdated],
  );

  const handleSelectHousehold = (household: any) => {
    setSelectedHousehold(household);
    setShowDetail(true);
  };

  const handleQRScan = (data: string) => {
    setShowQRScanner(false);
    try {
      const parsed = JSON.parse(data);
      if (parsed.household_id) {
        const household = households.find((h) => h.id === parsed.household_id);
        if (household) {
          handleSelectHousehold(household);
        } else {
          Alert.alert("Not Found", "Household not found");
        }
      }
    } catch (error) {
      Alert.alert("Invalid QR", "Could not parse QR code data");
    }
  };

  const activeCount = households.filter((h) => h.status === "active").length;
  const pendingCount = households.filter((h) => h.status === "pending").length;

  const query = searchQuery.trim().toLowerCase();

  const filteredHouseholds = households.filter((h) => {
    if (statusFilter !== "all" && h.status !== statusFilter) return false;
    if (!query) return true;
    return [h.household_number, h.address?.street, h.household_tracking_number]
      .map((v) => String(v ?? "").toLowerCase())
      .some((v) => v.includes(query));
  });

  const filterOptions: { key: StatusFilter; label: string; count: number }[] = [
    { key: "all", label: "All", count: households.length },
    { key: "active", label: "Active", count: activeCount },
    { key: "pending", label: "Pending", count: pendingCount },
  ];

  if (loading && households.length === 0) {
    return (
      <View style={[styles.loadingScreen, { paddingTop: insets.top }]}>
        <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
        <ActivityIndicator size="large" color={C.ink} />
        <Text style={styles.loadingText}>Loading households</Text>
      </View>
    );
  }

  if (showDetail && selectedHousehold) {
    return (
      <View style={styles.container}>
        <HouseholdDetail
          household={selectedHousehold}
          onBack={() => {
            setShowDetail(false);
            setSelectedHousehold(null);
          }}
          onEdit={() => setShowEditHouseholdModal(true)}
          onAddResident={() => setShowAddResidentModal(true)}
          onRefresh={handleHouseholdUpdated}
          onRemoveResident={handleRemoveResident}
          navigation={navigation}
        />

        <AddResidentModal
          visible={showAddResidentModal}
          householdId={selectedHousehold.id}
          householdNumber={selectedHousehold.household_number}
          onClose={() => setShowAddResidentModal(false)}
          onSuccess={handleHouseholdUpdated}
        />

        <EditHouseholdModal
          visible={showEditHouseholdModal}
          household={selectedHousehold}
          onClose={() => setShowEditHouseholdModal(false)}
          onSuccess={handleHouseholdUpdated}
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={styles.headerRow}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerTitle}>Households</Text>
            <Text style={styles.headerSub}>
              {households.length}{" "}
              {households.length === 1 ? "household" : "households"} on record
            </Text>
          </View>
          <TouchableOpacity
            style={styles.scanButton}
            onPress={() => setShowQRScanner(true)}
            accessibilityLabel="Scan a household QR code"
          >
            <Ionicons name="qr-code-outline" size={22} color={C.marigoldInk} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Search (overlaps header) */}
      <View style={styles.searchPanel}>
        <Ionicons name="search-outline" size={19} color={C.muted} />
        <RNTextInput
          style={styles.searchInput}
          placeholder="Search by number, street or tracking no."
          placeholderTextColor="#8A9A93"
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity
            onPress={() => setSearchQuery("")}
            style={styles.clearButton}
            accessibilityLabel="Clear search"
          >
            <Ionicons name="close-circle" size={19} color={C.muted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Status filter */}
      <View style={styles.filterRow}>
        {filterOptions.map((option) => {
          const selected = statusFilter === option.key;
          return (
            <TouchableOpacity
              key={option.key}
              onPress={() => setStatusFilter(option.key)}
              style={[styles.filterChip, selected && styles.filterChipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
            >
              <Text
                style={[
                  styles.filterChipText,
                  selected && styles.filterChipTextActive,
                ]}
              >
                {option.label}
              </Text>
              <View
                style={[
                  styles.filterCount,
                  selected && styles.filterCountActive,
                ]}
              >
                <Text
                  style={[
                    styles.filterCountText,
                    selected && styles.filterCountTextActive,
                  ]}
                >
                  {option.count}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Household list */}
      <FlatList
        data={filteredHouseholds}
        keyExtractor={(item) => item.id.toString()}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.ink}
            colors={[C.ink]}
          />
        }
        renderItem={({ item }) => {
          const meta = getStatusMeta(item.status);
          const hasHead = item.residents?.some((r: any) => r.pivot?.is_primary);
          return (
            <TouchableOpacity
              onPress={() => handleSelectHousehold(item)}
              activeOpacity={0.85}
              style={styles.householdCard}
            >
              <View style={styles.plate}>
                <Text
                  style={styles.plateText}
                  numberOfLines={2}
                  adjustsFontSizeToFit
                >
                  {item.household_number}
                </Text>
              </View>

              <View style={styles.householdInfo}>
                <View style={styles.householdTopRow}>
                  <Text style={styles.householdAddress} numberOfLines={1}>
                    {item.address_string}
                  </Text>
                  <View style={[styles.pill, { backgroundColor: meta.bg }]}>
                    <Text style={[styles.pillText, { color: meta.fg }]}>
                      {meta.label}
                    </Text>
                  </View>
                </View>

                <Text style={styles.householdZone} numberOfLines={1}>
                  {item.zone_name === "N/A" ? "No zone" : item.zone_name}
                </Text>

                <View style={styles.householdBottomRow}>
                  <MemberDots count={item.members_count} />
                  <Text style={styles.householdMetaText}>
                    {item.members_count === 0
                      ? "No members yet"
                      : `${item.members_count} ${
                          item.members_count === 1 ? "member" : "members"
                        }`}
                  </Text>
                  {hasHead && (
                    <Ionicons
                      name="star"
                      size={13}
                      color={C.marigold}
                      accessibilityLabel="Has a head of family"
                    />
                  )}
                </View>
              </View>

              <Ionicons name="chevron-forward" size={18} color={C.muted} />
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={() => (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyPlate}>
              <Ionicons name="home-outline" size={30} color={C.inkSoft} />
            </View>
            <Text style={styles.emptyText}>
              {households.length === 0
                ? "No households yet"
                : "No households match"}
            </Text>
            <Text style={styles.emptySubtext}>
              {households.length === 0
                ? "Register a household to start building the barangay record."
                : "Try a different search or switch the status filter."}
            </Text>
            {households.length === 0 && (
              <TouchableOpacity
                style={styles.emptyCreateButton}
                onPress={() => navigation.navigate("RegisterResident")}
              >
                <Text style={styles.emptyCreateButtonText}>
                  Create household
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
        contentContainerStyle={styles.listContent}
      />

      {/* QR Scanner */}
      <QRScanner
        visible={showQRScanner}
        onClose={() => setShowQRScanner(false)}
        onScan={handleQRScan}
      />
    </View>
  );
};

// ============================================
// STYLES
// ============================================

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  sectorHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: C.ink,
    marginTop: 8,
    marginBottom: 4,
  },
  sectorRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  sectorLabel: { flex: 1, paddingRight: 12, fontSize: 14, color: C.ink },
  sectorChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  sectorChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: C.paper,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  sectorChipSelected: { backgroundColor: C.inkSoft, borderColor: C.inkSoft },
  sectorChipText: { fontSize: 13, color: C.ink, fontWeight: "500" },
  sectorChipTextSelected: { color: "#FFFFFF", fontWeight: "700" },
  loadingScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.paper,
  },
  loadingText: { marginTop: 12, fontSize: 15, color: C.muted },

  // Shared bits
  pill: {
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
    alignSelf: "flex-start",
  },
  pillText: { fontSize: 12, fontWeight: "700" },
  pillSmall: { paddingVertical: 2, paddingHorizontal: 7 },
  pillTextSmall: { fontSize: 11 },
  dotsRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.ink },
  dotEmpty: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
    borderColor: C.muted,
  },
  dotsMore: {
    fontSize: 11,
    fontWeight: "700",
    color: C.inkSoft,
    marginLeft: 2,
  },
  factRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
  },
  factRowBorder: { borderBottomWidth: 1, borderBottomColor: C.line },
  factLabel: { fontSize: 14, color: C.muted },
  factValue: {
    flex: 1,
    marginLeft: 16,
    textAlign: "right",
    fontSize: 14,
    fontWeight: "600",
    color: C.text,
  },

  // List header
  header: {
    backgroundColor: C.ink,
    paddingHorizontal: 20,
    paddingBottom: 56,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTextWrap: { flex: 1, paddingRight: 12 },
  headerTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.6,
  },
  headerSub: { fontSize: 13, color: C.mint, marginTop: 2 },
  scanButton: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: C.marigold,
    justifyContent: "center",
    alignItems: "center",
  },

  // Search + filters
  searchPanel: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: -28,
    paddingHorizontal: 14,
    height: 52,
    backgroundColor: C.surface,
    borderRadius: 16,
    gap: 10,
    elevation: 4,
    shadowColor: C.ink,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
  searchInput: { flex: 1, fontSize: 14, color: C.text, paddingVertical: 0 },
  clearButton: { padding: 2 },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 7,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 999,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
  },
  filterChipActive: { backgroundColor: C.ink, borderColor: C.ink },
  filterChipText: { fontSize: 13, fontWeight: "600", color: C.text },
  filterChipTextActive: { color: "#FFFFFF" },
  filterCount: {
    minWidth: 22,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: 10,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  filterCountActive: { backgroundColor: C.marigold },
  filterCountText: { fontSize: 12, fontWeight: "800", color: C.inkSoft },
  filterCountTextActive: { color: C.marigoldInk },

  // List
  listContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 80 },
  householdCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 10,
    padding: 12,
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
  },
  plate: {
    width: 78,
    height: 62,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: C.ink,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  plateText: {
    fontSize: 15,
    fontWeight: "800",
    color: C.ink,
    textAlign: "center",
    letterSpacing: -0.2,
  },
  householdInfo: { flex: 1 },
  householdTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  householdAddress: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
    color: C.text,
  },
  householdZone: { fontSize: 13, color: C.muted, marginTop: 2 },
  householdBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  householdMetaText: { fontSize: 12, color: C.muted },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 56,
    paddingHorizontal: 32,
  },
  emptyPlate: {
    width: 72,
    height: 72,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: C.ink,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 17,
    fontWeight: "700",
    color: C.text,
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: C.muted,
    marginTop: 4,
    textAlign: "center",
    lineHeight: 20,
  },
  emptyCreateButton: {
    marginTop: 18,
    paddingHorizontal: 22,
    paddingVertical: 12,
    backgroundColor: C.ink,
    borderRadius: 14,
  },
  emptyCreateButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },

  // Detail
  detailContainer: { flex: 1, backgroundColor: C.paper },
  detailHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingBottom: 6,
    backgroundColor: C.ink,
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  detailHeaderTitle: {
    flex: 1,
    marginLeft: 6,
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -0.2,
  },
  detailScroll: { paddingBottom: 48 },
  summaryBand: {
    height: 52,
    backgroundColor: C.ink,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  summaryPanel: {
    marginHorizontal: 16,
    marginTop: -34,
    backgroundColor: C.surface,
    borderRadius: 22,
    padding: 18,
    elevation: 4,
    shadowColor: C.ink,
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  summaryTop: { flexDirection: "row", alignItems: "center", gap: 16 },
  plateLarge: {
    minWidth: 112,
    maxWidth: 150,
    height: 76,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: C.ink,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  plateLargeText: {
    fontSize: 22,
    fontWeight: "800",
    color: C.ink,
    textAlign: "center",
    letterSpacing: -0.5,
  },
  summaryTopRight: { flex: 1, gap: 10 },
  membersLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  membersLineText: { fontSize: 14, fontWeight: "600", color: C.text },
  factList: { marginTop: 14, borderTopWidth: 1, borderTopColor: C.line },

  detailSection: { paddingHorizontal: 16, paddingTop: 26 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionHeaderText: { flex: 1, paddingRight: 12 },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.3,
  },
  sectionHint: { fontSize: 12, color: "#8A5A00", marginTop: 2 },
  addMemberButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: C.marigold,
  },
  addMemberText: { fontSize: 13, fontWeight: "700", color: C.marigoldInk },
  membersPanel: {
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
    paddingHorizontal: 14,
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
  },
  memberRowBorder: { borderBottomWidth: 1, borderBottomColor: C.line },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  memberAvatarHead: { backgroundColor: C.marigold },
  memberAvatarText: { fontSize: 14, fontWeight: "800", color: C.ink },
  memberAvatarTextHead: { color: C.marigoldInk },
  memberInfo: { flex: 1 },
  memberNameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  memberName: { flexShrink: 1, fontSize: 15, fontWeight: "700", color: C.text },
  memberSubRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 3,
  },
  memberRelation: { flexShrink: 1, fontSize: 13, color: C.muted },
  headPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingVertical: 1,
    paddingHorizontal: 6,
    borderRadius: 999,
    backgroundColor: "#FCEBC5",
  },
  headPillText: { fontSize: 11, fontWeight: "700", color: C.marigoldInk },
  memberRight: { alignItems: "flex-end", gap: 6, marginLeft: 8 },
  removeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FBE9E7",
  },
  membersEmpty: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 24,
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
  },
  membersEmptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: C.text,
    marginTop: 10,
  },
  membersEmptySub: {
    fontSize: 13,
    color: C.muted,
    marginTop: 4,
    textAlign: "center",
    lineHeight: 19,
  },
  geotagTile: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 18,
    padding: 14,
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.line,
  },
  geotagIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  geotagText: { flex: 1, marginLeft: 12 },
  geotagTitle: { fontSize: 15, fontWeight: "700", color: C.text },
  geotagSub: { fontSize: 13, color: C.muted, marginTop: 2 },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(14,59,51,0.55)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: "90%",
    padding: 24,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: C.text,
  },
  modalSubtitle: {
    fontSize: 14,
    color: C.muted,
    marginBottom: 16,
  },
  modalHouseholdNumber: {
    fontWeight: "600",
    color: C.inkSoft,
  },
  // Tab Switcher
  tabContainer: {
    flexDirection: "row",
    backgroundColor: "#E9F0EC",
    borderRadius: 8,
    padding: 4,
    marginBottom: 16,
  },
  tabButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 6,
    gap: 6,
  },
  tabButtonActive: {
    backgroundColor: C.inkSoft,
  },
  tabButtonText: {
    fontSize: 14,
    fontWeight: "500",
    color: C.muted,
  },
  tabButtonTextActive: {
    color: "#fff",
  },
  modalSearchBar: {
    backgroundColor: C.paper,
    borderRadius: 12,
    elevation: 0,
    height: 44,
  },
  modalSearchInput: {
    fontSize: 14,
  },
  modalResidentList: {
    maxHeight: 200,
    marginTop: 12,
  },
  modalResidentItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 4,
  },
  modalResidentItemSelected: {
    backgroundColor: C.mint,
  },
  modalResidentAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.mint,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  modalResidentAvatarText: {
    fontSize: 13,
    fontWeight: "bold",
    color: C.inkSoft,
  },
  modalResidentInfo: {
    flex: 1,
  },
  modalResidentName: {
    fontSize: 14,
    fontWeight: "500",
    color: C.text,
  },
  modalResidentDetails: {
    fontSize: 12,
    color: C.muted,
  },
  modalEmptyContainer: {
    padding: 20,
    alignItems: "center",
  },
  modalEmptyText: {
    color: "#999",
    fontSize: 14,
  },
  switchToNewButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.inkSoft,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 12,
    gap: 6,
  },
  switchToNewText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "500",
  },
  loader: {
    marginVertical: 20,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: C.text,
    backgroundColor: "#FAFAFA",
    marginBottom: 12,
  },
  inputError: {
    borderColor: "#F44336",
  },
  errorText: {
    color: "#F44336",
    fontSize: 12,
    marginBottom: 8,
    marginTop: -4,
  },
  modalBooleanContainer: {
    marginBottom: 16,
  },
  modalBooleanLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: "#333",
    marginBottom: 8,
  },
  modalBooleanOptions: {
    flexDirection: "row",
    gap: 16,
  },
  modalBooleanOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: C.line,
  },
  modalBooleanOptionSelected: {
    borderColor: C.inkSoft,
    backgroundColor: C.mint,
  },
  modalBooleanText: {
    fontSize: 14,
    color: "#333",
  },
  modalAddButton: {
    backgroundColor: C.inkSoft,
    borderRadius: 14,
    marginTop: 4,
  },
  modalAddButtonContent: {
    height: 48,
  },
  // New Resident Form Styles
  newResidentForm: {
    maxHeight: 400,
    flexShrink: 1,
  },
  formSection: {
    marginBottom: 16,
  },
  formSectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: C.text,
    marginBottom: 12,
  },
  formInput: {
    backgroundColor: "#fff",
    marginBottom: 8,
  },
  formInputContainer: {
    marginBottom: 8,
  },
  formLabel: {
    fontSize: 14,
    color: "#333",
    marginBottom: 4,
    fontWeight: "500",
  },
  formRadioGroup: {
    marginBottom: 8,
  },
  radioRow: {
    flexDirection: "row",
  },
  radioRowWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  radioItem: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 16,
    marginBottom: 4,
  },
  radioLabel: {
    fontSize: 14,
    color: "#333",
  },
  datePickerButton: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E0E0E0",
    borderRadius: 4,
    padding: 12,
    backgroundColor: "#fff",
  },
  dateText: {
    fontSize: 14,
    color: "#333",
  },
  modalInputContainer: {
    marginBottom: 12,
  },
  modalLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: "#333",
    marginBottom: 6,
  },
  modalZoneContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  modalZoneChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: C.paper,
    borderWidth: 1,
    borderColor: C.line,
  },
  modalZoneChipSelected: {
    backgroundColor: C.mint,
    borderColor: C.inkSoft,
  },
  modalZoneChipText: {
    fontSize: 13,
    color: C.muted,
  },
  modalZoneChipTextSelected: {
    color: C.inkSoft,
    fontWeight: "500",
  },
});

export default HouseholdManagement;
