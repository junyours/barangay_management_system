// src/api/residents.ts

import api from "./client";

export interface ResidentProfile {
  id: number;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  phone_number: string | null;
  gender: "Male" | "Female";
  citizenship: string;
  birth_date: string;
  place_of_birth: string;
  civil_status: "Single" | "Married" | "Widow" | "Legally Separated";
  voter_status: "Registered Local" | "Registered_Outside" | "Not Registered";
  occupation: string | null;
  monthly_income: number | null;
  education_attainment: string;
  full_name: string;
  age: number;
  email?: string | null;
  relationship_to_head?: string | null;
  // Vulnerable-sector flags
  PSC_with_disability?: boolean;
  pwd_type?: PwdType | null;
  is_solo_parent?: boolean;
  is_4ps_beneficiary?: boolean;
  is_indigenous?: boolean;
  is_indigent?: boolean;
  vital_status?: "alive" | "deceased" | "decedent" | string;
  household_id?: number | null;
  relationship_to_household?: string | null;
  households?: any[];
}

export type PwdType =
  | "Physical"
  | "Visual"
  | "Hearing"
  | "Speech"
  | "Intellectual"
  | "Psychosocial";

export const PWD_TYPES: PwdType[] = [
  "Physical",
  "Visual",
  "Hearing",
  "Speech",
  "Intellectual",
  "Psychosocial",
];

export interface HouseholdData {
  zone: number;
  street: string;
  household_number: string;
  household_tracking_number: string;
}

