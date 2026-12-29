// src/navigation/AppNavigator.tsx

import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useAuth } from "../context/AuthContext";
import BiometricService from "../services/BiometricService";
import AuthNavigator from "./AuthNavigator";
import MainNavigator from "./MainNavigator";
import NotificationsScreen from "../screens/NotificationsScreen";
import LockScreen from "../screens/auth/LockScreen";

// ============================================
// ROOT STACK
// ============================================

const RootStack = createNativeStackNavigator();

const AppNavigator: React.FC = () => {
  const { isAuthenticated, isLoading, user, logout } = useAuth();

  const [lockStatus, setLockStatus] = useState<
    "checking" | "locked" | "unlocked"
  >("checking");

  // --------------------------------------------
  // Decide whether to lock on startup
  // --------------------------------------------
  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (isLoading) return;

      if (!isAuthenticated || !user) {
        if (!cancelled) setLockStatus("unlocked");
        return;
      }

      const shouldLock = await BiometricService.shouldLock(
        user.id,
        user.is_first_login ?? false,
      );

      if (!cancelled) setLockStatus(shouldLock ? "locked" : "unlocked");
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isLoading, user]);

  // --------------------------------------------
  // Splash while loading user + lock state
  // --------------------------------------------
  if (isLoading || lockStatus === "checking") {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color="#2E7D32" />
      </View>
    );
  }

  // --------------------------------------------
  // Lock gate
  // --------------------------------------------
  if (isAuthenticated && lockStatus === "locked") {
    return (
      <LockScreen
        onUnlock={() => setLockStatus("unlocked")}
        onFallbackToPassword={async () => {
          await logout();
          setLockStatus("unlocked");
        }}
      />
    );
  }

  // --------------------------------------------
  // Main navigator
  // --------------------------------------------
  return (
    <RootStack.Navigator screenOptions={{ headerShown: false }}>
      {isAuthenticated ? (
        <>
          <RootStack.Screen name="Main" component={MainNavigator} />
          <RootStack.Screen
            name="Notifications"
            component={NotificationsScreen}
            options={{
              presentation: "card",
              animation: "slide_from_right",
            }}
          />
        </>
      ) : (
        <RootStack.Screen name="Auth" component={AuthNavigator} />
      )}
    </RootStack.Navigator>
  );
};

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
});

export default AppNavigator;