// screens/auth/LoginScreen.tsx

import React, { useState, useEffect } from "react";
import { friendlyAuthError } from "../../utils/authErrors";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  StatusBar,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "../../context/AuthContext";
import { useOffline } from "../../context/OfflineContext";
import {
  C,
  Panel,
  Field,
  PrimaryButton,
  GhostButton,
  ErrorBanner,
  Notice,
  TextLink,
} from "../../components/auth/AuthKit";
import OTPInput from "../../components/common/OTPInput";

type Mode = "password" | "otp";
type OtpStep = "email" | "code";

export default function LoginScreen({ navigation }: any) {
  const {
    login,
    requestLoginOtp,
    verifyLoginOtp,
    isLoading: authLoading,
  } = useAuth();
  const { isConnected } = useOffline();
  const insets = useSafeAreaInsets();

  const [mode, setMode] = useState<Mode>("password");

  // Password mode state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");

  // OTP mode state
  const [otpStep, setOtpStep] = useState<OtpStep>("email");
  const [otpEmail, setOtpEmail] = useState("");
  const [otpUserId, setOtpUserId] = useState<number | null>(null);
  const [otp, setOtp] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState("");

  // Load remembered email
  useEffect(() => {
    const loadSavedEmail = async () => {
      try {
        const savedEmail = await AsyncStorage.getItem("remembered_email");
        if (savedEmail) {
          setEmail(savedEmail);
          setOtpEmail(savedEmail);
          setRememberMe(true);
        }
      } catch (e) {
        console.error("Error loading saved email:", e);
      }
    };
    loadSavedEmail();
  }, []);

  // --------------------------------------------
  // Password login — may hand off to VerifyOTP
  // --------------------------------------------
  const handlePasswordLogin = async () => {
    if (!email || !password) {
      setError("Enter your email and password.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await login(email, password);

      // Remember the email either way
      if (rememberMe) {
        await AsyncStorage.setItem("remembered_email", email);
      } else {
        await AsyncStorage.removeItem("remembered_email");
      }

      if (result.kind === "otp_required") {
        // ✅ Backend said "we need an OTP" — go to the OTP screen.
        navigation.navigate("VerifyOTP", {
          userId: result.userId,
          email: result.email,
          purpose: result.purpose as "is_first_login" | "password_reset",
        });
        return;
      }

      // Full login — AppNavigator will swap to the main tree on its own.
    } catch (err: any) {
      console.error("Login error:", err);
      setError(friendlyAuthError(err, "login"));
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------
  // Passwordless login — step 1
  // --------------------------------------------
  const handleRequestOtp = async () => {
    const e = otpEmail.trim().toLowerCase();
    if (!e) {
      setOtpError("Enter your email address.");
      return;
    }

    setOtpLoading(true);
    setOtpError("");

    try {
      const response = await requestLoginOtp(e);
      setOtpUserId(response.user_id);
      setOtpStep("code");

      if (rememberMe) {
        await AsyncStorage.setItem("remembered_email", e);
      }
    } catch (err: any) {
      console.error("Request OTP error:", err);
      setOtpError(friendlyAuthError(err, "otp_request"));
    } finally {
      setOtpLoading(false);
    }
  };

  // --------------------------------------------
  // Passwordless login — step 2
  // --------------------------------------------
  const handleVerifyOtp = async () => {
    if (!otpUserId) {
      setOtpError("Please start over — no active login session.");
      return;
    }
    const clean = otp.replace(/\D/g, "").slice(0, 6);
    if (clean.length !== 6) {
      setOtpError("Enter the complete 6-digit code.");
      return;
    }

    setOtpLoading(true);
    setOtpError("");

    try {
      await verifyLoginOtp(otpUserId, clean);
      // On success, AuthContext updates user + roles and AppNavigator
      // swaps to the Main navigator. Nothing more to do here.
    } catch (err: any) {
      console.error("Verify OTP error:", err);
      setOtpError(friendlyAuthError(err, "otp_verify"));
    } finally {
      setOtpLoading(false);
    }
  };

  const handleOtpBack = () => {
    setOtp("");
    setOtpError("");
    setOtpStep("email");
  };

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    setError("");
    setOtpError("");
    setOtp("");
    setOtpUserId(null);
    setOtpStep("email");
    setMode(next);
  };

  if (authLoading) {
    return (
      <View style={[styles.loadingScreen, { paddingTop: insets.top }]}>
        <StatusBar barStyle="dark-content" backgroundColor={C.paper} />
        <ActivityIndicator size="large" color={C.ink} />
        <Text style={styles.loadingText}>Getting things ready</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          {/* ---------- Header ---------- */}
          <View style={[styles.header, { paddingTop: insets.top + 24 }]}>
            <View style={styles.brandRow}>
              <View style={styles.logoWrap}>
                <Image
                  source={require("../../assets/barangay-logo.png")}
                  style={styles.logo}
                  resizeMode="contain"
                />
              </View>
              <View
                style={[
                  styles.statusPill,
                  !isConnected && styles.statusPillOffline,
                ]}
              >
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: isConnected ? C.marigold : C.danger },
                  ]}
                />
                <Text style={styles.statusText}>
                  {isConnected ? "Online" : "Offline"}
                </Text>
              </View>
            </View>

            <Text style={styles.welcome}>Barangay{"\n"}Bagocboc</Text>
            <Text style={styles.tagline}>
              Sign in to continue your household work.
            </Text>
          </View>

          {/* ---------- Mode switcher ---------- */}
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[
                styles.modeTab,
                mode === "password" && styles.modeTabActive,
              ]}
              onPress={() => switchMode("password")}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === "password" }}
            >
              <Ionicons
                name="lock-closed-outline"
                size={15}
                color={mode === "password" ? C.ink : C.muted}
              />
              <Text
                style={[
                  styles.modeTabText,
                  mode === "password" && styles.modeTabTextActive,
                ]}
              >
                Password
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeTab, mode === "otp" && styles.modeTabActive]}
              onPress={() => switchMode("otp")}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === "otp" }}
            >
              <Ionicons
                name="mail-outline"
                size={15}
                color={mode === "otp" ? C.ink : C.muted}
              />
              <Text
                style={[
                  styles.modeTabText,
                  mode === "otp" && styles.modeTabTextActive,
                ]}
              >
                Sign-in code
              </Text>
            </TouchableOpacity>
          </View>

          {/* ---------- Password form ---------- */}
          {mode === "password" && (
            <Panel overlap={0}>
              <ErrorBanner message={error} />

              <Field
                label="Email"
                icon="mail-outline"
                placeholder="you@example.com"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
              />

              <Field
                label="Password"
                icon="lock-closed-outline"
                placeholder="Your password"
                value={password}
                onChangeText={setPassword}
                autoCapitalize="none"
                autoCorrect={false}
                secure
              />

              <View style={styles.optionsRow}>
                <TouchableOpacity
                  style={styles.rememberRow}
                  onPress={() => setRememberMe(!rememberMe)}
                  activeOpacity={0.8}
                >
                  <View
                    style={[styles.checkbox, rememberMe && styles.checkboxOn]}
                  >
                    {rememberMe && (
                      <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                    )}
                  </View>
                  <Text style={styles.rememberText}>Remember me</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => navigation.navigate("ResetPassword")}
                >
                  <Text style={styles.forgotText}>Forgot password?</Text>
                </TouchableOpacity>
              </View>

              <PrimaryButton
                label="Sign in"
                icon="arrow-forward"
                loading={loading}
                onPress={handlePasswordLogin}
              />
            </Panel>
          )}

          {/* ---------- OTP form ---------- */}
          {mode === "otp" && (
            <Panel overlap={0}>
              <ErrorBanner message={otpError} />

              {otpStep === "email" && (
                <>
                  <Notice message="We'll email you a 6-digit code. No password needed." />

                  <Field
                    label="Email"
                    icon="mail-outline"
                    placeholder="you@example.com"
                    value={otpEmail}
                    onChangeText={setOtpEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                  />

                  <View style={styles.optionsRow}>
                    <TouchableOpacity
                      style={styles.rememberRow}
                      onPress={() => setRememberMe(!rememberMe)}
                      activeOpacity={0.8}
                    >
                      <View
                        style={[
                          styles.checkbox,
                          rememberMe && styles.checkboxOn,
                        ]}
                      >
                        {rememberMe && (
                          <Ionicons
                            name="checkmark"
                            size={13}
                            color="#FFFFFF"
                          />
                        )}
                      </View>
                      <Text style={styles.rememberText}>Remember me</Text>
                    </TouchableOpacity>
                  </View>

                  <PrimaryButton
                    label="Send me a code"
                    icon="paper-plane-outline"
                    loading={otpLoading}
                    onPress={handleRequestOtp}
                  />
                </>
              )}

              {otpStep === "code" && (
                <>
                  <View style={styles.sentTo}>
                    <Ionicons
                      name="mail-open-outline"
                      size={22}
                      color={C.ink}
                    />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.sentToLabel}>Code sent to</Text>
                      <Text style={styles.sentToEmail} numberOfLines={1}>
                        {otpEmail}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.otpWrap}>
                    <OTPInput
                      value={otp}
                      onChange={(value: string) => {
                        setOtp(value.replace(/\D/g, "").slice(0, 6));
                        if (otpError) setOtpError("");
                      }}
                      length={6}
                      autoFocus
                      disabled={otpLoading}
                    />
                  </View>

                  <PrimaryButton
                    label="Verify and sign in"
                    icon="checkmark-circle-outline"
                    tone="marigold"
                    loading={otpLoading}
                    disabled={otp.replace(/\D/g, "").length !== 6}
                    onPress={handleVerifyOtp}
                  />

                  <View style={styles.centerLink}>
                    <TextLink
                      label="Use a different email"
                      onPress={handleOtpBack}
                      disabled={otpLoading}
                    />
                  </View>
                </>
              )}
            </Panel>
          )}

          {/* ---------- Register ---------- */}
          <View style={styles.section}>
            <GhostButton
              label="Create a resident account"
              icon="person-add-outline"
              onPress={() => navigation.navigate("Register")}
            />
          </View>

          {/* ---------- Footer ---------- */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Mobile access for BHWs, zone leaders and residents
            </Text>
            <Text style={styles.footerSub}>
              © 2026 Barangay Bagocboc · Version 2.0.0
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  scrollContent: { flexGrow: 1, paddingBottom: 40 },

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
    paddingHorizontal: 20,
    paddingBottom: 72,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 28,
  },
  logoWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: { width: 40, height: 40 },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  statusPillOffline: { backgroundColor: "rgba(255,138,128,0.2)" },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 12, color: C.mint, fontWeight: "500" },
  welcome: {
    fontSize: 38,
    lineHeight: 40,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -1.5,
  },
  tagline: { fontSize: 14, color: C.mint, marginTop: 10 },

  // Mode switcher
  modeRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    // Pull the tabs up so they float over the header's bottom edge.
    // They sit ABOVE the form panel in the layout and stacking order,
    // so nothing can cover them and block touches.
    marginTop: -30,
    marginBottom: 14,
    zIndex: 2,
    elevation: 2,
  },
  modeTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: C.surface,
    borderWidth: 1.5,
    borderColor: C.line,
  },
  modeTabActive: {
    backgroundColor: C.mint,
    borderColor: C.ink,
  },
  modeTabText: {
    fontSize: 14,
    fontWeight: "600",
    color: C.muted,
  },
  modeTabTextActive: { color: C.ink },

  // Form extras
  optionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 2,
    marginBottom: 14,
  },
  rememberRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#B7C4BE",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: C.ink, borderColor: C.ink },
  rememberText: { fontSize: 14, color: C.muted },
  forgotText: { fontSize: 14, color: C.inkSoft, fontWeight: "600" },

  // OTP step
  sentTo: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.mint,
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
  },
  sentToLabel: { fontSize: 12, color: C.inkSoft },
  sentToEmail: { fontSize: 15, fontWeight: "700", color: C.ink, marginTop: 1 },
  otpWrap: { alignItems: "center", marginBottom: 18 },

  centerLink: { alignItems: "center", marginTop: 16 },

  section: { paddingHorizontal: 16, marginTop: 14 },

  footer: { alignItems: "center", marginTop: 28, paddingHorizontal: 24 },
  footerText: { fontSize: 12, color: C.muted, textAlign: "center" },
  footerSub: { fontSize: 11, color: "#9AA8A2", marginTop: 4 },
});
