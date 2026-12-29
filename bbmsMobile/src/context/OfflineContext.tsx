// src/context/OfflineContext.tsx

import React, {
  createContext,
  useState,
  useEffect,
  useContext,
  useRef,
  useCallback,
} from "react";
import NetInfo from "@react-native-community/netinfo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import api from "../api/client";

const QUEUE_KEY = "offline_queue";
const IDMAP_KEY = "offline_id_map";

export interface OfflineItem {
  id: string;
  endpoint: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  data: any;
  timestamp: string;
  retryCount: number;
  /** e.g. "__tmp_resident_123". The real id from the server response is saved
   *  under this name, and later queue items that use it get the real id. Use newTempId(). */
  tempId?: string;
  lastError?: string;
}

interface OfflineContextType {
  isConnected: boolean;
  isOffline: boolean;
  pendingSync: boolean;
  queue: OfflineItem[];
  addToQueue: (
    item: Omit<OfflineItem, "id" | "timestamp" | "retryCount" | "lastError">,
  ) => Promise<void>;
  syncData: () => Promise<void>;
  getQueue: () => Promise<OfflineItem[]>;
  clearQueue: () => Promise<void>;
  removeFromQueue: (id: string) => Promise<void>;
  getItemCount: () => number;
  /** temp id -> real id once synced (returns the input unchanged if not synced yet) */
  resolveId: <T>(id: T) => T | number;
}

const OfflineContext = createContext<OfflineContextType | undefined>(undefined);

const hasUnresolved = (v: any) => JSON.stringify(v ?? "").includes("__tmp_");

export const OfflineProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isConnected, setIsConnected] = useState(true);
  const [pendingSync, setPendingSync] = useState(false);
  const [queue, setQueue] = useState<OfflineItem[]>([]);

  const queueRef = useRef<OfflineItem[]>([]);
  const idMapRef = useRef<Record<string, number>>({});
  const syncPromiseRef = useRef<Promise<void> | null>(null);

  // Load persisted queue exactly once, before anything can read it.
  const readyRef = useRef<Promise<void> | null>(null);
  if (readyRef.current === null) {
    readyRef.current = (async () => {
      try {
        const q = await AsyncStorage.getItem(QUEUE_KEY);
        const m = await AsyncStorage.getItem(IDMAP_KEY);
        if (q) queueRef.current = JSON.parse(q);
        if (m) idMapRef.current = JSON.parse(m);
      } catch (e) {
        console.error("Error loading offline queue:", e);
      }
    })();
  }

  const saveQueue = useCallback(async (next: OfflineItem[]) => {
    queueRef.current = next;
    setQueue(next);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  }, []);

  const addToQueue: OfflineContextType["addToQueue"] = async (item) => {
    await readyRef.current;
    const newItem: OfflineItem = {
      ...item,
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      retryCount: 0,
    };
    await saveQueue([...queueRef.current, newItem]);
  };

  const removeFromQueue = async (id: string) => {
    await readyRef.current;
    await saveQueue(queueRef.current.filter((i) => i.id !== id));
  };

  const clearQueue = async () => {
    await AsyncStorage.multiRemove([QUEUE_KEY, IDMAP_KEY]);
    queueRef.current = [];
    idMapRef.current = {};
    setQueue([]);
  };

  const getQueue = async () => {
    await readyRef.current;
    return queueRef.current;
  };

  const runSync = useCallback(async () => {
    await readyRef.current;
    if (queueRef.current.length === 0) return;
    const net = await NetInfo.fetch();
    if (!net.isConnected) return;

    setPendingSync(true);
    try {
      let remaining = [...queueRef.current];

      for (const item of queueRef.current) {
        // swap temp ids for real ids
        const map = idMapRef.current;
        let endpoint = item.endpoint;
        Object.keys(map).forEach(
          (k) => (endpoint = endpoint.split(k).join(String(map[k]))),
        );
        const data = JSON.parse(JSON.stringify(item.data ?? null), (_k, v) =>
          typeof v === "string" && map[v] !== undefined ? map[v] : v,
        );

        // A dependency hasn't synced yet: skip, keep for next time
        if (hasUnresolved(data) || hasUnresolved(endpoint)) continue;

        try {
          const res = await api.request({
            url: endpoint,
            method: item.method,
            data,
          });
          if (item.tempId) {
            const body = res?.data;
            const realId = body?.data?.id ?? body?.id;
            if (realId) {
              idMapRef.current[item.tempId] = realId;
              await AsyncStorage.setItem(
                IDMAP_KEY,
                JSON.stringify(idMapRef.current),
              );
            }
          }
          remaining = remaining.filter((i) => i.id !== item.id);
        } catch (err: any) {
          if (!err.response) break; // connection dropped: stop, keep order
          // Server rejected it (validation etc.): keep it and record why
          remaining = remaining.map((i) =>
            i.id === item.id
              ? {
                  ...i,
                  retryCount: i.retryCount + 1,
                  lastError:
                    err.response?.data?.message ||
                    `HTTP ${err.response.status}`,
                }
              : i,
          );
        }
      }
      await saveQueue(remaining);
    } finally {
      setPendingSync(false);
    }
  }, [saveQueue]);

  // Concurrent callers share the same in-flight sync and can await it.
  const syncData = useCallback((): Promise<void> => {
    if (!syncPromiseRef.current) {
      syncPromiseRef.current = runSync().finally(() => {
        syncPromiseRef.current = null;
      });
    }
    return syncPromiseRef.current;
  }, [runSync]);

  const syncRef = useRef(syncData);
  syncRef.current = syncData;

  useEffect(() => {
    readyRef.current!.then(() => setQueue(queueRef.current));

    const unsub = NetInfo.addEventListener((state) => {
      const connected =
        !!state.isConnected && state.isInternetReachable !== false;
      setIsConnected(connected);
      if (connected) syncRef.current(); // always the latest syncData
    });
    return () => unsub();
  }, []);

  return (
    <OfflineContext.Provider
      value={{
        isConnected,
        isOffline: !isConnected,
        pendingSync,
        queue,
        addToQueue,
        syncData,
        getQueue,
        clearQueue,
        removeFromQueue,
        getItemCount: () => queueRef.current.length,
        resolveId: (id: any) => idMapRef.current[id] ?? id,
      }}
    >
      {children}
    </OfflineContext.Provider>
  );
};

export const useOffline = () => {
  const ctx = useContext(OfflineContext);
  if (!ctx)
    throw new Error("useOffline must be used within an OfflineProvider");
  return ctx;
};

export default OfflineContext;
