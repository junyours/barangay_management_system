import api from './client';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterData {
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string;
  password: string;
  password_confirmation: string;
}

export interface User {
  id: number;
  email: string;
  resident_id: number | null;
  account_status: 'active' | 'inactive';
  is_first_login: boolean;
  last_login_at: string | null;
  phone_verified_at: string | null;
  email_verified_at: string | null;
  roles: Role[];
  resident?: Resident;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: number;
  name: string;
  description: string;
}

export interface Resident {
  id: number;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  phone_number: string | null;
  gender: 'Male' | 'Female';
  citizenship: string;
  birth_date: string;
  place_of_birth: string;
  civil_status: 'Single' | 'Married' | 'Widow' | 'Legally Separated';
  voter_status: 'Registered Local' | 'Registered_Outside' | 'Not Registered';
  occupation: string | null;
  monthly_income: number | null;
  education_attainment: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  data: {
    user: User;
    roles: string[];
    token: string;
    token_type: string;
  };
}

// ✅ NEW: the shape the backend returns when is_first_login = true
export interface LoginOtpChallengeResponse {
  success: boolean;
  message: string;
  data: {
    user_id: number;
    requires_otp: true;
    purpose: string;
    email: string;
  };
}

// ✅ NEW: discriminated union so callers can branch
export type LoginMobileResult =
  | { kind: 'authenticated'; token: string; user: User; roles: string[] }
  | {
    kind: 'otp_required';
    userId: number;
    email: string;
    purpose: string;
  };

export interface OtpResponse {
  success: boolean;
  message: string;
  data: {
    user_id: number;
    dev_otp?: string;
  };
}

export interface VerifyOtpResponse {
  success: boolean;
  message: string;
  data: {
    user: User;
    roles: string[];
    token: string;
    token_type: string;
  };
}

export interface RegisterOtpResponse {
  success: boolean;
  message: string;
  data: {
    email: string;
    requires_otp: boolean;
    purpose: string;
    dev_otp?: string;
  };
}

export interface VerifyRegistrationOtpResponse {
  success: boolean;
  message: string;
  data: {
    user: User;
    roles: string[];
    token: string;
    token_type: string;
  };
}

// ✅ NEW: response shape for /auth/request-login-otp
export interface RequestLoginOtpResponse {
  success: boolean;
  message: string;
  data: {
    user_id: number;
    email: string;
    purpose: 'login';
    requires_otp: true;
  };
}

export const authApi = {
  // ============================================================
  // LOGIN (password) — now returns a discriminated union
  // ============================================================
  loginMobile: async (
    credentials: LoginCredentials,
  ): Promise<LoginMobileResult> => {
    const response = await api.post<
      LoginResponse | LoginOtpChallengeResponse
    >('/auth/login', credentials);

    const payload: any = response.data.data;

    // ✅ OTP challenge — do NOT persist anything
    if (payload?.requires_otp) {
      return {
        kind: 'otp_required',
        userId: payload.user_id,
        email: payload.email,
        purpose: payload.purpose ?? 'is_first_login',
      };
    }

    // ✅ Normal login — persist and return
    const { token, user, roles } = payload;
    await AsyncStorage.setItem('access_token', token);
    await AsyncStorage.setItem('user', JSON.stringify(user));
    await AsyncStorage.setItem('user_roles', JSON.stringify(roles));

    return { kind: 'authenticated', token, user, roles };
  },

  // ============================================================
  // OTP login (passwordless)
  // ============================================================

  requestLoginOtpMobile: async (
    email: string,
  ): Promise<RequestLoginOtpResponse['data']> => {
    const response = await api.post<RequestLoginOtpResponse>(
      '/auth/request-login-otp',
      { email },
    );
    return response.data.data;
  },

  verifyLoginOtpMobile: async (data: {
    user_id: number;
    otp: string;
  }): Promise<VerifyOtpResponse['data']> => {
    const response = await api.post<VerifyOtpResponse>(
      '/auth/verify-login-otp',
      data,
    );
    const { token, user, roles } = response.data.data;

    await AsyncStorage.setItem('access_token', token);
    await AsyncStorage.setItem('user', JSON.stringify(user));
    await AsyncStorage.setItem('user_roles', JSON.stringify(roles));

    return { token, user, roles };
  },

  // ============================================================
  // Registration
  // ============================================================

  verifyRegistrationOtp: async (data: {
    email: string;
    otp: string;
  }): Promise<VerifyRegistrationOtpResponse['data']> => {
    const response = await api.post<VerifyRegistrationOtpResponse>(
      '/auth/verify-registration-otp',
      data,
    );

    if (response.data.data.token) {
      await AsyncStorage.setItem('access_token', response.data.data.token);
      await AsyncStorage.setItem('user', JSON.stringify(response.data.data.user));
      await AsyncStorage.setItem('user_roles', JSON.stringify(response.data.data.roles));
    }

    return response.data.data;
  },

  registerMobile: async (data: RegisterData): Promise<RegisterOtpResponse['data']> => {
    const response = await api.post<RegisterOtpResponse>('/auth/register', data);
    return response.data.data;
  },

  // ============================================================
  // OTP helpers (first-login / password reset)
  // ============================================================

  sendOtpMobile: async (
    email: string,
    purpose: string = 'is_first_login',
  ): Promise<OtpResponse['data']> => {
    const response = await api.post<OtpResponse>('/auth/check-email', {
      email,
      purpose,
    });
    return response.data.data;
  },

  verifyOtpMobile: async (data: {
    user_id: number;
    otp: string;
    purpose: string;
  }): Promise<VerifyOtpResponse['data']> => {
    const response = await api.post<VerifyOtpResponse>('/auth/verify-otp', data);

    if (response.data.data.token) {
      await AsyncStorage.setItem('access_token', response.data.data.token);
      await AsyncStorage.setItem('user', JSON.stringify(response.data.data.user));
      await AsyncStorage.setItem('user_roles', JSON.stringify(response.data.data.roles));
    }

    return response.data.data;
  },

  // ============================================================
  // Password reset / logout / storage
  // ============================================================

  logoutMobile: async (): Promise<void> => {
    try {
      await api.post('/logout');
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      await AsyncStorage.removeItem('access_token');
      await AsyncStorage.removeItem('user');
      await AsyncStorage.removeItem('user_roles');
    }
  },

  resetPasswordMobile: async (data: {
    user_id: number;
    password: string;
    password_confirmation: string;
  }): Promise<any> => {
    const response = await api.post('/auth/reset-password', data);
    return response.data;
  },

  getCurrentUserMobile: async (): Promise<User> => {
    const response = await api.get('/user');
    return response.data.data.user;
  },

  isAuthenticated: async (): Promise<boolean> => {
    const token = await AsyncStorage.getItem('access_token');
    return !!token;
  },

  getStoredUser: async (): Promise<User | null> => {
    try {
      const userString = await AsyncStorage.getItem('user');
      return userString ? JSON.parse(userString) : null;
    } catch (error) {
      return null;
    }
  },

  getStoredRoles: async (): Promise<string[]> => {
    try {
      const rolesString = await AsyncStorage.getItem('user_roles');
      return rolesString ? JSON.parse(rolesString) : [];
    } catch (error) {
      return [];
    }
  },

  updateStoredUser: async (user: User): Promise<void> => {
    await AsyncStorage.setItem('user', JSON.stringify(user));
  },
};

export default authApi;