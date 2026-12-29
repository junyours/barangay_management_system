import api from './client';

export interface HouseGeotag {
  id: number;
  household_id: number;
  latitude: number;
  longitude: number;
  captured_at: string;
  household?: {
    id: number;
    household_number: string;
    address?: {
      street: string;
      barangay_zone?: {
        name: string;
      };
    };
    residents?: Array<{
      id: number;
      full_name: string;
    }>;
  };
}

export const geoApi = {
  // Get all geotags
  getGeotags: async (): Promise<HouseGeotag[]> => {
    const response = await api.get('/geo/houses');
    return response.data.data;
  },

  // Get geotag by household
  getGeotagByHousehold: async (householdId: number): Promise<HouseGeotag> => {
    const response = await api.get(`/geo/houses/household/${householdId}`);
    return response.data.data;
  },

  // Get geotags by zone
  getGeotagsByZone: async (zoneId: number): Promise<HouseGeotag[]> => {
    const response = await api.get(`/geo/houses/zone/${zoneId}`);
    return response.data.data;
  },

  // Create geotag
  createGeotag: async (data: {
    household_id: number;
    latitude: number;
    longitude: number;
    captured_at?: string;
  }): Promise<HouseGeotag> => {
    const response = await api.post('/geo/mark-house', data);
    return response.data.data;
  },

  // Update geotag
  updateGeotag: async (id: number, data: {
    latitude?: number;
    longitude?: number;
    captured_at?: string;
  }): Promise<HouseGeotag> => {
    const response = await api.put(`/geo/houses/${id}`, data);
    return response.data.data;
  },

  // Delete geotag
  deleteGeotag: async (id: number): Promise<void> => {
    await api.delete(`/geo/houses/${id}`);
  },
};

export default geoApi;