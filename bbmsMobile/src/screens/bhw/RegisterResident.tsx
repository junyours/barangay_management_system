// screens/bhw/RegisterResident.tsx

import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Switch,
  StatusBar,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Location from "expo-location";
import {
  Map as MapLibreMap,
  Camera,
  ViewAnnotation,
  UserLocation,
  type MapRef,
  type CameraRef,
} from "@maplibre/maplibre-react-native";
import residentApi from "../../api/residents";
import householdApi from "../../api/households";
import { useOffline } from "../../context/OfflineContext";
import DataCacheService from "../../services/DataCacheService";
import { OfflineData, isTempId } from "../../services/OfflineData";
import { OfflineActions, shouldQueue } from "../../services/OfflineActions";
import { isOnline } from "../../services/network";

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
  marigoldSoft: "#FDF1D6",
  text: "#14211D",
  muted: "#62736C",
  line: "#E1E8E3",
  danger: "#D64545",
  dangerSoft: "#FDECEA",
};

type IconName = React.ComponentProps<typeof Ionicons>["name"];

// ============================================
// OSM STYLE
// ============================================

const OSM_STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: "raster" as const,
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [
    {
      id: "osm-layer",
      type: "raster" as const,
      source: "osm",
    },
  ],
};

const DEFAULT_CENTER: [number, number] = [124.5022, 8.4198];

// ============================================
// HELPERS
// ============================================

const isValidEmail = (email: string): boolean => {
  if (!email) return true;
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email.trim());
};

const formatDate = (date: Date): string =>
  date.toLocaleDateString("en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

const RELATIONSHIP_SUGGESTIONS = [
  "Head",
  "Spouse",
  "Child",
  "Parent",
  "Sibling",
  "Relative",
  "Other",
];

/**
 * Safely unwrap a Laravel response that might be shaped as:
 *   { status, message, data: { ... } }              ← standard
 *   { data: { status, message, data: { ... } } }    ← double-wrapped
 *   { ... }                                          ← raw
 *   null
 * Returns the innermost object, or null.
 */
const unwrapResponse = (response: any): any => {
  if (!response || typeof response !== "object") return response;

  // Standard Laravel: { status, message, data: {...} }
  if (
    response.data &&
    typeof response.data === "object" &&
    !Array.isArray(response.data)
  ) {
    // Nested: { data: { data: {...} } } — check one more level
    if (
      response.data.data &&
      typeof response.data.data === "object" &&
      !Array.isArray(response.data.data)
    ) {
      return response.data.data;
    }
    return response.data;
  }

  return response;
};

/**
 * Parse a monthly income string into a number, returning null for
 * empty, invalid, or negative input.
 */
const parseMonthlyIncome = (value: any): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : parseFloat(String(value));
  if (isNaN(n) || n < 0) return null;
  return n;
};

// ============================================
// STEP PROPS
// ============================================

interface StepProps {
  onNext: () => void;
  onBack: () => void;
  onReset: () => void;
  updateData: (data: any) => void;
  data: any;
  zones: any[];
  onRetryZones?: () => void;
  isFirst?: boolean;
  isLast?: boolean;
  navigation?: any;
}

// ============================================
// SHARED UI
// ============================================

