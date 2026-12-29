import api from './client';

export interface Certification {
  id: number;
  reference_number: string;
  resident_id: number;
  certification_type_id: number;
  requested_by_user_id: number;
  processed_by_user_id: number | null;
  purpose: string;
  details: string;
  remarks: string | null;
  status: 'Pending' | 'In Review' | 'Approved' | 'Ready for Release' | 'Released' | 'Rejected' | 'Cancelled';
  issued_at: string | null;
  expiry_date: string | null;
  file_url: string | null;
  created_at: string;
  updated_at: string;
  resident?: {
    id: number;
    full_name: string;
  };
  certification_type?: {
    id: number;
    name: string;
    fee: number;
  };
  requested_by?: {
    id: number;
    email: string;
  };
  processed_by?: {
    id: number;
    email: string;
  };
}

export interface CertificationType {
  id: number;
  name: string;
  description: string;
  fee: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Clearance {
  id: number;
  resident_id: number;
  processed_by_user_id: number;
  reference_number: string;
  purpose: string | null;
  amount: number;
  status: 'pending' | 'approved' | 'released' | 'rejected';
  issued_at: string | null;
  valid_until: string | null;
  remarks: string | null;
  created_at: string;
  updated_at: string;
}

export const certificationsApi = {
  // Certifications
  getCertifications: async (params?: {
    status?: string;
    search?: string;
    page?: number;
  }) => {
    const response = await api.get('/web/certifications', { params });
    return response.data;
  },

  getCertification: async (id: number) => {
    const response = await api.get(`/web/certifications/${id}`);
    return response.data;
  },

  createCertification: async (data: {
    resident_id: number;
    certification_type_id: number;
    purpose: string;
    details?: string;
  }) => {
    const response = await api.post('/web/certifications', data);
    return response.data;
  },

  updateCertification: async (id: number, data: Partial<{
    purpose: string;
    details: string;
    status: string;
    remarks: string;
  }>) => {
    const response = await api.put(`/web/certifications/${id}`, data);
    return response.data;
  },

  deleteCertification: async (id: number) => {
    const response = await api.delete(`/web/certifications/${id}`);
    return response.data;
  },

  processCertification: async (id: number) => {
    const response = await api.post(`/web/certifications/${id}/process`);
    return response.data;
  },

  releaseCertification: async (id: number) => {
    const response = await api.post(`/web/certifications/${id}/release`);
    return response.data;
  },

  rejectCertification: async (id: number, data: { remarks: string }) => {
    const response = await api.post(`/web/certifications/${id}/reject`, data);
    return response.data;
  },

  cancelCertification: async (id: number) => {
    const response = await api.post(`/web/certifications/${id}/cancel`);
    return response.data;
  },

  // Certification Types
  getCertificationTypes: async () => {
    const response = await api.get('/web/certifications/types');
    return response.data;
  },

  getAllCertificationTypes: async () => {
    const response = await api.get('/web/certifications/types/all');
    return response.data;
  },

  createCertificationType: async (data: {
    name: string;
    description?: string;
    fee: number;
    is_active?: boolean;
  }) => {
    const response = await api.post('/web/certifications/types', data);
    return response.data;
  },

  updateCertificationType: async (id: number, data: Partial<{
    name: string;
    description: string;
    fee: number;
    is_active: boolean;
  }>) => {
    const response = await api.put(`/web/certifications/types/${id}`, data);
    return response.data;
  },

  deleteCertificationType: async (id: number) => {
    const response = await api.delete(`/web/certifications/types/${id}`);
    return response.data;
  },

  // Clearance
  getClearances: async (params?: {
    status?: string;
    search?: string;
    page?: number;
  }) => {
    const response = await api.get('/web/clearance', { params });
    return response.data;
  },

  getClearance: async (id: number) => {
    const response = await api.get(`/web/clearance/${id}`);
    return response.data;
  },

  createClearance: async (data: {
    resident_id: number;
    purpose?: string;
    amount?: number;
  }) => {
    const response = await api.post('/web/clearance', data);
    return response.data;
  },

  releaseClearance: async (id: number) => {
    const response = await api.post(`/web/clearance/${id}/release`);
    return response.data;
  },

  rejectClearance: async (id: number, data: { remarks: string }) => {
    const response = await api.post(`/web/clearance/${id}/reject`, data);
    return response.data;
  },

  getClearanceConfiguration: async () => {
    const response = await api.get('/web/clearance/configuration');
    return response.data;
  },

  updateClearanceConfiguration: async (data: {
    default_fee?: number;
    punong_barangay_name?: string;
    barangay_secretary_name?: string;
    header_text?: string;
    footer_text?: string;
    is_active?: boolean;
  }) => {
    const response = await api.put('/web/clearance/configuration', data);
    return response.data;
  },

  // Mobile specific
  getMyCertificates: async () => {
    const response = await api.get('/mobile/resident/certificates');
    return response.data;
  },

  getCertificateDetail: async (id: number) => {
    const response = await api.get(`/mobile/resident/certificates/${id}`);
    return response.data;
  },

  getCertificateTypesMobile: async () => {
    const response = await api.get('/mobile/resident/certificate-types');
    return response.data;
  },

  requestCertificate: async (data: {
    certification_type_id: number;
    purpose: string;
    details?: string;
  }) => {
    const response = await api.post('/mobile/resident/certificates', data);
    return response.data;
  },

  cancelCertificateRequest: async (id: number) => {
    const response = await api.delete(`/mobile/resident/certificates/${id}`);
    return response.data;
  },

  getMyClearance: async () => {
    const response = await api.get('/mobile/resident/clearance');
    return response.data;
  },

  getClearanceDetail: async (id: number) => {
    const response = await api.get(`/mobile/resident/clearance/${id}`);
    return response.data;
  },

  cancelClearance: async (id: number) => {
    const response = await api.delete(`/mobile/resident/clearance/${id}`);
    return response.data;
  },
};

export default certificationsApi;