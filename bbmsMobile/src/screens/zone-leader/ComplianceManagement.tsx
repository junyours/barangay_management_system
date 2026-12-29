// src/screens/zone-leader/ComplianceManagement.tsx

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Alert,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  FlatList,
  ScrollView,
  TextInput,
  TextInputProps,
  RefreshControl,
  StatusBar,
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
const STAMP = "#C8452D";

const SERIF = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "serif",
}) as string;

/* ------------------------------------------------------------------ */
/* Types and helpers                                                   */
/* ------------------------------------------------------------------ */
interface Compliance {
  id: number;
  name: string;
  description: string;
  zone: string;
  requirement: string;
  penalty: number | string;
  status: "active" | "inactive";
  created_at: string;
  updated_at: string;
}

type Status = "active" | "inactive";

interface FormState {
  name: string;
  description: string;
  zone: string;
  requirement: string;
  penalty: string;
  status: Status;
}

interface FormErrors {
  name?: string;
  zone?: string;
  requirement?: string;
}

const EMPTY_FORM: FormState = {
  name: "",
  description: "",
  zone: "",
  requirement: "",
  penalty: "",
  status: "active",
};

const unwrapList = (res: any): any[] => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

/* Fields can arrive as null, a string, or an object with a name. */
const toText = (value: any): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") return String(value.name ?? "");
  return String(value);
};

const getNumericPenalty = (penalty: number | string | undefined): number => {
  if (penalty === undefined || penalty === null) return 0;
  const num = typeof penalty === "string" ? parseFloat(penalty) : penalty;
  return isNaN(num) ? 0 : num;
};

const formatPenalty = (penalty: number | string | undefined): string =>
  getNumericPenalty(penalty).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/* ------------------------------------------------------------------ */
/* Form field                                                          */
/* ------------------------------------------------------------------ */
interface FormFieldProps extends TextInputProps {
  label: string;
  required?: boolean;
  error?: string;
  prefix?: string;
}

const FormField: React.FC<FormFieldProps> = ({
  label,
  required,
  error,
  prefix,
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
          !!error && styles.inputWrapError,
        ]}
      >
        {!!prefix && <Text style={styles.inputPrefix}>{prefix}</Text>}
        <TextInput
          {...inputProps}
          style={[styles.input, inputProps.multiline && styles.inputMultiline]}
          placeholderTextColor="#9AA9A1"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </View>
      {!!error && <Text style={styles.formError}>{error}</Text>}
    </View>
  );
};

