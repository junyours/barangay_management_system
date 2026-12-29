// src/services/DataCacheService.ts
//
// Per-user, per-role read cache backed by AsyncStorage.
// Writes still go through the API; this layer only serves reads.
// Cache keys are namespaced by user id so switching accounts
// doesn't leak another user's data.

import AsyncStorage from "@react-native-async-storage/async-storage";
import api from "../api/client";
import householdsApi from "../api/households";
import residentApi from "../api/residents";

// ---------------------------------------------------------------
// Types
// ---------------------------------------------------------------

interface CacheEntry<T> {
  data: T;
  cachedAt: number;
}

const CACHE_PREFIX = "@bhw_cache:";
const DEFAULT_TTL_MS = 1000 * 60 * 60 * 24; // 24h — "stale is better than nothing"

// ---------------------------------------------------------------
// Service
// ---------------------------------------------------------------

class DataCacheService {
  private userId: number | null = null;
  private memory: Map<string, CacheEntry<any>> = new Map();

  /** Bind the cache to a user. Call this after login. */
  async setUser(userId: number | null) {
    this.userId = userId;
    this.memory.clear();
  }

  private key(name: string): string {
    return `${CACHE_PREFIX}${this.userId ?? "anon"}:${name}`;
  }

  // -------------------------------------------------------------
  // Basic read/write
  // -------------------------------------------------------------

  async write<T>(name: string, data: T): Promise<void> {
    const entry: CacheEntry<T> = { data, cachedAt: Date.now() };
    this.memory.set(name, entry);
    try {
      await AsyncStorage.setItem(this.key(name), JSON.stringify(entry));
    } catch (error) {
      console.warn(`[DataCache] write failed for ${name}:`, error);
    }
  }

  async read<T>(name: string, ttlMs = DEFAULT_TTL_MS): Promise<T | null> {
    // 1. Memory hit first
    const mem = this.memory.get(name);
    if (mem && Date.now() - mem.cachedAt < ttlMs) {
      return mem.data as T;
    }

    // 2. Disk
    try {
      const raw = await AsyncStorage.getItem(this.key(name));
      if (!raw) return null;
      const parsed: CacheEntry<T> = JSON.parse(raw);
      if (Date.now() - parsed.cachedAt > ttlMs) {
        // Stale but still better than nothing for offline use.
        return parsed.data as T;
      }
      this.memory.set(name, parsed);
      return parsed.data as T;
    } catch (error) {
      console.warn(`[DataCache] read failed for ${name}:`, error);
      return null;
    }
  }

  async readEntry<T>(
    name: string,
  ): Promise<{ data: T; cachedAt: number } | null> {
    const mem = this.memory.get(name);
    if (mem) return mem as CacheEntry<T>;

    try {
      const raw = await AsyncStorage.getItem(this.key(name));
      if (!raw) return null;
      const parsed: CacheEntry<T> = JSON.parse(raw);
      this.memory.set(name, parsed);
      return parsed;
    } catch {
      return null;
    }
  }

  async clear(): Promise<void> {
    this.memory.clear();
    try {
      const keys = await AsyncStorage.getAllKeys();
      const mine = keys.filter((k) => k.startsWith(CACHE_PREFIX));
      if (mine.length) await AsyncStorage.multiRemove(mine);
    } catch (error) {
      console.warn("[DataCache] clear failed:", error);
    }
  }

  // -------------------------------------------------------------
  // Prefetch
  // -------------------------------------------------------------

  /**
   * Fetch the BHW working set from the network and store it.
   * Failures are logged but don't throw — one bad endpoint
   * shouldn't block the whole prefetch.
   */
  async prefetchBHW(userId: number): Promise<void> {
    const tasks: { name: string; run: () => Promise<any> }[] = [
      {
        name: "households",
        run: () => householdsApi.getHouseholds(),
      },
      {
        name: "residents",
        run: async () => {
          const res = await residentApi.getAll();
          const payload = res?.data?.data ?? res?.data ?? res ?? [];
          return Array.isArray(payload) ? payload : [];
        },
      },
      {
        name: "zones",
        run: () => householdsApi.getZones(),
      },
      {
        name: "foodProductionTypes",
        run: () => householdsApi.getFoodProductionTypes(),
      },
      {
        name: "censusStats",
        run: () => householdsApi.getStats(),
      },
      {
        name: "recentActivity",
        run: async () => {
          const res = await api.get(`/activity-logs/encoder/${userId}`);
          const payload = res?.data?.data ?? res?.data ?? res ?? [];
          return Array.isArray(payload) ? payload : [];
        },
      },
    ];

    await Promise.allSettled(
      tasks.map(async ({ name, run }) => {
        try {
          const data = await run();
          await this.write(name, data);
        } catch (error) {
          console.warn(`[DataCache] prefetch ${name} failed:`, error);
        }
      }),
    );
  }

  /**
   * Refresh a single cache key from its source. Used by screens
   * when they want to update in the background.
   */
  async refresh(name: string): Promise<void> {
    switch (name) {
      case "households":
        return this.write("households", await householdsApi.getHouseholds());
      case "zones":
        return this.write("zones", await householdsApi.getZones());
      case "foodProductionTypes":
        return this.write(
          "foodProductionTypes",
          await householdsApi.getFoodProductionTypes(),
        );
      case "censusStats":
        return this.write("censusStats", await householdsApi.getStats());
      case "residents": {
        const res = await residentApi.getAll();
        const payload = res?.data?.data ?? res?.data ?? res ?? [];
        return this.write(
          "residents",
          Array.isArray(payload) ? payload : [],
        );
      }
      default:
        throw new Error(`No refresher registered for cache key "${name}"`);
    }
  }
}

export default new DataCacheService();