export interface CensusData {
  household_id: number;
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

export interface GeotagData {
  household_id: number;
  latitude: number;
  longitude: number;
  captured_at?: string;
}

export interface SurveyData {
  household_id: number;
  answers: Record<string, any>;
  completed_at: string;
}

export interface CertificateRequest {
  certification_type_id: number;
  purpose: string;
  details?: string;
}

export interface Certificate {
  id: number;
  reference_number: string;
  resident_id: number;
  certification_type_id: number;
  purpose: string;
  details: string;
  status:
    | "Pending"
    | "In Review"
    | "Approved"
    | "Ready for Release"
    | "Released"
    | "Rejected"
    | "Cancelled";
  issued_at: string | null;
  expiry_date: string | null;
  file_url: string | null;
  certification_type?: {
    id: number;
    name: string;
    fee: number;
  };
  created_at: string;
}

export interface ComplianceItem {
  id: number;
  name: string;
  description: string;
  zone: string;
  requirement: string;
  penalty: number;
  status: "pending" | "completed" | "overdue";
  due_date: string;
  completed_at: string | null;
}

export interface Penalty {
  id: number;
  reference_number: string;
  reason: string;
  description: string | null;
  amount: number;
  status: "pending" | "paid" | "waived";
  issued_at: string;
  paid_at: string | null;
}

export interface ResidentStats {
  pendingCertificates: number;
  totalPenalties: number;
  notifications: number;
  pendingClearances: number;
  totalCertificates: number;
}

export interface Payment {
  id: number;
  resident_id: number;
  or_number: string;
  amount: number;
  payment_type: string;
  payment_method: "Cash" | "GCash";
  description: string | null;
  status: "pending" | "completed" | "failed";
  paid_at: string | null;
  created_at: string;
}

/* ------------------------------------------------------------------ */
/* Certificate normalization                                          */
/* ------------------------------------------------------------------ */
const normalizeCertificate = (raw: any) => {
  if (!raw || typeof raw !== "object") return raw;

  const type = raw.certification_type ?? raw.certificationType ?? null;

  const feeRaw = raw.fee ?? type?.fee ?? 0;
  const feeNum = typeof feeRaw === "string" ? parseFloat(feeRaw) : feeRaw;

  return {
    ...raw,

    certificate_type: raw.certificate_type ?? type?.name ?? "Certificate",
    certification_type_id: raw.certification_type_id ?? type?.id ?? null,
    certification_type: type,

    fee: Number.isFinite(feeNum) ? feeNum : 0,
    requested_at: raw.requested_at ?? raw.created_at ?? null,

    status:
      typeof raw.status === "string" ? raw.status.toLowerCase() : raw.status,
    status_label: raw.status,

    // ✅ Payment lifecycle
    payment_status: raw.payment_status ?? null,
    payment_reference: raw.payment_reference ?? null,

    // ✅ ZL clearance fields
    zl_clearance_status: raw.zl_clearance_status ?? null,
    zl_clearance_notes: raw.zl_clearance_notes ?? null,
    zl_clearance_date: raw.zl_clearance_date ?? null,
  };
};

export const residentApi = {
  // ============================================
  // STEP 1: REGISTER RESIDENT (BHW only)
  // ============================================

  create: async (data: {
    first_name: string;
    middle_name?: string;
    last_name: string;
    suffix?: string;
    phone_number?: string;
    email?: string | null;
    gender: string;
    citizenship?: string;
    birth_date: string;
    place_of_birth?: string;
    civil_status?: string;
    voter_status?: string;
    occupation?: string;
    monthly_income?: number | null;
    education_attainment?: string;
    relationship_to_head?: string | null;
    PSC_with_disability?: boolean;
    pwd_type?: PwdType | null;
    is_solo_parent?: boolean;
    is_4ps_beneficiary?: boolean;
    is_indigenous?: boolean;
    is_indigent?: boolean;
  }): Promise<any> => {
    try {
      const payload = {
        ...data,
        citizenship: data.citizenship || "Filipino",
        place_of_birth: data.place_of_birth || "Opol, Misamis Oriental",
        civil_status: data.civil_status || "Single",
        voter_status: data.voter_status || "Not Registered",
        education_attainment: data.education_attainment || "N/A",
      };

      const response = await api.post("/census/resident", payload);
      console.log("Create resident response:", response);
      return response.data;
    } catch (error: any) {
      console.error("Create resident API error:", error);
      throw error;
    }
  },

  // ============================================
  // STEP 2: RESIDENT CRUD (BHW)
  // ============================================

  getAll: async (params?: { search?: string; page?: number }): Promise<any> => {
    try {
      const response = await api.get("/census/residents", { params });
      return response.data;
    } catch (error: any) {
      console.error("Get all residents API error:", error);
      return { data: [] };
    }
  },

  getById: async (id: number): Promise<any> => {
    try {
      const response = await api.get(`/census/residents/${id}`);
      return response.data;
    } catch (error: any) {
      console.error("Get resident by ID API error:", error);
      throw error;
    }
  },

  update: async (id: number, data: Partial<ResidentProfile>): Promise<any> => {
    try {
      const response = await api.put(`/census/residents/${id}`, data);
      return response.data;
    } catch (error: any) {
      console.error("Update resident API error:", error);
      throw error;
    }
  },

  delete: async (id: number): Promise<void> => {
    try {
      await api.delete(`/census/residents/${id}`);
    } catch (error: any) {
      console.error("Delete resident API error:", error);
      throw error;
    }
  },

  getByEncoder: async (userId: number): Promise<any> => {
    try {
      const response = await api.get(`/census/residents/encoder/${userId}`);
      return response.data;
    } catch (error: any) {
      console.error("Get residents by encoder API error:", error);
      throw error;
    }
  },

  // ============================================
  // STEP 3: HOUSEHOLD MANAGEMENT (BHW)
  // ============================================

  createHousehold: async (data: HouseholdData): Promise<any> => {
    try {
      const response = await api.post("/census/households", data);
      return response.data;
    } catch (error: any) {
      console.error("Create household API error:", error);
      throw error;
    }
  },

  updateHousehold: async (
    id: number,
    data: Partial<HouseholdData>,
  ): Promise<any> => {
    try {
      const response = await api.put(`/census/households/${id}`, data);
      return response.data;
    } catch (error: any) {
      console.error("Update household API error:", error);
      throw error;
    }
  },

  addResidentToHousehold: async (data: {
    resident_id: number;
    household_id: number;
    relationship_to_household: string;
    is_primary: boolean;
  }): Promise<any> => {
    try {
      const response = await api.post("/census/households/add-resident", data);
      return response.data;
    } catch (error: any) {
      console.error("Add resident to household API error:", error);
      throw error;
    }
  },

  removeResidentFromHousehold: async (data: {
    resident_id: number;
    household_id: number;
  }): Promise<any> => {
    try {
      const response = await api.post(
        "/census/households/remove-resident",
        data,
      );
      return response.data;
    } catch (error: any) {
      console.error("Remove resident from household API error:", error);
      throw error;
    }
  },

  getHouseholds: async (): Promise<any> => {
    try {
      const response = await api.get("/census/households");
      return response.data;
    } catch (error: any) {
      console.error("Get households API error:", error);
      return { data: [] };
    }
  },

  // ============================================
  // STEP 4: HOUSEHOLD SURVEY / CENSUS (BHW)
  // ============================================

  submitCensus: async (data: CensusData): Promise<any> => {
    try {
      const response = await api.post("/census/add-record", data);
      return response.data;
    } catch (error: any) {
      console.error("Submit census API error:", error);
      throw error;
    }
  },

  submitSurvey: async (data: SurveyData): Promise<any> => {
    try {
      const response = await api.post("/census/survey", data);
      return response.data;
    } catch (error: any) {
      console.error("Submit survey API error:", error);
      throw error;
    }
  },

  // ============================================
  // STEP 5: GEOTAGGING (BHW)
  // ============================================

  geotagHousehold: async (data: GeotagData): Promise<any> => {
    try {
      const response = await api.post("/geo/mark-house", data);
      return response.data;
    } catch (error: any) {
      console.error("Geotag household API error:", error);
      throw error;
    }
  },

  getGeotagByHousehold: async (householdId: number): Promise<any> => {
    try {
      const response = await api.get(`/geo/houses/household/${householdId}`);
      return response.data;
    } catch (error: any) {
      console.error("Get geotag API error:", error);
      throw error;
    }
  },

  // ============================================
  // STEP 6: ZONE LEADER APPROVAL
  // ============================================

  submitForApproval: async (data: {
    resident_id: number;
    household_id: number;
    notes?: string;
  }): Promise<any> => {
    try {
      const response = await api.post("/registrations/submit", data);
      return response.data;
    } catch (error: any) {
      console.error("Submit for approval API error:", error);
      throw error;
    }
  },

  checkApprovalStatus: async (residentId: number): Promise<any> => {
    try {
      const response = await api.get(
        `/zone/registrations/status/${residentId}`,
      );
      return response.data;
    } catch (error: any) {
      console.error("Check approval status API error:", error);
      return {
        data: {
          data: {
            resident_id: residentId,
            status: "pending",
            message: "Status check failed, please try again later.",
          },
        },
      };
    }
  },

  downloadCertificate: async (id: number): Promise<any> => {
    try {
      const response = await api.get(`/resident/certificates/${id}/download`, {
        responseType: "blob",
      });
      return response;
    } catch (error: any) {
      console.error("Download certificate error:", error);
      throw error;
    }
  },

  getPendingRegistrations: async (): Promise<any> => {
    try {
      const response = await api.get("/zone/registrations/pending");
      return response.data;
    } catch (error: any) {
      console.error("Get pending registrations API error:", error);
      return { data: [] };
    }
  },

  approveRegistration: async (id: number): Promise<any> => {
    try {
      const response = await api.post(`/zone/registrations/${id}/approve`);
      return response.data;
    } catch (error: any) {
      console.error("Approve registration API error:", error);
      throw error;
    }
  },

  rejectRegistration: async (
    id: number,
    data: { reason: string },
  ): Promise<any> => {
    try {
      const response = await api.post(`/zone/registrations/${id}/reject`, data);
      return response.data;
    } catch (error: any) {
      console.error("Reject registration API error:", error);
      throw error;
    }
  },

  // ============================================
  // STEP 7: QR CODE GENERATION (BHW)
  // ============================================

  generateQRCode: async (householdId: number): Promise<any> => {
    try {
      const response = await api.post(`/qr/generate/${householdId}`);
      return response.data;
    } catch (error: any) {
      console.error("Generate QR code API error:", error);
      throw error;
    }
  },

  getQRCode: async (householdId: number): Promise<any> => {
    try {
      const response = await api.get(`/qr/household/${householdId}`);
      return response.data;
    } catch (error: any) {
      console.error("Get QR code API error:", error);
      throw error;
    }
  },

  // ============================================
  // RESIDENT PROFILE (Mobile - Resident only)
  // ============================================

  getProfile: async (): Promise<ResidentProfile> => {
    try {
      const response = await api.get("/resident/profile");
      return response.data.data;
    } catch (error: any) {
      console.error("Profile API error:", error);
      throw error;
    }
  },

  updateProfile: async (
    data: Partial<ResidentProfile>,
  ): Promise<ResidentProfile> => {
    try {
      const response = await api.put("/resident/profile", data);
      return response.data.data;
    } catch (error: any) {
      console.error("Update profile API error:", error);
      throw error;
    }
  },

  // ============================================
  // COMPLIANCE (Resident only)
  // ============================================

  getComplianceChecklist: async (): Promise<ComplianceItem[]> => {
    try {
      const response = await api.get("/resident/compliance");
      if (response.data && response.data.data) {
        return response.data.data;
      }
      if (Array.isArray(response.data)) {
        return response.data;
      }
      return [];
    } catch (error: any) {
      console.error("Compliance API error:", error);
      return [];
    }
  },

  // ============================================
  // CERTIFICATES (Resident only)
  // ============================================

  getCertificateTypes: async (): Promise<any[]> => {
    try {
      const response = await api.get("/resident/certificate-types");
      return response.data.data;
    } catch (error: any) {
      console.error("Certificate types API error:", error);
      return [];
    }
  },

  requestCertificate: async (
    data: CertificateRequest,
  ): Promise<Certificate> => {
    try {
      const response = await api.post("/resident/certificates", data);
      const raw = response.data?.data ?? response.data;
      return normalizeCertificate(raw);
    } catch (error: any) {
      console.error("Request certificate API error:", error);
      throw error;
    }
  },

  getMyCertificates: async (): Promise<Certificate[]> => {
    try {
      const response = await api.get("/resident/certificates");
      const list = response.data?.data ?? response.data ?? [];
      return Array.isArray(list) ? list.map(normalizeCertificate) : [];
    } catch (error: any) {
      console.error("Get certificates API error:", error);
      return [];
    }
  },

  getCertificateDetail: async (id: number): Promise<Certificate> => {
    try {
      const response = await api.get(`/resident/certificates/${id}`);
      const raw = response.data?.data ?? response.data;
      return normalizeCertificate(raw);
    } catch (error: any) {
      console.error("Certificate detail API error:", error);
      throw error;
    }
  },

  cancelCertificateRequest: async (id: number): Promise<void> => {
    try {
      await api.delete(`/resident/certificates/${id}`);
    } catch (error: any) {
      console.error("Cancel certificate API error:", error);
      throw error;
    }
  },

  // ============================================
  // PENALTIES (Resident only)
  // ============================================

  getMyPenalties: async (): Promise<Penalty[]> => {
    try {
      const response = await api.get("/resident/penalties");
      return response.data.data;
    } catch (error: any) {
      console.error("Get penalties API error:", error);
      return [];
    }
  },

  payPenalty: async (id: number): Promise<Penalty> => {
    try {
      const response = await api.post(`/resident/penalties/${id}/pay`);
      return response.data.data;
    } catch (error: any) {
      console.error("Pay penalty API error:", error);
      throw error;
    }
  },

  // ============================================
  // PAYMENTS (Resident only)
  // ============================================

  processPayment: async (data: {
    request_id: number;
    payment_method: string;
    amount: number;
  }): Promise<{ payment: any; receipt: any | null; message: string }> => {
    const response = await api.post("/resident/payments", data);
    return response.data.data;
  },

  getPaymentReceipt: async (id: number): Promise<any> => {
    try {
      const response = await api.get(`/resident/payments/${id}/receipt`);
      return response.data.data;
    } catch (error: any) {
      console.error("Get payment receipt API error:", error);
      throw error;
    }
  },

  getMyPayments: async (): Promise<Payment[]> => {
    try {
      const response = await api.get("/resident/payments");
      return response.data.data;
    } catch (error: any) {
      console.error("Get payments API error:", error);
      return [];
    }
  },

  // ============================================
  // CLEARANCE (Resident only)
  // ============================================

  getClearance: async (id: number): Promise<any> => {
    try {
      const response = await api.get(`/resident/clearance/${id}`);
      return response.data.data;
    } catch (error: any) {
      console.error("Get clearance API error:", error);
      throw error;
    }
  },

  cancelClearance: async (id: number): Promise<void> => {
    try {
      await api.delete(`/resident/clearance/${id}`);
    } catch (error: any) {
      console.error("Cancel clearance API error:", error);
      throw error;
    }
  },

  // ============================================
  // ACCOUNT ACTIVATION (Resident only)
  // ============================================

  requestActivation: async (data: {
    id_type?: string;
    id_front?: any;
    id_back?: any;
  }): Promise<{ reference_number: string }> => {
    try {
      const formData = new FormData();
      if (data.id_type) formData.append("id_type", data.id_type);
      if (data.id_front) formData.append("id_front", data.id_front);
      if (data.id_back) formData.append("id_back", data.id_back);

      const response = await api.post("/resident/activation", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return response.data.data;
    } catch (error: any) {
      console.error("Request activation API error:", error);
      throw error;
    }
  },

  // ============================================
  // STATS (Resident only)
  // ============================================

  getStats: async (): Promise<ResidentStats> => {
    try {
      const response = await api.get("/resident/stats");
      let statsData = {};
      if (response.data && response.data.data) {
        statsData = response.data.data;
      } else if (response.data) {
        statsData = response.data;
      }

      return {
        pendingCertificates: (statsData as any).pendingCertificates || 0,
        totalPenalties: (statsData as any).totalPenalties || 0,
        notifications: (statsData as any).notifications || 0,
        pendingClearances: (statsData as any).pendingClearances || 0,
        totalCertificates: (statsData as any).totalCertificates || 0,
      };
    } catch (error: any) {
      console.error("Stats API error:", error);
      return {
        pendingCertificates: 0,
        totalPenalties: 0,
        notifications: 0,
        pendingClearances: 0,
        totalCertificates: 0,
      };
    }
  },
};

export default residentApi;
