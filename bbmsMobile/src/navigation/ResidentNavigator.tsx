// src/navigation/ResidentNavigator.tsx

import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import ResidentDashboard from "../screens/resident/ResidentDashboard";
import ResidentProfile from "../screens/resident/ResidentProfile";
import ComplianceChecklist from "../screens/resident/ComplianceChecklist";
import RequestCertificate from "../screens/resident/RequestCertificate";
import RequestStatus from "../screens/resident/RequestStatus";
import RequestDetail from "../screens/resident/RequestDetail";
import PaymentMethod from "../screens/resident/PaymentMethod";
import OfficialReceipt from "../screens/resident/OfficialReceipt";
import ClearanceView from "../screens/resident/ClearanceView";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

// ✅ Home Stack - contains Dashboard and main screens
const HomeStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="Dashboard" component={ResidentDashboard} />
    <Stack.Screen name="ResidentProfile" component={ResidentProfile} />
    <Stack.Screen name="Compliance" component={ComplianceChecklist} />
    <Stack.Screen name="RequestCertificate" component={RequestCertificate} />
    <Stack.Screen name="RequestStatus" component={RequestStatus} />
    <Stack.Screen name="RequestDetail" component={RequestDetail} />
    <Stack.Screen name="Payment" component={PaymentMethod} />
    <Stack.Screen name="OfficialReceipt" component={OfficialReceipt} />
    <Stack.Screen name="ClearanceView" component={ClearanceView} />
  </Stack.Navigator>
);

// ✅ Requests Stack - contains RequestStatus and related screens
const RequestsStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="RequestStatus" component={RequestStatus} />
    <Stack.Screen name="RequestCertificate" component={RequestCertificate} />
    <Stack.Screen name="RequestDetail" component={RequestDetail} />
    <Stack.Screen name="Payment" component={PaymentMethod} />
    <Stack.Screen name="OfficialReceipt" component={OfficialReceipt} />
  </Stack.Navigator>
);

// ✅ Profile Stack - contains ResidentProfile and related screens
const ProfileStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="ResidentProfile" component={ResidentProfile} />
    <Stack.Screen name="Compliance" component={ComplianceChecklist} />
    <Stack.Screen name="RequestDetail" component={RequestDetail} />
    <Stack.Screen name="RequestStatus" component={RequestStatus} />
  </Stack.Navigator>
);

const ResidentNavigator: React.FC = () => {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: any = "home";

          if (route.name === "Home") {
            iconName = focused ? "home" : "home-outline";
          } else if (route.name === "Compliance") {
            iconName = focused ? "list" : "list-outline";
          } else if (route.name === "Requests") {
            iconName = focused ? "document-text" : "document-text-outline";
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
      <Tab.Screen name="Compliance" component={ComplianceChecklist} />
      <Tab.Screen name="Requests" component={RequestsStack} />
      <Tab.Screen name="Profile" component={ProfileStack} />
    </Tab.Navigator>
  );
};

export default ResidentNavigator;