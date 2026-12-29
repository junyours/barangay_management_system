// src/components/common/NotificationBell.tsx

import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useNotifications } from "../../context/NotificationContext";

interface NotificationBellProps {
  color?: string;
  size?: number;
  style?: any;
  badgeBorderColor?: string;
}

const NotificationBell: React.FC<NotificationBellProps> = ({
  color = "#333",
  size = 22,
  style,
  badgeBorderColor = "#fff",
}) => {
  const navigation = useNavigation<any>();
  const { unreadCount } = useNotifications();

  const badgeText = unreadCount > 99 ? "99+" : String(unreadCount);
  const showBadge = unreadCount > 0;

  return (
    <TouchableOpacity
      style={[styles.button, style]}
      onPress={() => navigation.navigate("Notifications")}
      activeOpacity={0.7}
    >
      <Ionicons name="notifications-outline" size={size} color={color} />
      {showBadge && (
        <View style={[styles.badge, { borderColor: badgeBorderColor }]}>
          <Text style={styles.badgeText}>{badgeText}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    padding: 6,
    position: "relative",
  },
  badge: {
    position: "absolute",
    top: 0,
    right: 0,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#F44336",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
    borderWidth: 2,
  },
  badgeText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "700",
    lineHeight: 12,
  },
});

export default NotificationBell;
