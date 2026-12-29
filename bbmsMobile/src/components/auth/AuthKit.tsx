// src/components/auth/AuthKit.tsx
//
// Shared building blocks for the auth screens (Login, Register, Verify OTP,
// Reset Password). Same tokens as BHWDashboard so the app feels like one thing.
// The signature element is the tally bar: it shows progress on Register and
// Reset Password, and counts down the resend timer on the OTP screens.

import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  KeyboardTypeOptions,
  TextInputProps,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// ============================================
// TOKENS (identical to BHWDashboard)
// ============================================

export const C = {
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
  danger: "#FF8A80",
  dangerInk: "#B3261E",
  dangerBg: "#FDECEA",
};

// ============================================
// TALLY BAR
// ============================================

interface TallyProps {
  total: number;
  filled: number;
  height?: number;
  label?: string;
  /** use on white/paper surfaces (default is for the ink header) */
  onLight?: boolean;
}

/** Segmented bar. The last filled segment is marigold, like on the dashboard. */
export const TallyBar: React.FC<TallyProps> = ({
  total,
  filled,
  height = 10,
  label,
  onLight = false,
}) => (
  <View
    style={[kit.tally, { height }]}
    accessible
    accessibilityLabel={label}
  >
    {Array.from({ length: total }).map((_, i) => {
      const on = i < filled;
      const edge = on && i === filled - 1;
      return (
        <View
          key={i}
          style={[
            kit.tallySegment,
            onLight && kit.tallySegmentLight,
            on && (onLight ? kit.tallySegmentOnLight : kit.tallySegmentOn),
            edge && kit.tallySegmentEdge,
          ]}
        />
      );
    })}
  </View>
);

// ============================================
// SCREEN HEADER (curved ink block)
// ============================================

interface HeaderProps {
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onBack?: () => void;
  /** extra content under the title (e.g. a tally bar) */
  children?: React.ReactNode;
  /** bottom padding, so the panel below can overlap */
  overlap?: number;
}

export const AuthHeader: React.FC<HeaderProps> = ({
  title,
  subtitle,
  icon,
  onBack,
  children,
  overlap = 56,
}) => {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        kit.header,
        { paddingTop: insets.top + 10, paddingBottom: overlap },
      ]}
    >
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />
      <View style={kit.headerRow}>
        {onBack ? (
          <TouchableOpacity
            onPress={onBack}
            style={kit.backButton}
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        ) : (
          <View style={kit.backButton} />
        )}
        {icon ? (
          <View style={kit.headerBadge}>
            <Ionicons name={icon} size={20} color={C.ink} />
          </View>
        ) : null}
      </View>

      <Text style={kit.headerTitle}>{title}</Text>
      {subtitle ? <Text style={kit.headerSubtitle}>{subtitle}</Text> : null}
      {children}
    </View>
  );
};

// ============================================
// PANEL (white card that overlaps the header)
// ============================================

export const Panel: React.FC<{
  children: React.ReactNode;
  style?: any;
  overlap?: number;
}> = ({ children, style, overlap = 44 }) => (
  <View style={[kit.panel, { marginTop: -overlap }, style]}>{children}</View>
);

// ============================================
// FIELD
// ============================================

interface FieldProps extends Omit<TextInputProps, "style"> {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  secure?: boolean; // adds the show/hide toggle
  keyboardType?: KeyboardTypeOptions;
  hint?: string;
  invalid?: boolean;
}

