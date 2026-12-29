// screens/auth/ResetPasswordScreen.tsx

import React, { useState } from "react";
import { friendlyAuthError } from "../../utils/authErrors";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../context/AuthContext";
import OTPInput from "../../components/common/OTPInput";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import {
  C,
  AuthHeader,
  Panel,
  Field,
  PrimaryButton,
  TextLink,
  ErrorBanner,
  Notice,
  TallyBar,
  DevOtpChip,
} from "../../components/auth/AuthKit";

type Step = "email" | "otp" | "reset";

const STEPS: {
  id: Step;
  label: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
    {
      id: "email",
      label: "Email",
      title: "Reset password",
      subtitle: "Enter your email and we'll send you a code.",
      icon: "mail-outline",
    },
    {
      id: "otp",
      label: "Code",
      title: "Enter your code",
      subtitle: "Type the 6-digit code from your email.",
      icon: "keypad-outline",
    },
    {
      id: "reset",
      label: "New password",
      title: "Choose a new password",
      subtitle: "Pick something you haven't used here before.",
      icon: "key-outline",
    },
  ];

const TALLY_TOTAL = 12;

const ResetPasswordScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { sendOTP, verifyOTP, resetPassword } = useAuth();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [userId, setUserId] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [devOtp, setDevOtp] = useState("");

  const stepIndex = STEPS.findIndex((s) => s.id === step);
  const current = STEPS[stepIndex];

  const passwordLongEnough = password.length >= 8;
  const passwordsMatch =
    password.length > 0 && password === passwordConfirmation;

  const handleSendOTP = async () => {
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await sendOTP(email.trim(), "password_reset");
      setUserId(response.user_id);
      if (response.dev_otp) {
        setDevOtp(response.dev_otp);
        setOtp(response.dev_otp);
      }
      setStep("otp");
    } catch (err: any) {
      setError(friendlyAuthError(err, "otp_request"));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async () => {
    if (!otp || otp.length !== 6) {
      setError("Enter all 6 digits of your code.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await verifyOTP(userId!, otp, "password_reset");
      setStep("reset");
    } catch (err: any) {
      setError(friendlyAuthError(err, "otp_verify"));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!passwordLongEnough) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (!passwordsMatch) {
      setError("Passwords don't match.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await resetPassword(userId!, password);
      Alert.alert(
        "Password updated",
        "Sign in with your new password.",
        [{ text: "Sign in", onPress: () => navigation.navigate("Login") }],
      );
    } catch (err: any) {
      setError(friendlyAuthError(err, "password_reset"));
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    setError("");
    if (step === "email") return navigation.goBack();
    if (step === "otp") {
      setOtp("");
      return setStep("email");
    }
    // Code was already accepted, so go back to the start rather than re-verify
    setPassword("");
    setPasswordConfirmation("");
    setOtp("");
    setStep("email");
  };

  const renderEmailStep = () => (
    <>
      <Field
        label="Email"
        icon="mail-outline"
        placeholder="you@example.com"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
      />

      <PrimaryButton
        label="Send code"
        icon="paper-plane-outline"
        loading={loading}
        onPress={handleSendOTP}
      />
    </>
  );

  const renderOTPStep = () => (
    <>
      <View style={styles.sentTo}>
        <Ionicons name="mail-open-outline" size={22} color={C.ink} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.sentToLabel}>Code sent to</Text>
          <Text style={styles.sentToEmail} numberOfLines={1}>
            {email}
          </Text>
        </View>
      </View>

      {devOtp ? <DevOtpChip value={devOtp} /> : null}

      <View style={styles.otpWrap}>
        <OTPInput
          value={otp}
          onChange={(v: string) => {
            setOtp(v.replace(/\D/g, "").slice(0, 6));
            if (error) setError("");
          }}
          length={6}
          autoFocus
          disabled={loading}
        />
      </View>

      <PrimaryButton
        label="Verify code"
        icon="checkmark-circle-outline"
        loading={loading}
        disabled={otp.length !== 6}
        onPress={handleVerifyOTP}
      />
    </>
  );

  const renderResetStep = () => (
    <>
      <Notice
        tone="success"
        message="Code accepted. Set your new password below."
      />

      <Field
        label="New password"
        icon="lock-closed-outline"
        value={password}
        onChangeText={setPassword}
        secure
        autoCapitalize="none"
      />

      {password.length > 0 && (
        <View style={styles.rule}>
          <Ionicons
            name={passwordLongEnough ? "checkmark-circle" : "ellipse-outline"}
            size={16}
            color={passwordLongEnough ? C.inkSoft : C.muted}
          />
          <Text
            style={[styles.ruleText, passwordLongEnough && { color: C.inkSoft }]}
          >
            At least 8 characters
          </Text>
        </View>
      )}

      <Field
        label="Confirm password"
        icon="lock-closed-outline"
        value={passwordConfirmation}
        onChangeText={setPasswordConfirmation}
        secure
        autoCapitalize="none"
        invalid={passwordConfirmation.length > 0 && !passwordsMatch}
        hint={
          passwordConfirmation.length > 0 && !passwordsMatch
            ? "Passwords don't match."
            : undefined
        }
      />

      <PrimaryButton
        label="Save new password"
        icon="checkmark"
        tone="marigold"
        loading={loading}
        disabled={!passwordLongEnough || !passwordsMatch}
        onPress={handleResetPassword}
      />
    </>
  );

  return (
    <View style={styles.container}>
      <LoadingSpinner visible={loading} message="Working on it..." />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          <AuthHeader
            title={current.title}
            subtitle={current.subtitle}
            icon={current.icon}
            onBack={handleBack}
            overlap={60}
          >
            <View style={styles.progress}>
              <TallyBar
                total={TALLY_TOTAL}
                filled={((stepIndex + 1) / STEPS.length) * TALLY_TOTAL}
                label={`Step ${stepIndex + 1} of ${STEPS.length}`}
              />
              <View style={styles.progressLabels}>
                {STEPS.map((s, i) => (
                  <Text
                    key={s.id}
                    style={[
                      styles.progressLabel,
                      i === stepIndex && styles.progressLabelActive,
                    ]}
                  >
                    {s.label}
                  </Text>
                ))}
              </View>
            </View>
          </AuthHeader>

          <Panel overlap={44}>
            <ErrorBanner message={error} />
            {step === "email" && renderEmailStep()}
            {step === "otp" && renderOTPStep()}
            {step === "reset" && renderResetStep()}
          </Panel>

          <View style={styles.footer}>
            <TextLink
              label="Back to sign in"
              onPress={() => navigation.navigate("Login")}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  scrollContent: { flexGrow: 1, paddingBottom: 48 },

  progress: { marginTop: 22 },
  progressLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  progressLabel: {
    fontSize: 12,
    color: "rgba(211,233,222,0.6)",
    fontWeight: "500",
  },
  progressLabelActive: { color: C.marigold, fontWeight: "700" },

  sentTo: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.mint,
    borderRadius: 14,
    padding: 14,
  },
  sentToLabel: { fontSize: 12, color: C.inkSoft },
  sentToEmail: { fontSize: 15, fontWeight: "700", color: C.ink, marginTop: 1 },
  otpWrap: { alignItems: "center", marginVertical: 22 },

  rule: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: -6,
    marginBottom: 14,
  },
  ruleText: { fontSize: 12, color: C.muted },

  footer: { alignItems: "center", marginTop: 22 },
});

export default ResetPasswordScreen;