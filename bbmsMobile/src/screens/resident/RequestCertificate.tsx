// src/screens/resident/RequestCertificate.tsx

import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  TextInput,
  KeyboardAvoidingView,
  StatusBar,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import residentApi from "../../api/residents";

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

const PURPOSE_SUGGESTIONS = ["Employment", "School requirement", "Scholarship", "Travel"];

interface CertificateType {
  id: number;
  name: string;
  description: string;
  fee: number | string;
  is_active: boolean;
}

const getNumericFee = (fee: number | string | undefined | null): number => {
  if (fee === undefined || fee === null) return 0;
  const num = typeof fee === "string" ? parseFloat(fee) : fee;
  return isNaN(num) ? 0 : num;
};

const peso = (n: number) =>
  "₱" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

const feeLabel = (fee: number | string | undefined | null) => {
  const n = getNumericFee(fee);
  return n > 0 ? peso(n) : "Free";
};

const normalize = (response: any): CertificateType[] => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  return [];
};

const RequestCertificate: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [certificateTypes, setCertificateTypes] = useState<CertificateType[]>([]);
  const [selectedType, setSelectedType] = useState<CertificateType | null>(null);
  const [purpose, setPurpose] = useState("");
  const [details, setDetails] = useState("");
  const [focused, setFocused] = useState<"purpose" | "details" | null>(null);

  const fetchCertificateTypes = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const response = await residentApi.getCertificateTypes();
      setCertificateTypes(normalize(response));
    } catch (error) {
      console.error("Error fetching certificate types:", error);
      setCertificateTypes([]);
      setLoadFailed(true);
      Alert.alert("Error", "Failed to load certificate types");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCertificateTypes();
  }, [fetchCertificateTypes]);

  const canSubmit = !!selectedType && purpose.trim().length > 0 && !submitting;

  const handleSubmit = async () => {
    if (!selectedType) {
      Alert.alert("Error", "Please select a certificate type");
      return;
    }
    if (!purpose.trim()) {
      Alert.alert("Error", "Please enter the purpose");
      return;
    }

    setSubmitting(true);
    try {
      await residentApi.requestCertificate({
        certification_type_id: selectedType.id,
        purpose: purpose.trim(),
        details: details.trim(),
      });

      Alert.alert("Request submitted", "Certificate request submitted successfully", [
        { text: "OK", onPress: () => navigation.goBack() },
      ]);
    } catch (error: any) {
      console.error("Certificate request error:", error);
      Alert.alert("Error", error.response?.data?.message || "Failed to submit request");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: C.ink }]}>
        <StatusBar barStyle="light-content" backgroundColor={C.ink} />
        <ActivityIndicator size="large" color={C.mango} />
        <Text style={styles.loadingText}>Loading certificate types</Text>
      </View>
    );
  }

  const selectedFee = selectedType ? getNumericFee(selectedType.fee) : 0;

  let hint = "";
  if (!selectedType) hint = "Choose a certificate to continue";
  else if (!purpose.trim()) hint = "Add a purpose to continue";

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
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
            <Text style={styles.screenTitle}>Request a certificate</Text>
          </View>
          <Text style={styles.heroLine}>
            Pick the document you need, tell us what it's for, and we'll send it to
            the barangay.
          </Text>
        </View>

        {/* ---------- Certificate type ---------- */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Which certificate?</Text>

          {certificateTypes.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons
                name={loadFailed ? "cloud-offline-outline" : "document-text-outline"}
                size={24}
                color={loadFailed ? C.stamp : C.muted}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.emptyTitle}>
                  {loadFailed ? "Couldn't load certificates" : "No certificates available"}
                </Text>
                <Text style={styles.emptyNote}>
                  {loadFailed
                    ? "Check your connection and try again."
                    : "Check back later or ask the barangay office."}
                </Text>
              </View>
              {loadFailed && (
                <TouchableOpacity style={styles.retry} onPress={fetchCertificateTypes}>
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            certificateTypes.map((type) => {
              const isSelected = selectedType?.id === type.id;
              return (
                <TouchableOpacity
                  key={type.id}
                  activeOpacity={0.85}
                  style={[styles.type, isSelected && styles.typeSelected]}
                  onPress={() => setSelectedType(type)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${type.name}, ${feeLabel(type.fee)}`}
                >
                  <View style={[styles.radio, isSelected && styles.radioSelected]}>
                    {isSelected && <Ionicons name="checkmark" size={14} color={C.ink} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.typeName}>{type.name}</Text>
                    <Text style={styles.typeDesc}>
                      {type.description || "No description"}
                    </Text>
                  </View>
                  <Text style={styles.typeFee}>{feeLabel(type.fee)}</Text>
                </TouchableOpacity>
              );
            })
          )}
        </View>

        {/* ---------- Purpose ---------- */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>What is it for?</Text>
          <TextInput
            value={purpose}
            onChangeText={setPurpose}
            onFocus={() => setFocused("purpose")}
            onBlur={() => setFocused(null)}
            style={[styles.input, focused === "purpose" && styles.inputFocused]}
            placeholder="e.g., Employment, School requirement"
            placeholderTextColor="#98A7B1"
            accessibilityLabel="Purpose of request"
          />
          <View style={styles.chips}>
            {PURPOSE_SUGGESTIONS.map((s) => {
              const active = purpose.trim().toLowerCase() === s.toLowerCase();
              return (
                <TouchableOpacity
                  key={s}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setPurpose(s)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{s}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* ---------- Details ---------- */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Anything else we should know?</Text>
          <Text style={styles.optional}>Optional</Text>
          <TextInput
            value={details}
            onChangeText={setDetails}
            onFocus={() => setFocused("details")}
            onBlur={() => setFocused(null)}
            style={[styles.input, styles.textArea, focused === "details" && styles.inputFocused]}
            placeholder="Add any extra information"
            placeholderTextColor="#98A7B1"
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            accessibilityLabel="Additional details"
          />
        </View>
      </ScrollView>

      {/* ---------- Sticky summary + submit ---------- */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.summary}>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryLabel} numberOfLines={1}>
              {selectedType ? selectedType.name : "No certificate selected"}
            </Text>
            {!!selectedType && <Text style={styles.summaryNote}>Payable upon claiming</Text>}
          </View>
          <Text style={styles.summaryFee}>
            {selectedType ? (selectedFee > 0 ? peso(selectedFee) : "Free") : "—"}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.submit, !canSubmit && styles.submitDisabled]}
          onPress={handleSubmit}
          disabled={!canSubmit}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSubmit }}
        >
          {submitting ? (
            <ActivityIndicator size="small" color={C.ink} />
          ) : (
            <Text style={[styles.submitText, !canSubmit && styles.submitTextDisabled]}>
              Submit request
            </Text>
          )}
        </TouchableOpacity>
        {!!hint && !submitting && <Text style={styles.hint}>{hint}</Text>}
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 14, fontSize: 15, color: "#B9C8D2" },
  iconButton: { padding: 6 },

  /* hero */
  hero: {
    backgroundColor: C.ink,
    paddingHorizontal: 16,
    paddingBottom: 24,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  topBar: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  screenTitle: {
    flex: 1,
    marginLeft: 6,
    fontSize: 17,
    fontWeight: "600",
    color: "#fff",
  },
  heroLine: {
    fontFamily: SERIF,
    fontSize: 22,
    lineHeight: 29,
    fontWeight: "700",
    color: "#fff",
    paddingHorizontal: 4,
  },

  /* sections */
  section: { paddingHorizontal: 16, paddingTop: 26 },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: "700",
    color: C.text,
    marginBottom: 12,
  },
  optional: { fontSize: 12, color: C.muted, marginTop: -8, marginBottom: 10 },

  /* certificate types */
  type: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: C.pass,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "transparent",
    padding: 14,
    marginBottom: 10,
  },
  typeSelected: { borderColor: C.ink, backgroundColor: "#fff" },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: C.line,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: { backgroundColor: C.mango, borderColor: C.mango },
  typeName: {
    fontFamily: SERIF,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "700",
    color: C.text,
  },
  typeDesc: { fontSize: 13, lineHeight: 18, color: C.muted, marginTop: 2 },
  typeFee: { fontFamily: SERIF, fontSize: 17, fontWeight: "700", color: C.ink },

  /* inputs */
  input: {
    minHeight: 50,
    borderWidth: 1.5,
    borderColor: C.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    color: C.text,
    backgroundColor: "#fff",
  },
  inputFocused: { borderColor: C.ink },
  textArea: { minHeight: 110, paddingTop: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: C.line,
  },
  chipActive: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontSize: 13, fontWeight: "600", color: C.text },
  chipTextActive: { color: "#fff" },

  /* empty */
  emptyBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: C.line,
  },
  emptyTitle: { fontSize: 15, fontWeight: "600", color: C.text },
  emptyNote: { fontSize: 13, color: C.muted, marginTop: 2 },
  retry: {
    backgroundColor: C.ink,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  retryText: { color: "#fff", fontSize: 14, fontWeight: "700" },

  /* footer */
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: C.pass,
    borderTopWidth: 1,
    borderTopColor: C.line,
  },
  summary: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  summaryLabel: { fontSize: 15, fontWeight: "700", color: C.text },
  summaryNote: { fontSize: 12, color: C.muted, marginTop: 1 },
  summaryFee: { fontFamily: SERIF, fontSize: 22, fontWeight: "700", color: C.ink },
  submit: {
    minHeight: 50,
    borderRadius: 12,
    backgroundColor: C.mango,
    alignItems: "center",
    justifyContent: "center",
  },
  submitDisabled: { backgroundColor: C.line },
  submitText: { fontSize: 16, fontWeight: "800", color: C.ink },
  submitTextDisabled: { color: C.muted },
  hint: { fontSize: 12, color: C.muted, textAlign: "center", marginTop: 8 },
});

export default RequestCertificate;