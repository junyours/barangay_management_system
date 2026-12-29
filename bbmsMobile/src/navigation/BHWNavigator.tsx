// src/navigation/BHWNavigator.tsx

import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import BHWDashboard from "../screens/bhw/BHWDashboard";
import ResidentRegistration from "../screens/bhw/RegisterResident";
import HouseholdSurvey from "../screens/bhw/HouseholdManagement";
import QRManagement from "../screens/bhw/QRManagement";
import HouseholdData from "../screens/bhw/HouseholdData";
import GeoTagging from "../screens/bhw/GeoTagging";
import OfflineSync from "../screens/bhw/OfflineSync";
import AddResidentToHousehold from "../screens/bhw/AddResidentToHousehold";
import RecordDetail from "../screens/bhw/RecordDetail";
import ViewRecords from "../screens/bhw/ViewRecords";
import StaffProfileScreen from "../screens/shared/StaffProfileScreen";
import BHWDataPrefetcher from "../components/BHWDataPrefetcher";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const BHWStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="Dashboard" component={BHWDashboard} />
    <Stack.Screen
      name="ResidentRegistration"
      component={ResidentRegistration}
    />
    <Stack.Screen name="HouseholdSurvey" component={HouseholdSurvey} />
    <Stack.Screen name="HouseholdData" component={HouseholdData} />
    <Stack.Screen name="GeoTagging" component={GeoTagging} />
    <Stack.Screen name="RecordDetail" component={RecordDetail} />
    <Stack.Screen name="Records" component={ViewRecords} />
    <Stack.Screen name="Profile" component={BHWProfileScreen} />
  </Stack.Navigator>
);

// ✅ Wrapper so the shared screen gets its role label
const BHWProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => (
  <StaffProfileScreen
    navigation={navigation}
    roleLabel="Barangay Health Worker"
    roleSubtitle="Mobile field access"
  />
);

const BHWQrManagement = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="QRManagement" component={QRManagement} />
    <Stack.Screen name="HouseholdData" component={HouseholdData} />
    <Stack.Screen name="HouseholdSurvey" component={HouseholdSurvey} />
    <Stack.Screen name="RegisterResident" component={ResidentRegistration} />
    <Stack.Screen
      name="AddResidentToHousehold"
      component={AddResidentToHousehold}
    />
  </Stack.Navigator>
);

const BHWNavigator: React.FC = () => {
  return (
    <>
      <BHWDataPrefetcher />
      <Tab.Navigator
        screenOptions={({ route }) => ({
          tabBarIcon: ({ focused, color, size }) => {
            let iconName: any = "home";

            if (route.name === "Home") {
              iconName = focused ? "home" : "home-outline";
            } else if (route.name === "Register") {
              iconName = focused ? "person-add" : "person-add-outline";
            } else if (route.name === "QR") {
              iconName = focused ? "qr-code" : "qr-code-outline";
            } else if (route.name === "Sync") {
              iconName = focused ? "cloud" : "cloud-outline";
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
        <Tab.Screen name="Home" component={BHWStack} />
        <Tab.Screen name="Register" component={ResidentRegistration} />
        <Tab.Screen name="QR" component={BHWQrManagement} />
        <Tab.Screen name="Sync" component={OfflineSync} />
        <Tab.Screen name="Profile" component={BHWProfileScreen} />
      </Tab.Navigator>
    </>
  );
};

export default BHWNavigator;
