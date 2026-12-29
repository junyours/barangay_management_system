// src/api/zone.ts

import api from "./client";

export interface ZoneCheckIn {
  id: number;
  zone_leader_id: number;
  zone_id: number;
  latitude: number | null;
  longitude: number | null;
  notes: string | null;
  status: "clear" | "needs_attention" | "urgent";
  checked_in_at: string;
  findings: string | null;
  attachments: string[] | null;
  zone?: {
    id: number;
    name: string;
  };
  zone_leader?: {
    id: number;
    email: string;
    resident?: {
      full_name: string;
    };
  };
}

export interface CertificateRequest {
  id: number;
  resident_name: string;
  certificate_type: string;
  purpose: string;
  status: "pending" | "in review" | "approved" | "rejected";
  requested_at: string;
  resident_id: number;

  // ✅ ZL clearance fields
  zl_clearance_status: "cleared" | "flagged" | null;
  zl_clearance_notes: string | null;
  zl_clearance_date: string | null;
}

export interface ComplianceRequirement {
  id: number;
  name: string;
  description: string;
  zone: string;
  requirement: string;
  penalty: number;
  status: "active" | "inactive";
}

export interface Registration {
  id: number;
  resident_name: string;
  resident_id: number;
  reference_number?: string;
  id_type?: string;
  id_front_path?: string;
  id_back_path?: string;
  status: "pending" | "approved" | "rejected";
  requested_at?: string;
  submitted_at?: string;
  remarks?: string;
  notes?: string | null;
  first_name?: string;
  last_name?: string;
  middle_name?: string | null;
  gender?: string;
  birth_date?: string;
  phone_number?: string | null;
  email?: string | null;
  household_id?: number | null;
  household_number?: string | null;
  household_tracking_number?: string | null;
  address?: string | null;
  zone_name?: string | null;
  zone_id?: number | null;
  census_id?: number | null;
  census_status?: string | null;
}

export const zoneApi = {
  // Zone Stats
  getStats: async (): Promise<{
    pendingRequests: number;
    pendingRegistrations: number;
    totalResidents: number;
    totalCompliance: number;
  }> => {
    const response = await api.get("/zone/stats");
    return response.data.data;
  },

  // Clearance
  generateClearance: async (
    residentId: number,
    data: { purpose: string; remarks?: string },
  ): Promise<{ id: number; reference_number: string }> => {
    const response = await api.post(`/zone/clearance/${residentId}`, data);
    return response.data.data;
  },

  getClearance: async (clearanceId: number): Promise<any> => {
    const response = await api.get(`/zone/clearance/${clearanceId}`);
    return response.data.data;
  },

  // Compliance
  getComplianceRequirements: async (): Promise<ComplianceRequirement[]> => {
    const response = await api.get("/zone/compliance");
    return response.data.data;
  },

  createComplianceRequirement: async (
    data: Partial<ComplianceRequirement>,
  ): Promise<ComplianceRequirement> => {
    const response = await api.post("/zone/compliance", data);
    return response.data.data;
  },

  updateComplianceRequirement: async (
    id: number,
    data: Partial<ComplianceRequirement>,
  ): Promise<ComplianceRequirement> => {
    const response = await api.put(`/zone/compliance/${id}`, data);
    return response.data.data;
  },

  deleteComplianceRequirement: async (id: number): Promise<void> => {
    await api.delete(`/zone/compliance/${id}`);
  },

  // Residents
  getResidents: async (params?: {
    search?: string;
    zone?: number;
  }): Promise<any[]> => {
    const response = await api.get("/zone/residents", { params });
    return response.data.data;
  },

  getResidentDetail: async (residentId: number): Promise<any> => {
    const response = await api.get(`/zone/residents/${residentId}`);
    return response.data.data;
  },

  // Zone Check-ins
  getCheckIns: async (params?: {
    zone_id?: number;
    date?: string;
  }): Promise<ZoneCheckIn[]> => {
    const response = await api.get("/zone/check-ins", { params });
    return response.data.data;
  },

  getMyCheckIns: async (): Promise<ZoneCheckIn[]> => {
    const response = await api.get("/zone/check-ins/my");
    return response.data.data;
  },

  createCheckIn: async (data: {
    zone_id: number;
    latitude?: number;
    longitude?: number;
    notes?: string;
    status: "clear" | "needs_attention" | "urgent";
    findings?: string;
    attachments?: any[];
  }): Promise<ZoneCheckIn> => {
    const response = await api.post("/zone/check-in", data);
    return response.data.data;
  },

  getCheckIn: async (id: number): Promise<ZoneCheckIn> => {
    const response = await api.get(`/zone/check-ins/${id}`);
    return response.data.data;
  },

  // Zones
  getZones: async (): Promise<{ id: number; name: string }[]> => {
    const response = await api.get("/barangay-zones");
    return response.data.data;
  },

  // ============================================
  // CERTIFICATE REQUESTS
  // ============================================

  getCertificateRequests: async (): Promise<CertificateRequest[]> => {
    try {
      const response = await api.get("/zone/certificate-requests");
      if (response.data && response.data.data) {
        return response.data.data;
      }
      if (response.data && Array.isArray(response.data)) {
        return response.data;
      }
      if (Array.isArray(response.data)) {
        return response.data;
      }
      return [];
    } catch (error) {
      console.error("Error fetching certificate requests:", error);
      return [];
    }
  },

  /**
   * ✅ Zone Leader clears a request → status becomes "In Review".
   * Optional `notes` explain the clearance to the Secretary.
   */
  approveCertificateRequest: async (
    requestId: number,
    notes?: string,
  ): Promise<void> => {
    try {
      await api.post(`/zone/certificate-requests/${requestId}/approve`, {
        notes,
      });
    } catch (error) {
      console.error("Error clearing certificate request:", error);
      throw error;
    }
  },

  /**
   * ✅ Zone Leader flags a request with a reason. Status stays Pending.
   */
  flagCertificateRequest: async (
    requestId: number,
    reason: string,
  ): Promise<void> => {
    try {
      await api.post(`/zone/certificate-requests/${requestId}/flag`, {
        reason,
      });
    } catch (error) {
      console.error("Error flagging certificate request:", error);
      throw error;
    }
  },

  /**
   * ✅ Zone Leader retracts their own clearance/flag before the
   * Secretary has acted on it.
   */
  retractCertificateClearance: async (requestId: number): Promise<void> => {
    try {
      await api.post(`/zone/certificate-requests/${requestId}/retract`);
    } catch (error) {
      console.error("Error retracting clearance:", error);
      throw error;
    }
  },

  // ============================================
  // REGISTRATION APPROVAL
  // ============================================

  getPendingRegistrations: async (): Promise<Registration[]> => {
    const response = await api.get("/zone/registrations/pending");
    console.log("📥 [getPendingRegistrations] raw response:", response?.data);
    return response.data.data;
  },

  approveRegistration: async (registrationId: number): Promise<void> => {
    await api.post(`/zone/registrations/${registrationId}/approve`);
  },

  rejectRegistration: async (
    registrationId: number,
    reason: string,
  ): Promise<void> => {
    await api.post(`/zone/registrations/${registrationId}/reject`, {
      reason,
    });
  },
};

export default zoneApi;