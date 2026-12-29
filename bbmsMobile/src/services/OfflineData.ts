// src/services/OfflineData.ts
//
// 1. prefetchAll()  -> call every BHW GET endpoint while online and store it.
// 2. OfflineData.*  -> what screens call instead of the API. Online: live call
//                      (and refresh cache). Offline: read cache, NO network call.
// 3. LocalCache.*   -> patch the cache when the user saves something offline,
//                      so the new data shows up immediately.

import api from "../api/client";
import householdApi from "../api/households";
import healthApi from "../api/health";
import DataCacheService from "./DataCacheService";
import { isOnline } from "./network";

// ============================================
// TEMP IDS (things created offline that the server doesn't know yet)
// ============================================
export const TEMP_PREFIX = "__tmp_";
export const newTempId = (kind: string) =>
  `${TEMP_PREFIX}${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
export const isTempId = (id: any) =>
  typeof id === "string" && id.startsWith(TEMP_PREFIX);

// ============================================
// KEYS  ("zones", "households", "censusStats", "recentActivity" match what
// the existing screens already read)
// ============================================
export const KEYS = {
  zones: "zones",
  households: "households",
  foodTypes: "food_production_types",
  stats: "censusStats", // stored as { data: stats }
  activity: "recentActivity",
  geotags: "household_geotags",
  censusRecords: "census_records",
  healthRecords: "health_records",
  healthRecord: (id: number | string) => `health_record_${id}`,
  residents: "residents", // chunked: residents_0, residents_1, ... + residents_meta
  meta: "prefetch_meta",
  householdDetail: (id: number | string) => `household_detail_${id}`,
};

const CHUNK_SIZE = 300; // Android AsyncStorage rows break past ~2MB, so split big lists

const read = <T>(key: string) => DataCacheService.read<T>(key);
const write = (key: string, value: any) => DataCacheService.write(key, value);

const toList = (res: any): any[] => {
  const p = res?.data?.data ?? res?.data ?? res;
  if (Array.isArray(p)) return p;
  if (Array.isArray(p?.data)) return p.data;
  return [];
};

// ============================================
// CHUNKED STORAGE (residents)
// ============================================
const writeChunked = async (base: string, items: any[]) => {
  const chunks = Math.max(1, Math.ceil(items.length / CHUNK_SIZE));
  // write data first, meta last, so a crash mid-write never leaves a broken index
  for (let i = 0; i < chunks; i++) {
    await write(
      `${base}_${i}`,
      items.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
    );
  }
  await write(`${base}_meta`, { chunks, count: items.length });
};

const readChunked = async (base: string): Promise<any[]> => {
  const meta = await read<{ chunks: number }>(`${base}_meta`);
  if (!meta) return [];
  const out: any[] = [];
  for (let i = 0; i < meta.chunks; i++) {
    const part = await read<any[]>(`${base}_${i}`);
    if (part) out.push(...part);
  }
  return out;
};

// ============================================
// FETCH HELPERS
// ============================================
// NOTE: residentApi.getAll() swallows errors and returns { data: [] }.
// We call the client directly here so a failed request can never overwrite
// the cache with an empty list.
const fetchAllResidents = async (): Promise<any[]> => {
  const all: any[] = [];
  let page = 1;
  let last = 1;
  do {
    const res = await api.get("/census/residents", {
      params: { page, per_page: 500 }, // per_page is ignored if the backend doesn't support it
    });
    const body = res?.data;
    all.push(...toList(res));
    last =
      body?.data?.last_page ?? body?.last_page ?? body?.meta?.last_page ?? 1;
    page += 1;
  } while (page <= last);
  return all;
};

const pool = async <T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
) => {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const item = items[i++];
        try {
          await fn(item);
        } catch {
          /* one bad item shouldn't stop the rest */
        }
      }
    }),
  );
};

// ============================================
// PREFETCH ALL
// ============================================
export type PrefetchOptions = { userId?: number | string };
export type PrefetchResult = {
  skipped?: boolean;
  ok: string[];
  failed: string[];
};

const run = async (opts: PrefetchOptions): Promise<PrefetchResult> => {
  if (!isOnline()) return { skipped: true, ok: [], failed: [] };

  const ok: string[] = [];
  const failed: string[] = [];
  const step = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      ok.push(name);
    } catch (e) {
      failed.push(name);
      console.warn(`[prefetch] ${name} failed`, e);
    }
  };

  let households: any[] = [];
  let healthList: any[] = [];

  // A failed step leaves the previous cache untouched (writes only happen after success).
  await Promise.all([
    step("zones", async () => write(KEYS.zones, await householdApi.getZones())),
    step("households", async () => {
      households = await householdApi.getHouseholds();
      await write(KEYS.households, households);
    }),
    step("residents", async () =>
      writeChunked(KEYS.residents, await fetchAllResidents()),
    ),
    step("foodTypes", async () =>
      write(KEYS.foodTypes, await householdApi.getFoodProductionTypes()),
    ),
    step("stats", async () =>
      write(KEYS.stats, { data: await householdApi.getStats() }),
    ),
    step("geotags", async () =>
      write(KEYS.geotags, await householdApi.getHouseholdGeotags()),
    ),
    step("censusRecords", async () =>
      write(KEYS.censusRecords, await householdApi.getCensusRecords()),
    ),
    step("activity", async () => {
      if (!opts.userId) return;
      const res = await api.get(`/activity-logs/encoder/${opts.userId}`);
      const logs = toList(res).sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
      await write(KEYS.activity, logs);
    }),
    step("healthRecords", async () => {
      healthList = toList(await healthApi.getRecords());
      await write(KEYS.healthRecords, healthList);
    }),
  ]);

  // Per-household detail + QR (5 at a time)
  await step("householdDetails", async () => {
    await pool(households, 5, async (h) => {
      const detail = await householdApi.getHouseholdDetail(h.id);
      await write(KEYS.householdDetail(h.id), detail);
    });
  });

  // Per-record health detail (RecordDetail screen)
  await step("healthDetails", async () => {
    await pool(healthList, 5, async (r) => {
      const res = await api.get(`/health/records/${r.id}`);
      await write(KEYS.healthRecord(r.id), res.data?.data ?? res.data);
    });
  });

  await write(KEYS.meta, { lastSync: new Date().toISOString(), failed });
  return { ok, failed };
};

let inFlight: Promise<PrefetchResult> | null = null;
export const prefetchAll = (
  opts: PrefetchOptions = {},
): Promise<PrefetchResult> => {
  if (!inFlight) {
    inFlight = run(opts).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
};

export const getLastPrefetch = () =>
  read<{ lastSync: string; failed: string[] }>(KEYS.meta);

// ============================================
// READ-THROUGH GETTERS (use these in screens)
// ============================================
const live = async <T>(
  key: string,
  fetcher: () => Promise<T>,
  fallback: T,
): Promise<T> => {
  if (isOnline()) {
    try {
      const data = await fetcher();
      write(key, data).catch(() => {});
      return data;
    } catch (e) {
      console.warn(
        `[OfflineData] live fetch failed for ${key}, using cache`,
        e,
      );
    }
  }
  return (await read<T>(key)) ?? fallback;
};

const isTemp = isTempId;

export const OfflineData = {
  getZones: () => live<any[]>(KEYS.zones, () => householdApi.getZones(), []),

  getHouseholds: () =>
    live<any[]>(KEYS.households, () => householdApi.getHouseholds(), []),

  getFoodProductionTypes: () =>
    live<any[]>(
      KEYS.foodTypes,
      () => householdApi.getFoodProductionTypes(),
      [],
    ),

  getStats: async () => {
    if (isOnline()) {
      try {
        const stats = await householdApi.getStats();
        write(KEYS.stats, { data: stats }).catch(() => {});
        return stats;
      } catch {
        /* fall through to cache */
      }
    }
    const c = await read<any>(KEYS.stats);
    return (
      c?.data ?? {
        totalResidents: 0,
        totalHouseholds: 0,
        pendingCensus: 0,
        geotagged: 0,
      }
    );
  },

  getHealthRecords: () =>
    live<any[]>(
      KEYS.healthRecords,
      async () => toList(await healthApi.getRecords()),
      [],
    ),

  getHealthRecord: async (id: number | string): Promise<any | null> => {
    if (isOnline()) {
      try {
        const res = await api.get(`/health/records/${id}`);
        const rec = res.data?.data ?? res.data;
        write(KEYS.healthRecord(id), rec).catch(() => {});
        return rec;
      } catch {
        /* fall through to cache */
      }
    }
    const cached = await read<any>(KEYS.healthRecord(id));
    if (cached) return cached;
    const list = (await read<any[]>(KEYS.healthRecords)) ?? [];
    return list.find((r) => String(r.id) === String(id)) ?? null;
  },

  getGeotags: () =>
    live<any[]>(KEYS.geotags, () => householdApi.getHouseholdGeotags(), []),

  getCensusRecords: () =>
    live<any[]>(KEYS.censusRecords, () => householdApi.getCensusRecords(), []),

  getHouseholdDetail: async (id: number | string): Promise<any | null> => {
    if (isOnline() && !isTemp(id)) {
      try {
        const d = await householdApi.getHouseholdDetail(Number(id));
        write(KEYS.householdDetail(id), d).catch(() => {});
        return d;
      } catch (e) {
        console.warn("[OfflineData] detail fetch failed, using cache", e);
      }
    }
    const cached = await read<any>(KEYS.householdDetail(id));
    if (cached) return cached;
    const list = (await read<any[]>(KEYS.households)) ?? [];
    return list.find((h) => String(h.id) === String(id)) ?? null;
  },

  /** Online: server search. Offline (or on failure): search the local copy. */
  searchResidents: async (query: string): Promise<any[]> => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    if (isOnline()) {
      try {
        const res = await api.get("/census/residents", {
          params: { search: query },
        });
        return toList(res);
      } catch {
        /* fall through to local */
      }
    }

    const all = await readChunked(KEYS.residents);
    return all
      .filter((r) =>
        [r.first_name, r.middle_name, r.last_name, r.full_name, r.phone_number]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q),
      )
      .slice(0, 50);
  },
};

// ============================================
// LOCAL CACHE PATCHING (for things saved while offline)
// ============================================
const patchHousehold = async (
  householdId: number | string,
  fn: (h: any) => any,
) => {
  const patch = (h: any) => (String(h.id) === String(householdId) ? fn(h) : h);
  const list = await read<any[]>(KEYS.households);
  if (list) await write(KEYS.households, list.map(patch));
  const detail = await read<any>(KEYS.householdDetail(householdId));
  if (detail) await write(KEYS.householdDetail(householdId), fn(detail));
};

export const LocalCache = {
  /** Make a resident created offline searchable right away. */
  addResident: async (resident: any) => {
    const all = await readChunked(KEYS.residents);
    await writeChunked(KEYS.residents, [resident, ...all]);
  },

  /** Show a resident inside a household right away (list + detail). */
  linkResidentToHousehold: async (
    householdId: number | string,
    resident: any,
    relationship: string,
    isPrimary: boolean,
  ) => {
    const pivot = {
      relationship_to_household: relationship,
      is_primary: isPrimary,
      status: "active",
    };
    await patchHousehold(householdId, (h) => ({
      ...h,
      residents: [
        ...(h.residents ?? []).filter(
          (r: any) => String(r.id) !== String(resident.id),
        ),
        { ...resident, pivot },
      ],
    }));
  },

  unlinkResident: async (
    householdId: number | string,
    residentId: number | string,
  ) => {
    await patchHousehold(householdId, (h) => ({
      ...h,
      residents: (h.residents ?? []).filter(
        (r: any) => String(r.id) !== String(residentId),
      ),
    }));
  },

  updateHousehold: async (householdId: number | string, data: any) => {
    await patchHousehold(householdId, (h) => ({
      ...h,
      household_number: data.household_number ?? h.household_number,
      household_tracking_number:
        data.household_tracking_number ?? h.household_tracking_number,
      address: {
        ...(h.address ?? {}),
        ...(data.zone !== undefined ? { zone: data.zone } : {}),
        ...(data.street !== undefined ? { street: data.street } : {}),
        ...(data.subdivision !== undefined
          ? { subdivision: data.subdivision }
          : {}),
      },
    }));
  },

  setGeotag: async (householdId: number | string, geotag: any) => {
    await patchHousehold(householdId, (h) => ({ ...h, geotag }));
  },

  /** Show a household created offline in the list. Give it an id from newTempId('household'). */
  addHousehold: async (household: any) => {
    const list = (await read<any[]>(KEYS.households)) ?? [];
    await write(KEYS.households, [{ residents: [], ...household }, ...list]);
  },
};