const StepShell: React.FC<{
  children: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  scrollRef?: React.Ref<ScrollView>;
}> = ({ children, footer, scroll = true, scrollRef }) => {
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvt =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvt, () =>
      setKeyboardVisible(true),
    );
    const hideSub = Keyboard.addListener(hideEvt, () =>
      setKeyboardVisible(false),
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return (
    <KeyboardAvoidingView
      style={styles.shell}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          style={styles.shell}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={styles.fixedContent}>{children}</View>
      )}

      {footer ? (
        <View
          style={[
            styles.footer,
            { paddingBottom: keyboardVisible ? 12 : insets.bottom + 12 },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
};

const FooterButtons: React.FC<{
  onBack?: () => void;
  primaryLabel: string;
  onPrimary: () => void;
  primaryIcon?: IconName;
  loading?: boolean;
  disabled?: boolean;
}> = ({
  onBack,
  primaryLabel,
  onPrimary,
  primaryIcon = "arrow-forward",
  loading,
  disabled,
}) => (
  <View style={styles.footerRow}>
    {onBack && (
      <TouchableOpacity
        style={styles.backButton}
        onPress={onBack}
        activeOpacity={0.8}
        disabled={loading}
      >
        <Ionicons name="arrow-back" size={18} color={C.ink} />
        <Text style={styles.backButtonText}>Back</Text>
      </TouchableOpacity>
    )}
    <TouchableOpacity
      style={[
        styles.primaryButton,
        (disabled || loading) && styles.primaryButtonDisabled,
      ]}
      onPress={onPrimary}
      disabled={disabled || loading}
      activeOpacity={0.88}
    >
      {loading ? (
        <ActivityIndicator size="small" color={C.mint} />
      ) : (
        <>
          <Text style={styles.primaryButtonText} numberOfLines={1}>
            {primaryLabel}
          </Text>
          <Ionicons name={primaryIcon} size={18} color={C.mint} />
        </>
      )}
    </TouchableOpacity>
  </View>
);

const Card: React.FC<{
  icon?: IconName;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ icon, title, subtitle, children }) => (
  <View style={styles.card}>
    {title && (
      <View style={styles.cardHeader}>
        {icon && (
          <View style={styles.cardIcon}>
            <Ionicons name={icon} size={18} color={C.ink} />
          </View>
        )}
        <View style={styles.cardHeaderText}>
          <Text style={styles.cardTitle}>{title}</Text>
          {subtitle ? (
            <Text style={styles.cardSubtitle}>{subtitle}</Text>
          ) : null}
        </View>
      </View>
    )}
    {children}
  </View>
);

const StepIntro: React.FC<{ text: string }> = ({ text }) => (
  <Text style={styles.stepIntro}>{text}</Text>
);

const Pill: React.FC<{ label: string; tone?: "marigold" | "mint" }> = ({
  label,
  tone = "mint",
}) => (
  <View
    style={[
      styles.pill,
      tone === "marigold" ? styles.pillMarigold : styles.pillMint,
    ]}
  >
    <Text
      style={[
        styles.pillText,
        tone === "marigold" ? styles.pillTextMarigold : styles.pillTextMint,
      ]}
    >
      {label}
    </Text>
  </View>
);

interface FieldProps extends TextInputProps {
  label: string;
  required?: boolean;
  error?: string | boolean;
  helper?: string;
  prefix?: string;
  inputRef?: React.Ref<TextInput>;
}

const Field: React.FC<FieldProps> = ({
  label,
  required,
  error,
  helper,
  prefix,
  inputRef,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [focused, setFocused] = useState(false);
  const disabled = rest.editable === false;

  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      <View
        style={[
          styles.inputBox,
          focused && styles.inputBoxFocused,
          !!error && styles.inputBoxError,
          disabled && styles.inputBoxDisabled,
        ]}
      >
        {prefix ? <Text style={styles.inputPrefix}>{prefix}</Text> : null}
        <TextInput
          ref={inputRef}
          style={styles.inputText}
          placeholderTextColor={C.muted}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {disabled && (
          <Ionicons name="lock-closed-outline" size={16} color={C.muted} />
        )}
      </View>
      {typeof error === "string" && error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helper ? (
        <Text style={styles.helperText}>{helper}</Text>
      ) : null}
    </View>
  );
};

function OptionChips<T extends string | number>({
  options,
  value,
  onChange,
  error,
}: {
  options: { label: string; value: T }[];
  value: T | "" | null;
  onChange: (value: T) => void;
  error?: boolean;
}) {
  return (
    <View style={[styles.chipRow, error && styles.chipRowError]}>
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <TouchableOpacity
            key={String(opt.value)}
            style={[styles.chip, selected && styles.chipSelected]}
            onPress={() => onChange(opt.value)}
            activeOpacity={0.8}
          >
            {selected && (
              <Ionicons name="checkmark" size={14} color="#FFFFFF" />
            )}
            <Text
              style={[styles.chipText, selected && styles.chipTextSelected]}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function Segmented<T extends string | number | boolean>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <TouchableOpacity
            key={String(opt.value)}
            style={[styles.segment, selected && styles.segmentSelected]}
            onPress={() => onChange(opt.value)}
            activeOpacity={0.85}
          >
            <Text
              style={[
                styles.segmentText,
                selected && styles.segmentTextSelected,
              ]}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const Counter: React.FC<{
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
}> = ({ label, hint, value, onChange }) => (
  <View style={styles.counter}>
    <Text style={styles.label}>{label}</Text>
    <View style={styles.counterBox}>
      <TouchableOpacity
        style={[styles.counterButton, value <= 0 && styles.counterButtonOff]}
        onPress={() => onChange(Math.max(0, value - 1))}
        disabled={value <= 0}
        accessibilityLabel={`Decrease ${label}`}
      >
        <Ionicons name="remove" size={20} color={C.ink} />
      </TouchableOpacity>
      <Text style={styles.counterValue}>{value}</Text>
      <TouchableOpacity
        style={styles.counterButton}
        onPress={() => onChange(Math.min(99, value + 1))}
        accessibilityLabel={`Increase ${label}`}
      >
        <Ionicons name="add" size={20} color={C.ink} />
      </TouchableOpacity>
    </View>
    {hint ? <Text style={styles.helperText}>{hint}</Text> : null}
  </View>
);

/** Labelled on/off row used for the resident sector flags */
const SectorSwitch: React.FC<{
  title: string;
  sub?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}> = ({ title, sub, value, onChange }) => (
  <View style={styles.switchRow}>
    <View style={styles.switchText}>
      <Text style={styles.switchTitle}>{title}</Text>
      {sub ? <Text style={styles.switchSub}>{sub}</Text> : null}
    </View>
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ false: C.line, true: C.inkSoft }}
      thumbColor={value ? C.marigold : "#FFFFFF"}
    />
  </View>
);

const PWD_TYPE_OPTIONS = [
  "Physical",
  "Visual",
  "Hearing",
  "Speech",
  "Intellectual",
  "Psychosocial",
];

/** Short text for the member list, e.g. "PWD (Visual), 4Ps" */
const sectorSummary = (m: any): string => {
  const tags: string[] = [];
  if (m.PSC_with_disability)
    tags.push(m.pwd_type ? `PWD (${m.pwd_type})` : "PWD");
  if (m.is_solo_parent) tags.push("Solo parent");
  if (m.is_4ps_beneficiary) tags.push("4Ps");
  if (m.is_indigenous) tags.push("IP");
  if (m.is_indigent) tags.push("Indigent");
  return tags.join(", ");
};

const DateField: React.FC<{
  label: string;
  value: Date;
  onChange: (date: Date) => void;
  maximumDate?: Date;
}> = ({ label, value, onChange, maximumDate }) => {
  const [open, setOpen] = useState(false);
  const isIOS = Platform.OS === "ios";

  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        style={[styles.inputBox, open && styles.inputBoxFocused]}
        onPress={() => {
          Keyboard.dismiss();
          setOpen((o) => !o);
        }}
        activeOpacity={0.8}
      >
        <Ionicons
          name="calendar-outline"
          size={18}
          color={C.muted}
          style={styles.dateIcon}
        />
        <Text style={styles.dateText}>{formatDate(value)}</Text>
        <Ionicons
          name={open && isIOS ? "chevron-up" : "chevron-down"}
          size={18}
          color={C.muted}
        />
      </TouchableOpacity>

      {open && (
        <DateTimePicker
          value={value}
          mode="date"
          display={isIOS ? "spinner" : "default"}
          maximumDate={maximumDate}
          onChange={(event: any, selectedDate?: Date) => {
            if (!isIOS) setOpen(false);
            if (event?.type !== "dismissed" && selectedDate) {
              onChange(selectedDate);
            }
          }}
        />
      )}

      {open && isIOS && (
        <TouchableOpacity
          style={styles.dateDone}
          onPress={() => setOpen(false)}
          activeOpacity={0.8}
        >
          <Text style={styles.dateDoneText}>Done</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const SummaryRow: React.FC<{
  label: string;
  value: string;
  valueColor?: string;
}> = ({ label, value, valueColor }) => (
  <View style={styles.summaryRow}>
    <Text style={styles.summaryLabel}>{label}</Text>
    <Text
      style={[styles.summaryValue, valueColor ? { color: valueColor } : null]}
      numberOfLines={1}
    >
      {value}
    </Text>
  </View>
);

// ============================================
// STEP 1: HOUSEHOLD SURVEY
// ============================================

const Step1HouseholdSurvey: React.FC<StepProps> = ({
  onNext,
  updateData,
  data,
  zones,
  onRetryZones,
}) => {
  const [formData, setFormData] = useState({
    zone: data.zone || "",
    street: data.street || "",
    household_number: data.household_number || "",
    household_tracking_number:
      data.household_tracking_number || `TRK-${Date.now()}`,
    toilet_type: data.toilet_type || "None",
    water_source: data.water_source || "Unknown",
    garbage_disposal: data.garbage_disposal || "None",
    tenure_status: data.tenure_status || "Owned",
    couple_practices_family_planning:
      data.couple_practices_family_planning || false,
    uses_iodized_salt: data.uses_iodized_salt || "Unknown",
    OSY_count: data.OSY_count || 0,
    ISY_count: data.ISY_count || 0,
    type_of_dwelling_unit: data.type_of_dwelling_unit || "Unknown",
    // "yes" | "no" | "unknown" (unknown is sent as null = not recorded)
    has_electricity: (data.has_electricity as string) || "unknown",
    food_production_type_ids: (data.food_production_type_ids as number[]) || [],
    monthly_income: data.monthly_income || "",
    census_year: data.census_year || new Date().getFullYear(),
    census_date: data.census_date || new Date(),
  });

  const [loading, setLoading] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const { addToQueue } = useOffline();
  const scrollRef = useRef<ScrollView>(null);

  const streetRef = useRef<TextInput>(null);
  const householdNumberRef = useRef<TextInput>(null);
  const trackingRef = useRef<TextInput>(null);

  // Food production types come from the server; if they can't be loaded
  // (offline) the card is simply hidden and the census is saved without them.
  const [foodTypes, setFoodTypes] = useState<{ id: number; name: string }[]>(
    [],
  );
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await householdApi.getFoodProductionTypes();
        if (!cancelled) setFoodTypes(list);
      } catch (e) {
        console.log("Food production types unavailable:", e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleFoodType = (id: number) =>
    setFormData((prev) => ({
      ...prev,
      food_production_type_ids: prev.food_production_type_ids.includes(id)
        ? prev.food_production_type_ids.filter((x: number) => x !== id)
        : [...prev.food_production_type_ids, id],
    }));

  const set = (patch: Partial<typeof formData>) =>
    setFormData((prev) => ({ ...prev, ...patch }));

  const zoneMissing = !formData.zone;
  const streetMissing = !formData.street.trim();
  const numberMissing = !formData.household_number.trim();

  const handleNext = async () => {
    if (zoneMissing || streetMissing || numberMissing) {
      setShowErrors(true);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      Alert.alert(
        "Missing information",
        "Please fill in all required fields (Zone, Street, Household Number).",
      );
      return;
    }

    if (data.household_id) {
      console.log(
        "✅ Household already exists (ID: " +
          data.household_id +
          ") — skipping creation, updating local data only",
      );
      updateData({
        ...formData,
        household_id: data.household_id,
      });
      onNext();
      return;
    }

    setLoading(true);
    try {
      const householdData = {
        zone: formData.zone,
        street: formData.street,
        household_number: formData.household_number,
        household_tracking_number:
          formData.household_tracking_number || `TRK-${Date.now()}`,
      };

      // Offline: queue it and carry on with a temp id; it syncs when online.
      if (shouldQueue()) {
        const zoneName = zones.find(
          (z: any) => String(z.id) === String(formData.zone),
        )?.name;
        const tempId = await OfflineActions.createHousehold(addToQueue, {
          householdData,
          zoneName,
        });
        updateData({ ...formData, household_id: tempId });
        onNext();
        return;
      }

      console.log("📝 Creating household:", householdData);
      const response = await residentApi.createHousehold(householdData);
      console.log("✅ Household creation response:", response);

      const household = unwrapResponse(response);
      const householdId = household?.id;

      if (!householdId) {
        console.error("❌ Could not extract household id from:", response);
        Alert.alert("Error", "Failed to create household. Please try again.");
        return;
      }

      updateData({
        ...formData,
        household_id: householdId,
      });

      onNext();
    } catch (error: any) {
      console.error("Create household error:", error);

      const errors = error.response?.data?.errors;
      if (error.response?.status === 422 && errors) {
        const isDuplicate =
          errors.household_number || errors.household_tracking_number;

        if (isDuplicate) {
          Alert.alert(
            "Household Already Exists",
            `A household with this number or tracking number already exists.\n\n` +
              `• Household Number: ${formData.household_number}\n` +
              `• Tracking Number: ${formData.household_tracking_number}\n\n` +
              `Please use a different number, or go back and start a new registration.`,
            [{ text: "OK" }],
          );
        } else {
          const errorMessages = Object.values(errors)
            .flat()
            .filter((msg): msg is string => typeof msg === "string")
            .join("\n");
          Alert.alert("Validation Error", errorMessages);
        }
      } else {
        Alert.alert(
          "Error",
          error.response?.data?.message || "Failed to create household",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <StepShell
      scrollRef={scrollRef}
      footer={
        <FooterButtons
          primaryLabel={
            data.household_id ? "Next: Family members" : "Create & continue"
          }
          onPrimary={handleNext}
          loading={loading}
        />
      }
    >
      <StepIntro text="Start with the address, then record the household's living conditions." />

      {data.household_id && (
        <View style={styles.banner}>
          <Ionicons name="checkmark-circle" size={20} color={C.inkSoft} />
          <Text style={styles.bannerText}>
            Household already created. Its number and tracking number are
            locked.
          </Text>
        </View>
      )}

      <Card icon="home-outline" title="Address">
        <View style={styles.fieldWrap}>
          <Text style={styles.label}>
            Zone<Text style={styles.required}> *</Text>
          </Text>
          {zones.length === 0 ? (
            <View style={styles.emptyZones}>
              <Text style={styles.emptyZonesText}>No zones available.</Text>
              {onRetryZones && (
                <TouchableOpacity onPress={onRetryZones}>
                  <Text style={styles.linkText}>Try again</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <OptionChips
              options={zones.map((z) => ({ label: z.name, value: z.id }))}
              value={formData.zone}
              onChange={(zone) => set({ zone })}
              error={showErrors && zoneMissing}
            />
          )}
          {showErrors && zoneMissing && (
            <Text style={styles.errorText}>Please choose a zone</Text>
          )}
        </View>

        <Field
          label="Street"
          required
          value={formData.street}
          onChangeText={(street) => set({ street })}
          error={showErrors && streetMissing ? "Street is required" : undefined}
          inputRef={streetRef}
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => householdNumberRef.current?.focus()}
        />

        <Field
          label="Household number"
          required
          value={formData.household_number}
          onChangeText={(household_number) => set({ household_number })}
          placeholder="e.g., BB-001"
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!data.household_id}
          error={
            showErrors && numberMissing
              ? "Household number is required"
              : undefined
          }
          inputRef={householdNumberRef}
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => trackingRef.current?.focus()}
        />

        <Field
          label="Tracking number"
          value={formData.household_tracking_number}
          onChangeText={(household_tracking_number) =>
            set({ household_tracking_number })
          }
          helper="Generated automatically. Only change it if you have a specific one."
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!data.household_id}
          inputRef={trackingRef}
          returnKeyType="done"
          onSubmitEditing={() => Keyboard.dismiss()}
        />
      </Card>

      <Card icon="water-outline" title="Living conditions">
        <View style={styles.group}>
          <Text style={styles.label}>Toilet type</Text>
          <OptionChips
            options={["None", "Water-sealed", "Pit Latrine"].map((o) => ({
              label: o,
              value: o,
            }))}
            value={formData.toilet_type}
            onChange={(toilet_type) => set({ toilet_type })}
          />
        </View>

        <View style={styles.group}>
          <Text style={styles.label}>Water source</Text>
          <OptionChips
            options={["Unknown", "Level 1", "Level 2", "Level 3"].map((o) => ({
              label: o,
              value: o,
            }))}
            value={formData.water_source}
            onChange={(water_source) => set({ water_source })}
          />
        </View>

        <View style={styles.group}>
          <Text style={styles.label}>Garbage disposal</Text>
          <OptionChips
            options={[
              "None",
              "Collected",
              "Burning",
              "Composting",
              "Dumping",
            ].map((o) => ({ label: o, value: o }))}
            value={formData.garbage_disposal}
            onChange={(garbage_disposal) => set({ garbage_disposal })}
          />
        </View>

        <View style={styles.group}>
          <Text style={styles.label}>Tenure status</Text>
          <OptionChips
            options={[
              "Owned",
              "Rent",
              "Rent Free Without Consent",
              "Informal Settler",
            ].map((o) => ({ label: o, value: o }))}
            value={formData.tenure_status}
            onChange={(tenure_status) => set({ tenure_status })}
          />
        </View>

        <View style={styles.group}>
          <Text style={styles.label}>Type of dwelling unit</Text>
          <OptionChips
            options={[
              "Unknown",
              "Concrete",
              "Semi-Concrete",
              "Wood",
              "Light Materials",
            ].map((o) => ({ label: o, value: o }))}
            value={formData.type_of_dwelling_unit}
            onChange={(type_of_dwelling_unit) => set({ type_of_dwelling_unit })}
          />
        </View>

        <View style={styles.groupLast}>
          <Text style={styles.label}>Has electricity</Text>
          <Segmented
            options={[
              { label: "Yes", value: "yes" },
              { label: "No", value: "no" },
              { label: "Not recorded", value: "unknown" },
            ]}
            value={formData.has_electricity}
            onChange={(has_electricity) => set({ has_electricity })}
          />
        </View>
      </Card>

      <Card icon="people-outline" title="Household details">
        <View style={styles.group}>
          <Text style={styles.label}>Couple practices family planning</Text>
          <Segmented
            options={[
              { label: "Yes", value: true },
              { label: "No", value: false },
            ]}
            value={formData.couple_practices_family_planning}
            onChange={(couple_practices_family_planning) =>
              set({ couple_practices_family_planning })
            }
          />
        </View>

        <View style={styles.group}>
          <Text style={styles.label}>Uses iodized salt</Text>
          <Segmented
            options={[
              { label: "Yes", value: "Yes" },
              { label: "No", value: "No" },
              { label: "Unknown", value: "Unknown" },
            ]}
            value={formData.uses_iodized_salt}
            onChange={(uses_iodized_salt) => set({ uses_iodized_salt })}
          />
        </View>

        <View style={styles.counterRow}>
          <Counter
            label="OSY count"
            hint="Out-of-school youth"
            value={Number(formData.OSY_count) || 0}
            onChange={(OSY_count) => set({ OSY_count })}
          />
          <View style={styles.counterGap} />
          <Counter
            label="ISY count"
            hint="In-school youth"
            value={Number(formData.ISY_count) || 0}
            onChange={(ISY_count) => set({ ISY_count })}
          />
        </View>

        <Field
          label="Monthly income"
          prefix="₱"
          value={formData.monthly_income}
          onChangeText={(monthly_income) => set({ monthly_income })}
          keyboardType="decimal-pad"
          placeholder="0.00"
          returnKeyType="done"
        />

        <DateField
          label="Census date"
          value={formData.census_date}
          onChange={(census_date) => set({ census_date })}
          maximumDate={new Date()}
        />
      </Card>

      {foodTypes.length > 0 && (
        <Card icon="leaf-outline" title="Food production">
          <Text style={styles.helperText}>
            Select everything this household grows or raises (optional).
          </Text>
          <View style={styles.chipRow}>
            {foodTypes.map((ft) => {
              const selected = formData.food_production_type_ids.includes(
                ft.id,
              );
              return (
                <TouchableOpacity
                  key={ft.id}
                  style={[styles.chip, selected && styles.chipSelected]}
                  onPress={() => toggleFoodType(ft.id)}
                  activeOpacity={0.8}
                >
                  {selected && (
                    <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                  )}
                  <Text
                    style={[
                      styles.chipText,
                      selected && styles.chipTextSelected,
                    ]}
                  >
                    {ft.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Card>
      )}
    </StepShell>
  );
};

// ============================================
// STEP 2: FAMILY MEMBERS — THE FIX
// ============================================

const emptyMember = () => ({
  first_name: "",
  middle_name: "",
  last_name: "",
  suffix: "",
  phone_number: "",
  email: "",
  gender: "Male",
  citizenship: "Filipino",
  birth_date: new Date(),
  place_of_birth: "",
  civil_status: "Single",
  voter_status: "Registered Local",
  occupation: "",
  monthly_income: "",
  education_attainment: "",
  relationship_to_household: "",
  is_primary: false,
  // Vulnerable-sector flags (all optional)
  PSC_with_disability: false,
  pwd_type: "",
  is_solo_parent: false,
  is_4ps_beneficiary: false,
  is_indigenous: false,
  is_indigent: false,
});

const Step2FamilyMembers: React.FC<StepProps> = ({
  onNext,
  onBack,
  updateData,
  data,
}) => {
  const [members, setMembers] = useState<any[]>(data.members || []);
  const [currentMember, setCurrentMember] = useState<any>(emptyMember());
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [savingMembers, setSavingMembers] = useState(false);
  const { addToQueue } = useOffline();
  const [emailError, setEmailError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [justAdded, setJustAdded] = useState("");

  const scrollRef = useRef<ScrollView>(null);
  const lastNameRef = useRef<TextInput>(null);
  const middleNameRef = useRef<TextInput>(null);
  const placeRef = useRef<TextInput>(null);
  const relationshipRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(""), 2800);
    return () => clearTimeout(t);
  }, [justAdded]);

  const patch = (p: Partial<typeof currentMember>) =>
    setCurrentMember((prev: any) => ({ ...prev, ...p }));

  const resetCurrentMember = () => {
    setCurrentMember(emptyMember());
    setEmailError("");
    setAttempted(false);
  };

  const firstMissing = !currentMember.first_name.trim();
  const lastMissing = !currentMember.last_name.trim();
  const relationshipMissing = !currentMember.relationship_to_household.trim();

  const addMember = () => {
    setAttempted(true);

    if (firstMissing || lastMissing) {
      Alert.alert(
        "Missing name",
        "Please enter at least a first and last name.",
      );
      return;
    }
    if (relationshipMissing) {
      Alert.alert(
        "Missing relationship",
        "Please specify the relationship to the household head.",
      );
      return;
    }
    if (currentMember.email && !isValidEmail(currentMember.email)) {
      Alert.alert("Invalid email", "Please enter a valid email address.");
      return;
    }

    const memberToSave = {
      ...currentMember,
      first_name: currentMember.first_name.trim(),
      last_name: currentMember.last_name.trim(),
      is_primary:
        currentMember.is_primary ||
        (editingIndex === null && members.length === 0),
    };

    let newMembers = [...members];
    let savedIndex: number;
    if (editingIndex !== null) {
      newMembers[editingIndex] = memberToSave;
      savedIndex = editingIndex;
    } else {
      newMembers.push(memberToSave);
      savedIndex = newMembers.length - 1;
    }

    if (memberToSave.is_primary) {
      newMembers = newMembers.map((m, i) => ({
        ...m,
        is_primary: i === savedIndex,
      }));
    }

    setMembers(newMembers);
    setJustAdded(
      `${memberToSave.first_name} ${
        editingIndex !== null ? "updated" : "added to the household"
      }`,
    );
    resetCurrentMember();
    setEditingIndex(null);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const editMember = (index: number) => {
    setCurrentMember(members[index]);
    setEditingIndex(index);
    setEmailError("");
    setAttempted(false);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const removeMember = (index: number) => {
    const m = members[index];
    Alert.alert(
      "Remove member?",
      `${m.first_name} ${m.last_name} will be removed from this list.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            setMembers((prev) => prev.filter((_, i) => i !== index));
            if (editingIndex === index) {
              setEditingIndex(null);
              resetCurrentMember();
            }
          },
        },
      ],
    );
  };

  const setPrimary = (index: number) => {
    setMembers((prev) =>
      prev.map((m, i) => ({ ...m, is_primary: i === index })),
    );
  };

  const handleBack = () => {
    updateData({ members });
    onBack();
  };

  /**
   * Save all members. Each member's create + pivot is isolated so
   * one failure doesn't kill the whole batch.
   *
   * Collects:
   *   savedMembers  — successfully created and linked
   *   failures      — { name, reason } for anything that errored
   */
  const saveAndContinue = async () => {
    setSavingMembers(true);

    const savedMembers: any[] = [];
    const failures: { name: string; reason: string }[] = [];

    // Safety check: household_id must exist before we can link anything
    if (!data.household_id) {
      setSavingMembers(false);
      Alert.alert(
        "Household not created",
        "We couldn't find the household for this registration. Please go back to step 1 and try again.",
        [
          { text: "Stay here", style: "cancel" },
          { text: "Go back", onPress: onBack },
        ],
      );
      return;
    }

    for (const member of members) {
      const fullName =
        `${member.first_name ?? ""} ${member.last_name ?? ""}`.trim() ||
        "Unnamed member";

      // Already saved on the server from a prior attempt
      if (member.id) {
        savedMembers.push(member);
        continue;
      }

      try {
        const residentData = {
          first_name: member.first_name,
          middle_name: member.middle_name || "",
          last_name: member.last_name,
          suffix: member.suffix || "",
          phone_number: member.phone_number || "",
          email: member.email ? member.email.toLowerCase().trim() : null,
          gender: member.gender,
          citizenship: member.citizenship || "Filipino",
          birth_date:
            member.birth_date instanceof Date
              ? member.birth_date.toISOString().split("T")[0]
              : member.birth_date,
          place_of_birth: member.place_of_birth || "",
          civil_status: member.civil_status || "Single",
          voter_status: member.voter_status || "Registered Local",
          occupation: member.occupation || "",
          monthly_income: parseMonthlyIncome(member.monthly_income),
          education_attainment: member.education_attainment || "",
          relationship_to_head: member.relationship_to_household || null,
          PSC_with_disability: !!member.PSC_with_disability,
          pwd_type: member.PSC_with_disability ? member.pwd_type || null : null,
          is_solo_parent: !!member.is_solo_parent,
          is_4ps_beneficiary: !!member.is_4ps_beneficiary,
          is_indigenous: !!member.is_indigenous,
          is_indigent: !!member.is_indigent,
        };

        // Offline (or household only exists locally): queue create + link.
        if (shouldQueue(data.household_id)) {
          const local = await OfflineActions.createResidentAndLink(addToQueue, {
            residentData,
            householdId: data.household_id,
            relationship: member.relationship_to_household || "Relative",
            isPrimary: !!member.is_primary,
          });
          savedMembers.push({ ...member, id: local.id });
          continue;
        }

        console.log(`→ [${fullName}] Creating resident:`, residentData);

        const createResponse = await residentApi.create(residentData);
        const resident = unwrapResponse(createResponse);

        console.log(`← [${fullName}] Create response:`, createResponse);
        console.log(`← [${fullName}] Unwrapped resident:`, resident);

        if (!resident || !resident.id) {
          throw new Error(
            "The server didn't return a resident id. Please try again.",
          );
        }

        // Link to household
        console.log(
          `→ [${fullName}] Linking resident ${resident.id} to household ${data.household_id}`,
        );

        try {
          await residentApi.addResidentToHousehold({
            resident_id: resident.id,
            household_id: data.household_id,
            relationship_to_household:
              member.relationship_to_household || "Relative",
            is_primary: !!member.is_primary,
          });

          savedMembers.push({ ...member, id: resident.id });
          console.log(`✅ [${fullName}] Saved and linked.`);
        } catch (pivotError: any) {
          // The resident exists, but we couldn't link them to the
          // household. Keep the resident so the user can retry from
          // the household detail screen, but record the failure.
          console.error(`❌ [${fullName}] Pivot failed:`, pivotError);
          savedMembers.push({ ...member, id: resident.id });
          failures.push({
            name: fullName,
            reason:
              pivotError?.response?.data?.message ||
              "Resident was created but couldn't be added to the household. Try again from the household screen.",
          });
        }
      } catch (createError: any) {
        console.error(`❌ [${fullName}] Create failed:`, createError);

        // Extract a useful reason from the validation errors if present
        let reason =
          createError?.response?.data?.message ||
          createError?.message ||
          "Couldn't save this member.";

        const errors = createError?.response?.data?.errors;
        if (errors && typeof errors === "object") {
          reason = Object.entries(errors)
            .map(([field, msgs]) => {
              const first = Array.isArray(msgs) ? msgs[0] : msgs;
              return `${field}: ${first}`;
            })
            .join("\n");
        }

        failures.push({ name: fullName, reason });
      }
    }

    setSavingMembers(false);

    // If any member failed, warn the user before continuing
    if (failures.length > 0) {
      const detail = failures
        .map((f) => `• ${f.name}\n   ${f.reason}`)
        .join("\n\n");

      Alert.alert(
        `Couldn't add ${failures.length} member${
          failures.length === 1 ? "" : "s"
        }`,
        detail,
        [
          {
            text: "Stay and fix",
            style: "cancel",
            onPress: () => {
              // Remove the successfully saved members from the local
              // list so the user sees only the failed ones.
              const savedIds = new Set(savedMembers.map((m) => m.id));
              setMembers((prev) =>
                prev.filter((m) => !m.id || !savedIds.has(m.id)),
              );
            },
          },
          {
            text: "Continue anyway",
            onPress: () => {
              updateData({ members: savedMembers });
              onNext();
            },
          },
        ],
      );
      return;
    }

    // All good
    updateData({ members: savedMembers });
    onNext();
  };

  const handleNext = () => {
    if (members.length === 0) {
      Alert.alert("No members yet", "Please add at least one family member.");
      return;
    }

    if (!members.some((m) => m.is_primary)) {
      Alert.alert("No head of family", "Please designate a head of family.");
      return;
    }

    const hasDraft = !!(
      currentMember.first_name.trim() || currentMember.last_name.trim()
    );
    if (hasDraft) {
      Alert.alert(
        "Unfinished member",
        "You started filling in a member but haven't added them yet. Continue without them?",
        [
          { text: "Keep editing", style: "cancel" },
          { text: "Skip & continue", onPress: saveAndContinue },
        ],
      );
      return;
    }

    saveAndContinue();
  };

  return (
    <StepShell
      scrollRef={scrollRef}
      footer={
        <FooterButtons
          onBack={handleBack}
          primaryLabel={
            members.length > 0
              ? `Next · ${members.length} member${members.length === 1 ? "" : "s"}`
              : "Next: Location"
          }
          onPrimary={handleNext}
          loading={savingMembers}
        />
      }
    >
      <StepIntro text="Add everyone who lives in the household, and mark the head of the family." />

      {justAdded ? (
        <View style={styles.toast}>
          <Ionicons name="checkmark-circle" size={18} color={C.marigoldInk} />
          <Text style={styles.toastText}>{justAdded}</Text>
        </View>
      ) : null}

      <Card
        icon="person-add-outline"
        title={editingIndex !== null ? "Edit member" : "Add a family member"}
      >
        <View style={styles.nameRow}>
          <View style={styles.nameCol}>
            <Field
              label="First name"
              required
              value={currentMember.first_name}
              onChangeText={(first_name) => patch({ first_name })}
              error={attempted && firstMissing}
              autoCapitalize="words"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => lastNameRef.current?.focus()}
            />
          </View>
          <View style={styles.nameCol}>
            <Field
              label="Last name"
              required
              value={currentMember.last_name}
              onChangeText={(last_name) => patch({ last_name })}
              error={attempted && lastMissing}
              autoCapitalize="words"
              inputRef={lastNameRef}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => middleNameRef.current?.focus()}
            />
          </View>
        </View>

        <Field
          label="Middle name"
          value={currentMember.middle_name}
          onChangeText={(middle_name) => patch({ middle_name })}
          autoCapitalize="words"
          inputRef={middleNameRef}
          returnKeyType="done"
          onSubmitEditing={() => Keyboard.dismiss()}
        />

        <View style={styles.group}>
          <Text style={styles.label}>Gender</Text>
          <Segmented
            options={[
              { label: "Male", value: "Male" },
              { label: "Female", value: "Female" },
            ]}
            value={currentMember.gender}
            onChange={(gender) => patch({ gender })}
          />
        </View>

        <DateField
          label="Birth date"
          value={currentMember.birth_date}
          onChange={(birth_date) => patch({ birth_date })}
          maximumDate={new Date()}
        />

        <Field
          label="Place of birth"
          value={currentMember.place_of_birth}
          onChangeText={(place_of_birth) => patch({ place_of_birth })}
          autoCapitalize="words"
          inputRef={placeRef}
          returnKeyType="done"
          onSubmitEditing={() => Keyboard.dismiss()}
        />

        <View style={styles.group}>
          <Text style={styles.label}>Civil status</Text>
          <OptionChips
            options={["Single", "Married", "Widow", "Legally Separated"].map(
              (o) => ({ label: o, value: o }),
            )}
            value={currentMember.civil_status}
            onChange={(civil_status) => patch({ civil_status })}
          />
        </View>

        <View style={styles.group}>
          <Text style={styles.label}>
            Relationship to household head
            <Text style={styles.required}> *</Text>
          </Text>
          <OptionChips
            options={RELATIONSHIP_SUGGESTIONS.map((o) => ({
              label: o,
              value: o,
            }))}
            value={currentMember.relationship_to_household}
            onChange={(relationship_to_household) =>
              patch({ relationship_to_household })
            }
            error={attempted && relationshipMissing}
          />
          <View style={styles.chipFieldGap} />
          <Field
            label="Or type it"
            value={currentMember.relationship_to_household}
            onChangeText={(relationship_to_household) =>
              patch({ relationship_to_household })
            }
            placeholder="e.g., Grandchild, Aunt"
            error={
              attempted && relationshipMissing
                ? "Relationship is required"
                : undefined
            }
            inputRef={relationshipRef}
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => phoneRef.current?.focus()}
          />
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={styles.switchTitle}>Head of the family</Text>
            <Text style={styles.switchSub}>
              Only one member can be the head.
            </Text>
          </View>
          <Switch
            value={!!currentMember.is_primary}
            onValueChange={(is_primary) => patch({ is_primary })}
            trackColor={{ false: C.line, true: C.inkSoft }}
            thumbColor={currentMember.is_primary ? C.marigold : "#FFFFFF"}
          />
        </View>

        <Text style={styles.sectionLabel}>Contact (optional)</Text>

        <Field
          label="Phone number"
          value={currentMember.phone_number}
          onChangeText={(phone_number) => patch({ phone_number })}
          keyboardType="phone-pad"
          placeholder="e.g., 09123456789"
          inputRef={phoneRef}
          returnKeyType="next"
          blurOnSubmit={false}
          onSubmitEditing={() => emailRef.current?.focus()}
        />

        <Field
          label="Email (Gmail)"
          value={currentMember.email}
          onChangeText={(email) => {
            patch({ email });
            setEmailError(
              email && !isValidEmail(email)
                ? "Please enter a valid email address"
                : "",
            );
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="e.g., juandelacruz@gmail.com"
          error={emailError || undefined}
          helper="Used to verify the resident when they create an account."
          inputRef={emailRef}
          returnKeyType="done"
          onSubmitEditing={() => Keyboard.dismiss()}
        />

        <Text style={styles.sectionLabel}>Sector (optional)</Text>

        <SectorSwitch
          title="Person with disability"
          value={!!currentMember.PSC_with_disability}
          onChange={(PSC_with_disability) =>
            patch({
              PSC_with_disability,
              pwd_type: PSC_with_disability ? currentMember.pwd_type : "",
            })
          }
        />
        {currentMember.PSC_with_disability && (
          <View style={styles.group}>
            <Text style={styles.label}>Type of disability</Text>
            <OptionChips
              options={PWD_TYPE_OPTIONS.map((o) => ({ label: o, value: o }))}
              value={currentMember.pwd_type || ""}
              onChange={(pwd_type) => patch({ pwd_type })}
            />
          </View>
        )}
        <SectorSwitch
          title="Solo parent"
          value={!!currentMember.is_solo_parent}
          onChange={(is_solo_parent) => patch({ is_solo_parent })}
        />
        <SectorSwitch
          title="4Ps beneficiary"
          sub="Pantawid Pamilyang Pilipino Program"
          value={!!currentMember.is_4ps_beneficiary}
          onChange={(is_4ps_beneficiary) => patch({ is_4ps_beneficiary })}
        />
        <SectorSwitch
          title="Indigenous people"
          value={!!currentMember.is_indigenous}
          onChange={(is_indigenous) => patch({ is_indigenous })}
        />
        <SectorSwitch
          title="Indigent"
          value={!!currentMember.is_indigent}
          onChange={(is_indigent) => patch({ is_indigent })}
        />

        <TouchableOpacity
          style={styles.accentButton}
          onPress={addMember}
          activeOpacity={0.88}
        >
          <Ionicons
            name={editingIndex !== null ? "checkmark" : "add"}
            size={20}
            color={C.marigoldInk}
          />
          <Text style={styles.accentButtonText}>
            {editingIndex !== null ? "Update member" : "Add to household"}
          </Text>
        </TouchableOpacity>

        {editingIndex !== null && (
          <TouchableOpacity
            style={styles.textButton}
            onPress={() => {
              setEditingIndex(null);
              resetCurrentMember();
            }}
          >
            <Text style={styles.textButtonLabel}>Cancel editing</Text>
          </TouchableOpacity>
        )}
      </Card>

      {members.length > 0 && (
        <Card
          icon="people-outline"
          title={`Household members (${members.length})`}
        >
          {members.map((member, index) => (
            <View
              key={index}
              style={[
                styles.memberRow,
                index === members.length - 1 && styles.memberRowLast,
              ]}
            >
              <View style={styles.memberAvatar}>
                <Text style={styles.memberAvatarText}>
                  {(member.first_name?.[0] || "?").toUpperCase()}
                </Text>
              </View>
              <View style={styles.memberInfo}>
                <View style={styles.memberNameRow}>
                  <Text style={styles.memberName} numberOfLines={1}>
                    {member.first_name} {member.last_name}
                  </Text>
                  {member.is_primary && <Pill label="Head" tone="marigold" />}
                  {member.id ? <Pill label="Saved" /> : null}
                </View>
                <Text style={styles.memberDetails} numberOfLines={1}>
                  {member.relationship_to_household} • {member.gender}
                  {member.email ? ` • ${member.email}` : ""}
                  {sectorSummary(member) ? ` • ${sectorSummary(member)}` : ""}
                </Text>
              </View>
              <View style={styles.memberActions}>
                {!member.is_primary && (
                  <TouchableOpacity
                    onPress={() => setPrimary(index)}
                    style={styles.memberAction}
                    accessibilityLabel="Make head of family"
                  >
                    <Ionicons name="star-outline" size={20} color={C.inkSoft} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  onPress={() => editMember(index)}
                  style={styles.memberAction}
                  accessibilityLabel="Edit member"
                >
                  <Ionicons name="pencil-outline" size={20} color={C.inkSoft} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => removeMember(index)}
                  style={styles.memberAction}
                  accessibilityLabel="Remove member"
                >
                  <Ionicons name="trash-outline" size={20} color={C.danger} />
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </Card>
      )}
    </StepShell>
  );
};

// ============================================
// STEP 3: LOCATION
// ============================================

const Step3Location: React.FC<StepProps> = ({
  onNext,
  onBack,
  updateData,
  data,
}) => {
  const mapRef = useRef<MapRef>(null);
  const cameraRef = useRef<CameraRef>(null);
  const [location, setLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(data.location || null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [userLngLat, setUserLngLat] = useState<[number, number] | null>(null);

  const getCurrentLocation = async () => {
    setGettingLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission Denied", "Location permission is required");
        return;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const newLocation = {
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      };

      const lngLat: [number, number] = [
        loc.coords.longitude,
        loc.coords.latitude,
      ];
      setUserLngLat(lngLat);
      setLocation(newLocation);
      updateData({ location: newLocation });

      cameraRef.current?.flyTo({ center: lngLat, zoom: 16, duration: 500 });
    } catch (error) {
      console.error("Error getting location:", error);
      Alert.alert("Error", "Failed to get current location");
    } finally {
      setGettingLocation(false);
    }
  };

  const handleMapPress = (event: any) => {
    const [longitude, latitude] = event.nativeEvent.lngLat;
    const newLocation = { latitude, longitude };
    setLocation(newLocation);
    updateData({ location: newLocation });
  };

  const handleMarkerDragEnd = (event: any) => {
    const [longitude, latitude] = event.nativeEvent.lngLat;
    const newLocation = { latitude, longitude };
    setLocation(newLocation);
    updateData({ location: newLocation });
  };

  const handleCenterMap = () => {
    if (userLngLat) {
      cameraRef.current?.flyTo({ center: userLngLat, zoom: 16, duration: 500 });
    } else if (location) {
      cameraRef.current?.flyTo({
        center: [location.longitude, location.latitude],
        zoom: 16,
        duration: 500,
      });
    }
  };

  return (
    <StepShell
      scroll={false}
      footer={
        <FooterButtons
          onBack={onBack}
          primaryLabel="Next: Review"
          onPrimary={onNext}
        />
      }
    >
      <Text style={styles.stepIntro}>
        Pin the exact house. Tap the map or drag the pin to adjust it.
      </Text>

      <View style={styles.mapPanel}>
        <MapLibreMap
          ref={mapRef}
          style={styles.map}
          mapStyle={OSM_STYLE}
          onPress={handleMapPress}
          attribution={false}
        >
          <Camera
            ref={cameraRef}
            initialViewState={{
              center: location
                ? [location.longitude, location.latitude]
                : DEFAULT_CENTER,
              zoom: 15,
            }}
          />

          <UserLocation animated accuracy />

          {location && (
            <ViewAnnotation
              id="selected-location"
              lngLat={[location.longitude, location.latitude]}
              draggable
              onDragEnd={handleMarkerDragEnd}
              anchor="bottom"
            >
              <View style={styles.pinWrapper}>
                <View style={styles.pinBubble}>
                  <Ionicons name="home" size={14} color={C.ink} />
                </View>
                <View style={styles.pinTail} />
                <View style={styles.pinShadow} />
              </View>
            </ViewAnnotation>
          )}
        </MapLibreMap>

        {location && (
          <View style={styles.coordBadge} pointerEvents="none">
            <Ionicons name="pin-outline" size={13} color={C.mint} />
            <Text style={styles.coordBadgeText}>
              {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.mapCenterButton}
          onPress={handleCenterMap}
          activeOpacity={0.8}
          accessibilityLabel="Center map"
        >
          <Ionicons name="locate" size={22} color={C.ink} />
        </TouchableOpacity>

        <View style={styles.attribution} pointerEvents="none">
          <Text style={styles.attributionText}>
            © OpenStreetMap contributors
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.accentButton}
        onPress={getCurrentLocation}
        disabled={gettingLocation}
        activeOpacity={0.88}
      >
        {gettingLocation ? (
          <ActivityIndicator size="small" color={C.marigoldInk} />
        ) : (
          <>
            <Ionicons name="navigate-outline" size={20} color={C.marigoldInk} />
            <Text style={styles.accentButtonText}>Use my current location</Text>
          </>
        )}
      </TouchableOpacity>

      <Text style={styles.mapHint}>
        {location
          ? "Pin placed. You can still move it."
          : "A location pin is optional, but recommended."}
      </Text>
    </StepShell>
  );
};

// ============================================
// STEP 4: SUBMIT FOR APPROVAL
// ============================================

const Step4SubmitApproval: React.FC<StepProps> = ({
  onNext,
  onBack,
  onReset,
  updateData,
  data,
  zones,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [approvalStatus, setApprovalStatus] = useState<
    "pending" | "approved" | "rejected" | null
  >(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const { isConnected, addToQueue, resolveId } = useOffline();

  const headOfFamily = data.members?.find((m: any) => m.is_primary);

  const submitForApproval = async () => {
    if (!data.household_id) {
      Alert.alert(
        "Error",
        "Household ID is missing. Please go back and try again.",
      );
      return;
    }

    if (!headOfFamily || !headOfFamily.id) {
      Alert.alert(
        "Error",
        "Head of family not found. Please make sure you have designated a head of family.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const submitData = {
        resident_id: headOfFamily.id,
        household_id: data.household_id,
        notes: `New household registration for ${data.household_number}`,
        census_data: {
          census_year: data.census_year || new Date().getFullYear(),
          census_date: data.census_date
            ? data.census_date.toISOString().split("T")[0]
            : new Date().toISOString().split("T")[0],
          monthly_income: parseMonthlyIncome(data.monthly_income),
          environment: {
            toilet_type: data.toilet_type || "None",
            water_source: data.water_source || "Unknown",
            garbage_disposal: data.garbage_disposal || "None",
            tenure_status: data.tenure_status || "Owned",
            couple_practices_family_planning:
              data.couple_practices_family_planning || false,
            uses_iodized_salt: data.uses_iodized_salt || "Unknown",
            OSY_count: data.OSY_count || 0,
            ISY_count: data.ISY_count || 0,
            type_of_dwelling_unit: data.type_of_dwelling_unit || "Unknown",
            has_electricity:
              data.has_electricity === "yes"
                ? true
                : data.has_electricity === "no"
                  ? false
                  : null,
          },
          food_production_type_ids: data.food_production_type_ids || [],
        },
        geotag_data: data.location
          ? {
              latitude: data.location.latitude,
              longitude: data.location.longitude,
              captured_at: new Date().toISOString(),
            }
          : null,
      };

      // Offline (or ids only exist locally): queue the submission.
      if (shouldQueue(data.household_id, headOfFamily.id)) {
        await OfflineActions.submitForApproval(addToQueue, submitData);
        updateData({ approval_submitted: true });
        setApprovalStatus("pending");
        Alert.alert(
          "Saved offline",
          "The registration will be submitted to the Zone Leader when you are back online.",
          [{ text: "OK", onPress: () => onReset() }],
        );
        return;
      }

      console.log("Submitting for approval:", submitData);

      const response = await residentApi.submitForApproval(submitData);
      console.log("Submit response:", response);

      updateData({ approval_submitted: true, approval_id: response.data?.id });
      setApprovalStatus("pending");

      Alert.alert(
        "✅ Submitted for Approval",
        "The household registration has been sent to the Zone Leader for confirmation.\n\nYou will be redirected to the dashboard.",
        [
          {
            text: "OK",
            onPress: () => {
              onReset();
            },
          },
        ],
      );
    } catch (error: any) {
      console.error("Submit for approval error:", error);

      const errorMessage =
        error.response?.data?.message || "Failed to submit for approval";
      const errors = error.response?.data?.errors;

      if (errors) {
        const errorDetails = Object.entries(errors)
          .map(
            ([key, value]) =>
              `${key}: ${Array.isArray(value) ? value.join(", ") : value}`,
          )
          .join("\n");
        Alert.alert("Error", `${errorMessage}\n\n${errorDetails}`);
      } else {
        Alert.alert("Error", errorMessage);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const checkApprovalStatus = async () => {
    if (!headOfFamily || !headOfFamily.id) {
      Alert.alert("Error", "Head of family not found.");
      return;
    }

    setCheckingStatus(true);
    try {
      const realId = resolveId(headOfFamily.id);
      if (!isOnline() || isTempId(realId)) {
        Alert.alert(
          "Not available offline",
          "Connect to the internet and let your offline items sync, then check again.",
        );
        return;
      }
      const response = await residentApi.checkApprovalStatus(realId as number);
      console.log("Status check response:", response);

      const responseData = response.data?.data || response.data || response;
      const status = responseData.status || "pending";
      const reason = responseData.reason || null;

      setApprovalStatus(status);

      if (status === "approved") {
        Alert.alert(
          "✅ Approved!",
          `The Zone Leader has approved this registration.`,
          [
            {
              text: "Continue",
              onPress: () => {
                onNext();
              },
            },
          ],
        );
        updateData({ approval_status: "approved" });
      } else if (status === "rejected") {
        Alert.alert(
          "❌ Rejected",
          `The Zone Leader has rejected this registration.\n\nReason: ${
            reason || "No reason provided"
          }`,
        );
      } else {
        Alert.alert(
          "⏳ Pending",
          "Still waiting for Zone Leader approval. Please check again later.",
        );
      }
    } catch (error: any) {
      console.error("Check approval status error:", error);
      if (error?.response?.status === 403) {
        Alert.alert(
          "Permission Notice",
          "You can only check the status of residents you have submitted.",
          [{ text: "OK" }],
        );
      } else {
        Alert.alert(
          "Error",
          error?.response?.data?.message || "Failed to check approval status",
        );
      }
    } finally {
      setCheckingStatus(false);
    }
  };

  const getZoneName = (zoneId: number) => {
    const zone = zones.find((z: any) => z.id === zoneId);
    return zone ? zone.name : "N/A";
  };

  const footer =
    approvalStatus === null ? (
      <FooterButtons
        onBack={onBack}
        primaryLabel="Submit for approval"
        primaryIcon="send-outline"
        onPrimary={submitForApproval}
        loading={submitting}
      />
    ) : approvalStatus === "rejected" ? (
      <FooterButtons
        onBack={onBack}
        primaryLabel="Try again"
        primaryIcon="refresh"
        onPrimary={() => setApprovalStatus(null)}
      />
    ) : (
      <FooterButtons
        primaryLabel="Check approval status"
        primaryIcon="refresh"
        onPrimary={checkApprovalStatus}
        loading={checkingStatus}
      />
    );

  return (
    <StepShell footer={footer}>
      <StepIntro text="Review the details below, then send them to the Zone Leader for confirmation." />

      <Card>
        <View style={styles.approvalInfo}>
          <View style={styles.approvalIcon}>
            <Ionicons name="shield-checkmark-outline" size={30} color={C.ink} />
          </View>
          <Text style={styles.approvalTitle}>
            Zone Leader approval required
          </Text>
          <Text style={styles.approvalText}>
            The Zone Leader needs to confirm this registration before it can be
            finalized.
          </Text>
        </View>
      </Card>

      <Card icon="document-text-outline" title="Registration summary">
        <SummaryRow label="Household" value={data.household_number || "N/A"} />
        <SummaryRow
          label="Zone"
          value={data.zone ? getZoneName(data.zone) : "N/A"}
        />
        <SummaryRow label="Street" value={data.street || "N/A"} />
        <SummaryRow
          label="Family members"
          value={String(data.members?.length || 0)}
        />
        <SummaryRow
          label="Head of family"
          value={
            headOfFamily
              ? `${headOfFamily.first_name} ${headOfFamily.last_name}`
              : "N/A"
          }
        />
        <SummaryRow
          label="Location"
          value={data.location ? "Pinned" : "Not pinned"}
          valueColor={data.location ? C.inkSoft : C.danger}
        />
      </Card>

      {!data.location && approvalStatus === null && (
        <View style={styles.warnBox}>
          <Ionicons
            name="alert-circle-outline"
            size={20}
            color={C.marigoldInk}
          />
          <Text style={styles.warnText}>
            No location was pinned. You can go back to add one, or submit
            without it.
          </Text>
        </View>
      )}

      {approvalStatus === "pending" && (
        <View style={styles.statusBox}>
          <Ionicons name="time-outline" size={32} color={C.marigoldInk} />
          <Text style={styles.statusTitle}>Pending approval</Text>
          <Text style={styles.statusText}>
            The Zone Leader has been notified. Check back for their response.
          </Text>
        </View>
      )}

      {approvalStatus === "rejected" && (
        <View style={[styles.statusBox, styles.statusBoxDanger]}>
          <Ionicons name="close-circle" size={32} color={C.danger} />
          <Text style={[styles.statusTitle, { color: C.danger }]}>
            Registration rejected
          </Text>
          <Text style={styles.statusText}>
            The Zone Leader has rejected this registration.
          </Text>
        </View>
      )}

      {!isConnected && (
        <View style={styles.warnBox}>
          <Ionicons
            name="cloud-offline-outline"
            size={20}
            color={C.marigoldInk}
          />
          <Text style={styles.warnText}>
            Offline mode. Data will be saved locally and synced when you're
            online.
          </Text>
        </View>
      )}
    </StepShell>
  );
};

// ============================================
// STEP 5: QR CODE
// ============================================

const Step5QRCode: React.FC<StepProps> = ({ onReset, data, navigation }) => {
  const { addToQueue } = useOffline();
  const [generating, setGenerating] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const generateQR = async () => {
    if (!data.household_id) {
      Alert.alert("Error", "Household ID not found");
      return;
    }

    setGenerating(true);
    try {
      if (shouldQueue(data.household_id)) {
        await addToQueue({
          endpoint: `/qr/generate/${data.household_id}`,
          method: "POST",
          data: {},
        });
        Alert.alert(
          "Saved offline",
          "The QR code will be generated when you are back online. You can print it later from the QR tab.",
        );
        return;
      }
      const response = await residentApi.generateQRCode(data.household_id);
      setQrCode(response.data?.qr_code || "QR Code Generated");
      Alert.alert("Success", "QR Code generated successfully!");
    } catch (error) {
      console.error("Generate QR error:", error);
      Alert.alert("Error", "Failed to generate QR code");
    } finally {
      setGenerating(false);
    }
  };

  const saveAndFinish = async () => {
    setSaving(true);
    try {
      Alert.alert(
        "🎉 Registration Complete!",
        "Household has been successfully registered and approved!",
        [
          {
            text: "OK",
            onPress: () => {
              onReset();
              navigation.navigate("BHWDashboard");
            },
          },
        ],
      );
    } catch (error) {
      console.error("Save error:", error);
      Alert.alert("Error", "Failed to save data");
    } finally {
      setSaving(false);
    }
  };

  return (
    <StepShell
      footer={
        <FooterButtons
          primaryLabel={qrCode ? "Print QR code & finish" : "Save & finish"}
          primaryIcon="checkmark"
          onPrimary={saveAndFinish}
          loading={saving}
        />
      }
    >
      <Card>
        <View style={styles.successContainer}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark" size={36} color={C.ink} />
          </View>
          <Text style={styles.successTitle}>Registration approved</Text>
          <Text style={styles.successText}>
            The Zone Leader has approved this household registration.
          </Text>
        </View>
      </Card>

      <Card icon="qr-code-outline" title="Household QR code">
        <Text style={styles.qrSubtitle}>
          Scan this QR code to view household information.
        </Text>

        <View style={styles.qrPlaceholder}>
          {qrCode ? (
            <View style={styles.qrCodeContainer}>
              <Ionicons name="qr-code" size={120} color={C.ink} />
              <Text style={styles.qrCodeText}>{qrCode}</Text>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.accentButton}
              onPress={generateQR}
              disabled={generating}
              activeOpacity={0.88}
            >
              {generating ? (
                <ActivityIndicator size="small" color={C.marigoldInk} />
              ) : (
                <>
                  <Ionicons
                    name="qr-code-outline"
                    size={20}
                    color={C.marigoldInk}
                  />
                  <Text style={styles.accentButtonText}>Generate QR code</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </Card>

      <Card icon="document-text-outline" title="Summary">
        <SummaryRow
          label="Household number"
          value={data.household_number || "N/A"}
        />
        <SummaryRow
          label="Family members"
          value={String(data.members?.length || 0)}
        />
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Status</Text>
          <Pill label="APPROVED" />
        </View>
      </Card>
    </StepShell>
  );
};

// ============================================
// MAIN REGISTER RESIDENT SCREEN
// ============================================

const STEPS = [
  {
    component: Step1HouseholdSurvey,
    title: "Household survey",
    short: "Household",
  },
  { component: Step2FamilyMembers, title: "Family members", short: "Family" },
  { component: Step3Location, title: "Household location", short: "Location" },
  {
    component: Step4SubmitApproval,
    title: "Submit for approval",
    short: "Approval",
  },
  { component: Step5QRCode, title: "Registration complete", short: "Done" },
];

const RegisterResident: React.FC<{ navigation: any }> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState<Record<string, any>>({
    household_id: null,
  });
  const [zones, setZones] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Cache-first load of zones
  useEffect(() => {
    (async () => {
      const cached = await DataCacheService.read<any[]>("zones");
      if (cached && Array.isArray(cached) && cached.length > 0) {
        setZones(cached);
        setLoading(false);
      }
      fetchZones();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchZones = async () => {
    setLoading(true);
    try {
      const response = await OfflineData.getZones();
      const list = response || [];
      setZones(list);
      DataCacheService.write("zones", list).catch(() => {});
    } catch (error) {
      console.error("Error fetching zones:", error);
    } finally {
      setLoading(false);
    }
  };

  const updateData = (data: any) => {
    setFormData((prev) => ({ ...prev, ...data }));
  };

  const resetForm = () => {
    console.log("🔄 Resetting form state");
    setCurrentStep(0);
    setFormData({
      household_id: null,
    });
  };

  const nextStep = () => {
    setCurrentStep((prev) => Math.min(prev + 1, STEPS.length - 1));
  };

  const prevStep = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 0));
  };

  const canExit = !!navigation?.canGoBack?.();
  const hasProgress = !!formData.household_id || currentStep > 0;

  const handleExit = () => {
    if (!hasProgress || currentStep === STEPS.length - 1) {
      navigation.goBack();
      return;
    }
    Alert.alert(
      "Leave registration?",
      "Anything you haven't saved yet on this screen will be lost.",
      [
        { text: "Stay", style: "cancel" },
        {
          text: "Leave",
          style: "destructive",
          onPress: () => navigation.goBack(),
        },
      ],
    );
  };

  if (loading && zones.length === 0) {
    return (
      <View style={[styles.loadingScreen, { paddingTop: insets.top }]}>
        <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
        <ActivityIndicator size="large" color={C.ink} />
        <Text style={styles.loadingText}>Loading registration</Text>
      </View>
    );
  }

  const StepComponent = STEPS[currentStep].component;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      {/* ---------- Header ---------- */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={styles.headerTop}>
          {canExit ? (
            <TouchableOpacity
              onPress={handleExit}
              style={styles.headerButton}
              activeOpacity={0.7}
              accessibilityLabel="Go back"
            >
              <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          ) : null}
          <View style={styles.headerText}>
            <Text style={styles.headerEyebrow}>
              Step {currentStep + 1} of {STEPS.length}
            </Text>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {STEPS[currentStep].title}
            </Text>
          </View>
        </View>

        {/* Progress tally */}
        <View
          style={styles.tally}
          accessible
          accessibilityLabel={`Step ${currentStep + 1} of ${STEPS.length}`}
        >
          {STEPS.map((step, i) => (
            <View key={step.short} style={styles.tallyItem}>
              <View
                style={[
                  styles.tallySegment,
                  i < currentStep && styles.tallySegmentDone,
                  i === currentStep && styles.tallySegmentCurrent,
                ]}
              />
              <Text
                style={[
                  styles.tallyLabel,
                  i === currentStep && styles.tallyLabelCurrent,
                ]}
                numberOfLines={1}
              >
                {step.short}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* ---------- Step ---------- */}
      <StepComponent
        key={currentStep}
        onNext={nextStep}
        onBack={prevStep}
        onReset={resetForm}
        updateData={updateData}
        data={formData}
        zones={zones}
        onRetryZones={fetchZones}
        navigation={navigation}
        isFirst={currentStep === 0}
        isLast={currentStep === STEPS.length - 1}
      />
    </View>
  );
};

// ============================================
// STYLES
// ============================================

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  shell: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 24 },
  fixedContent: { flex: 1, padding: 16 },

  loadingScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.paper,
  },
  loadingText: { marginTop: 12, fontSize: 15, color: C.muted },

  // Header
  header: {
    backgroundColor: C.ink,
    paddingHorizontal: 16,
    paddingBottom: 18,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerTop: { flexDirection: "row", alignItems: "center" },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    marginRight: 12,
  },
  headerText: { flex: 1 },
  headerEyebrow: { fontSize: 13, color: C.mint },
  headerTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: -0.3,
    marginTop: 1,
  },
  tally: { flexDirection: "row", gap: 6, marginTop: 16 },
  tallyItem: { flex: 1 },
  tallySegment: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  tallySegmentDone: { backgroundColor: C.mint },
  tallySegmentCurrent: { backgroundColor: C.marigold },
  tallyLabel: {
    fontSize: 11,
    color: "rgba(211,233,222,0.65)",
    marginTop: 6,
  },
  tallyLabelCurrent: { color: "#FFFFFF", fontWeight: "700" },

  // Footer action bar
  footer: {
    backgroundColor: C.surface,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: C.line,
  },
  footerRow: { flexDirection: "row", gap: 10 },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 54,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
  },
  backButtonText: { fontSize: 15, fontWeight: "700", color: C.ink },
  primaryButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 54,
    borderRadius: 16,
    backgroundColor: C.ink,
  },
  primaryButtonDisabled: { opacity: 0.55 },
  primaryButtonText: { fontSize: 16, fontWeight: "700", color: "#FFFFFF" },

  // Cards
  card: {
    backgroundColor: C.surface,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: C.line,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  cardIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  cardHeaderText: { flex: 1 },
  cardTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: C.text,
    letterSpacing: -0.3,
  },
  cardSubtitle: { fontSize: 13, color: C.muted, marginTop: 1 },
  stepIntro: {
    fontSize: 14,
    color: C.muted,
    lineHeight: 20,
    marginBottom: 14,
    paddingHorizontal: 2,
  },

  // Banners
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: C.mint,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    marginBottom: 14,
  },
  bannerText: { flex: 1, fontSize: 13, color: C.ink, fontWeight: "500" },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: C.marigold,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    marginBottom: 14,
  },
  toastText: { flex: 1, fontSize: 14, color: C.marigoldInk, fontWeight: "700" },

  // Fields
  fieldWrap: { marginBottom: 16 },
  group: { marginBottom: 18 },
  groupLast: { marginBottom: 2 },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: C.text,
    marginBottom: 8,
  },
  required: { color: C.danger },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 50,
    backgroundColor: C.paper,
    borderRadius: 14,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: C.line,
  },
  inputBoxFocused: { borderColor: C.ink, backgroundColor: C.surface },
  inputBoxError: { borderColor: C.danger, backgroundColor: C.dangerSoft },
  inputBoxDisabled: { opacity: 0.7 },
  inputPrefix: {
    fontSize: 16,
    fontWeight: "700",
    color: C.muted,
    marginRight: 8,
  },
  inputText: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: C.text,
  },
  helperText: { fontSize: 12, color: C.muted, marginTop: 6, marginLeft: 2 },
  errorText: { fontSize: 12, color: C.danger, marginTop: 6, marginLeft: 2 },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: C.muted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginTop: 4,
    marginBottom: 12,
  },
  nameRow: { flexDirection: "row", gap: 12 },
  nameCol: { flex: 1 },
  dateIcon: { marginRight: 10 },
  dateText: { flex: 1, fontSize: 16, color: C.text },
  dateDone: {
    alignSelf: "flex-end",
    marginTop: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: C.mint,
  },
  dateDoneText: { fontSize: 14, fontWeight: "700", color: C.ink },

  // Chips
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chipRowError: {
    padding: 6,
    borderRadius: 14,
    backgroundColor: C.dangerSoft,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: C.surface,
    borderWidth: 1.5,
    borderColor: C.line,
  },
  chipSelected: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontSize: 14, color: C.text, fontWeight: "500" },
  chipTextSelected: { color: "#FFFFFF", fontWeight: "700" },
  chipFieldGap: { height: 14 },

  // Segmented
  segmented: {
    flexDirection: "row",
    backgroundColor: C.paper,
    borderRadius: 14,
    padding: 4,
  },
  segment: {
    flex: 1,
    height: 42,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentSelected: { backgroundColor: C.ink },
  segmentText: { fontSize: 15, fontWeight: "600", color: C.muted },
  segmentTextSelected: { color: "#FFFFFF" },

  // Counter
  counterRow: { flexDirection: "row", marginBottom: 16 },
  counterGap: { width: 12 },
  counter: { flex: 1 },
  counterBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.paper,
    borderRadius: 14,
    padding: 4,
  },
  counterButton: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  counterButtonOff: { opacity: 0.4 },
  counterValue: { fontSize: 18, fontWeight: "800", color: C.ink },

  // Zones empty
  emptyZones: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: 14,
    backgroundColor: C.paper,
  },
  emptyZonesText: { fontSize: 14, color: C.muted },
  linkText: { fontSize: 14, fontWeight: "700", color: C.inkSoft },

  // Buttons
  accentButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 50,
    borderRadius: 16,
    backgroundColor: C.marigold,
    marginTop: 4,
  },
  accentButtonText: { fontSize: 15, fontWeight: "700", color: C.marigoldInk },
  textButton: { alignItems: "center", paddingVertical: 14 },
  textButtonLabel: { fontSize: 14, fontWeight: "600", color: C.muted },

  // Switch row
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.paper,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 18,
  },
  switchText: { flex: 1, paddingRight: 12 },
  switchTitle: { fontSize: 15, fontWeight: "600", color: C.text },
  switchSub: { fontSize: 12, color: C.muted, marginTop: 1 },

  // Pills
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pillMarigold: { backgroundColor: C.marigold },
  pillMint: { backgroundColor: C.mint },
  pillText: { fontSize: 11, fontWeight: "700" },
  pillTextMarigold: { color: C.marigoldInk },
  pillTextMint: { color: C.ink },

  // Members
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
  },
  memberRowLast: { borderBottomWidth: 0, paddingBottom: 0 },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  memberAvatarText: { fontSize: 16, fontWeight: "800", color: C.ink },
  memberInfo: { flex: 1 },
  memberNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  memberName: {
    fontSize: 15,
    fontWeight: "700",
    color: C.text,
    flexShrink: 1,
  },
  memberDetails: { fontSize: 13, color: C.muted, marginTop: 2 },
  memberActions: { flexDirection: "row", alignItems: "center" },
  memberAction: { padding: 8 },

  // Map
  mapPanel: {
    flex: 1,
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    marginBottom: 12,
  },
  map: { flex: 1 },
  mapCenterButton: {
    position: "absolute",
    right: 12,
    top: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
    shadowColor: C.ink,
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  coordBadge: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(14,59,51,0.88)",
  },
  coordBadgeText: {
    fontSize: 12,
    color: C.mint,
    fontWeight: "500",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  attribution: {
    position: "absolute",
    left: 8,
    bottom: 8,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: "rgba(255,255,255,0.85)",
  },
  attributionText: { fontSize: 10, color: C.muted },
  mapHint: {
    textAlign: "center",
    color: C.muted,
    fontSize: 13,
    marginTop: 10,
  },

  // Pin
  pinWrapper: { alignItems: "center" },
  pinBubble: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.marigold,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: C.ink,
    elevation: 4,
    shadowColor: C.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  pinTail: {
    width: 0,
    height: 0,
    marginTop: -2,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: C.ink,
  },
  pinShadow: {
    width: 14,
    height: 4,
    borderRadius: 7,
    backgroundColor: "rgba(14,59,51,0.25)",
    marginTop: 2,
  },

  // Step 4
  approvalInfo: { alignItems: "center", paddingVertical: 4 },
  approvalIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  approvalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: C.text,
    marginTop: 12,
    letterSpacing: -0.3,
  },
  approvalText: {
    fontSize: 14,
    color: C.muted,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.line,
    gap: 12,
  },
  summaryLabel: { fontSize: 14, color: C.muted },
  summaryValue: {
    fontSize: 14,
    color: C.text,
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "right",
  },
  warnBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: C.marigoldSoft,
    padding: 14,
    borderRadius: 16,
    marginBottom: 14,
  },
  warnText: { flex: 1, fontSize: 13, color: C.marigoldInk, lineHeight: 18 },
  statusBox: {
    alignItems: "center",
    backgroundColor: C.marigoldSoft,
    padding: 20,
    borderRadius: 18,
    marginBottom: 14,
  },
  statusBoxDanger: { backgroundColor: C.dangerSoft },
  statusTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: C.marigoldInk,
    marginTop: 8,
  },
  statusText: {
    fontSize: 14,
    color: C.muted,
    textAlign: "center",
    marginTop: 4,
    lineHeight: 20,
  },

  // Step 5
  successContainer: { alignItems: "center", paddingVertical: 8 },
  successIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.marigold,
    alignItems: "center",
    justifyContent: "center",
  },
  successTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: C.ink,
    marginTop: 14,
    letterSpacing: -0.5,
  },
  successText: {
    fontSize: 14,
    color: C.muted,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
  },
  qrSubtitle: { fontSize: 13, color: C.muted },
  qrPlaceholder: { marginTop: 14, width: "100%" },
  qrCodeContainer: {
    alignItems: "center",
    backgroundColor: C.paper,
    padding: 20,
    borderRadius: 16,
  },
  qrCodeText: {
    fontSize: 12,
    color: C.muted,
    marginTop: 8,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
});

export default RegisterResident;
