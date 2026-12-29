// screens/auth/VerifyOTPScreen.tsx

import React, { useState, useRef, useEffect } from "react";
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
  PrimaryButton,
  TextLink,
  TallyBar,
  DevOtpChip,
} from "../../components/auth/AuthKit";

interface VerifyOTPScreenProps {
  navigation: any;
  route: {
    params: {
      userId: number;
      email: string;
      purpose: "is_first_login" | "password_reset";
      dev_otp?: string;
    };
  };
}

const RESEND_SECONDS = 60;
const RESEND_SEGMENTS = 20;

const VerifyOTPScreen: React.FC<VerifyOTPScreenProps> = ({
  navigation,
  route,
}) => {
  const { userId, email, purpose, dev_otp } = route.params;
  const { verifyOTP, sendOTP } = useAuth();
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [timer, setTimer] = useState(RESEND_SECONDS);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    startTimer();
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  useEffect(() => {
    if (dev_otp) setOtp(dev_otp);
  }, [dev_otp]);

  const startTimer = () => {
    setTimer(RESEND_SECONDS);
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleVerify = async () => {
    if (otp.length !== 6) {
      Alert.alert("Code incomplete", "Enter all 6 digits of your code.");
      return;
    }

    setLoading(true);
    try {
      await verifyOTP(userId, otp, purpose);
    } catch (error: any) {
      Alert.alert(
        "Couldn't verify",
        error.response?.data?.message || "That code is invalid or has expired.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (timer > 0) return;

    setResendLoading(true);
    try {
      await sendOTP(email, purpose);
      startTimer();
      Alert.alert("Code sent", "A new code is on its way to your email.");
    } catch (error: any) {
      Alert.alert(
        "Couldn't resend",
        error.response?.data?.message || "Try again in a moment.",
      );
    } finally {
      setResendLoading(false);
    }
  };

  const filled = Math.ceil((timer / RESEND_SECONDS) * RESEND_SEGMENTS);

  return (
    <View style={styles.container}>
      <LoadingSpinner visible={loading} message="Verifying code..." />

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
            title="Enter your code"
            subtitle="We sent a 6-digit code to your email."
            icon="shield-checkmark"
            onBack={() => navigation.goBack()}
            overlap={60}
          />

          <Panel overlap={44}>
            {/* Where the code went */}
            <View style={styles.sentTo}>
              <Ionicons name="mail-open-outline" size={22} color={C.ink} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.sentToLabel}>Code sent to</Text>
                <Text style={styles.sentToEmail} numberOfLines={1}>
                  {email}
                </Text>
              </View>
            </View>

            {dev_otp ? <DevOtpChip value={dev_otp} /> : null}

            <View style={styles.otpWrap}>
              <OTPInput
                value={otp}
                onChange={setOtp}
                length={6}
                autoFocus
                disabled={loading}
              />
            </View>

            <PrimaryButton
              label="Verify code"
              icon="checkmark-circle-outline"
              tone="marigold"
              loading={loading}
              disabled={otp.length !== 6}
              onPress={handleVerify}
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
                    onPress={handleResend}
                    disabled={resendLoading}
                  />
                </View>
              )}
            </View>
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

  footer: { alignItems: "center", marginTop: 22 },
});

export default VerifyOTPScreen;