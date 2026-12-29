// src/api/households.ts

import api from "./client";

// ============================================
// TYPES
// ============================================

export interface HouseholdEnvironment {
  id?: number;
  household_census_id?: number;
  toilet_type: string;
  water_source: string;
  garbage_disposal: string;
  tenure_status: string;
  couple_practices_family_planning: boolean | number;
  uses_iodized_salt: string;
  OSY_count: number;
  ISY_count: number;
  type_of_dwelling_unit: string;
  /** null / undefined = not recorded */
  has_electricity?: boolean | number | null;
}

export interface FoodProductionType {
  id: number;
  name: string;
}

/** A census record as returned inside GET /census/households/{id} */
export interface HouseholdCensusSummary {
  id: number;
  household_id?: number;
  census_year: number;
  census_date: string;
  monthly_income: number | string | null;
  data_status?: "Saved" | "Pending" | "Approved" | "Rejected" | string;
  // Laravel serialises the `householdEnvironment` relation in snake_case
  household_environment?: HouseholdEnvironment | null;
  food_production_types?: FoodProductionType[];
}

export interface Household {
  id: number;
  address_id: number;
  household_tracking_number: string;
  household_number: string;
  status?: "active" | "pending" | "inactive" | string;
  /** Link printed in the household QR (appended by the Household model) */
  qr_url?: string | null;
  address: {
    id: number;
    zone: number;
    street: string;
    barangay_zone?: {
      id: number;
      name: string;
    };
    barangayZone?: {
      id: number;
      name: string;
    };
  };
  residents: Array<{
    id: number;
    full_name?: string;
    first_name?: string;
    last_name?: string;
    gender?: string;
    pivot: {
      relationship_to_household: string;
      is_primary: boolean | number;
      status: string;
    };
  }>;
  census_records?: HouseholdCensusSummary[];
  censusRecords?: HouseholdCensusSummary[];
  geotag?: {
    id: number;
    household_id: number;
    latitude: number | string;
    longitude: number | string;
    captured_at: string;
    qr_code?: string | null;
    qr_data?: string | null;
    qr_generated_at?: string | null;
  } | null;
}

export interface HouseholdCensusRecord {
  id: number;
  household_id: number;
  census_year: number;
  census_date: string;
  monthly_income: number | null;
  data_status: string;
  encoded_by: number;
  // NOTE: the API key is `household_environment` (snake_case of the
  // `householdEnvironment` relation). `environment` was never returned.
  household_environment?: HouseholdEnvironment | null;
  food_production_types?: FoodProductionType[];
}

export interface CensusData {
  zone: number;
  street: string;
  household_number: string;
  household_tracking_number: string;
  census_year: number;
  census_date: string;
  monthly_income?: number;
  toilet_type?: string;
  water_source?: string;
  garbage_disposal?: string;
  tenure_status?: string;
  couple_practices_family_planning?: boolean;
  uses_iodized_salt?: string;
  OSY_count?: number;
  ISY_count?: number;
  type_of_dwelling_unit?: string;
  has_electricity?: boolean | null;
  food_production_type_ids?: number[];
  residents: Array<{
    id: number;
    relationship_to_household: string;
    is_primary: boolean;
  }>;
}

// ============================================
// API
// ============================================

