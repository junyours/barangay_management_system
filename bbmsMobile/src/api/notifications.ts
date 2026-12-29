// src/api/notifications.ts

import api from "./client";

// ============================================
// TYPES
// ============================================

export type NotificationCategory =
  | "general"
  | "announcement"
  | "account"
  | "report"
  | "certificate"
  | "clearance"
  | "payment"
  | "penalty"
  | "front_desk"
  | "appointment"
  | "queue"
  | "health"
  | "record"
  | "confirmation"
  | "profile"
  | "role"
  | "registration"
  | "census"
  | "zone"
  | "geotag"
  | "program"
  | "compliance";

export type NotificationPriority = "low" | "normal" | "high";

export interface AppNotification {
  id: number;
  title: string;
  message: string;
  category: NotificationCategory | string;
  deep_link: string | null;
  priority: NotificationPriority;
  reference_type: string | null;
  reference_id: number | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationsPage {
  data: AppNotification[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

// ============================================
// API
// ============================================

export const notificationsApi = {
  /**
   * Get paginated notifications
   */
  getNotifications: async (params?: {
    page?: number;
    per_page?: number;
    unread_only?: boolean;
    category?: string;
  }): Promise<NotificationsPage> => {
    const response = await api.get("/notifications", { params });
    const payload = response?.data?.data ?? response?.data ?? response;

    // Handle paginated shape
    if (payload && Array.isArray(payload.data)) {
      return {
        data: payload.data,
        current_page: payload.current_page ?? 1,
        last_page: payload.last_page ?? 1,
        per_page: payload.per_page ?? 20,
        total: payload.total ?? payload.data.length,
      };
    }

    // Handle flat array shape
    if (Array.isArray(payload)) {
      return {
        data: payload,
        current_page: 1,
        last_page: 1,
        per_page: payload.length,
        total: payload.length,
      };
    }

    return {
      data: [],
      current_page: 1,
      last_page: 1,
      per_page: 20,
      total: 0,
    };
  },

  /**
   * Get unread count
   */
  getUnreadCount: async (): Promise<number> => {
    try {
      const response = await api.get("/notifications/unread-count");
      const payload = response?.data?.data ?? response?.data ?? response;
      return payload?.count ?? 0;
    } catch (error) {
      console.error("Get unread count error:", error);
      return 0;
    }
  },

  /**
   * Mark single notification as read
   */
  markAsRead: async (id: number): Promise<void> => {
    await api.post(`/notifications/${id}/read`);
  },

  /**
   * Mark all notifications as read
   */
  markAllAsRead: async (): Promise<void> => {
    await api.post("/notifications/mark-all-read");
  },

  /**
   * Delete a notification
   */
  deleteNotification: async (id: number): Promise<void> => {
    await api.delete(`/notifications/${id}`);
  },
};

export default notificationsApi;