export const Field: React.FC<FieldProps> = ({
  label,
  icon,
  secure,
  hint,
  invalid,
  ...inputProps
}) => {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  return (
    <View style={kit.fieldWrap}>
      <Text style={kit.fieldLabel}>{label}</Text>
      <View
        style={[
          kit.field,
          focused && kit.fieldFocused,
          invalid && kit.fieldInvalid,
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={19}
            color={focused ? C.ink : C.muted}
            style={{ marginRight: 10 }}
          />
        ) : null}
        <TextInput
          {...inputProps}
          style={kit.fieldInput}
          placeholderTextColor="#9AA8A2"
          secureTextEntry={secure ? hidden : false}
          onFocus={(e) => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
        />
        {secure ? (
          <TouchableOpacity
            onPress={() => setHidden((h) => !h)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel={hidden ? "Show password" : "Hide password"}
          >
            <Ionicons
              name={hidden ? "eye-off-outline" : "eye-outline"}
              size={20}
              color={C.muted}
            />
          </TouchableOpacity>
        ) : null}
      </View>
      {hint ? (
        <Text style={[kit.fieldHint, invalid && { color: C.dangerInk }]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
};

// ============================================
// BUTTONS
// ============================================

interface ButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  /** marigold is reserved for the single most important action on a screen */
  tone?: "ink" | "marigold";
}

export const PrimaryButton: React.FC<ButtonProps> = ({
  label,
  onPress,
  loading,
  disabled,
  icon,
  tone = "ink",
}) => {
  const isGold = tone === "marigold";
  const fg = isGold ? C.marigoldInk : "#FFFFFF";
  const off = disabled || loading;
  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={onPress}
      disabled={off}
      style={[
        kit.button,
        { backgroundColor: isGold ? C.marigold : C.ink },
        off && !loading && kit.buttonDisabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          <Text style={[kit.buttonText, { color: fg }]}>{label}</Text>
          {icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
        </>
      )}
    </TouchableOpacity>
  );
};

export const GhostButton: React.FC<{
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
}> = ({ label, onPress, icon, disabled }) => (
  <TouchableOpacity
    activeOpacity={0.85}
    onPress={onPress}
    disabled={disabled}
    style={[kit.ghost, disabled && { opacity: 0.5 }]}
  >
    {icon ? <Ionicons name={icon} size={18} color={C.ink} /> : null}
    <Text style={kit.ghostText}>{label}</Text>
  </TouchableOpacity>
);

export const TextLink: React.FC<{
  label: string;
  onPress: () => void;
  disabled?: boolean;
}> = ({ label, onPress, disabled }) => (
  <TouchableOpacity onPress={onPress} disabled={disabled}>
    <Text style={kit.link}>{label}</Text>
  </TouchableOpacity>
);

// ============================================
// BANNERS
// ============================================

export const ErrorBanner: React.FC<{ message: string }> = ({ message }) =>
  message ? (
    <View style={kit.errorBanner} accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle" size={18} color={C.dangerInk} />
      <Text style={kit.errorText}>{message}</Text>
    </View>
  ) : null;

export const Notice: React.FC<{
  message: string;
  tone?: "info" | "success";
  icon?: keyof typeof Ionicons.glyphMap;
}> = ({ message, tone = "info", icon }) => {
  const success = tone === "success";
  return (
    <View style={[kit.notice, success && kit.noticeSuccess]}>
      <Ionicons
        name={icon || (success ? "checkmark-circle" : "information-circle")}
        size={18}
        color={C.inkSoft}
      />
      <Text style={kit.noticeText}>{message}</Text>
    </View>
  );
};

/** Dev-only OTP chip, in marigold so it can't be mistaken for real UI. */
export const DevOtpChip: React.FC<{ value: string }> = ({ value }) => (
  <View style={kit.devChip}>
    <Text style={kit.devChipLabel}>Dev code</Text>
    <Text style={kit.devChipValue}>{value}</Text>
  </View>
);

// ============================================
// STYLES
// ============================================

const kit = StyleSheet.create({
  // Tally
  tally: { flexDirection: "row", gap: 3 },
  tallySegment: { flex: 1, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.16)" },
  tallySegmentLight: { backgroundColor: C.mint },
  tallySegmentOnLight: { backgroundColor: C.ink },
  tallySegmentOn: { backgroundColor: C.mint },
  tallySegmentEdge: { backgroundColor: C.marigold },

  // Header
  header: {
    backgroundColor: C.ink,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  headerBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.mint,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.8,
  },
  headerSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: C.mint,
    marginTop: 6,
  },

  // Panel
  panel: {
    marginHorizontal: 16,
    backgroundColor: C.surface,
    borderRadius: 22,
    padding: 20,
    elevation: 4,
    shadowColor: C.ink,
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },

  // Field
  fieldWrap: { marginBottom: 14 },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: C.text,
    marginBottom: 6,
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.paper,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "transparent",
    paddingHorizontal: 14,
    minHeight: 52,
  },
  fieldFocused: { borderColor: C.ink, backgroundColor: C.surface },
  fieldInvalid: { borderColor: C.dangerInk },
  fieldInput: {
    flex: 1,
    fontSize: 15,
    color: C.text,
    paddingVertical: 12,
  },
  fieldHint: { fontSize: 12, color: C.muted, marginTop: 5 },

  // Buttons
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 54,
    borderRadius: 16,
    marginTop: 6,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { fontSize: 16, fontWeight: "700" },
  ghost: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.surface,
  },
  ghostText: { fontSize: 15, fontWeight: "700", color: C.ink },
  link: { fontSize: 14, fontWeight: "700", color: C.inkSoft },

  // Banners
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: C.dangerBg,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  errorText: { flex: 1, fontSize: 13, lineHeight: 19, color: C.dangerInk },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: C.paper,
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
  },
  noticeSuccess: { backgroundColor: C.mint },
  noticeText: { flex: 1, fontSize: 13, lineHeight: 19, color: C.inkSoft },

  devChip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
    marginTop: 14,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: C.marigold,
  },
  devChipLabel: { fontSize: 12, fontWeight: "600", color: C.marigoldInk },
  devChipValue: {
    fontSize: 15,
    fontWeight: "800",
    color: C.marigoldInk,
    letterSpacing: 2,
  },
});