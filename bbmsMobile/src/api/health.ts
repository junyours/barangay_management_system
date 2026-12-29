import api from "./client";

export interface MaternalProfile {
  id: number;
  resident_id: number;
  pregnancy_status: "pregnant" | "postpartum" | "terminated";
  expected_delivery_date: string | null;
  last_checkup_date: string | null;
  family_planning: boolean;
  remarks: string | null;
  resident?: {
    id: number;
    full_name: string;
  };
}

export interface NutritionAssessment {
  id: number;
  participant_id: number;
  assessment_date: string;
  weight: number;
  height: number;
  bmi: number | null;
  nutrition_status: string | null;
  weight_for_age_status: string | null;
  height_for_age_status: string | null;
  weight_for_height_status: string | null;
  remarks: string | null;
  encoded_by: number;
}

export interface Program {
  id: number;
  programs: string;
  description: string | null;
  start_date: string;
  end_date: string;
  program_type: "nutrition" | "drug" | "sexual_health" | "maternal" | "other";
  status: "planned" | "ongoing" | "completed" | "cancelled";
  budget: number | null;
  target_beneficiaries: number | null;
  location: string | null;
  implementing_agency: string | null;
  participants_count?: number;
}

export interface ProgramParticipant {
  id: number;
  program_id: number;
  resident_id: number;
  enrolled_at: string | null;
  status: "active" | "inactive" | "completed" | "dropped";
  notes: string | null;
  resident?: {
    id: number;
    full_name: string;
  };
}

export interface ZoneStat {
  zone_id: number;
  zone_name: string;
  population: number;
  households: number;
  geotagged: number;
  health_concerns: {
    pregnant: number;
    underweight: number;
    breastfeeding: number;
  };
  gender_distribution: {
    male: number;
    female: number;
  };
  age_distribution: {
    "0-12": number;
    "13-18": number;
    "19-35": number;
    "36-60": number;
    "60+": number;
  };
}

export const healthApi = {

  // Maternal Profiles
  getMaternal: async (params?: {
    pregnancy_status?: string;
  }): Promise<MaternalProfile[]> => {
    const response = await api.get("/health/maternal", { params });
    return response.data.data;
  },

  createMaternal: async (
    data: Partial<MaternalProfile>,
  ): Promise<MaternalProfile> => {
    const response = await api.post("/health/maternal", data);
    return response.data.data;
  },

  updateMaternal: async (
    id: number,
    data: Partial<MaternalProfile>,
  ): Promise<MaternalProfile> => {
    const response = await api.put(`/health/maternal/${id}`, data);
    return response.data.data;
  },

  deleteMaternal: async (id: number): Promise<void> => {
    await api.delete(`/health/maternal/${id}`);
  },

  // Nutrition Assessments
  getNutritionAssessments: async (params?: {
    participant_id?: number;
  }): Promise<NutritionAssessment[]> => {
    const response = await api.get("/health/nutrition/assessments", { params });
    return response.data.data;
  },

  createNutritionAssessment: async (
    data: Partial<NutritionAssessment>,
  ): Promise<NutritionAssessment> => {
    const response = await api.post("/health/nutrition/assessments", data);
    return response.data.data;
  },

  updateNutritionAssessment: async (
    id: number,
    data: Partial<NutritionAssessment>,
  ): Promise<NutritionAssessment> => {
    const response = await api.put(`/health/nutrition/assessments/${id}`, data);
    return response.data.data;
  },

  deleteNutritionAssessment: async (id: number): Promise<void> => {
    await api.delete(`/health/nutrition/assessments/${id}`);
  },

  // Programs
  getPrograms: async (params?: {
    status?: string;
    type?: string;
  }): Promise<Program[]> => {
    const response = await api.get("/health/programs", { params });
    return response.data.data;
  },

  getProgram: async (
    id: number,
  ): Promise<Program & { participants: ProgramParticipant[] }> => {
    const response = await api.get(`/health/programs/${id}`);
    return response.data.data;
  },

  createProgram: async (data: Partial<Program>): Promise<Program> => {
    const response = await api.post("/health/programs", data);
    return response.data.data;
  },

  updateProgram: async (
    id: number,
    data: Partial<Program>,
  ): Promise<Program> => {
    const response = await api.put(`/health/programs/${id}`, data);
    return response.data.data;
  },

  deleteProgram: async (id: number): Promise<void> => {
    await api.delete(`/health/programs/${id}`);
  },

  // Zone Statistics
  getZoneStatistics: async (): Promise<ZoneStat[]> => {
    const response = await api.get("/health/zone-statistics");
    return response.data.data;
  },

  // Reports
  generateReport: async (data: {
    demographics: string[];
    report_type: string;
  }): Promise<{
    title: string;
    generated_at: string;
    total: number;
    data: any[];
    summary: any;
  }> => {
    const response = await api.post("/health/reports/generate", data);
    return response.data.data;
  },

  // Demographic Filters
  getDemographicFilters: async (): Promise<any> => {
    const response = await api.get("/health/demographic-filters");
    return response.data.data;
  },

  // View Records
  getRecords: async (params?: {
    search?: string;
    filter?: string;
  }): Promise<any[]> => {
    const response = await api.get("/health/records", { params });
    return response.data.data;
  },

  getStats: async (): Promise<{
    totalResidents: number;
    pregnant: number;
    breastfeeding: number;
    underweight: number;
    zones: number;
    coverage: number;
  }> => {
    try {
      const response = await api.get("/health/stats");
      console.log("Health stats API response:", response);

      // Handle different response formats
      if (response.data && response.data.data) {
        return response.data.data;
      }
      if (response.data) {
        return response.data;
      }
      // Return default values if response is empty
      return {
        totalResidents: 0,
        pregnant: 0,
        breastfeeding: 0,
        underweight: 0,
        zones: 0,
        coverage: 0,
      };
    } catch (error) {
      console.error("Error fetching health stats:", error);
      // Return default values on error
      return {
        totalResidents: 0,
        pregnant: 0,
        breastfeeding: 0,
        underweight: 0,
        zones: 0,
        coverage: 0,
      };
    }
  },
};

export default healthApi;
