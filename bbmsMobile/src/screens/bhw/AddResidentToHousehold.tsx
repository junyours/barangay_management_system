// src/screens/bhw/AddResidentToHousehold.tsx

import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Card,
  TextInput,
  Button,
  Divider,
  Badge,
  Searchbar,
  RadioButton,
  Chip,
  Switch,
} from "react-native-paper";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import residentApi from "../../api/residents";
import householdApi from "../../api/households";
import { useOffline } from "../../context/OfflineContext";
import { OfflineData } from "../../services/OfflineData";
import { OfflineActions, shouldQueue } from "../../services/OfflineActions";

interface AddResidentToHouseholdProps {
  navigation: any;
  route: {
    params: {
      householdId: number;
      householdNumber: string;
    };
  };
}

// ============================================
// VALIDATION HELPERS
// ============================================

const validators = {
  name: (value: string): { valid: boolean; message?: string } => {
    if (!value || value.trim().length === 0) {
      return { valid: false, message: "This field is required" };
    }
    if (value.trim().length < 2) {
      return { valid: false, message: "Must be at least 2 characters" };
    }
    if (value.trim().length > 50) {
      return { valid: false, message: "Must be at most 50 characters" };
    }
    if (!/^[a-zA-Z\s\-'.]+$/.test(value.trim())) {
      return {
        valid: false,
        message: "Only letters, spaces, hyphens, and apostrophes allowed",
      };
    }
    return { valid: true };
  },

  phone: (value: string): { valid: boolean; message?: string } => {
    if (!value || value.trim().length === 0) {
      return { valid: true };
    }
    const cleaned = value.replace(/\s/g, "");
    if (!/^[0-9+\-()\s]+$/.test(cleaned)) {
      return { valid: false, message: "Invalid phone number format" };
    }
    if (cleaned.length < 10 || cleaned.length > 15) {
      return { valid: false, message: "Phone number must be 10-15 digits" };
    }
    return { valid: true };
  },

  email: (value: string): { valid: boolean; message?: string } => {
    if (!value || value.trim().length === 0) {
      return { valid: true };
    }
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!re.test(value.trim())) {
      return { valid: false, message: "Please enter a valid email address" };
    }
    if (value.trim().length > 255) {
      return { valid: false, message: "Email is too long" };
    }
    return { valid: true };
  },

  date: (value: Date): { valid: boolean; message?: string } => {
    if (!value || isNaN(value.getTime())) {
      return { valid: false, message: "Please select a valid date" };
    }
    const today = new Date();
    const minDate = new Date(1900, 0, 1);
    if (value < minDate) {
      return { valid: false, message: "Date cannot be before 1900" };
    }
    if (value > today) {
      return { valid: false, message: "Date cannot be in the future" };
    }
    return { valid: true };
  },

  income: (value: string): { valid: boolean; message?: string } => {
    if (!value || value.trim().length === 0) {
      return { valid: true };
    }
    const num = parseFloat(value);
    if (isNaN(num) || num < 0) {
      return { valid: false, message: "Please enter a valid positive number" };
    }
    if (num > 9999999999) {
      return { valid: false, message: "Amount is too large" };
    }
    return { valid: true };
  },

  relationship: (value: string): { valid: boolean; message?: string } => {
    if (!value || value.trim().length === 0) {
      return {
        valid: false,
        message: "Please specify relationship to household",
      };
    }
    if (value.trim().length < 2) {
      return {
        valid: false,
        message: "Relationship must be at least 2 characters",
      };
    }
    if (value.trim().length > 50) {
      return {
        valid: false,
        message: "Relationship must be at most 50 characters",
      };
    }
    return { valid: true };
  },
};

