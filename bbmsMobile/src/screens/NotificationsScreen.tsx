// src/screens/NotificationsScreen.tsx

import React, { useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  FlatList,
  Alert,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import notificationsApi, { AppNotification } from "../api/notifications";
import { useNotifications } from "../context/NotificationContext";

// ============================================
// HELPERS
// ============================================

const formatRelativeTime = (dateString: string): string => {
  if (!dateString) return "";
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return "";

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHr / 24);

    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHr < 24) return `${diffHr}h ago`;
    if (diffDay === 1) return "Yesterday";
    if (diffDay < 7) return `${diffDay}d ago`;

    return date.toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
      year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
  } catch {
    return "";
  }
};

const getCategoryStyle = (
  category: string,
): { icon: string; color: string } => {
  const c = (category || "").toLowerCase();

  if (c.includes("announcement"))
    return { icon: "megaphone", color: "#9C27B0" };
  if (c.includes("certificate"))
    return { icon: "document-text", color: "#2196F3" };
  if (c.includes("clearance"))
    return { icon: "checkmark-done", color: "#4CAF50" };
  if (c.includes("registration"))
    return { icon: "person-add", color: "#FF9800" };
  if (c.includes("penalty")) return { icon: "warning", color: "#F44336" };
  if (c.includes("payment")) return { icon: "card", color: "#00BCD4" };
  if (c.includes("health")) return { icon: "heart", color: "#E91E63" };
  if (c.includes("report")) return { icon: "stats-chart", color: "#3F51B5" };
  if (c.includes("program")) return { icon: "people", color: "#8BC34A" };
  if (c.includes("compliance")) return { icon: "list", color: "#795548" };
  if (c.includes("census")) return { icon: "clipboard", color: "#607D8B" };
  if (c.includes("geotag")) return { icon: "location", color: "#FF5722" };
  if (c.includes("zone")) return { icon: "flag", color: "#F57C00" };
  if (c.includes("appointment")) return { icon: "calendar", color: "#673AB7" };
  if (c.includes("queue")) return { icon: "hourglass", color: "#009688" };
  if (c.includes("front_desk")) return { icon: "desktop", color: "#0288D1" };
  if (c.includes("confirmation"))
    return { icon: "checkmark-circle", color: "#388E3C" };
  if (c.includes("profile")) return { icon: "person", color: "#5D4037" };
  if (c.includes("account")) return { icon: "shield", color: "#7B1FA2" };
  if (c.includes("role")) return { icon: "ribbon", color: "#C2185B" };
  if (c.includes("record")) return { icon: "documents", color: "#455A64" };

  return { icon: "notifications", color: "#607D8B" };
};

// ============================================
// COMPONENT
// ============================================

const NotificationsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { refresh: refreshUnreadCount } = useNotifications();

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [markingAll, setMarkingAll] = useState(false);

  // --------------------------------------------
  // FETCH
  // --------------------------------------------
  const fetchNotifications = useCallback(
    async (showSpinner = true) => {
      if (showSpinner) setLoading(true);
      try {
        const page = await notificationsApi.getNotifications({
          unread_only: filter === "unread",
          per_page: 50,
        });
        setNotifications(page.data);
      } catch (error: any) {
        console.error("Fetch notifications error:", error);
        Alert.alert("Error", "Failed to load notifications");
        setNotifications([]);
      } finally {
        setLoading(false);
      }
    },
    [filter],
  );

  useFocusEffect(
    useCallback(() => {
      fetchNotifications(false);
      refreshUnreadCount();
    }, [fetchNotifications, refreshUnreadCount]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchNotifications(false);
    await refreshUnreadCount();
    setRefreshing(false);
  };

  // --------------------------------------------
  // ACTIONS
  // --------------------------------------------
  //
  // ✅ Tapping a notification now just marks it as read.
  //    No deep-link navigation.
  //
  const handleTap = async (n: AppNotification) => {
    if (n.is_read) return;

    // Optimistic update
    setNotifications((prev) =>
      prev.map((x) =>
        x.id === n.id
          ? { ...x, is_read: true, read_at: new Date().toISOString() }
          : x,
      ),
    );

    try {
      await notificationsApi.markAsRead(n.id);
      refreshUnreadCount();
    } catch (error) {
      console.error("Mark as read error:", error);
    }
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.is_read).length;
    if (unread === 0) {
      Alert.alert("Info", "No unread notifications");
      return;
    }

    Alert.alert(
      "Mark All as Read",
      `Mark all ${unread} unread notification${unread > 1 ? "s" : ""} as read?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Mark All",
          onPress: async () => {
            setMarkingAll(true);
            try {
              await notificationsApi.markAllAsRead();
              setNotifications((prev) =>
                prev.map((x) => ({
                  ...x,
                  is_read: true,
                  read_at: x.read_at ?? new Date().toISOString(),
                })),
              );
              refreshUnreadCount();
            } catch (error: any) {
              Alert.alert("Error", "Failed to mark all as read");
            } finally {
              setMarkingAll(false);
            }
          },
        },
      ],
    );
  };

  const handleDelete = (n: AppNotification) => {
    Alert.alert("Delete Notification", "Remove this notification?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            setNotifications((prev) => prev.filter((x) => x.id !== n.id));
            await notificationsApi.deleteNotification(n.id);
            refreshUnreadCount();
          } catch (error: any) {
            Alert.alert("Error", "Failed to delete notification");
            fetchNotifications(false);
          }
        },
      },
    ]);
  };

  // --------------------------------------------
  // FILTERED
  // --------------------------------------------
  const filteredNotifications = useMemo(() => {
    if (filter === "unread") {
      return notifications.filter((n) => !n.is_read);
    }
    return notifications;
  }, [notifications, filter]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications],
  );

  // --------------------------------------------
  // RENDER ITEM
  // --------------------------------------------
  const renderItem = ({ item }: { item: AppNotification }) => {
    const { icon, color } = getCategoryStyle(item.category);
    const isUnread = !item.is_read;

    return (
      <TouchableOpacity
        style={[styles.item, isUnread && styles.itemUnread]}
        onPress={() => handleTap(item)}
        onLongPress={() => handleDelete(item)}
        activeOpacity={0.7}
      >
        <View style={[styles.itemIcon, { backgroundColor: color + "18" }]}>
          <Ionicons name={icon as any} size={20} color={color} />
        </View>

        <View style={styles.itemContent}>
          <View style={styles.itemHeader}>
            <Text
              style={[styles.itemTitle, isUnread && styles.itemTitleUnread]}
              numberOfLines={1}
            >
              {item.title}
            </Text>
            {isUnread && <View style={styles.unreadDot} />}
          </View>

          <Text style={styles.itemMessage} numberOfLines={2}>
            {item.message}
          </Text>

          <View style={styles.itemMeta}>
            <View
              style={[styles.categoryChip, { backgroundColor: color + "18" }]}
            >
              <Text style={[styles.categoryText, { color }]}>
                {(item.category || "general").replace(/_/g, " ")}
              </Text>
            </View>
            <Text style={styles.timeText}>
              {formatRelativeTime(item.created_at)}
            </Text>
          </View>
        </View>

        {item.priority === "high" && (
          <View style={styles.priorityBadge}>
            <Ionicons name="alert-circle" size={14} color="#F44336" />
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderSeparator = () => <View style={styles.separator} />;

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="notifications-off-outline" size={64} color="#ccc" />
      <Text style={styles.emptyText}>
        {filter === "unread" ? "No unread notifications" : "No notifications"}
      </Text>
      <Text style={styles.emptySubtext}>
        {filter === "unread"
          ? "You're all caught up!"
          : "You'll see updates here when they arrive"}
      </Text>
    </View>
  );

  // --------------------------------------------
  // RENDER
  // --------------------------------------------
  if (loading && notifications.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.headerButton}
          >
            <Ionicons name="arrow-back" size={22} color="#1a1a1a" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Notifications</Text>
          <View style={styles.headerButton} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2E7D32" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.headerButton}
        >
          <Ionicons name="arrow-back" size={22} color="#1a1a1a" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
        {unreadCount > 0 ? (
          <TouchableOpacity
            onPress={handleMarkAllRead}
            style={styles.headerButton}
            disabled={markingAll}
          >
            {markingAll ? (
              <ActivityIndicator size="small" color="#2E7D32" />
            ) : (
              <Ionicons
                name="checkmark-done-outline"
                size={22}
                color="#2E7D32"
              />
            )}
          </TouchableOpacity>
        ) : (
          <View style={styles.headerButton} />
        )}
      </View>

      {/* Filter tabs */}
      <View style={styles.filterTabs}>
        <TouchableOpacity
          style={[styles.filterTab, filter === "all" && styles.filterTabActive]}
          onPress={() => setFilter("all")}
        >
          <Text
            style={[
              styles.filterTabText,
              filter === "all" && styles.filterTabTextActive,
            ]}
          >
            All
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.filterTab,
            filter === "unread" && styles.filterTabActive,
          ]}
          onPress={() => setFilter("unread")}
        >
          <Text
            style={[
              styles.filterTabText,
              filter === "unread" && styles.filterTabTextActive,
            ]}
          >
            Unread
          </Text>
          {unreadCount > 0 && (
            <View style={styles.filterTabBadge}>
              <Text style={styles.filterTabBadgeText}>
                {unreadCount > 99 ? "99+" : unreadCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* List */}
      <FlatList
        data={filteredNotifications}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderItem}
        ItemSeparatorComponent={renderSeparator}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={[
          styles.listContent,
          filteredNotifications.length === 0 && styles.listContentEmpty,
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        initialNumToRender={15}
        maxToRenderPerBatch={15}
        windowSize={10}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
};

// ============================================
// STYLES
// ============================================

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F7FA" },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#E8ECF0",
  },
  headerButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "700",
    color: "#1a1a1a",
    textAlign: "center",
  },

  // Filter tabs
  filterTabs: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#E8ECF0",
    gap: 8,
  },
  filterTab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#F0F2F5",
  },
  filterTabActive: { backgroundColor: "#2E7D32" },
  filterTabText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#666",
  },
  filterTabTextActive: { color: "#fff" },
  filterTabBadge: {
    minWidth: 20,
    height: 18,
    borderRadius: 9,
    backgroundColor: "rgba(255,255,255,0.25)",
    paddingHorizontal: 5,
    justifyContent: "center",
    alignItems: "center",
  },
  filterTabBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#fff",
  },

  // List
  listContent: { paddingBottom: 24 },
  listContentEmpty: { flexGrow: 1 },

  // Item
  item: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#fff",
  },
  itemUnread: { backgroundColor: "#F0F8F0" },
  itemIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  itemContent: { flex: 1 },
  itemHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  itemTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
  },
  itemTitleUnread: {
    fontWeight: "700",
    color: "#1a1a1a",
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#F44336",
  },
  itemMessage: {
    fontSize: 13,
    color: "#666",
    lineHeight: 18,
    marginBottom: 8,
  },
  itemMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  categoryText: {
    fontSize: 10,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  timeText: {
    fontSize: 11,
    color: "#999",
  },
  priorityBadge: {
    marginLeft: 8,
    marginTop: 4,
  },
  separator: {
    height: 1,
    backgroundColor: "#F0F2F5",
    marginLeft: 68,
  },

  // Empty
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#999",
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 13,
    color: "#CCC",
    marginTop: 4,
    textAlign: "center",
  },
});

export default NotificationsScreen;