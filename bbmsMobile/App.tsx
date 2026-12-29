// App.tsx
import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "./src/context/AuthContext";
import { NotificationProvider } from "./src/context/NotificationContext";
import { RoleProvider } from "./src/context/RoleContext";
import { OfflineProvider } from "./src/context/OfflineContext";
import AppNavigator from "./src/navigation/AppNavigator";
import { StatusBar } from "expo-status-bar";
import { PaperProvider, DefaultTheme } from "react-native-paper";
import { LogBox, View, Text } from "react-native";

// Ignore specific warnings
LogBox.ignoreLogs([
  "Non-serializable values were found in the navigation state",
  "Warning: ...",
  "Require cycle:",
]);

const theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: "#2E7D32",
    accent: "#4CAF50",
    surface: "#FFFFFF",
    background: "#F5F5F5",
    error: "#F44336",
    text: "#1A1A1A",
  },
  roundness: 8,
};

// ============================================
// ERROR BOUNDARY
// ============================================
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: any }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            padding: 20,
            backgroundColor: "#fff",
          }}
        >
          <Text
            style={{
              fontSize: 18,
              fontWeight: "bold",
              color: "#F44336",
              marginBottom: 10,
            }}
          >
            ⚠️ Something went wrong
          </Text>
          <Text style={{ fontSize: 14, color: "#666", textAlign: "center" }}>
            {this.state.error?.message || "Unknown error"}
          </Text>
          <Text
            style={{
              fontSize: 12,
              color: "#999",
              marginTop: 10,
              textAlign: "center",
            }}
          >
            Check Metro bundler for full error details
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

// ============================================
// APP
// ============================================
export default function App() {
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <PaperProvider theme={theme}>
          <AuthProvider>
            {/* ✅ NotificationProvider must be inside AuthProvider
                because it reads isAuthenticated to know when to poll. */}
            <NotificationProvider>
              <RoleProvider>
                <OfflineProvider>
                  <StatusBar style="light" />
                  <NavigationContainer>
                    <AppNavigator />
                  </NavigationContainer>
                </OfflineProvider>
              </RoleProvider>
            </NotificationProvider>
          </AuthProvider>
        </PaperProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