const AddResidentToHousehold: React.FC<AddResidentToHouseholdProps> = ({
  navigation,
  route,
}) => {
  const { householdId, householdNumber } = route.params;
  const { addToQueue } = useOffline();

  // State for existing resident search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedResident, setSelectedResident] = useState<any>(null);
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  // State for creating new resident
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);

  // State for relationship
  const [relationship, setRelationship] = useState("");
  const [relationshipError, setRelationshipError] = useState("");
  const [isPrimary, setIsPrimary] = useState(false);

  // New resident form data
  const [formData, setFormData] = useState({
    first_name: "",
    middle_name: "",
    last_name: "",
    suffix: "",
    phone_number: "",
    email: "", // ✅ ADDED
    gender: "Male",
    citizenship: "Filipino",
    birth_date: new Date(),
    place_of_birth: "",
    civil_status: "Single",
    voter_status: "Registered Local",
    occupation: "",
    monthly_income: "",
    education_attainment: "",
    // Vulnerable-sector flags (all optional)
    PSC_with_disability: false,
    pwd_type: "",
    is_solo_parent: false,
    is_4ps_beneficiary: false,
    is_indigenous: false,
    is_indigent: false,
  });

  // Form errors
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Search for existing residents
  const searchResidents = async (query: string) => {
    if (!query || query.length < 2) {
      setSearchResults([]);
      return;
    }

    setSearching(true);
    try {
      const data: any[] = await OfflineData.searchResidents(query); // live when online, local cache when offline

      const filtered = data.filter((r: any) => {
        if (r.households && Array.isArray(r.households)) {
          return !r.households.some((h: any) => h.id === householdId);
        }
        return true;
      });

      setSearchResults(filtered);
    } catch (error) {
      console.error("Search error:", error);
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    if (query.length >= 2) {
      searchResidents(query);
    } else {
      setSearchResults([]);
    }
  };

  const handleSelectResident = (resident: any) => {
    setSelectedResident(resident);
    setShowCreateForm(false);
    setRelationshipError("");
    setSearchQuery("");
    setSearchResults([]);
  };

  const handleClearSelection = () => {
    setSelectedResident(null);
    setSearchQuery("");
    setSearchResults([]);
    setRelationship("");
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    const firstNameResult = validators.name(formData.first_name);
    if (!firstNameResult.valid)
      newErrors.first_name = firstNameResult.message || "";

    const lastNameResult = validators.name(formData.last_name);
    if (!lastNameResult.valid)
      newErrors.last_name = lastNameResult.message || "";

    const birthDateResult = validators.date(formData.birth_date);
    if (!birthDateResult.valid)
      newErrors.birth_date = birthDateResult.message || "";

    const phoneResult = validators.phone(formData.phone_number);
    if (!phoneResult.valid) newErrors.phone_number = phoneResult.message || "";

    // ✅ Validate email
    const emailResult = validators.email(formData.email);
    if (!emailResult.valid) newErrors.email = emailResult.message || "";

    const incomeResult = validators.income(formData.monthly_income);
    if (!incomeResult.valid)
      newErrors.monthly_income = incomeResult.message || "";

    const relationshipResult = validators.relationship(relationship);
    if (!relationshipResult.valid) {
      newErrors.relationship = relationshipResult.message || "";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleAddExistingResident = async () => {
    const relationshipResult = validators.relationship(relationship);
    if (!relationshipResult.valid) {
      setRelationshipError(relationshipResult.message || "");
      Alert.alert("Validation Error", relationshipResult.message);
      return;
    }
    setRelationshipError("");

    if (!selectedResident) {
      Alert.alert("Error", "Please select a resident");
      return;
    }

    setSubmitting(true);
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
          [{ text: "OK", onPress: () => navigation.goBack() }],
        );
        return;
      }
      await residentApi.addResidentToHousehold({
        resident_id: selectedResident.id,
        household_id: householdId,
        relationship_to_household: relationship.trim(),
        is_primary: isPrimary,
      });
      Alert.alert("Success", "Resident added to household successfully", [
        { text: "OK", onPress: () => navigation.goBack() },
      ]);
    } catch (error: any) {
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to add resident",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateAndAdd = async () => {
    if (!validateForm()) {
      const errorMessages = Object.values(errors).filter((msg) => msg);
      if (errorMessages.length > 0) {
        Alert.alert("Validation Error", errorMessages[0]);
      }
      return;
    }

    setCreating(true);
    try {
      const residentData = {
        first_name: formData.first_name.trim(),
        middle_name: formData.middle_name.trim() || null,
        last_name: formData.last_name.trim(),
        suffix: formData.suffix.trim() || null,
        phone_number: formData.phone_number.trim() || null,
        email: formData.email.trim()
          ? formData.email.trim().toLowerCase()
          : null, // ✅ ADDED
        gender: formData.gender,
        citizenship: formData.citizenship || "Filipino",
        birth_date: formData.birth_date.toISOString().split("T")[0],
        place_of_birth: formData.place_of_birth || "Opol, Misamis Oriental",
        civil_status: formData.civil_status || "Single",
        voter_status: formData.voter_status || "Not Registered",
        occupation: formData.occupation || null,
        monthly_income: formData.monthly_income
          ? parseFloat(formData.monthly_income)
          : null,
        education_attainment: formData.education_attainment || "N/A",
        relationship_to_head: relationship.trim() || null,
        PSC_with_disability: formData.PSC_with_disability,
        pwd_type: formData.PSC_with_disability
          ? formData.pwd_type || null
          : null,
        is_solo_parent: formData.is_solo_parent,
        is_4ps_beneficiary: formData.is_4ps_beneficiary,
        is_indigenous: formData.is_indigenous,
        is_indigent: formData.is_indigent,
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
          [{ text: "OK", onPress: () => navigation.goBack() }],
        );
        return;
      }

      const response = await residentApi.create(residentData);
      const newResident = response.data || response;

      if (newResident && newResident.id) {
        await residentApi.addResidentToHousehold({
          resident_id: newResident.id,
          household_id: householdId,
          relationship_to_household: relationship.trim(),
          is_primary: isPrimary,
        });

        Alert.alert(
          "Success",
          "New resident created and added to household successfully",
          [{ text: "OK", onPress: () => navigation.goBack() }],
        );
      }
    } catch (error: any) {
      console.error("Create and add error:", error);
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to create and add resident",
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRemoveResident = async () => {
    if (!selectedResident) {
      Alert.alert("Error", "Please select a resident to remove");
      return;
    }

    Alert.alert(
      "Remove Resident",
      `Are you sure you want to remove ${selectedResident.first_name} ${selectedResident.last_name} from this household?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            setSubmitting(true);
            try {
              if (shouldQueue(householdId, selectedResident.id)) {
                await OfflineActions.removeResident(addToQueue, {
                  householdId,
                  residentId: selectedResident.id,
                });
                Alert.alert(
                  "Saved offline",
                  "Removal will be uploaded when you are back online.",
                  [{ text: "OK", onPress: handleClearSelection }],
                );
                return;
              }
              await residentApi.removeResidentFromHousehold({
                resident_id: selectedResident.id,
                household_id: householdId,
              });
              Alert.alert(
                "Success",
                "Resident removed from household successfully",
                [{ text: "OK", onPress: handleClearSelection }],
              );
            } catch (error: any) {
              Alert.alert(
                "Error",
                error.response?.data?.message || "Failed to remove resident",
              );
            } finally {
              setSubmitting(false);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Add Resident</Text>
        <View style={{ width: 40 }} />
      </View>

      <Card style={styles.householdCard}>
        <Card.Content>
          <View style={styles.householdInfo}>
            <Ionicons name="home-outline" size={24} color="#2E7D32" />
            <View style={styles.householdDetails}>
              <Text style={styles.householdNumber}>{householdNumber}</Text>
              <Text style={styles.householdLabel}>
                Adding resident to this household
              </Text>
            </View>
          </View>
        </Card.Content>
      </Card>

      <ScrollView style={styles.content}>
        {/* Relationship Input */}
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Relationship Details</Text>
            <Divider style={styles.divider} />

            <TextInput
              mode="outlined"
              label="Relationship to Household *"
              value={relationship}
              onChangeText={(text) => {
                setRelationship(text);
                setRelationshipError("");
                const result = validators.relationship(text);
                if (!result.valid) {
                  setRelationshipError(result.message || "");
                }
              }}
              style={styles.input}
              outlineColor={relationshipError ? "#F44336" : "#E0E0E0"}
              activeOutlineColor="#2E7D32"
              placeholder="e.g., Head, Spouse, Child, etc."
              error={!!relationshipError}
            />
            {relationshipError ? (
              <Text style={styles.errorText}>{relationshipError}</Text>
            ) : null}

            <View style={styles.booleanContainer}>
              <Text style={styles.label}>Is Head of Family?</Text>
              <View style={styles.booleanOptions}>
                <TouchableOpacity
                  style={[
                    styles.booleanOption,
                    isPrimary === true && styles.booleanOptionSelected,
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
                  <Text style={styles.booleanOptionText}>Yes</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.booleanOption,
                    isPrimary === false && styles.booleanOptionSelected,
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
                  <Text style={styles.booleanOptionText}>No</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Card.Content>
        </Card>

        {/* Search Existing Resident */}
        <Card style={[styles.card, styles.searchCard]}>
          <Card.Content>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionHeaderLeft}>
                <Ionicons name="search-outline" size={20} color="#2E7D32" />
                <Text style={styles.cardTitle}>Search Existing Resident</Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowCreateForm(!showCreateForm)}
                style={styles.createNewButton}
              >
                <Ionicons name="add-circle" size={22} color="#2E7D32" />
                <Text style={styles.createNewText}>New</Text>
              </TouchableOpacity>
            </View>
            <Divider style={styles.divider} />

            <View
              style={[
                styles.searchWrapper,
                isSearchFocused && styles.searchWrapperFocused,
              ]}
            >
              <View style={styles.searchIconContainer}>
                <Ionicons
                  name={isSearchFocused ? "search" : "search-outline"}
                  size={20}
                  color={isSearchFocused ? "#2E7D32" : "#999"}
                />
              </View>
              <TextInput
                mode="flat"
                placeholder="Search by first name, last name..."
                value={searchQuery}
                onChangeText={handleSearch}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setIsSearchFocused(false)}
                style={[
                  styles.searchInput,
                  isSearchFocused && styles.searchInputFocused,
                  selectedResident && styles.searchInputDisabled,
                ]}
                underlineColor="transparent"
                activeUnderlineColor="transparent"
                editable={!selectedResident}
                selectionColor="#2E7D32"
                placeholderTextColor="#999"
              />
              {searchQuery.length > 0 && !selectedResident && (
                <TouchableOpacity
                  onPress={() => {
                    setSearchQuery("");
                    setSearchResults([]);
                  }}
                  style={styles.clearSearchButton}
                >
                  <Ionicons name="close-circle" size={20} color="#999" />
                </TouchableOpacity>
              )}
            </View>

            {searching ? (
              <View style={styles.searchStatusContainer}>
                <ActivityIndicator size="small" color="#2E7D32" />
                <Text style={styles.searchStatusText}>Searching...</Text>
              </View>
            ) : searchResults.length > 0 ? (
              <View style={styles.resultsContainer}>
                <Text style={styles.resultsCount}>
                  {searchResults.length} resident
                  {searchResults.length > 1 ? "s" : ""} found
                </Text>
                <ScrollView
                  style={styles.resultsList}
                  showsVerticalScrollIndicator={false}
                >
                  {searchResults.map((resident) => (
                    <TouchableOpacity
                      key={resident.id}
                      style={[
                        styles.resultItem,
                        selectedResident?.id === resident.id &&
                          styles.resultItemSelected,
                      ]}
                      onPress={() => handleSelectResident(resident)}
                      activeOpacity={0.7}
                    >
                      <View style={styles.resultAvatar}>
                        <Text style={styles.resultAvatarText}>
                          {resident.first_name?.[0]}
                          {resident.last_name?.[0]}
                        </Text>
                      </View>
                      <View style={styles.resultInfo}>
                        <Text style={styles.resultName}>
                          {resident.first_name} {resident.last_name}
                        </Text>
                        <View style={styles.resultTags}>
                          <Chip
                            style={styles.resultChip}
                            textStyle={styles.resultChipText}
                            compact
                          >
                            {resident.gender}
                          </Chip>
                          <Chip
                            style={[styles.resultChip, styles.resultChipStatus]}
                            textStyle={styles.resultChipText}
                            compact
                          >
                            {resident.civil_status || "N/A"}
                          </Chip>
                        </View>
                      </View>
                      {selectedResident?.id === resident.id ? (
                        <Ionicons
                          name="checkmark-circle"
                          size={24}
                          color="#2E7D32"
                        />
                      ) : (
                        <Ionicons
                          name="chevron-forward"
                          size={20}
                          color="#ccc"
                        />
                      )}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            ) : searchQuery.length >= 2 && !selectedResident ? (
              <View style={styles.noResultsContainer}>
                <Ionicons name="person-outline" size={40} color="#ccc" />
                <Text style={styles.noResultsText}>No residents found</Text>
                <Text style={styles.noResultsSubtext}>
                  Try a different name or create a new resident
                </Text>
                <TouchableOpacity
                  style={styles.createNewResidentButton}
                  onPress={() => setShowCreateForm(true)}
                >
                  <Ionicons
                    name="add-radio-button-off-outline"
                    size={18}
                    color="#fff"
                  />
                  <Text style={styles.createNewResidentText}>
                    Create New Resident
                  </Text>
                </TouchableOpacity>
              </View>
            ) : !selectedResident ? (
              <View style={styles.searchHintContainer}>
                <Ionicons name="search-outline" size={24} color="#ccc" />
                <Text style={styles.searchHintText}>
                  Type at least 2 characters to search
                </Text>
              </View>
            ) : null}

            {selectedResident && (
              <View style={styles.selectedResidentCard}>
                <View style={styles.selectedResidentHeader}>
                  <View style={styles.selectedResidentAvatar}>
                    <Text style={styles.selectedResidentAvatarText}>
                      {selectedResident.first_name?.[0]}
                      {selectedResident.last_name?.[0]}
                    </Text>
                  </View>
                  <View style={styles.selectedResidentInfo}>
                    <Text style={styles.selectedResidentName}>
                      {selectedResident.first_name} {selectedResident.last_name}
                    </Text>
                    <View style={styles.selectedResidentTags}>
                      <Chip
                        style={styles.selectedChip}
                        textStyle={styles.selectedChipText}
                        compact
                      >
                        {selectedResident.gender}
                      </Chip>
                      <Chip
                        style={[styles.selectedChip, styles.selectedChipStatus]}
                        textStyle={styles.selectedChipText}
                        compact
                      >
                        {selectedResident.civil_status || "N/A"}
                      </Chip>
                    </View>
                  </View>
                </View>
                <View style={styles.selectedResidentActions}>
                  <TouchableOpacity
                    onPress={handleRemoveResident}
                    style={styles.removeResidentButton}
                  >
                    <Ionicons name="trash-outline" size={20} color="#F44336" />
                    <Text style={styles.removeResidentText}>Remove</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleClearSelection}
                    style={styles.changeResidentButton}
                  >
                    <Ionicons
                      name="refresh-outline"
                      size={20}
                      color="#2196F3"
                    />
                    <Text style={styles.changeResidentText}>Change</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </Card.Content>
        </Card>

        {/* Create New Resident Form */}
        {showCreateForm && (
          <Card style={styles.card}>
            <Card.Content>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionHeaderLeft}>
                  <Ionicons
                    name="person-add-outline"
                    size={20}
                    color="#2E7D32"
                  />
                  <Text style={styles.cardTitle}>Create New Resident</Text>
                </View>
                <TouchableOpacity onPress={() => setShowCreateForm(false)}>
                  <Ionicons name="close" size={24} color="#999" />
                </TouchableOpacity>
              </View>
              <Divider style={styles.divider} />

              <View style={styles.row}>
                <View style={[styles.halfWidth, { marginRight: 8 }]}>
                  <TextInput
                    mode="outlined"
                    label="First Name *"
                    value={formData.first_name}
                    onChangeText={(text) => {
                      setFormData({ ...formData, first_name: text });
                      const result = validators.name(text);
                      if (!result.valid) {
                        setErrors({
                          ...errors,
                          first_name: result.message || "",
                        });
                      } else {
                        setErrors({ ...errors, first_name: "" });
                      }
                    }}
                    style={styles.input}
                    outlineColor={errors.first_name ? "#F44336" : "#E0E0E0"}
                    activeOutlineColor="#2E7D32"
                    error={!!errors.first_name}
                  />
                  {errors.first_name ? (
                    <Text style={styles.errorText}>{errors.first_name}</Text>
                  ) : null}
                </View>
                <View style={styles.halfWidth}>
                  <TextInput
                    mode="outlined"
                    label="Last Name *"
                    value={formData.last_name}
                    onChangeText={(text) => {
                      setFormData({ ...formData, last_name: text });
                      const result = validators.name(text);
                      if (!result.valid) {
                        setErrors({
                          ...errors,
                          last_name: result.message || "",
                        });
                      } else {
                        setErrors({ ...errors, last_name: "" });
                      }
                    }}
                    style={styles.input}
                    outlineColor={errors.last_name ? "#F44336" : "#E0E0E0"}
                    activeOutlineColor="#2E7D32"
                    error={!!errors.last_name}
                  />
                  {errors.last_name ? (
                    <Text style={styles.errorText}>{errors.last_name}</Text>
                  ) : null}
                </View>
              </View>

              <TextInput
                mode="outlined"
                label="Middle Name"
                value={formData.middle_name}
                onChangeText={(text) => {
                  setFormData({ ...formData, middle_name: text });
                }}
                style={styles.input}
                outlineColor="#E0E0E0"
                activeOutlineColor="#2E7D32"
              />

              <TextInput
                mode="outlined"
                label="Suffix (e.g., Jr., Sr., III)"
                value={formData.suffix}
                onChangeText={(text) => {
                  setFormData({ ...formData, suffix: text });
                }}
                style={styles.input}
                outlineColor="#E0E0E0"
                activeOutlineColor="#2E7D32"
                placeholder="Optional"
              />

              <TextInput
                mode="outlined"
                label="Phone Number"
                value={formData.phone_number}
                onChangeText={(text) => {
                  setFormData({ ...formData, phone_number: text });
                  const result = validators.phone(text);
                  if (!result.valid) {
                    setErrors({
                      ...errors,
                      phone_number: result.message || "",
                    });
                  } else {
                    setErrors({ ...errors, phone_number: "" });
                  }
                }}
                style={styles.input}
                keyboardType="phone-pad"
                outlineColor={errors.phone_number ? "#F44336" : "#E0E0E0"}
                activeOutlineColor="#2E7D32"
                error={!!errors.phone_number}
                placeholder="e.g., 09123456789"
              />
              {errors.phone_number ? (
                <Text style={styles.errorText}>{errors.phone_number}</Text>
              ) : null}

              {/* ✅ EMAIL INPUT */}
              <TextInput
                mode="outlined"
                label="Email (Gmail)"
                value={formData.email}
                onChangeText={(text) => {
                  setFormData({ ...formData, email: text });
                  const result = validators.email(text);
                  if (!result.valid) {
                    setErrors({ ...errors, email: result.message || "" });
                  } else {
                    setErrors({ ...errors, email: "" });
                  }
                }}
                style={styles.input}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                outlineColor={errors.email ? "#F44336" : "#E0E0E0"}
                activeOutlineColor="#2E7D32"
                error={!!errors.email}
                placeholder="e.g., juandelacruz@gmail.com"
              />
              {errors.email ? (
                <Text style={styles.errorText}>{errors.email}</Text>
              ) : (
                <Text style={styles.helperText}>
                  Used to verify this resident when they create an account
                </Text>
              )}

              <View style={styles.inputContainer}>
                <Text style={styles.label}>Gender *</Text>
                <RadioButton.Group
                  value={formData.gender}
                  onValueChange={(value) =>
                    setFormData({ ...formData, gender: value })
                  }
                >
                  <View style={styles.radioGroup}>
                    <View style={styles.radioItem}>
                      <RadioButton value="Male" />
                      <Text style={styles.radioLabel}>Male</Text>
                    </View>
                    <View style={styles.radioItem}>
                      <RadioButton value="Female" />
                      <Text style={styles.radioLabel}>Female</Text>
                    </View>
                  </View>
                </RadioButton.Group>
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.label}>Birth Date *</Text>
                <TouchableOpacity
                  style={[
                    styles.datePickerButton,
                    errors.birth_date && styles.datePickerError,
                  ]}
                  onPress={() => setShowDatePicker(true)}
                >
                  <Text style={styles.dateText}>
                    {formData.birth_date.toLocaleDateString()}
                  </Text>
                  <Ionicons name="calendar-outline" size={20} color="#666" />
                </TouchableOpacity>
                {errors.birth_date ? (
                  <Text style={styles.errorText}>{errors.birth_date}</Text>
                ) : null}
                {showDatePicker && (
                  <DateTimePicker
                    value={formData.birth_date}
                    mode="date"
                    display="default"
                    maximumDate={new Date()}
                    onChange={(event, selectedDate) => {
                      setShowDatePicker(false);
                      if (selectedDate) {
                        setFormData({ ...formData, birth_date: selectedDate });
                        const result = validators.date(selectedDate);
                        if (!result.valid) {
                          setErrors({
                            ...errors,
                            birth_date: result.message || "",
                          });
                        } else {
                          setErrors({ ...errors, birth_date: "" });
                        }
                      }
                    }}
                  />
                )}
              </View>

              <TextInput
                mode="outlined"
                label="Place of Birth"
                value={formData.place_of_birth}
                onChangeText={(text) => {
                  setFormData({ ...formData, place_of_birth: text });
                }}
                style={styles.input}
                outlineColor="#E0E0E0"
                activeOutlineColor="#2E7D32"
              />

              <View style={styles.inputContainer}>
                <Text style={styles.label}>Civil Status *</Text>
                <RadioButton.Group
                  value={formData.civil_status}
                  onValueChange={(value) =>
                    setFormData({ ...formData, civil_status: value })
                  }
                >
                  <View style={styles.radioGroup}>
                    {["Single", "Married", "Widow", "Legally Separated"].map(
                      (status) => (
                        <View key={status} style={styles.radioItem}>
                          <RadioButton value={status} />
                          <Text style={styles.radioLabel}>{status}</Text>
                        </View>
                      ),
                    )}
                  </View>
                </RadioButton.Group>
              </View>

              <TextInput
                mode="outlined"
                label="Occupation"
                value={formData.occupation}
                onChangeText={(text) => {
                  setFormData({ ...formData, occupation: text });
                }}
                style={styles.input}
                outlineColor="#E0E0E0"
                activeOutlineColor="#2E7D32"
              />

              <TextInput
                mode="outlined"
                label="Monthly Income"
                value={formData.monthly_income}
                onChangeText={(text) => {
                  setFormData({ ...formData, monthly_income: text });
                  const result = validators.income(text);
                  if (!result.valid) {
                    setErrors({
                      ...errors,
                      monthly_income: result.message || "",
                    });
                  } else {
                    setErrors({ ...errors, monthly_income: "" });
                  }
                }}
                style={styles.input}
                keyboardType="numeric"
                outlineColor={errors.monthly_income ? "#F44336" : "#E0E0E0"}
                activeOutlineColor="#2E7D32"
                error={!!errors.monthly_income}
                placeholder="0.00"
              />
              {errors.monthly_income ? (
                <Text style={styles.errorText}>{errors.monthly_income}</Text>
              ) : null}

              <TextInput
                mode="outlined"
                label="Education Attainment"
                value={formData.education_attainment}
                onChangeText={(text) => {
                  setFormData({ ...formData, education_attainment: text });
                }}
                style={styles.input}
                outlineColor="#E0E0E0"
                activeOutlineColor="#2E7D32"
                placeholder="e.g., High School Graduate, College Graduate"
              />

              <View style={styles.inputContainer}>
                <Text style={styles.label}>Citizenship</Text>
                <RadioButton.Group
                  value={formData.citizenship}
                  onValueChange={(value) =>
                    setFormData({ ...formData, citizenship: value })
                  }
                >
                  <View style={styles.radioGroup}>
                    <View style={styles.radioItem}>
                      <RadioButton value="Filipino" />
                      <Text style={styles.radioLabel}>Filipino</Text>
                    </View>
                    <View style={styles.radioItem}>
                      <RadioButton value="Other" />
                      <Text style={styles.radioLabel}>Other</Text>
                    </View>
                  </View>
                </RadioButton.Group>
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.label}>Voter Status</Text>
                <RadioButton.Group
                  value={formData.voter_status}
                  onValueChange={(value) =>
                    setFormData({ ...formData, voter_status: value })
                  }
                >
                  <View style={styles.radioGroup}>
                    {[
                      "Registered Local",
                      "Registered_Outside",
                      "Not Registered",
                    ].map((status) => (
                      <View key={status} style={styles.radioItem}>
                        <RadioButton value={status} />
                        <Text style={styles.radioLabel}>{status}</Text>
                      </View>
                    ))}
                  </View>
                </RadioButton.Group>
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.label}>Sector (optional)</Text>

                <View style={styles.sectorRow}>
                  <Text style={styles.sectorLabel}>Person with disability</Text>
                  <Switch
                    value={formData.PSC_with_disability}
                    color="#2E7D32"
                    onValueChange={(value) =>
                      setFormData({
                        ...formData,
                        PSC_with_disability: value,
                        pwd_type: value ? formData.pwd_type : "",
                      })
                    }
                  />
                </View>
                {formData.PSC_with_disability && (
                  <View style={styles.sectorChips}>
                    {[
                      "Physical",
                      "Visual",
                      "Hearing",
                      "Speech",
                      "Intellectual",
                      "Psychosocial",
                    ].map((type) => (
                      <Chip
                        key={type}
                        selected={formData.pwd_type === type}
                        onPress={() =>
                          setFormData({ ...formData, pwd_type: type })
                        }
                        style={styles.sectorChip}
                      >
                        {type}
                      </Chip>
                    ))}
                  </View>
                )}

                <View style={styles.sectorRow}>
                  <Text style={styles.sectorLabel}>Solo parent</Text>
                  <Switch
                    value={formData.is_solo_parent}
                    color="#2E7D32"
                    onValueChange={(value) =>
                      setFormData({ ...formData, is_solo_parent: value })
                    }
                  />
                </View>
                <View style={styles.sectorRow}>
                  <Text style={styles.sectorLabel}>4Ps beneficiary</Text>
                  <Switch
                    value={formData.is_4ps_beneficiary}
                    color="#2E7D32"
                    onValueChange={(value) =>
                      setFormData({ ...formData, is_4ps_beneficiary: value })
                    }
                  />
                </View>
                <View style={styles.sectorRow}>
                  <Text style={styles.sectorLabel}>Indigenous people</Text>
                  <Switch
                    value={formData.is_indigenous}
                    color="#2E7D32"
                    onValueChange={(value) =>
                      setFormData({ ...formData, is_indigenous: value })
                    }
                  />
                </View>
                <View style={styles.sectorRow}>
                  <Text style={styles.sectorLabel}>Indigent</Text>
                  <Switch
                    value={formData.is_indigent}
                    color="#2E7D32"
                    onValueChange={(value) =>
                      setFormData({ ...formData, is_indigent: value })
                    }
                  />
                </View>
              </View>

              <Button
                mode="contained"
                onPress={handleCreateAndAdd}
                loading={creating}
                disabled={creating}
                style={styles.createButton}
                contentStyle={styles.createButtonContent}
              >
                Create Resident & Add to Household
              </Button>
            </Card.Content>
          </Card>
        )}

        {/* Add Button */}
        {selectedResident && !showCreateForm && (
          <View style={styles.addSection}>
            <Button
              mode="contained"
              onPress={handleAddExistingResident}
              loading={submitting}
              disabled={submitting || !relationship.trim()}
              style={styles.addButton}
              contentStyle={styles.addButtonContent}
            >
              Add to Household
            </Button>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  sectorRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  sectorLabel: {
    fontSize: 14,
    color: "#1a1a1a",
    flex: 1,
    paddingRight: 12,
  },
  sectorChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  sectorChip: {
    marginRight: 4,
    marginBottom: 4,
  },
  container: { flex: 1, backgroundColor: "#F5F5F5" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
  },
  headerTitle: { fontSize: 18, fontWeight: "600", color: "#1a1a1a" },
  householdCard: {
    margin: 16,
    backgroundColor: "#E8F5E9",
    elevation: 0,
  },
  householdInfo: { flexDirection: "row", alignItems: "center" },
  householdDetails: { marginLeft: 12, flex: 1 },
  householdNumber: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1a1a1a",
  },
  householdLabel: { fontSize: 12, color: "#666" },
  content: { flex: 1, paddingHorizontal: 16 },
  card: {
    marginBottom: 16,
    backgroundColor: "#fff",
    elevation: 2,
  },
  searchCard: { elevation: 3 },
  cardTitle: { fontSize: 16, fontWeight: "600", color: "#1a1a1a" },
  divider: { marginVertical: 12 },
  input: { backgroundColor: "#fff", marginBottom: 4 },
  inputContainer: { marginBottom: 12 },
  label: {
    fontSize: 14,
    color: "#333",
    marginBottom: 4,
    fontWeight: "500",
  },
  row: { flexDirection: "row" },
  halfWidth: { flex: 1 },
  radioGroup: { flexDirection: "row", flexWrap: "wrap" },
  radioItem: {
    flexDirection: "row",
    alignItems: "center",
    marginRight: 16,
  },
  radioLabel: { fontSize: 14, color: "#333" },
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
  datePickerError: { borderColor: "#F44336" },
  dateText: { fontSize: 14, color: "#333" },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  createNewButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#E8F5E9",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  createNewText: { fontSize: 13, color: "#2E7D32", fontWeight: "500" },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F5F5F5",
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  searchWrapperFocused: {
    borderColor: "#2E7D32",
    backgroundColor: "#fff",
  },
  searchIconContainer: { marginRight: 8 },
  searchInput: {
    flex: 1,
    height: 48,
    fontSize: 15,
    color: "#1a1a1a",
    backgroundColor: "transparent",
    paddingHorizontal: 0,
  },
  searchInputFocused: { color: "#1a1a1a" },
  searchInputDisabled: { opacity: 0.6 },
  clearSearchButton: { padding: 4 },
  searchStatusContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    gap: 8,
  },
  searchStatusText: { fontSize: 14, color: "#666" },
  resultsContainer: { marginTop: 8 },
  resultsCount: {
    fontSize: 12,
    color: "#666",
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  resultsList: { maxHeight: 220 },
  resultItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 4,
    backgroundColor: "#FAFAFA",
  },
  resultItemSelected: {
    backgroundColor: "#E8F5E9",
    borderWidth: 1,
    borderColor: "#2E7D32",
  },
  resultAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#2E7D32",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  resultAvatarText: { color: "#fff", fontSize: 14, fontWeight: "bold" },
  resultInfo: { flex: 1 },
  resultName: { fontSize: 15, fontWeight: "500", color: "#1a1a1a" },
  resultTags: { flexDirection: "row", gap: 4, marginTop: 4 },
  resultChip: { height: 20, backgroundColor: "#F0F0F0" },
  resultChipStatus: { backgroundColor: "#E3F2FD" },
  resultChipText: { fontSize: 10, color: "#666" },
  noResultsContainer: {
    alignItems: "center",
    paddingVertical: 24,
    paddingHorizontal: 16,
  },
  noResultsText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#666",
    marginTop: 8,
  },
  noResultsSubtext: {
    fontSize: 13,
    color: "#999",
    marginTop: 4,
    textAlign: "center",
  },
  createNewResidentButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2E7D32",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 12,
    gap: 8,
  },
  createNewResidentText: { color: "#fff", fontSize: 14, fontWeight: "500" },
  searchHintContainer: { alignItems: "center", paddingVertical: 20 },
  searchHintText: { fontSize: 13, color: "#999", marginTop: 6 },
  selectedResidentCard: {
    backgroundColor: "#E8F5E9",
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#2E7D32",
  },
  selectedResidentHeader: { flexDirection: "row", alignItems: "center" },
  selectedResidentAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#2E7D32",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  selectedResidentAvatarText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  selectedResidentInfo: { flex: 1 },
  selectedResidentName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1a1a1a",
  },
  selectedResidentTags: { flexDirection: "row", gap: 4, marginTop: 2 },
  selectedChip: { height: 20, backgroundColor: "#C8E6C9" },
  selectedChipStatus: { backgroundColor: "#BBDEFB" },
  selectedChipText: { fontSize: 10, color: "#2E7D32" },
  selectedResidentActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 12,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.06)",
  },
  removeResidentButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  removeResidentText: { color: "#F44336", fontSize: 13, fontWeight: "500" },
  changeResidentButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  changeResidentText: { color: "#2196F3", fontSize: 13, fontWeight: "500" },
  booleanContainer: { marginBottom: 12 },
  booleanOptions: { flexDirection: "row", gap: 16 },
  booleanOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  booleanOptionSelected: {
    borderColor: "#2E7D32",
    backgroundColor: "#E8F5E9",
  },
  booleanOptionText: { fontSize: 14, color: "#333" },
  errorText: {
    color: "#F44336",
    fontSize: 12,
    marginBottom: 8,
    marginTop: -4,
  },
  helperText: {
    fontSize: 11,
    color: "#999",
    marginBottom: 12,
    marginTop: -4,
    marginLeft: 4,
    fontStyle: "italic",
  },
  createButton: {
    marginTop: 8,
    backgroundColor: "#2E7D32",
    borderRadius: 8,
  },
  createButtonContent: { height: 48 },
  addSection: { marginBottom: 40 },
  addButton: {
    marginTop: 8,
    backgroundColor: "#2E7D32",
    borderRadius: 8,
  },
  addButtonContent: { height: 48 },
});

export default AddResidentToHousehold;
