// screens/auth/LockScreen.tsx

import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/AuthContext";
import BiometricService from "../../services/BiometricService";
import { C } from "../../components/auth/AuthKit";

const MAX_ATTEMPTS = 3;

interface LockScreenProps {
  onUnlock: () => void;
  onFallbackToPassword: () => void;
}

const LockScreen: React.FC<LockScreenProps> = ({
  onUnlock,
  onFallbackToPassword,
}) => {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();

  const [authenticating, setAuthenticating] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [error, setError] = useState("");
  const [biometricLabel, setBiometricLabel] = useState("Biometric unlock");

  const runAuth = useCallback(async () => {
    setAuthenticating(true);
    setError("");

    try {
      const ok = await BiometricService.authenticate();

      if (ok) {
        onUnlock();
        return;
      }

      setAttempts((a) => {
        const next = a + 1;
        if (next >= MAX_ATTEMPTS) {
          setError("Too many attempts. Please sign in with your password.");
        } else {
          setError(
            `Couldn't recognize you. ${MAX_ATTEMPTS - next} tries left.`,
          );
        }
        return next;
      });
    } catch (err) {
      console.warn("Biometric prompt error:", err);
      setError("Biometric check failed. Try again.");
    } finally {
      setAuthenticating(false);
    }
  }, [onUnlock]);

  useEffect(() => {
    runAuth();
    BiometricService.getLabel().then(setBiometricLabel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fullName =
    `${user?.resident?.first_name ?? ""} ${user?.resident?.last_name ?? ""}`.trim() ||
    user?.email ||
    "Welcome back";
  const initial = (
    user?.resident?.first_name?.[0] ??
    user?.email?.[0] ??
    "?"
  ).toUpperCase();

  const blocked = attempts >= MAX_ATTEMPTS;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />

      <View style={styles.body}>
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.lockBadge}>
            <Ionicons name="lock-closed" size={16} color={C.marigoldInk} />
          </View>
        </View>

        <Text style={styles.welcome}>Welcome back</Text>
        <Text style={styles.name} numberOfLines={2}>
          {fullName}
        </Text>

        {error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : (
          <Text style={styles.hint}>
            Unlock with {biometricLabel.toLowerCase()} to continue
          </Text>
        )}
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + 24 }]}>
        <TouchableOpacity
          style={[
            styles.primaryButton,
            (authenticating || blocked) && styles.primaryButtonDisabled,
          ]}
          onPress={runAuth}
          disabled={authenticating || blocked}
          activeOpacity={0.88}
        >
          {authenticating ? (
            <ActivityIndicator size="small" color={C.marigoldInk} />
          ) : (
            <>
              <Ionicons name="finger-print" size={22} color={C.marigoldInk} />
              <Text style={styles.primaryButtonText}>
                {blocked
                  ? "Locked out"
                  : `Unlock with ${biometricLabel.toLowerCase()}`}
              </Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={onFallbackToPassword}
          activeOpacity={0.85}
        >
          <Text style={styles.secondaryButtonText}>Use password instead</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.signOutButton}
          onPress={logout}
          activeOpacity={0.85}
        >
          <Text style={styles.signOutText}>Sign in as a different user</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.ink },

  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },

  avatarWrap: { position: "relative", marginBottom: 22 },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: C.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 38,
    fontWeight: "800",
    color: C.ink,
  },
  lockBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: C.marigold,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: C.ink,
  },

  welcome: { fontSize: 14, color: C.mint, marginBottom: 4 },
  name: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "800",
    color: "#FFFFFF",
    textAlign: "center",
    letterSpacing: -0.5,
  },
  hint: { fontSize: 14, color: C.mint, marginTop: 14, textAlign: "center" },
  errorText: {
    fontSize: 14,
    color: C.danger,
    marginTop: 14,
    textAlign: "center",
    lineHeight: 20,
  },

  actions: { paddingHorizontal: 24, gap: 12 },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    height: 54,
    borderRadius: 16,
    backgroundColor: C.marigold,
  },
  primaryButtonDisabled: { opacity: 0.55 },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: "800",
    color: C.marigoldInk,
  },

  secondaryButton: {
    height: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  secondaryButtonText: { fontSize: 15, fontWeight: "600", color: "#FFFFFF" },

  signOutButton: { alignItems: "center", paddingVertical: 10 },
  signOutText: {
    fontSize: 13,
    color: "rgba(211,233,222,0.7)",
    textDecorationLine: "underline",
  },
});

export default LockScreen;