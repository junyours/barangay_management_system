// src/screens/zone-leader/ClearanceGeneration.tsx

import React, { useState, useCallback, useMemo, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  StatusBar,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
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

const PURPOSE_SUGGESTIONS = ["Employment", "Travel", "School"];

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */
interface ClearanceGenerationProps {
  navigation: any;
  route?: {
    params?: {
      residentId?: number;
      residentName?: string;
    };
  };
}

interface ResidentEntry {
  resident: any;
  household: string | null;
  zone: string | null;
  searchText: string;
}

interface ClearanceResult {
  id?: number;
  reference?: string;
  residentName: string;
  purpose: string;
  remarks: string;
}

/* ------------------------------------------------------------------ */
/* Resident data helpers                                               */
/* The API nests household and zone data in several shapes, so these   */
/* check each known location in order and return the first match.      */
/* ------------------------------------------------------------------ */
const nameOf = (value: any): string | null => {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (typeof value === "object" && value.name) return String(value.name);
  return null;
};

const getHouseholdNumber = (resident: any): string | null => {
  if (!resident) return null;
  const hh = Array.isArray(resident.households)
    ? resident.households[0]
    : undefined;

  const found =
    resident.household_number ||
    hh?.household_number ||
    hh?.pivot?.household_number ||
    resident.household?.household_number ||
    resident.pivot?.household_number;

  return found ? String(found) : null;
};

const getZoneName = (resident: any): string | null => {
  if (!resident) return null;
  const hh = Array.isArray(resident.households)
    ? resident.households[0]
    : undefined;

  const found =
    resident.zone_name ||
    nameOf(resident.zone) ||
    hh?.address?.barangay_zone?.name ||
    hh?.address?.barangayZone?.name ||
    nameOf(hh?.address?.zone) ||
    hh?.barangay_zone?.name ||
    hh?.barangayZone?.name ||
    hh?.zone_name ||
    nameOf(hh?.zone) ||
    resident.address?.barangay_zone?.name ||
    resident.address?.barangayZone?.name ||
    nameOf(resident.address?.zone) ||
    resident.pivot?.zone_name ||
    nameOf(resident.pivot?.zone) ||
    resident.pivot?.barangay_zone?.name;

  if (found) return String(found);

  // Fall back to a zone number when only an id is available.
  if (resident.zone_id) return `Zone ${resident.zone_id}`;
  if (typeof hh?.address?.zone === "number") return `Zone ${hh.address.zone}`;
  if (hh?.address?.zone_id) return `Zone ${hh.address.zone_id}`;

  return null;
};

const unwrapList = (res: any): any[] => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

const initialsOf = (r: any) =>
  `${(r?.first_name || "")[0] || ""}${(r?.last_name || "")[0] || ""}`.toUpperCase() ||
  "?";

const fullNameOf = (r: any) =>
  `${r?.first_name || ""} ${r?.last_name || ""}`.trim() || "Unnamed resident";

/* ------------------------------------------------------------------ */
/* Form field                                                          */
/* ------------------------------------------------------------------ */
interface FormFieldProps extends TextInputProps {
  label: string;
  required?: boolean;
}

const FormField: React.FC<FormFieldProps> = ({
  label,
  required,
  ...inputProps
}) => {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.formField}>
      <View style={styles.formLabelRow}>
        <Text style={styles.formLabel}>{label}</Text>
        {required && <Text style={styles.formRequired}>Required</Text>}
      </View>
      <View
        style={[
          styles.inputWrap,
          inputProps.multiline && styles.inputWrapMultiline,
          focused && styles.inputWrapFocused,
        ]}
      >
        <TextInput
          {...inputProps}
          style={[styles.input, inputProps.multiline && styles.inputMultiline]}
          placeholderTextColor="#9AA9A1"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </View>
    </View>
  );
};

