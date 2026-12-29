// screens/auth/RegisterScreen.tsx

import React, { useEffect, useMemo, useRef, useState } from "react";
import { friendlyAuthError } from "../../utils/authErrors";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useAuth } from "../../context/AuthContext";
import OTPInput from "../../components/common/OTPInput";
import api from "../../api/client";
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
} from "../../components/auth/AuthKit";

type Step = "identity" | "account" | "otp";

interface StepMeta {
  id: Step;
  label: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const STEPS: StepMeta[] = [
  {
    id: "identity",
    label: "Identity",
    title: "Find your record",
    subtitle: "Confirm you're registered with the barangay.",
    icon: "person-outline",
  },
  {
    id: "account",
    label: "Account",
    title: "Set up your login",
    subtitle: "Add a phone number and choose a password.",
    icon: "key-outline",
  },
  {
    id: "otp",
    label: "Verify",
    title: "Check your email",
    subtitle: "Enter the 6-digit code we sent you.",
    icon: "mail-outline",
  },
];

// Tally segments per step: 4 / 8 / 12 of 12
const TALLY_TOTAL = 12;
const RESEND_SECONDS = 60;
const RESEND_SEGMENTS = 20;

const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

const formatBirthDateInput = (raw: string) => {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};

const toApiDate = (display: string) => {
  const digits = display.replace(/\D/g, "");
  if (digits.length !== 8) return "";
  const mm = digits.slice(0, 2);
  const dd = digits.slice(2, 4);
  const yyyy = digits.slice(4);
  return `${yyyy}-${mm}-${dd}`;
};

const RegisterScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { register, verifyRegistrationOtp, sendOTP } = useAuth();

  const [step, setStep] = useState<Step>("identity");

  const [formData, setFormData] = useState({
    first_name: "",
    middle_name: "",
    last_name: "",
    suffix: "",
    birth_date: "",
    email: "",
    phone_number: "",
    password: "",
    password_confirmation: "",
  });

  const [verifiedResidentId, setVerifiedResidentId] = useState<number | null>(null);
  const [otp, setOtp] = useState("");

  const [verifying, setVerifying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);

  const [error, setError] = useState("");
  const [timer, setTimer] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const currentStepIndex = useMemo(
    () => STEPS.findIndex((item) => item.id === step),
    [step],
  );
  const current = STEPS[currentStepIndex];

  const emailValid = useMemo(() => isValidEmail(formData.email), [formData.email]);
  const passwordLongEnough = formData.password.length >= 8;
  const passwordsMatch = useMemo(
    () =>
      formData.password.length > 0 &&
      formData.password === formData.password_confirmation,
    [formData.password, formData.password_confirmation],
  );

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const update = (key: keyof typeof formData) => (value: string) =>
    setFormData((previous) => ({ ...previous, [key]: value }));

