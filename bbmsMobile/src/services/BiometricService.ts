// src/services/BiometricService.ts
//
// Thin wrapper around expo-local-authentication. Everything here
// runs on-device; no biometric data is ever sent to the server.
//
// The opt-in flag is stored per user id, so switching accounts on
// the same device doesn't inherit the previous user's setting.

import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";

const OPT_IN_KEY_PREFIX = "biometric_opt_in_user_";
const LEGACY_OPT_IN_KEY = "biometric_opt_in";

class BiometricService {
    /**
     * True if the physical device has fingerprint or face hardware
     * AND at least one biometric is enrolled.
     */
    async isAvailable(): Promise<boolean> {
        try {
            const hasHardware = await LocalAuthentication.hasHardwareAsync();
            if (!hasHardware) return false;

            const isEnrolled = await LocalAuthentication.isEnrolledAsync();
            if (!isEnrolled) return false;

            return true;
        } catch (error) {
            console.warn("[Biometric] isAvailable error:", error);
            return false;
        }
    }

    /**
     * What kind of biometrics does this device support?
     * Returns a user-facing string for the settings screens.
     */
    async getLabel(): Promise<string> {
        try {
            const types =
                await LocalAuthentication.supportedAuthenticationTypesAsync();

            // Prefer fingerprint when both are available — on Android,
            // face unlock is usually the weaker of the two and users
            // expect "fingerprint" when their phone has a sensor.
            if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
                return "Fingerprint";
            }

            if (
                types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)
            ) {
                return "Face recognition";
            }

            if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
                return "Iris";
            }

            return "Biometric unlock";
        } catch {
            return "Biometric unlock";
        }
    }

    /**
     * Prompt the OS for a biometric scan.
     */
    async authenticate(
        promptMessage = "Unlock Barangay Bagocboc",
    ): Promise<boolean> {
        try {
            const result = await LocalAuthentication.authenticateAsync({
                promptMessage,
                cancelLabel: "Use password",
                fallbackLabel: "Use password",
                disableDeviceFallback: true,
            });
            return result.success;
        } catch (error) {
            console.warn("[Biometric] authenticate error:", error);
            return false;
        }
    }

    // -------------------------------------------------------------
    // Per-user opt-in flag
    // -------------------------------------------------------------

    private keyFor(userId: number): string {
        return `${OPT_IN_KEY_PREFIX}${userId}`;
    }

    async isEnabledFor(userId: number | null | undefined): Promise<boolean> {
        if (!userId) return false;
        try {
            const value = await SecureStore.getItemAsync(this.keyFor(userId));
            return value === "1";
        } catch {
            return false;
        }
    }

    async setEnabledFor(
        userId: number | null | undefined,
        enabled: boolean,
    ): Promise<void> {
        if (!userId) return;
        try {
            const key = this.keyFor(userId);
            if (enabled) {
                await SecureStore.setItemAsync(key, "1");
            } else {
                await SecureStore.deleteItemAsync(key);
            }
        } catch (error) {
            console.warn("[Biometric] setEnabledFor error:", error);
        }
    }

    /**
     * One-time migration from the old global flag to the per-user flag.
     * Safe to call repeatedly — it only does work if the legacy key exists.
     */
    async migrateLegacyFlag(userId: number): Promise<void> {
        if (!userId) return;
        try {
            const legacy = await SecureStore.getItemAsync(LEGACY_OPT_IN_KEY);
            if (legacy === "1") {
                await SecureStore.setItemAsync(this.keyFor(userId), "1");
                await SecureStore.deleteItemAsync(LEGACY_OPT_IN_KEY);
            }
        } catch {
            // no-op
        }
    }

    /**
     * Should the lock screen appear right now?
     * Yes if the device supports biometrics, the user opted in,
     * and this isn't their first login.
     */
    async shouldLock(
        userId: number | null | undefined,
        isFirstLogin: boolean,
    ): Promise<boolean> {
        if (isFirstLogin) return false;
        if (!userId) return false;

        const [available, enabled] = await Promise.all([
            this.isAvailable(),
            this.isEnabledFor(userId),
        ]);

        return available && enabled;
    }
}

export default new BiometricService();