/* A label and value row used in the confirmation summary. */
const SummaryRow: React.FC<{
  label: string;
  value: string;
  last?: boolean;
}> = ({ label, value, last }) => (
  <View style={[styles.summaryRow, !last && styles.summaryRowDivider]}>
    <Text style={styles.summaryLabel}>{label}</Text>
    <Text style={styles.summaryValue}>{value}</Text>
  </View>
);

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */
const ClearanceGeneration: React.FC<ClearanceGenerationProps> = ({
  navigation,
  route,
}) => {
  const insets = useSafeAreaInsets();
  const presetResidentId = route?.params?.residentId;

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedResident, setSelectedResident] = useState<any>(null);
  const [allResidents, setAllResidents] = useState<any[]>([]);
  const [formData, setFormData] = useState({ purpose: "", remarks: "" });
  const [result, setResult] = useState<ClearanceResult | null>(null);

  // The preselected resident is applied once, so "Generate another" or a
  // refresh on focus never puts them back after the leader changes it.
  const appliedPreset = useRef(false);

  const fetchResidents = useCallback(async () => {
    try {
      const response = await zoneApi.getResidents();
      const residents = unwrapList(response);
      setAllResidents(residents);

      if (presetResidentId && !appliedPreset.current) {
        appliedPreset.current = true;
        const preselected = residents.find(
          (r: any) => r.id === presetResidentId,
        );
        if (preselected) setSelectedResident(preselected);
      }
    } catch (error: any) {
      console.error("Error fetching residents:", error);
      setAllResidents([]);
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to load residents",
      );
    } finally {
      setLoading(false);
    }
  }, [presetResidentId]);

  // Runs on mount and every time the screen regains focus.
  useFocusEffect(
    useCallback(() => {
      fetchResidents();
    }, [fetchResidents]),
  );

  /* Precompute household and zone once per fetch, not per keystroke. */
  const entries = useMemo<ResidentEntry[]>(
    () =>
      allResidents.map((resident) => {
        const household = getHouseholdNumber(resident);
        const zone = getZoneName(resident);
        const first = (resident.first_name || "").toLowerCase();
        const last = (resident.last_name || "").toLowerCase();
        return {
          resident,
          household,
          zone,
          searchText: `${first} ${last} ${(household || "").toLowerCase()} ${(
            zone || ""
          ).toLowerCase()}`,
        };
      }),
    [allResidents],
  );

  const query = searchQuery.trim().toLowerCase();
  const isSearching = query.length >= 2;

  const visibleEntries = useMemo(
    () =>
      isSearching
        ? entries.filter((e) => e.searchText.includes(query))
        : entries.slice(0, 10),
    [entries, query, isSearching],
  );

  /* ---------------------------------------------------------------- */
  /* Actions                                                           */
  /* ---------------------------------------------------------------- */
  const resetForNext = () => {
    setResult(null);
    setSelectedResident(null);
    setFormData({ purpose: "", remarks: "" });
    setSearchQuery("");
    fetchResidents();
  };

  const handleGenerate = async () => {
    if (!selectedResident) {
      Alert.alert("Error", "Please select a resident");
      return;
    }
    if (!formData.purpose.trim()) {
      Alert.alert("Error", "Please enter the purpose");
      return;
    }

    setGenerating(true);
    try {
      const response = await zoneApi.generateClearance(selectedResident.id, {
        purpose: formData.purpose.trim(),
        remarks: formData.remarks.trim(),
      });

      const clearanceData = response?.data || response;

      setResult({
        id: clearanceData?.id || clearanceData?.data?.id,
        reference:
          clearanceData?.reference_number ||
          clearanceData?.data?.reference_number,
        residentName: fullNameOf(selectedResident),
        purpose: formData.purpose.trim(),
        remarks: formData.remarks.trim(),
      });
    } catch (error: any) {
      console.error("Generate clearance error:", error);
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to generate clearance",
      );
    } finally {
      setGenerating(false);
    }
  };

  /* ---------------------------------------------------------------- */
  /* Shared top bar                                                    */
  /* ---------------------------------------------------------------- */
  const renderTopRow = (title: string, subtitle: string) => (
    <View style={styles.headerTop}>
      <TouchableOpacity
        onPress={() => navigation.goBack()}
        style={styles.headerButton}
      >
        <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
      </TouchableOpacity>
      <View style={styles.headerTitles}>
        <Text style={styles.headerTitle}>{title}</Text>
        <Text style={styles.headerSubtitle}>{subtitle}</Text>
      </View>
    </View>
  );

  /* ---------------------------------------------------------------- */
  /* State: clearance generated                                        */
  /* ---------------------------------------------------------------- */
  if (result) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={PINE} />
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          {renderTopRow("Clearance", "Ready to claim")}

          <View style={styles.successHero}>
            <Ionicons name="checkmark-circle" size={52} color={SEAFOAM} />
            <Text style={styles.successTitle}>Clearance generated</Text>
            {!!result.reference && (
              <>
                <Text style={styles.referenceLabel}>Reference number</Text>
                <Text style={styles.referenceNumber} selectable>
                  {result.reference}
                </Text>
              </>
            )}
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.body}
        >
          <Text style={styles.sectionTitle}>Summary</Text>
          <View style={styles.sheet}>
            <SummaryRow label="Resident" value={result.residentName} />
            <SummaryRow label="Purpose" value={result.purpose} />
            {!!result.remarks && (
              <SummaryRow label="Remarks" value={result.remarks} />
            )}
            <SummaryRow label="Valid for" value="One year from today" />
            <SummaryRow
              label="Fee"
              value="₱50.00, collected when claimed"
              last
            />
          </View>
        </ScrollView>

        <View
          style={[styles.actionBar, { paddingBottom: insets.bottom + 12 }]}
        >
          {result.id ? (
            <>
              <TouchableOpacity
                style={styles.primaryButton}
                activeOpacity={0.85}
                onPress={() =>
                  navigation.navigate("ClearanceView", {
                    clearanceId: result.id,
                  })
                }
              >
                <Ionicons name="document-text-outline" size={20} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>View clearance</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={resetForNext}
              >
                <Text style={styles.secondaryButtonText}>Generate another</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              style={styles.primaryButton}
              activeOpacity={0.85}
              onPress={resetForNext}
            >
              <Text style={styles.primaryButtonText}>Generate another</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  }

  /* ---------------------------------------------------------------- */
  /* State: loading                                                    */
  /* ---------------------------------------------------------------- */
  if (loading) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={PINE} />
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          {renderTopRow("Generate clearance", "Loading residents…")}
        </View>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={PINE} />
          <Text style={styles.centeredText}>Loading residents</Text>
        </View>
      </View>
    );
  }

  /* ---------------------------------------------------------------- */
  /* State: choose a resident                                          */
  /* ---------------------------------------------------------------- */
  if (!selectedResident) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={PINE} />
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          {renderTopRow("Generate clearance", "Choose a resident")}

          <View style={styles.search}>
            <Ionicons name="search-outline" size={18} color="#8FB0A3" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by name, household or zone"
              placeholderTextColor="#8FB0A3"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery("")}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close-circle" size={18} color="#8FB0A3" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        <FlatList
          data={visibleEntries}
          keyExtractor={(item) => String(item.resident.id)}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 18,
            paddingBottom: insets.bottom + 32,
            flexGrow: visibleEntries.length === 0 ? 1 : undefined,
          }}
          renderItem={({ item, index }) => (
            <TouchableOpacity
              activeOpacity={0.7}
              style={[
                styles.row,
                index === 0 && styles.rowFirst,
                index === visibleEntries.length - 1 && styles.rowLast,
              ]}
              onPress={() => setSelectedResident(item.resident)}
            >
              <View style={styles.monogram}>
                <Text style={styles.monogramText}>
                  {initialsOf(item.resident)}
                </Text>
              </View>
              <View style={styles.rowBody}>
                <Text style={styles.name} numberOfLines={1}>
                  {fullNameOf(item.resident)}
                </Text>
                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <Ionicons name="home-outline" size={13} color={MUTED} />
                    <Text
                      style={[
                        styles.metaText,
                        !item.household && styles.metaTextMissing,
                      ]}
                    >
                      {item.household
                        ? `Household ${item.household}`
                        : "No household"}
                    </Text>
                  </View>
                  <View style={styles.metaItem}>
                    <Ionicons name="location-outline" size={13} color={MUTED} />
                    <Text
                      style={[
                        styles.metaText,
                        !item.zone && styles.metaTextMissing,
                      ]}
                    >
                      {item.zone || "No zone"}
                    </Text>
                  </View>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={MUTED} />
            </TouchableOpacity>
          )}
          ListHeaderComponent={
            !isSearching && allResidents.length > 10 ? (
              <Text style={styles.listHint}>
                Showing 10 of {allResidents.length} residents. Type to search
                the rest.
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="search-outline" size={44} color={MUTED} />
              <Text style={styles.emptyTitle}>
                {isSearching
                  ? `No matches for “${searchQuery.trim()}”`
                  : "No residents yet"}
              </Text>
              <Text style={styles.emptySubtitle}>
                {isSearching
                  ? "Check the spelling, or search by household or zone."
                  : "Residents in your zone will appear here."}
              </Text>
            </View>
          }
        />
      </View>
    );
  }

  /* ---------------------------------------------------------------- */
  /* State: add details for the selected resident                      */
  /* ---------------------------------------------------------------- */
  const selectedHousehold = getHouseholdNumber(selectedResident);
  const selectedZone = getZoneName(selectedResident);
  const canGenerate = !generating && !!formData.purpose.trim();

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={PINE} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          {renderTopRow("Generate clearance", "Add the details")}

          <View style={styles.selected}>
            <View style={styles.monogramLarge}>
              <Text style={styles.monogramLargeText}>
                {initialsOf(selectedResident)}
              </Text>
            </View>
            <View style={styles.selectedText}>
              <Text style={styles.selectedName} numberOfLines={2}>
                {fullNameOf(selectedResident)}
              </Text>
              <View style={styles.selectedMeta}>
                <View style={styles.selectedMetaItem}>
                  <Ionicons name="home-outline" size={14} color={SEAFOAM} />
                  <Text style={styles.selectedMetaText}>
                    {selectedHousehold
                      ? `Household ${selectedHousehold}`
                      : "No household"}
                  </Text>
                </View>
                <View style={styles.selectedMetaItem}>
                  <Ionicons name="location-outline" size={14} color={SEAFOAM} />
                  <Text style={styles.selectedMetaText}>
                    {selectedZone || "No zone"}
                  </Text>
                </View>
                <View style={styles.selectedMetaItem}>
                  <Ionicons name="call-outline" size={14} color={SEAFOAM} />
                  <Text style={styles.selectedMetaText}>
                    {selectedResident.phone_number || "No phone"}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <TouchableOpacity
            style={styles.changeButton}
            onPress={() => {
              setSelectedResident(null);
              setSearchQuery("");
            }}
          >
            <Ionicons name="swap-horizontal" size={16} color="#FFFFFF" />
            <Text style={styles.changeButtonText}>Change resident</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.body}
        >
          <Text style={styles.sectionTitle}>Clearance details</Text>

          <FormField
            label="Purpose"
            required
            value={formData.purpose}
            onChangeText={(text) =>
              setFormData((prev) => ({ ...prev, purpose: text }))
            }
            placeholder="What is the clearance for?"
          />

          <View style={styles.suggestions}>
            {PURPOSE_SUGGESTIONS.map((p) => (
              <TouchableOpacity
                key={p}
                style={styles.suggestion}
                onPress={() => setFormData((prev) => ({ ...prev, purpose: p }))}
              >
                <Text style={styles.suggestionText}>{p}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <FormField
            label="Remarks"
            value={formData.remarks}
            onChangeText={(text) =>
              setFormData((prev) => ({ ...prev, remarks: text }))
            }
            placeholder="Anything else to note on the clearance"
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </ScrollView>

        <View
          style={[styles.actionBar, { paddingBottom: insets.bottom + 12 }]}
        >
          <View style={styles.note}>
            <Ionicons
              name="information-circle-outline"
              size={16}
              color={MUTED}
            />
            <Text style={styles.noteText}>
              Valid for one year from the date of issue. A fee of ₱50.00 is
              collected when the resident claims it.
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.primaryButton, !canGenerate && styles.buttonDisabled]}
            activeOpacity={0.85}
            onPress={handleGenerate}
            disabled={!canGenerate}
          >
            {generating ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons
                  name="document-text-outline"
                  size={20}
                  color="#FFFFFF"
                />
                <Text style={styles.primaryButtonText}>Generate clearance</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: MIST },

  /* Header */
  header: {
    backgroundColor: PINE,
    paddingHorizontal: 16,
    paddingBottom: 18,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 12,
  },
  headerTop: { flexDirection: "row", alignItems: "center" },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: PINE_SOFT,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitles: { flex: 1, marginLeft: 12 },
  headerTitle: {
    fontFamily: SERIF,
    fontSize: 22,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  headerSubtitle: { fontSize: 12, color: "#A9C7BB", marginTop: 1 },

  search: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PINE_SOFT,
    borderRadius: 14,
    paddingHorizontal: 12,
    marginTop: 16,
    height: 46,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: "#FFFFFF", paddingVertical: 0 },

  /* Loading */
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  centeredText: { marginTop: 12, fontSize: 14, color: MUTED },

  /* Resident list */
  listHint: { fontSize: 13, color: MUTED, marginBottom: 12, paddingLeft: 4 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: SURFACE,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: LINE,
    paddingVertical: 13,
    paddingLeft: 14,
    paddingRight: 12,
  },
  rowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  rowLast: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  monogram: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: MIST,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  monogramText: {
    fontFamily: SERIF,
    fontSize: 15,
    fontWeight: "700",
    color: PINE,
  },
  rowBody: { flex: 1 },
  name: { fontSize: 15, fontWeight: "600", color: INK },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 4,
    marginTop: 5,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, color: INK },
  metaTextMissing: { color: MUTED, fontStyle: "italic" },

  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 56,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontFamily: SERIF,
    fontSize: 18,
    fontWeight: "700",
    color: INK,
    marginTop: 14,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 13,
    color: MUTED,
    marginTop: 6,
    textAlign: "center",
  },

  /* Selected resident */
  selected: { flexDirection: "row", alignItems: "center", marginTop: 20 },
  monogramLarge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: PINE_SOFT,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  monogramLargeText: {
    fontFamily: SERIF,
    fontSize: 26,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  selectedText: { flex: 1 },
  selectedName: {
    fontFamily: SERIF,
    fontSize: 22,
    lineHeight: 27,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  selectedMeta: { marginTop: 6, gap: 4 },
  selectedMetaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  selectedMetaText: { fontSize: 13, color: "#C9DDD4" },
  changeButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    marginTop: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: PINE_SOFT,
  },
  changeButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },

  /* Body and form */
  body: { paddingHorizontal: 16, paddingTop: 24, paddingBottom: 24 },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: "700",
    color: INK,
    marginBottom: 14,
  },
  formField: { marginBottom: 14 },
  formLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 6,
  },
  formLabel: { fontSize: 13, fontWeight: "600", color: INK },
  formRequired: { fontSize: 11, color: MUTED },
  inputWrap: {
    backgroundColor: SURFACE,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: LINE,
    paddingHorizontal: 14,
    minHeight: 48,
    justifyContent: "center",
  },
  inputWrapMultiline: { paddingVertical: 4 },
  inputWrapFocused: { borderColor: PINE },
  input: { fontSize: 15, color: INK, paddingVertical: 10 },
  inputMultiline: { minHeight: 84 },

  suggestions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 18,
    marginTop: -2,
  },
  suggestion: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: LINE,
  },
  suggestionText: { fontSize: 13, color: PINE, fontWeight: "600" },

  /* Action bar */
  actionBar: {
    backgroundColor: SURFACE,
    borderTopWidth: 1,
    borderTopColor: LINE,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  note: { flexDirection: "row", alignItems: "flex-start", gap: 6 },
  noteText: { flex: 1, fontSize: 12, color: MUTED, lineHeight: 17 },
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
  buttonDisabled: { opacity: 0.45 },
  secondaryButton: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: LINE,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: { color: INK, fontSize: 15, fontWeight: "600" },

  /* Success */
  successHero: { marginTop: 22, paddingBottom: 6 },
  successTitle: {
    fontFamily: SERIF,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
    color: "#FFFFFF",
    marginTop: 10,
  },
  referenceLabel: { fontSize: 12, color: "#A9C7BB", marginTop: 16 },
  referenceNumber: {
    fontFamily: SERIF,
    fontSize: 30,
    fontWeight: "700",
    color: SEAFOAM,
    letterSpacing: 1,
    marginTop: 2,
  },
  sheet: {
    backgroundColor: SURFACE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: LINE,
    paddingHorizontal: 16,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 13,
  },
  summaryRowDivider: { borderBottomWidth: 1, borderBottomColor: LINE },
  summaryLabel: { fontSize: 13, color: MUTED, width: 90 },
  summaryValue: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    color: INK,
    textAlign: "right",
  },
});

export default ClearanceGeneration;