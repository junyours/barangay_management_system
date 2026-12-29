// src/context/AuthContext.tsx
import React, { createContext, useState, useEffect, useContext } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import authApi, {
  User,
  RegisterData,
  RegisterOtpResponse,
} from "../api/auth";
import DataCacheService from "../services/DataCacheService";
import BiometricService from "../services/BiometricService";

// ============================================
// TYPES
// ============================================

type LoginResult =
  | { kind: "authenticated" }
  | {
    kind: "otp_required";
    userId: number;
    email: string;
    purpose: string;
  };

interface AuthContextType {
  user: User | null;
  userRoles: string[];
  isLoading: boolean;
  isAuthenticated: boolean;
  userRole: string | null;

  login: (email: string, password: string) => Promise<LoginResult>;
  requestLoginOtp: (
    email: string,
  ) => Promise<{ user_id: number; email: string }>;
  verifyLoginOtp: (userId: number, otp: string) => Promise<void>;

  logout: () => Promise<void>;
  register: (data: RegisterData) => Promise<RegisterOtpResponse>;
  verifyRegistrationOtp: (email: string, otp: string) => Promise<void>;
  verifyOTP: (userId: number, otp: string, purpose: string) => Promise<void>;
  sendOTP: (
    email: string,
    purpose: string,
  ) => Promise<{ user_id?: number; dev_otp?: string; email?: string }>;
  resetPassword: (userId: number, password: string) => Promise<void>;
  updateUser: (user: User) => Promise<void>;
  clearAuth: () => Promise<void>;
  checkFirstLogin: () => boolean;

