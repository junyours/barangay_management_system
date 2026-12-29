export const ROLES = {
  SUPER_ADMIN: 'Super Admin',
  BARANGAY_CAPTAIN: 'Barangay Captain',
  BARANGAY_SECRETARY: 'Barangay Secretary',
  BARANGAY_TREASURER: 'Barangay Treasurer',
  FRONT_DESK_CLERK: 'Front Desk Clerk',
  BARANGAY_HEALTH_WORKER: 'Barangay Health Worker',
  BARANGAY_NUTRITION_SCHOLAR: 'Barangay Nutrition Scholar',
  ZONE_LEADER: 'Zone Leader',
  RESIDENT: 'Resident',
} as const;

export const GENDER = {
  MALE: 'Male',
  FEMALE: 'Female',
} as const;

export const CIVIL_STATUS = {
  SINGLE: 'Single',
  MARRIED: 'Married',
  WIDOW: 'Widow',
  LEGALLY_SEPARATED: 'Legally Separated',
} as const;

export const VOTER_STATUS = {
  REGISTERED_LOCAL: 'Registered Local',
  REGISTERED_OUTSIDE: 'Registered_Outside',
  NOT_REGISTERED: 'Not Registered',
} as const;

export const CERTIFICATION_STATUS = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  RELEASED: 'Released',
} as const;

export const PAYMENT_STATUS = {
  PENDING: 'pending',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const;

export const PAYMENT_METHOD = {
  CASH: 'Cash',
  GCASH: 'GCash',
} as const;

export const PROGRAM_TYPES = {
  NUTRITION: 'nutrition',
  DRUG: 'drug',
  SEXUAL_HEALTH: 'sexual_health',
  MATERNAL: 'maternal',
  OTHER: 'other',
} as const;

export const PROGRAM_STATUS = {
  PLANNED: 'planned',
  ONGOING: 'ongoing',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const;

export const PREGNANCY_STATUS = {
  PREGNANT: 'pregnant',
  POSTPARTUM: 'postpartum',
  TERMINATED: 'terminated',
} as const;

export const ZONE_CHECKIN_STATUS = {
  CLEAR: 'clear',
  NEEDS_ATTENTION: 'needs_attention',
  URGENT: 'urgent',
} as const;

export const NOTIFICATION_PRIORITY = {
  LOW: 'low',
  NORMAL: 'normal',
  HIGH: 'high',
} as const;

export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: '/web/login',
    LOGOUT: '/web/logout',
    REGISTER: '/web/register',
    VERIFY_OTP: '/web/verify-otp',
    SEND_OTP: '/web/check-email',
    RESET_PASSWORD: '/web/reset-password',
    USER: '/web/user',
  },
  RESIDENT: {
    PROFILE: '/mobile/resident/profile',
    CERTIFICATES: '/mobile/resident/certificates',
    COMPLIANCE: '/mobile/resident/compliance',
    PENALTIES: '/mobile/resident/penalties',
    PAYMENTS: '/mobile/resident/payments',
    STATS: '/mobile/resident/stats',
  },
  HOUSEHOLD: {
    LIST: '/mobile/census/households',
    CREATE: '/mobile/census/households',
    UPDATE: '/mobile/census/households',
    DELETE: '/mobile/census/households',
    CENSUS: '/mobile/census/records',
    GEOTAG: '/mobile/geo/mark-house',
  },
  HEALTH: {
    OPT_PLUS: '/mobile/health/opt-plus',
    MATERNAL: '/mobile/health/maternal',
    NUTRITION: '/mobile/health/nutrition/assessments',
    PROGRAMS: '/mobile/health/programs',
    STATS: '/mobile/health/stats',
    REPORTS: '/mobile/health/reports',
  },
  ZONE: {
    REQUESTS: '/mobile/zone/certificate-requests',
    CLEARANCE: '/mobile/zone/clearance',
    COMPLIANCE: '/mobile/zone/compliance',
    RESIDENTS: '/mobile/zone/residents',
    REGISTRATIONS: '/mobile/zone/registrations',
    CHECKINS: '/mobile/zone/check-ins',
    STATS: '/mobile/zone/stats',
  },
} as const;

export const STORAGE_KEYS = {
  TOKEN: 'access_token',
  USER: 'user',
  OFFLINE_QUEUE: 'offline_queue',
  SETTINGS: 'app_settings',
} as const;

export const ERROR_MESSAGES = {
  NETWORK: 'Network error. Please check your connection.',
  UNAUTHORIZED: 'Session expired. Please login again.',
  SERVER: 'Server error. Please try again later.',
  VALIDATION: 'Please check your input and try again.',
  NOT_FOUND: 'Resource not found.',
  FORBIDDEN: 'You do not have permission to perform this action.',
} as const;

export const SUCCESS_MESSAGES = {
  LOGIN: 'Login successful',
  LOGOUT: 'Logout successful',
  SAVED: 'Saved successfully',
  UPDATED: 'Updated successfully',
  DELETED: 'Deleted successfully',
  APPROVED: 'Approved successfully',
  REJECTED: 'Rejected successfully',
  PAYMENT: 'Payment successful',
} as const;