export const householdsApi = {
  // --------------------------------------------
  // Get all households
  // --------------------------------------------
  getHouseholds: async (): Promise<Household[]> => {
    const response = await api.get("/census/households");
    const payload = response?.data?.data ?? response?.data ?? response;
    return Array.isArray(payload) ? payload : [];
  },

  // Alias
  getHouseholdsMobile: async (): Promise<Household[]> => {
    const response = await api.get("/census/households");
    const payload = response?.data?.data ?? response?.data ?? response;
    return Array.isArray(payload) ? payload : [];
  },

  // --------------------------------------------
  // Get single household detail
  // --------------------------------------------
  getHouseholdDetail: async (id: number): Promise<Household> => {
    try {
      const response = await api.get(`/census/households/${id}`);
      const payload = response?.data?.data ?? response?.data ?? response;
      return payload as Household;
    } catch (error: any) {
      console.error("Get household detail API error:", error);
      throw error;
    }
  },

  // --------------------------------------------
  // ✅ Search household by number/tracking
  // Returns a SINGLE household (or null)
  // --------------------------------------------
  getHouseholdByNumber: async (number: string): Promise<Household | null> => {
    try {
      const trimmed = number.trim();
      if (!trimmed) return null;

      const response = await api.get(
        `/census/households/search?number=${encodeURIComponent(trimmed)}`,
      );

      console.log("🔍 Search API raw response:", response?.data);

      // API returns: { success, message, data: [ ...households ] }
      const payload = response?.data?.data ?? response?.data ?? response;

      // Normalize to array
      const list: any[] = Array.isArray(payload)
        ? payload
        : payload && typeof payload === "object"
          ? [payload]
          : [];

      if (list.length === 0) {
        return null;
      }

      // Prefer exact match on household_number
      const query = trimmed.toLowerCase();
      const exact = list.find(
        (h) =>
          String(h?.household_number ?? "").toLowerCase() === query ||
          String(h?.household_tracking_number ?? "").toLowerCase() === query,
      );

      return (exact ?? list[0]) as Household;
    } catch (error: any) {
      if (error.response?.status === 404) {
        return null;
      }
      console.error("getHouseholdByNumber error:", error);
      throw error;
    }
  },

  // --------------------------------------------
  // Create household
  // --------------------------------------------
  createHousehold: async (data: Partial<Household>): Promise<Household> => {
    const response = await api.post("/census/households", data);
    const payload = response?.data?.data ?? response?.data ?? response;
    return payload as Household;
  },

  // --------------------------------------------
  // Update household
  // --------------------------------------------
  updateHousehold: async (
    id: number,
    data: Partial<Household>,
  ): Promise<Household> => {
    const response = await api.put(`/census/households/${id}`, data);
    const payload = response?.data?.data ?? response?.data ?? response;
    return payload as Household;
  },

  // --------------------------------------------
  // Delete household
  // --------------------------------------------
  deleteHousehold: async (id: number): Promise<void> => {
    await api.delete(`/census/households/${id}`);
  },

  // --------------------------------------------
  // Census records
  // --------------------------------------------
  getCensusRecords: async (): Promise<HouseholdCensusRecord[]> => {
    const response = await api.get("/census/records");
    const payload = response?.data?.data ?? response?.data ?? response;
    return Array.isArray(payload) ? payload : [];
  },

  getCensusRecord: async (id: number): Promise<HouseholdCensusRecord> => {
    const response = await api.get(`/census/records/${id}`);
    const payload = response?.data?.data ?? response?.data ?? response;
    return payload as HouseholdCensusRecord;
  },

  createCensusRecord: async (
    data: CensusData,
  ): Promise<{ household_id: number; census_id: number }> => {
    const response = await api.post("/census/add-record", data);
    const payload = response?.data?.data ?? response?.data ?? response;
    return payload;
  },

  // --------------------------------------------
  // Food production types
  // --------------------------------------------
  getFoodProductionTypes: async (): Promise<{ id: number; name: string }[]> => {
    const response = await api.get("/census/food-production-types");
    const payload = response?.data?.data ?? response?.data ?? response;
    return Array.isArray(payload) ? payload : [];
  },

  // --------------------------------------------
  // Zones
  // --------------------------------------------
  getZones: async (): Promise<{ id: number; name: string }[]> => {
    const response = await api.get("/barangay-zones");
    const payload = response?.data?.data ?? response?.data ?? response;
    return Array.isArray(payload) ? payload : [];
  },

  // --------------------------------------------
  // Census stats
  // --------------------------------------------
  getStats: async (): Promise<{
    totalResidents: number;
    totalHouseholds: number;
    pendingCensus: number;
    geotagged: number;
  }> => {
    const response = await api.get("/census/stats");
    const payload = response?.data?.data ?? response?.data ?? response;
    return {
      totalResidents: payload?.totalResidents ?? 0,
      totalHouseholds: payload?.totalHouseholds ?? 0,
      pendingCensus: payload?.pendingCensus ?? 0,
      geotagged: payload?.geotagged ?? 0,
    };
  },

  // --------------------------------------------
  // ✅ Geotag household (create or update)
  // --------------------------------------------
  geotagHousehold: async (data: {
    household_id: number;
    latitude: number;
    longitude: number;
    captured_at?: string;
  }): Promise<any> => {
    const response = await api.post("/geo/mark-house", data);
    // Return full wrapped response so caller can access data.data
    return response.data;
  },

  // --------------------------------------------
  // Get geotags
  // --------------------------------------------
  getHouseholdGeotags: async (): Promise<any[]> => {
    const response = await api.get("/geo/houses");
    const payload = response?.data?.data ?? response?.data ?? response;
    return Array.isArray(payload) ? payload : [];
  },

  getGeotagByHousehold: async (householdId: number): Promise<any> => {
    const response = await api.get(`/geo/houses/household/${householdId}`);
    const payload = response?.data?.data ?? response?.data ?? response;
    return payload;
  },

  // --------------------------------------------
  // Survey
  // --------------------------------------------
  submitSurvey: async (data: {
    household_id: string | number;
    answers: Record<string, any>;
    completed_at: string;
  }): Promise<any> => {
    const response = await api.post("/census/survey", data);
    const payload = response?.data?.data ?? response?.data ?? response;
    return payload;
  },

  // --------------------------------------------
  // Zone leader helpers
  // --------------------------------------------
  getHouseholdsForZoneLeader: async (): Promise<any> => {
    try {
      const response = await api.get("/zone/households");
      return response.data;
    } catch (error: any) {
      console.error("Get households for zone leader API error:", error);
      return { data: [] };
    }
  },

  getCensusStatsForZoneLeader: async (): Promise<any> => {
    try {
      const response = await api.get("/zone/census/stats");
      const payload = response?.data?.data ?? response?.data ?? response;
      return {
        totalResidents: payload?.totalResidents ?? 0,
        totalHouseholds: payload?.totalHouseholds ?? 0,
        pendingCensus: payload?.pendingCensus ?? 0,
        geotagged: payload?.geotagged ?? 0,
      };
    } catch (error: any) {
      console.error("Get census stats for zone leader API error:", error);
      return {
        totalResidents: 0,
        totalHouseholds: 0,
        pendingCensus: 0,
        geotagged: 0,
      };
    }
  },
};

export default householdsApi;