  // Biometric controls
  isBiometricEnabled: boolean;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// ============================================
// PROVIDER
// ============================================
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isBiometricEnabled, setIsBiometricEnabledState] = useState(false);

  useEffect(() => {
    loadStoredUser();
  }, []);

  // --------------------------------------------
  // LOAD STORED USER (startup only)
  // --------------------------------------------
  const loadStoredUser = async () => {
    try {
      const [userData, rolesData] = await Promise.all([
        authApi.getStoredUser(),
        authApi.getStoredRoles(),
      ]);

      if (userData) {
        setUser(userData);
        setUserRoles(rolesData);

        if (userData.id) {
          await DataCacheService.setUser(userData.id);

          // Migrate the old global flag (if it exists) into the
          // per-user key, then read the flag for THIS user.
          await BiometricService.migrateLegacyFlag(userData.id);
          const enabled = await BiometricService.isEnabledFor(userData.id);
          setIsBiometricEnabledState(enabled);

          const isBHW = rolesData.includes("Barangay Health Worker");
          if (isBHW) {
            DataCacheService.prefetchBHW(userData.id).catch((e) =>
              console.warn("BHW prefetch failed:", e),
            );
          }
        }
      }
    } catch (error) {
      console.error("Error loading stored user:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // --------------------------------------------
  // Bind cache for a user
  // --------------------------------------------
  const bindCacheForUser = async (
    userId: number,
    roles: string[],
  ): Promise<void> => {
    if (!userId) return;
    await DataCacheService.setUser(userId);
    if (roles.includes("Barangay Health Worker")) {
      DataCacheService.prefetchBHW(userId).catch((e) =>
        console.warn("BHW prefetch failed:", e),
      );
    }
  };

  // --------------------------------------------
  // LOGIN (password)
  // --------------------------------------------
  const login = async (
    email: string,
    password: string,
  ): Promise<LoginResult> => {
    try {
      const result = await authApi.loginMobile({ email, password });

      if (result.kind === "otp_required") {
        return {
          kind: "otp_required",
          userId: result.userId,
          email: result.email,
          purpose: result.purpose,
        };
      }

      setUser(result.user);
      setUserRoles(result.roles);
      await bindCacheForUser(result.user.id, result.roles);

      // ✅ Reflect this user's biometric preference
      await BiometricService.migrateLegacyFlag(result.user.id);
      const enabled = await BiometricService.isEnabledFor(result.user.id);
      setIsBiometricEnabledState(enabled);

      return { kind: "authenticated" };
    } catch (error: any) {
      console.error("Login error:", error);
      throw error;
    }
  };

  // --------------------------------------------
  // REQUEST LOGIN OTP (passwordless)
  // --------------------------------------------
  const requestLoginOtp = async (email: string) => {
    try {
      const response = await authApi.requestLoginOtpMobile(email);
      return {
        user_id: response.user_id,
        email: response.email,
      };
    } catch (error: any) {
      console.error("Request login OTP error:", error);
      throw error;
    }
  };

  // --------------------------------------------
  // VERIFY LOGIN OTP (passwordless)
  // --------------------------------------------
  const verifyLoginOtp = async (userId: number, otp: string) => {
    try {
      const response = await authApi.verifyLoginOtpMobile({
        user_id: userId,
        otp,
      });
      setUser(response.user);
      setUserRoles(response.roles);
      await bindCacheForUser(response.user.id, response.roles);

      // ✅ Reflect this user's biometric preference
      await BiometricService.migrateLegacyFlag(response.user.id);
      const enabled = await BiometricService.isEnabledFor(response.user.id);
      setIsBiometricEnabledState(enabled);
    } catch (error: any) {
      console.error("Verify login OTP error:", error);
      throw error;
    }
  };

  // --------------------------------------------
  // LOGOUT
  // --------------------------------------------
  //
  // ✅ Note: we do NOT touch the biometric opt-in flag here. It's
  //    stored per-user, and it should survive the session ending so
  //    the next time this user signs in, fingerprint unlock still
  //    works.
  //
  const logout = async () => {
    try {
      await authApi.logoutMobile();
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      await DataCacheService.clear();
      await DataCacheService.setUser(null);

      setIsBiometricEnabledState(false);

      setUser(null);
      setUserRoles([]);
    }
  };

  // --------------------------------------------
  // REGISTER
  // --------------------------------------------
  const register = async (data: RegisterData): Promise<RegisterOtpResponse> => {
    try {
      const responseData = await authApi.registerMobile(data);
      return {
        success: true,
        message: "OTP sent",
        data: {
          email: responseData.email || data.email,
          requires_otp: responseData.requires_otp ?? true,
          purpose: responseData.purpose ?? "registration",
          dev_otp: responseData.dev_otp,
        },
      };
    } catch (error: any) {
      console.error("Register error:", error);
      throw error;
    }
  };

  // --------------------------------------------
  // VERIFY REGISTRATION OTP
  // --------------------------------------------
  const verifyRegistrationOtp = async (email: string, otp: string) => {
    try {
      const response = await authApi.verifyRegistrationOtp({ email, otp });
      setUser(response.user);
      setUserRoles(response.roles);
      if (response.user.id) {
        await DataCacheService.setUser(response.user.id);
      }
    } catch (error: any) {
      console.error("Verify registration OTP error:", error);
      throw error;
    }
  };

  // --------------------------------------------
  // SEND OTP
  // --------------------------------------------
  const sendOTP = async (email: string, purpose: string) => {
    try {
      return await authApi.sendOtpMobile(email, purpose);
    } catch (error: any) {
      console.error("Send OTP error:", error);
      throw error;
    }
  };

  // --------------------------------------------
  // VERIFY OTP (first-login / reset)
  // --------------------------------------------
  const verifyOTP = async (userId: number, otp: string, purpose: string) => {
    try {
      const response = await authApi.verifyOtpMobile({
        user_id: userId,
        otp,
        purpose,
      });
      if (response.token) {
        setUser(response.user);
        setUserRoles(response.roles);
        await bindCacheForUser(response.user.id, response.roles);

        // ✅ Reflect this user's biometric preference
        await BiometricService.migrateLegacyFlag(response.user.id);
        const enabled = await BiometricService.isEnabledFor(response.user.id);
        setIsBiometricEnabledState(enabled);
      }
    } catch (error: any) {
      console.error("OTP verification error:", error);
      throw error;
    }
  };

  // --------------------------------------------
  // RESET PASSWORD
  // --------------------------------------------
  const resetPassword = async (userId: number, password: string) => {
    try {
      await authApi.resetPasswordMobile({
        user_id: userId,
        password,
        password_confirmation: password,
      });
    } catch (error: any) {
      console.error("Reset password error:", error);
      throw error;
    }
  };

  // --------------------------------------------
  // UPDATE USER
  // --------------------------------------------
  const updateUser = async (updatedUser: User) => {
    setUser(updatedUser);
    await authApi.updateStoredUser(updatedUser);
  };

  // --------------------------------------------
  // CLEAR AUTH
  // --------------------------------------------
  //
  // ✅ Same as logout: leave the biometric flag alone. It's per-user.
  //
  const clearAuth = async () => {
    await AsyncStorage.removeItem("access_token");
    await AsyncStorage.removeItem("user");
    await AsyncStorage.removeItem("user_roles");
    await DataCacheService.clear();
    await DataCacheService.setUser(null);

    setIsBiometricEnabledState(false);

    setUser(null);
    setUserRoles([]);
  };

  // --------------------------------------------
  // BIOMETRIC OPT-IN
  // --------------------------------------------
  const setBiometricEnabled = async (enabled: boolean) => {
    if (!user?.id) {
      throw new Error("You must be signed in to change this setting.");
    }

    if (enabled) {
      const available = await BiometricService.isAvailable();
      if (!available) {
        throw new Error(
          "This device doesn't have biometrics set up. Add a fingerprint in your device settings first.",
        );
      }

      const ok = await BiometricService.authenticate(
        "Confirm your fingerprint to enable biometric unlock",
      );
      if (!ok) {
        throw new Error("Biometric confirmation cancelled.");
      }
    }

    await BiometricService.setEnabledFor(user.id, enabled);
    setIsBiometricEnabledState(enabled);
  };

  // --------------------------------------------
  // CHECK FIRST LOGIN
  // --------------------------------------------
  const checkFirstLogin = (): boolean => {
    return user?.is_first_login ?? false;
  };

  const userRole = userRoles.length > 0 ? userRoles[0] : null;
  const isAuthenticated = !!user && userRoles.length > 0;

  return (
    <AuthContext.Provider
      value={{
        user,
        userRoles,
        isLoading,
        isAuthenticated,
        userRole,
        login,
        requestLoginOtp,
        verifyLoginOtp,
        logout,
        register,
        verifyRegistrationOtp,
        verifyOTP,
        sendOTP,
        resetPassword,
        updateUser,
        clearAuth,
        checkFirstLogin,
        isBiometricEnabled,
        setBiometricEnabled,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

export default AuthContext;