  const startTimer = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setTimer(RESEND_SECONDS);
    intervalRef.current = setInterval(() => {
      setTimer((previous) => {
        if (previous <= 1) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          return 0;
        }
        return previous - 1;
      });
    }, 1000);
  };

  const extractErrorMessage = (err: any, fallback: string) => {
    const responseData = err?.response?.data;
    if (responseData?.message) return responseData.message;
    if (responseData?.errors) {
      return Object.values(responseData.errors).flat().filter(Boolean).join("\n");
    }
    if (err?.message) return err.message;
    return fallback;
  };

  const pickDevOtp = (response: any) =>
    response?.dev_otp ??
    response?.data?.dev_otp ??
    response?.data?.data?.dev_otp ??
    "";

  // ---------- STEP 1: verify identity ----------
  const handleVerifyIdentity = async () => {
    setError("");

    if (!formData.first_name.trim()) return setError("Enter your first name.");
    if (!formData.last_name.trim()) return setError("Enter your last name.");
    if (!emailValid) return setError("Enter a valid email address.");

    const apiDate = toApiDate(formData.birth_date);
    if (!apiDate) return setError("Enter your birth date as MM/DD/YYYY.");

    setVerifying(true);
    try {
      const response = await api.post("/account-activation/verify", {
        firstName: formData.first_name.trim(),
        middleName: formData.middle_name.trim() || null,
        lastName: formData.last_name.trim(),
        suffix: formData.suffix.trim() || null,
        birthDate: apiDate,
        email: formData.email.trim().toLowerCase(),
      });

      const residentId =
        response?.data?.data?.resident_id ?? response?.data?.resident_id ?? null;

      if (!residentId) {
        throw new Error(
          "The server verified the information but did not return a resident ID.",
        );
      }

      setVerifiedResidentId(Number(residentId));
      setError("");
      setStep("account");
    } catch (err: any) {
      console.log("[REGISTER][STEP 1] Identity verification error:", err?.response?.data || err);
      friendlyAuthError(err, "register");
    } finally {
      setVerifying(false);
    }
  };

  // ---------- STEP 2: create account ----------
  const handleSubmitAccount = async () => {
    setError("");

    if (!verifiedResidentId) {
      setError("Verify your identity first.");
      setStep("identity");
      return;
    }
    if (!formData.phone_number.trim()) return setError("Enter your phone number.");
    if (!passwordLongEnough) return setError("Password must be at least 8 characters.");
    if (!passwordsMatch) return setError("Passwords don't match.");

    setSubmitting(true);
    try {
      const response = await register({
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone_number: formData.phone_number.trim(),
        password: formData.password,
        password_confirmation: formData.password_confirmation,
      });

      // Development only: backend may return dev_otp when APP_DEBUG=true
      const devOtp = pickDevOtp(response);
      setOtp(devOtp ? String(devOtp) : "");

      setError("");
      setStep("otp");
      startTimer();
    } catch (err: any) {
      console.log("[REGISTER][STEP 2] Registration error:", err?.response?.data || err);
      friendlyAuthError(err, "otp_verify");
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- STEP 3: verify OTP ----------
  const handleVerifyOtp = async () => {
    setError("");

    const cleanOtp = otp.replace(/\D/g, "").slice(0, 6);
    setOtp(cleanOtp);

    if (cleanOtp.length !== 6) {
      setError("Enter the complete 6-digit code.");
      return;
    }

    const email = formData.email.trim().toLowerCase();
    if (!isValidEmail(email)) {
      setError("Your email address is invalid. Go back and check it.");
      return;
    }

    setVerifyingOtp(true);
    try {
      await verifyRegistrationOtp(email, cleanOtp);
      setError("");

      // AuthContext / AppNavigator handle the redirect once the user is set.
      Alert.alert(
        "Account created",
        "You're all set. Welcome to Barangay Bagocboc.",
        [{ text: "Continue" }],
      );
    } catch (err: any) {
      console.log("[REGISTER][STEP 3] VERIFY ERROR:", err?.response?.data || err);

      const status = err?.response?.status;
      let message = extractErrorMessage(
        err,
        "Verification failed. Check your code and try again.",
      );

      if (status === 422) {
        message =
          err?.response?.data?.message ||
          "That code is invalid or has expired. Request a new one.";
      }
      if (status === 429) {
        message =
          err?.response?.data?.message ||
          "Too many attempts. Request a new code.";
      }

      setError(message);
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (timer > 0 || resendLoading) return;

    const email = formData.email.trim().toLowerCase();
    if (!isValidEmail(email)) {
      setError("Enter a valid email address.");
      return;
    }

    setError("");
    setResendLoading(true);
    try {
      const response = await sendOTP(email, "registration");
      const devOtp = pickDevOtp(response);
      setOtp(devOtp ? String(devOtp) : "");
      startTimer();
      Alert.alert("Code sent", "A new code is on its way to your email.");
    } catch (err: any) {
      console.log("[REGISTER][RESEND] ERROR:", err?.response?.data || err);
      setError(extractErrorMessage(err, "Couldn't resend the code. Try again."));
    } finally {
      setResendLoading(false);
    }
  };

  const handleBack = () => {
    setError("");
    if (step === "identity") return navigation.goBack();
    if (step === "account") return setStep("identity");
    // OTP -> account keeps the email and password
    setStep("account");
    setOtp("");
  };

  // ============================================
  // STEP RENDERERS
  // ============================================

  const renderIdentityStep = () => (
    <>
      <Notice message="Use the details on file with the barangay. Your name, birth date and email must match your record." />

      <View style={styles.row}>
        <View style={styles.half}>
          <Field
            label="First name"
            value={formData.first_name}
            onChangeText={update("first_name")}
            autoCapitalize="words"
          />
        </View>
        <View style={styles.half}>
          <Field
            label="Last name"
            value={formData.last_name}
            onChangeText={update("last_name")}
            autoCapitalize="words"
          />
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.half}>
          <Field
            label="Middle name"
            value={formData.middle_name}
            onChangeText={update("middle_name")}
            autoCapitalize="words"
            hint="Optional"
          />
        </View>
        <View style={styles.half}>
          <Field
            label="Suffix"
            value={formData.suffix}
            onChangeText={update("suffix")}
            placeholder="Jr., Sr., III"
            hint="Optional"
          />
        </View>
      </View>

      <Field
        label="Birth date"
        icon="calendar-outline"
        value={formData.birth_date}
        onChangeText={(v) =>
          setFormData((p) => ({ ...p, birth_date: formatBirthDateInput(v) }))
        }
        keyboardType="number-pad"
        placeholder="MM/DD/YYYY"
        maxLength={10}
      />

      <Field
        label="Email"
        icon="mail-outline"
        value={formData.email}
        onChangeText={update("email")}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="you@example.com"
        invalid={formData.email.length > 0 && !emailValid}
        hint={
          formData.email.length > 0 && !emailValid
            ? "Enter a valid email address."
            : undefined
        }
      />

      <PrimaryButton
        label="Verify my identity"
        icon="shield-checkmark-outline"
        loading={verifying}
        onPress={handleVerifyIdentity}
      />
    </>
  );

  const renderAccountStep = () => (
    <>
      <Notice
        tone="success"
        message={`Record found for ${formData.first_name.trim()} ${formData.last_name.trim()}. Finish setting up your account.`}
      />

      <Field
        label="Phone number"
        icon="call-outline"
        value={formData.phone_number}
        onChangeText={update("phone_number")}
        keyboardType="phone-pad"
        placeholder="09123456789"
      />

      <Field
        label="Password"
        icon="lock-closed-outline"
        value={formData.password}
        onChangeText={update("password")}
        secure
        autoCapitalize="none"
      />

      {formData.password.length > 0 && (
        <View style={styles.rule}>
          <Ionicons
            name={passwordLongEnough ? "checkmark-circle" : "ellipse-outline"}
            size={16}
            color={passwordLongEnough ? C.inkSoft : C.muted}
          />
          <Text style={[styles.ruleText, passwordLongEnough && { color: C.inkSoft }]}>
            At least 8 characters
          </Text>
        </View>
      )}

      <Field
        label="Confirm password"
        icon="lock-closed-outline"
        value={formData.password_confirmation}
        onChangeText={update("password_confirmation")}
        secure
        autoCapitalize="none"
        invalid={formData.password_confirmation.length > 0 && !passwordsMatch}
        hint={
          formData.password_confirmation.length > 0 && !passwordsMatch
            ? "Passwords don't match."
            : undefined
        }
      />

      <PrimaryButton
        label="Send verification code"
        icon="paper-plane-outline"
        loading={submitting}
        disabled={!passwordLongEnough || !passwordsMatch}
        onPress={handleSubmitAccount}
      />

      <View style={styles.centerLink}>
        <TextLink
          label="Back to identity"
          onPress={() => {
            setError("");
            setStep("identity");
          }}
        />
      </View>
    </>
  );

  const renderOtpStep = () => {
    const filled = Math.ceil((timer / RESEND_SECONDS) * RESEND_SEGMENTS);

    return (
      <>
        <View style={styles.sentTo}>
          <Ionicons name="mail-open-outline" size={22} color={C.ink} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.sentToLabel}>Code sent to</Text>
            <Text style={styles.sentToEmail} numberOfLines={1}>
              {formData.email}
            </Text>
          </View>
        </View>

        <View style={styles.otpWrap}>
          <OTPInput
            value={otp}
            onChange={(value: string) => {
              setOtp(value.replace(/\D/g, "").slice(0, 6));
              if (error) setError("");
            }}
            length={6}
            autoFocus
            disabled={verifyingOtp}
          />
        </View>

        <PrimaryButton
          label="Verify and create account"
          icon="checkmark-circle-outline"
          tone="marigold"
          loading={verifyingOtp}
          disabled={otp.replace(/\D/g, "").length !== 6}
          onPress={handleVerifyOtp}
        />

        {/* Resend: the tally bar drains as the timer runs down */}
        <View style={styles.resendBlock}>
          {timer > 0 ? (
            <>
              <TallyBar
                total={RESEND_SEGMENTS}
                filled={filled}
                height={6}
                onLight
                label={`New code available in ${timer} seconds`}
              />
              <Text style={styles.resendTimer}>
                Request a new code in {timer}s
              </Text>
            </>
          ) : (
            <View style={styles.resendRow}>
              <Text style={styles.resendLabel}>Didn't get it?</Text>
              <TextLink
                label={resendLoading ? "Sending…" : "Resend code"}
                onPress={handleResendOtp}
                disabled={resendLoading}
              />
            </View>
          )}
        </View>

        <View style={styles.centerLink}>
          <TextLink
            label="Change account details"
            disabled={verifyingOtp}
            onPress={() => {
              setError("");
              setOtp("");
              setStep("account");
            }}
          />
        </View>
      </>
    );
  };

  // ============================================
  // RENDER
  // ============================================

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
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
            onBack={verifyingOtp ? undefined : handleBack}
            overlap={60}
          >
            <View style={styles.progress}>
              <TallyBar
                total={TALLY_TOTAL}
                filled={((currentStepIndex + 1) / STEPS.length) * TALLY_TOTAL}
                label={`Step ${currentStepIndex + 1} of ${STEPS.length}`}
              />
              <View style={styles.progressLabels}>
                {STEPS.map((s, i) => (
                  <Text
                    key={s.id}
                    style={[
                      styles.progressLabel,
                      i === currentStepIndex && styles.progressLabelActive,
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
            {step === "identity" && renderIdentityStep()}
            {step === "account" && renderAccountStep()}
            {step === "otp" && renderOtpStep()}
          </Panel>

          {step === "identity" && (
            <View style={styles.footer}>
              <Text style={styles.footerText}>Already have an account? </Text>
              <TextLink label="Sign in" onPress={() => navigation.navigate("Login")} />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.paper },
  scrollContent: { flexGrow: 1, paddingBottom: 48 },

  // Progress (in header)
  progress: { marginTop: 22 },
  progressLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  progressLabel: { fontSize: 12, color: "rgba(211,233,222,0.6)", fontWeight: "500" },
  progressLabelActive: { color: C.marigold, fontWeight: "700" },

  row: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },

  rule: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: -6,
    marginBottom: 14,
  },
  ruleText: { fontSize: 12, color: C.muted },

  centerLink: { alignItems: "center", marginTop: 16 },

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
  resendBlock: { marginTop: 20 },
  resendTimer: {
    fontSize: 13,
    color: C.muted,
    textAlign: "center",
    marginTop: 10,
  },
  resendRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  resendLabel: { fontSize: 14, color: C.muted },

  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 22,
  },
  footerText: { fontSize: 14, color: C.muted },
});

export default RegisterScreen;