/* ------------------------------------------------------------------ */
/* Screen                                                              */
/* ------------------------------------------------------------------ */
const ComplianceManagement: React.FC<{ navigation: any }> = ({
  navigation,
}) => {
  const insets = useSafeAreaInsets();

  const [compliance, setCompliance] = useState<Compliance[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<Compliance | null>(null);
  const [formData, setFormData] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  const fetchCompliance = useCallback(async () => {
    try {
      const response = await zoneApi.getComplianceRequirements();
      setCompliance(unwrapList(response));
    } catch (error: any) {
      console.error("Error fetching compliance:", error);
      setCompliance([]);
      Alert.alert(
        "Error",
        error.response?.data?.message ||
        "Failed to load compliance requirements",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCompliance();
  }, [fetchCompliance]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchCompliance();
    setRefreshing(false);
  };

  /* ---------------------------------------------------------------- */
  /* Form actions                                                      */
  /* ---------------------------------------------------------------- */
  const updateField = <K extends keyof FormState>(
    key: K,
    value: FormState[K],
  ) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (key in errors) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const closeModal = () => {
    if (!saving) setModalVisible(false);
  };

  const handleAdd = () => {
    setEditingItem(null);
    setFormData(EMPTY_FORM);
    setErrors({});
    setModalVisible(true);
  };

  const handleEdit = (item: Compliance) => {
    setEditingItem(item);
    setFormData({
      name: toText(item.name),
      description: toText(item.description),
      zone: toText(item.zone),
      requirement: toText(item.requirement),
      penalty: String(item.penalty || 0),
      status: item.status === "inactive" ? "inactive" : "active",
    });
    setErrors({});
    setModalVisible(true);
  };

  const handleDelete = (item: Compliance) => {
    Alert.alert(
      "Delete requirement",
      `Delete “${toText(item.name)}”? This can't be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await zoneApi.deleteComplianceRequirement(item.id);
              await fetchCompliance();
            } catch (error: any) {
              Alert.alert(
                "Error",
                error.response?.data?.message ||
                "Failed to delete compliance requirement",
              );
            }
          },
        },
      ],
    );
  };

  const handleSubmit = async () => {
    const nextErrors: FormErrors = {};
    if (!formData.name.trim()) nextErrors.name = "Enter a name";
    if (!formData.zone.trim()) nextErrors.zone = "Enter a zone";
    if (!formData.requirement.trim())
      nextErrors.requirement = "Enter the requirement";

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const data = {
        ...formData,
        name: formData.name.trim(),
        description: formData.description.trim(),
        zone: formData.zone.trim(),
        requirement: formData.requirement.trim(),
        penalty: parseFloat(formData.penalty) || 0,
      };

      if (editingItem) {
        await zoneApi.updateComplianceRequirement(editingItem.id, data);
      } else {
        await zoneApi.createComplianceRequirement(data);
      }

      setModalVisible(false);
      await fetchCompliance();
      Alert.alert(
        "Success",
        editingItem ? "Changes saved" : "Requirement added",
      );
    } catch (error: any) {
      Alert.alert(
        "Error",
        error.response?.data?.message ||
        "Failed to save compliance requirement",
      );
    } finally {
      setSaving(false);
    }
  };

  /* ---------------------------------------------------------------- */
  /* Derived data                                                      */
  /* ---------------------------------------------------------------- */
  const query = searchQuery.trim().toLowerCase();

  const filteredCompliance = useMemo(
    () =>
      compliance.filter(
        (c) =>
          toText(c?.name).toLowerCase().includes(query) ||
          toText(c?.zone).toLowerCase().includes(query) ||
          toText(c?.requirement).toLowerCase().includes(query),
      ),
    [compliance, query],
  );

  const activeCount = compliance.filter(
    (c) => (c.status || "active") === "active",
  ).length;

  const subtitle = loading
    ? "Loading…"
    : compliance.length === 0
      ? "No requirements yet"
      : `${compliance.length} ${compliance.length === 1 ? "requirement" : "requirements"
      }, ${activeCount} active`;

  /* ---------------------------------------------------------------- */
  /* Render pieces                                                     */
  /* ---------------------------------------------------------------- */
  const renderItem = ({ item, index }: { item: Compliance; index: number }) => {
    const penalty = getNumericPenalty(item.penalty);
    const isInactive = item.status === "inactive";
    const zone = toText(item.zone);
    const requirement = toText(item.requirement);
    const description = toText(item.description);

    return (
      <View
        style={[
          styles.row,
          index === 0 && styles.rowFirst,
          index === filteredCompliance.length - 1 && styles.rowLast,
        ]}
      >
        <View style={styles.rowTop}>
          <View style={styles.rowTitleBlock}>
            <Text
              style={[styles.name, isInactive && styles.nameInactive]}
              numberOfLines={2}
            >
              {toText(item.name)}
            </Text>
            <View
              style={[
                styles.statusTag,
                isInactive ? styles.statusTagInactive : styles.statusTagActive,
              ]}
            >
              <Text
                style={[
                  styles.statusTagText,
                  isInactive
                    ? styles.statusTagTextInactive
                    : styles.statusTagTextActive,
                ]}
              >
                {isInactive ? "Inactive" : "Active"}
              </Text>
            </View>
          </View>

          {penalty > 0 && (
            <View style={styles.penaltyBlock}>
              <Text style={styles.penaltyAmount}>
                ₱{formatPenalty(item.penalty)}
              </Text>
              <Text style={styles.penaltyCaption}>penalty</Text>
            </View>
          )}
        </View>

        {!!description && (
          <Text style={styles.description} numberOfLines={2}>
            {description}
          </Text>
        )}

        <View style={styles.metaRow}>
          {!!zone && (
            <View style={styles.metaItem}>
              <Ionicons name="location-outline" size={13} color={MUTED} />
              <Text style={styles.metaText}>{zone}</Text>
            </View>
          )}
          {!!requirement && (
            <View style={styles.metaItem}>
              <Ionicons name="clipboard-outline" size={13} color={MUTED} />
              <Text style={styles.metaText}>{requirement}</Text>
            </View>
          )}
        </View>

        <View style={styles.rowActions}>
          <TouchableOpacity
            style={styles.rowAction}
            onPress={() => handleEdit(item)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="pencil-outline" size={16} color={PINE} />
            <Text style={styles.rowActionText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.rowAction}
            onPress={() => handleDelete(item)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="trash-outline" size={16} color={STAMP} />
            <Text style={[styles.rowActionText, { color: STAMP }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderEmpty = () => {
    const searching = query.length > 0;
    return (
      <View style={styles.empty}>
        <Ionicons name="clipboard-outline" size={44} color={MUTED} />
        <Text style={styles.emptyTitle}>
          {searching
            ? `No matches for “${searchQuery.trim()}”`
            : "No compliance requirements yet"}
        </Text>
        <Text style={styles.emptySubtitle}>
          {searching
            ? "Check the spelling, or search by zone or requirement."
            : "Add the requirements residents in your zone need to meet."}
        </Text>
        {!searching && (
          <TouchableOpacity style={styles.emptyButton} onPress={handleAdd}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.emptyButtonText}>Add requirement</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={PINE} />

      {/* ------------------------------------------------------------ */}
      {/* Header                                                        */}
      {/* ------------------------------------------------------------ */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerTop}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.headerButton}
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.headerTitles}>
            <Text style={styles.headerTitle}>Compliance</Text>
            <Text style={styles.headerSubtitle}>{subtitle}</Text>
          </View>
          <TouchableOpacity onPress={handleAdd} style={styles.headerButton}>
            <Ionicons name="add" size={26} color={SEAFOAM} />
          </TouchableOpacity>
        </View>

        <View style={styles.search}>
          <Ionicons name="search-outline" size={18} color="#8FB0A3" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name, zone or requirement"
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

      {/* ------------------------------------------------------------ */}
      {/* List                                                          */}
      {/* ------------------------------------------------------------ */}
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={PINE} />
          <Text style={styles.loadingText}>Loading requirements</Text>
        </View>
      ) : (
        <FlatList
          data={filteredCompliance}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          ListEmptyComponent={renderEmpty}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 18,
            paddingBottom: insets.bottom + 32,
            flexGrow: filteredCompliance.length === 0 ? 1 : undefined,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={PINE}
              colors={[PINE]}
            />
          }
        />
      )}

      {/* ------------------------------------------------------------ */}
      {/* Add / edit sheet                                              */}
      {/* ------------------------------------------------------------ */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable style={styles.backdrop} onPress={closeModal} />

          <View style={[styles.sheetContainer, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {editingItem ? "Edit requirement" : "Add requirement"}
              </Text>
              <TouchableOpacity
                onPress={closeModal}
                style={styles.closeButton}
                disabled={saving}
              >
                <Ionicons name="close" size={20} color={INK} />
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={styles.sheetBody}
              contentContainerStyle={{ paddingBottom: 8 }}
            >
              <FormField
                label="Name"
                required
                value={formData.name}
                onChangeText={(t) => updateField("name", t)}
                error={errors.name}
              />

              <FormField
                label="Description"
                value={formData.description}
                onChangeText={(t) => updateField("description", t)}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />

              <FormField
                label="Zone"
                required
                value={formData.zone}
                onChangeText={(t) => updateField("zone", t)}
                placeholder="e.g., Zone 1"
                error={errors.zone}
              />

              <FormField
                label="Requirement"
                required
                value={formData.requirement}
                onChangeText={(t) => updateField("requirement", t)}
                placeholder="e.g., Barangay Clearance"
                error={errors.requirement}
              />

              <FormField
                label="Penalty amount"
                prefix="₱"
                value={formData.penalty}
                onChangeText={(t) => updateField("penalty", t)}
                keyboardType="decimal-pad"
                placeholder="0.00"
              />

              <View style={styles.formField}>
                <Text style={styles.formLabel}>Status</Text>
                <View style={styles.statusSwitch}>
                  {(["active", "inactive"] as Status[]).map((s) => {
                    const selected = formData.status === s;
                    return (
                      <TouchableOpacity
                        key={s}
                        style={[
                          styles.statusOption,
                          selected && styles.statusOptionSelected,
                        ]}
                        onPress={() => updateField("status", s)}
                      >
                        <Text
                          style={[
                            styles.statusOptionText,
                            selected && styles.statusOptionTextSelected,
                          ]}
                        >
                          {s === "active" ? "Active" : "Inactive"}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={closeModal}
                disabled={saving}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveButton, saving && styles.saveButtonBusy]}
                onPress={handleSubmit}
                disabled={saving}
                activeOpacity={0.85}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.saveButtonText}>
                    {editingItem ? "Save changes" : "Add requirement"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  headerTitles: { flex: 1, marginHorizontal: 12 },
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
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { marginTop: 12, fontSize: 14, color: MUTED },

  /* Rows */
  row: {
    backgroundColor: SURFACE,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: LINE,
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  rowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  rowLast: {
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  rowTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  rowTitleBlock: { flex: 1 },
  name: { fontSize: 15, fontWeight: "600", color: INK },
  nameInactive: { color: MUTED },

  statusTag: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 7,
  },
  statusTagActive: { backgroundColor: "#DDF3EA" },
  statusTagInactive: { backgroundColor: MIST },
  statusTagText: { fontSize: 11, fontWeight: "600" },
  statusTagTextActive: { color: "#1E6B50" },
  statusTagTextInactive: { color: MUTED },

  penaltyBlock: { alignItems: "flex-end" },
  penaltyAmount: {
    fontFamily: SERIF,
    fontSize: 18,
    fontWeight: "700",
    color: STAMP,
  },
  penaltyCaption: { fontSize: 11, color: MUTED, marginTop: 1 },

  description: { fontSize: 13, color: MUTED, marginTop: 10, lineHeight: 18 },

  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: 4,
    marginTop: 10,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, color: INK },

  rowActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 20,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: LINE,
  },
  rowAction: { flexDirection: "row", alignItems: "center", gap: 5 },
  rowActionText: { fontSize: 13, fontWeight: "600", color: PINE },

  /* Empty */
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
  emptyButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 18,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: PINE,
  },
  emptyButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },

  /* Sheet */
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15,61,46,0.45)",
    justifyContent: "flex-end",
  },
  backdrop: { flex: 1 },
  sheetContainer: {
    backgroundColor: SURFACE,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 12,
    maxHeight: "90%",
    paddingTop: 22,
    paddingHorizontal: 20,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sheetTitle: {
    fontFamily: SERIF,
    fontSize: 22,
    fontWeight: "700",
    color: INK,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: MIST,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetBody: { flexGrow: 0, flexShrink: 1 },

  /* Form */
  formField: { marginBottom: 16 },
  formLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 6,
  },
  formLabel: { fontSize: 13, fontWeight: "600", color: INK, marginBottom: 0 },
  formRequired: { fontSize: 11, color: MUTED },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: MIST,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "transparent",
    paddingHorizontal: 14,
    minHeight: 48,
  },
  inputWrapMultiline: { alignItems: "flex-start", paddingVertical: 4 },
  inputWrapFocused: { borderColor: PINE, backgroundColor: SURFACE },
  inputWrapError: { borderColor: STAMP, backgroundColor: SURFACE },
  inputPrefix: { fontSize: 15, color: MUTED, marginRight: 6 },
  input: { flex: 1, fontSize: 15, color: INK, paddingVertical: 10 },
  inputMultiline: { minHeight: 76 },
  formError: { fontSize: 12, color: STAMP, marginTop: 5 },

  statusSwitch: {
    flexDirection: "row",
    backgroundColor: MIST,
    borderRadius: 12,
    padding: 4,
    marginTop: 6,
  },
  statusOption: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 9,
  },
  statusOptionSelected: { backgroundColor: PINE },
  statusOptionText: { fontSize: 14, fontWeight: "600", color: MUTED },
  statusOptionTextSelected: { color: "#FFFFFF" },

  sheetActions: { flexDirection: "row", gap: 12, marginTop: 8 },
  cancelButton: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: LINE,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButtonText: { fontSize: 15, fontWeight: "600", color: INK },
  saveButton: {
    flex: 1.4,
    height: 50,
    borderRadius: 14,
    backgroundColor: PINE,
    alignItems: "center",
    justifyContent: "center",
  },
  saveButtonBusy: { opacity: 0.7 },
  saveButtonText: { fontSize: 15, fontWeight: "600", color: "#FFFFFF" },
});

export default ComplianceManagement;