// src/context/NotificationContext.tsx

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import { AppState, AppStateStatus } from "react-native";
import notificationsApi from "../api/notifications";
import { useAuth } from "./AuthContext";

// ============================================
// CONFIG
// ============================================

const FOREGROUND_POLL_MS = 15_000; // 15 seconds when app is active
const BACKGROUND_POLL_MS = 30_000; // 30 seconds when backgrounded

// ============================================
// CONTEXT
// ============================================

interface NotificationContextValue {
  unreadCount: number;
  lastFetchedAt: Date | null;
  refresh: () => Promise<void>;
  startPolling: () => void;
  stopPolling: () => void;
  isPolling: boolean;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(
  undefined,
);

// ============================================
// PROVIDER
// ============================================

export const NotificationProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [lastFetchedAt, setLastFetchedAt] = useState<Date | null>(null);
  const [isPolling, setIsPolling] = useState(false);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  // --------------------------------------------
  // FETCH UNREAD COUNT
  // --------------------------------------------
  const refresh = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const count = await notificationsApi.getUnreadCount();
      setUnreadCount(count);
      setLastFetchedAt(new Date());
    } catch (error) {
      console.error("Refresh unread count error:", error);
    }
  }, [isAuthenticated]);

  // --------------------------------------------
  // POLLING
  // --------------------------------------------
  const stopPolling = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsPolling(false);
  }, []);

  const startPolling = useCallback(() => {
    stopPolling();

    if (!isAuthenticated) return;

    // Fetch immediately
    refresh();

    const interval =
      appStateRef.current === "active"
        ? FOREGROUND_POLL_MS
        : BACKGROUND_POLL_MS;

    intervalRef.current = setInterval(() => {
      refresh();
    }, interval);

    setIsPolling(true);
  }, [isAuthenticated, refresh, stopPolling]);

  // --------------------------------------------
  // START/STOP BASED ON AUTH
  // --------------------------------------------
  useEffect(() => {
    if (isAuthenticated) {
      startPolling();
    } else {
      stopPolling();
      setUnreadCount(0);
    }

    return () => {
      stopPolling();
    };
  }, [isAuthenticated, startPolling, stopPolling]);

  // --------------------------------------------
  // PAUSE/RESUME ON APP STATE CHANGE
  // --------------------------------------------
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      appStateRef.current = nextState;

      if (!isAuthenticated) return;

      if (nextState === "active") {
        // Refresh immediately when coming back to foreground
        refresh();
        // Restart with faster interval
        startPolling();
      } else if (nextState === "background") {
        // Slow down polling when backgrounded
        startPolling();
      }
    });

    return () => {
      sub.remove();
    };
  }, [isAuthenticated, refresh, startPolling]);

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        lastFetchedAt,
        refresh,
        startPolling,
        stopPolling,
        isPolling,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

// ============================================
// HOOK
// ============================================

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error(
      "useNotifications must be used within a NotificationProvider",
    );
  }
  return ctx;
};

export default NotificationContext;
