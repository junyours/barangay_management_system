// src/navigation/ZoneLeaderNavigator.tsx

import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";

import ZoneLeaderDashboard from "../screens/zone-leader/ZoneLeaderDashboard";
import CertificateRequests from "../screens/zone-leader/CertificateRequests";
import ClearanceGeneration from "../screens/zone-leader/ClearanceGeneration";
import ComplianceManagement from "../screens/zone-leader/ComplianceManagement";
import ResidentRecords from "../screens/zone-leader/ResidentRecords";
import RegistrationApproval from "../screens/zone-leader/RegistrationApproval";
import ResidentDetail from "../screens/zone-leader/ResidentDetail";
import ClearanceView from "../screens/resident/ClearanceView";
import StaffProfileScreen from "../screens/shared/StaffProfileScreen";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// ✅ Wrapper so the shared screen gets its role label
const ZoneLeaderProfileScreen: React.FC<{ navigation: any }> = ({
  navigation,
}) => (
  <StaffProfileScreen
    navigation={navigation}
    roleLabel="Zone Leader"
    roleSubtitle="Zone oversight access"
  />
);

// ============================================
// HOME STACK
// ============================================
const HomeStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="Dashboard" component={ZoneLeaderDashboard} />
    <Stack.Screen name="CertificateRequests" component={CertificateRequests} />
    <Stack.Screen name="ClearanceGeneration" component={ClearanceGeneration} />
    <Stack.Screen name="ComplianceManagement" component={ComplianceManagement} />
    <Stack.Screen name="ResidentRecords" component={ResidentRecords} />
    <Stack.Screen name="RegistrationApproval" component={RegistrationApproval} />
    <Stack.Screen name="ResidentDetail" component={ResidentDetail} />
    <Stack.Screen name="ClearanceView" component={ClearanceView} />
  </Stack.Navigator>
);

// ============================================
// REQUESTS STACK
// ============================================
const RequestsStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="CertificateRequests" component={CertificateRequests} />
    <Stack.Screen name="ClearanceGeneration" component={ClearanceGeneration} />
    <Stack.Screen name="ClearanceView" component={ClearanceView} />
  </Stack.Navigator>
);

// ============================================
// CLEARANCE STACK
// ============================================
const ClearanceStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="ClearanceGeneration" component={ClearanceGeneration} />
    <Stack.Screen name="ClearanceView" component={ClearanceView} />
  </Stack.Navigator>
);

// ============================================
// RESIDENTS STACK
// ============================================
const ResidentsStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="ResidentRecords" component={ResidentRecords} />
    <Stack.Screen name="ResidentDetail" component={ResidentDetail} />
    <Stack.Screen name="ClearanceGeneration" component={ClearanceGeneration} />
    <Stack.Screen name="ClearanceView" component={ClearanceView} />
    <Stack.Screen name="ComplianceManagement" component={ComplianceManagement} />
    <Stack.Screen name="RegistrationApproval" component={RegistrationApproval} />
    <Stack.Screen name="CertificateRequests" component={CertificateRequests} />
  </Stack.Navigator>
);

// ============================================
// MAIN TAB NAVIGATOR
// ============================================
const ZoneLeaderNavigator: React.FC = () => {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: any = "home";

          if (route.name === "Home") {
            iconName = focused ? "home" : "home-outline";
          } else if (route.name === "Requests") {
            iconName = focused ? "document-text" : "document-text-outline";
          } else if (route.name === "Clearance") {
            iconName = focused ? "checkmark-done" : "checkmark-done-outline";
          } else if (route.name === "Residents") {
            iconName = focused ? "people" : "people-outline";
          } else if (route.name === "Profile") {
            iconName = focused ? "person" : "person-outline";
          }

          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: "#2E7D32",
        tabBarInactiveTintColor: "gray",
        headerShown: false,
      })}
    >
      <Tab.Screen name="Home" component={HomeStack} />
      <Tab.Screen name="Requests" component={RequestsStack} />
      <Tab.Screen name="Clearance" component={ClearanceStack} />
      <Tab.Screen name="Residents" component={ResidentsStack} />
      <Tab.Screen name="Profile" component={ZoneLeaderProfileScreen} />
    </Tab.Navigator>
  );
};

export default ZoneLeaderNavigator;