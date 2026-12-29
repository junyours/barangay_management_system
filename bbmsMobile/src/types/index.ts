// ============================================
// AUTH TYPES
// ============================================

export interface User {
  id: number;
  email: string;
  resident_id: number | null;
  account_status: "active" | "inactive";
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

export interface Otp {
  id: number;
  user_id: number;
  phone_number: string;
  code_hash: string;
  purpose: "is_first_login" | "password_reset";
  expires_at: string;
  used_at: string | null;
  attempts: number;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================
// RESIDENT TYPES
// ============================================

export interface Resident {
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
  relationship_to_head: string | null;
  PSC_with_disability: boolean;
  full_name: string;
  age: number;
  created_at: string;
  updated_at: string;
}

// ============================================
// HOUSEHOLD TYPES
// ============================================

export interface Household {
  id: number;
  address_id: number;
  household_tracking_number: string;
  household_number: string;
  address: HouseholdAddress;
  residents: ResidentHousehold[];
  censusRecords: HouseholdCensusRecord[];
  geotag?: HouseGeotag;
  created_at: string;
  updated_at: string;
}

export interface HouseholdAddress {
  id: number;
  zone: number;
  street: string;
  subdivision: string | null;
  barangayZone?: BarangayZone;
  created_at: string;
  updated_at: string;
}

export interface BarangayZone {
  id: number;
  zone_number: number;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface ResidentHousehold {
  resident_id: number;
  household_id: number;
  relationship_to_household: string;
  is_primary: boolean;
  status: "active" | "moveout";
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
  resident?: Resident;
}

export interface HouseholdCensusRecord {
  id: number;
  household_id: number;
  census_year: number;
  census_date: string;
  monthly_income: number | null;
  data_status: string;
  encoded_by: number;
  household: Household;
  environment?: HouseholdEnvironment;
  foodProductionTypes: FoodProductionType[];
  created_at: string;
  updated_at: string;
}

export interface HouseholdEnvironment {
  id: number;
  household_census_id: number;
  toilet_type: string;
  water_source: string;
  garbage_disposal: string;
  tenure_status: "Owned" | "Rent Free Without Consent" | "Informal Settler";
  couple_practices_family_planning: boolean;
  uses_iodized_salt: "Yes" | "No" | "Unknown";
  OSY_count: number;
  ISY_count: number;
  type_of_dwelling_unit: string;
}

export interface FoodProductionType {
  id: number;
  name: string;
}

export interface HouseGeotag {
  id: number;
  household_id: number;
  latitude: number;
  longitude: number;
  captured_at: string;
  created_at: string;
  updated_at: string;
}

// ============================================
// CERTIFICATION TYPES
// ============================================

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
  resident?: Resident;
  certification_type?: CertificationType;
  requested_by?: User;
  processed_by?: User;
  created_at: string;
  updated_at: string;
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

export interface CertificationDocument {
  id: number;
  certification_id: number;
  document_type_id: number;
  uploaded_by_user_id: number;
  verification_status: "Pending" | "Verified" | "Rejected";
  verified_by_user_id: number | null;
  verified_at: string | null;
  remarks: string | null;
  created_at: string;
  updated_at: string;
}

export interface CertificationPayment {
  id: number;
  certification_id: number;
  amount: number;
  payment_method: "Cash" | "GCash";
  reference_number: string | null;
  official_receipt_number: string | null;
  status: "Pending" | "Paid" | "Failed" | "Refunded";
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================
// CLEARANCE TYPES
// ============================================

export interface Clearance {
  id: number;
  resident_id: number;
  processed_by_user_id: number;
  reference_number: string;
  purpose: string | null;
  amount: number;
  status: "pending" | "approved" | "released" | "rejected";
  issued_at: string | null;
  valid_until: string | null;
  remarks: string | null;
  resident?: Resident;
  processed_by?: User;
  created_at: string;
  updated_at: string;
}

export interface ClearanceConfiguration {
  id: number;
  default_fee: number;
  punong_barangay_name: string | null;
  barangay_secretary_name: string | null;
  header_text: string | null;
  footer_text: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// ============================================
// PAYMENT TYPES
// ============================================

export interface Payment {
  id: number;
  resident_id: number;
  processed_by_user_id: number;
  or_number: string;
  amount: number;
  payment_type: string;
  payment_method: "Cash" | "GCash";
  description: string | null;
  status: "pending" | "completed" | "failed";
  paid_at: string | null;
  payable_id: number | null;
  payable_type: string | null;
  resident?: Resident;
  processed_by?: User;
  created_at: string;
  updated_at: string;
}

export interface TaxPayment {
  id: number;
  resident_id: number | null;
  processed_by_user_id: number;
  receipt_number: string;
  taxpayer_name: string;
  tax_type: "Cedula" | "Real Property Tax" | "Business Tax";
  amount: number;
  payment_method: "Cash" | "GCash";
  status: "pending" | "paid";
  paid_at: string | null;
  remarks: string | null;
  resident?: Resident;
  processed_by?: User;
  created_at: string;
  updated_at: string;
}

export interface Penalty {
  id: number;
  resident_id: number;
  issued_by_user_id: number;
  reference_number: string;
  reason: string;
  description: string | null;
  amount: number;
  status: "pending" | "paid" | "waived";
  issued_at: string | null;
  paid_at: string | null;
  remarks: string | null;
  resident?: Resident;
  issued_by?: User;
  created_at: string;
  updated_at: string;
}

// ============================================
// FRONT DESK TYPES
// ============================================

export interface FrontDeskRequest {
  id: number;
  resident_id: number;
  service_type: string;
  purpose: string | null;
  priority: "low" | "normal" | "high" | "urgent";
  reference_number: string;
  status: "pending" | "processing" | "completed" | "forwarded" | "cancelled";
  created_by_user_id: number;
  processed_by_user_id: number | null;
  processed_at: string | null;
  issued_at: string | null;
  forwarded_to_office: string | null;
  forwarded_notes: string | null;
  forwarded_by_user_id: number | null;
  forwarded_at: string | null;
  cancelled_at: string | null;
  cancelled_by_user_id: number | null;
  resident?: Resident;
  created_by?: User;
  processed_by?: User;
  queue?: FrontDeskQueue;
  claim_slip?: FrontDeskClaimSlip;
  appointments?: FrontDeskAppointment[];
  created_at: string;
  updated_at: string;
}

export interface FrontDeskQueue {
  id: number;
  resident_id: number;
  request_id: number | null;
  position: number;
  status: "waiting" | "serving" | "done";
  joined_at: string | null;
  called_at: string | null;
  resident?: Resident;
  request?: FrontDeskRequest;
  created_at: string;
  updated_at: string;
}

export interface FrontDeskAppointment {
  id: number;
  resident_id: number;
  request_id: number | null;
  service_type: string;
  appointment_date: string;
  appointment_time: string | null;
  notes: string | null;
  reference_number: string;
  status: "scheduled" | "confirmed" | "cancelled" | "completed";
  created_by_user_id: number;
  cancelled_at: string | null;
  resident?: Resident;
  request?: FrontDeskRequest;
  created_by?: User;
  created_at: string;
  updated_at: string;
}

export interface FrontDeskClaimSlip {
  id: number;
  request_id: number;
  resident_id: number;
  reference_number: string;
  document_type: string;
  status: "pending" | "claimed";
  issued_by_user_id: number;
  issued_at: string | null;
  claimed_at: string | null;
  claimed_by_user_id: number | null;
  resident?: Resident;
  request?: FrontDeskRequest;
  issued_by?: User;
  claimed_by?: User;
  created_at: string;
  updated_at: string;
}

// ============================================
// HEALTH TYPES
// ============================================

export interface MaternalProfile {
  id: number;
  resident_id: number;
  pregnancy_status: "pregnant" | "postpartum" | "terminated";
  expected_delivery_date: string | null;
  last_checkup_date: string | null;
  family_planning: boolean;
  remarks: string | null;
  resident?: Resident;
  created_at: string;
  updated_at: string;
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
  participant?: ProgramParticipant;
  encoded_by_user?: User;
  created_at: string;
  updated_at: string;
}

export interface OptPlusAssessment {
  id: number;
  assessment_date: string;
  resident_id: number;
  weight_kg: number;
  height_cm: number;
  remarks: string;
  resident?: Resident;
  created_at: string;
  updated_at: string;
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
  focal_person_id: number | null;
  focal_person?: User;
  participants?: ProgramParticipant[];
  created_at: string;
  updated_at: string;
}

export interface ProgramParticipant {
  id: number;
  program_id: number;
  resident_id: number;
  enrolled_at: string | null;
  status: "active" | "inactive" | "completed" | "dropped";
  notes: string | null;
  program?: Program;
  resident?: Resident;
  nutrition_assessments?: NutritionAssessment[];
  created_at: string;
  updated_at: string;
}

// ============================================
// ZONE TYPES
// ============================================

export interface ZoneCheckIn {
  id: number;
  zone_leader_id: number;
  zone_id: number;
  latitude: number | null;
  longitude: number | null;
  notes: string | null;
  status: "clear" | "needs_attention" | "urgent";
  checked_in_at: string | null;
  findings: string | null;
  attachments: string[] | null;
  zone_leader?: User;
  zone?: BarangayZone;
  created_at: string;
  updated_at: string;
}

// ============================================
// NOTIFICATION TYPES
// ============================================

export interface Notification {
  id: number;
  sender_user_id: number | null;
  title: string;
  message: string;
  category: string;
  reference_type: string | null;
  reference_id: number | null;
  deep_link: string | null;
  priority: "low" | "normal" | "high";
  sender?: User;
  recipients?: NotificationRecipient[];
  created_at: string;
  updated_at: string;
}

export interface NotificationRecipient {
  notification_id: number;
  user_id: number;
  is_read: boolean;
  read_at: string | null;
  notification?: Notification;
  user?: User;
  created_at: string;
  updated_at: string;
}

// ============================================
// ANNOUNCEMENT TYPES
// ============================================

export interface Announcement {
  id: number;
  created_by_user_id: number;
  title: string;
  message: string;
  target_group: string;
  priority: "low" | "medium" | "high";
  action_url: string | null;
  image_url: string | null;
  expires_at: string | null;
  status: "Published" | "Draft" | "Archived";
  created_by?: User;
  created_at: string;
  updated_at: string;
}

// ============================================
// FINANCIAL TYPES
// ============================================

export interface Budget {
  id: number;
  year: number;
  category: string;
  allocated: number;
  utilized: number;
  remaining: number;
  description: string | null;
  status: "active" | "inactive";
  created_at: string;
  updated_at: string;
}

export interface FinancialReport {
  id: number;
  created_by_user_id: number;
  approved_by_user_id: number | null;
  title: string;
  report_type: "collection" | "budget" | "annual" | "certificate";
  period: string;
  total_amount: number;
  notes: string | null;
  status: "draft" | "pending" | "approved" | "rejected";
  submitted_at: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  report_data: any;
  created_by?: User;
  approved_by?: User;
  created_at: string;
  updated_at: string;
}

// ============================================
// ACTIVITY LOG TYPES
// ============================================

export interface RecordActivityLog {
  id: number;
  encoded_by: number;
  record_id: number;
  record_type: string;
  action: string;
  data_status: string | null;
  details: string | null;
  encoder?: User;
  record?: any;
  created_at: string;
  updated_at: string;
}

// ============================================
// ACCOUNT ACTIVATION TYPES
// ============================================

export interface AccountActivation {
  id: number;
  resident_id: number;
  reference_number: string;
  id_type: string | null;
  id_front_path: string | null;
  id_back_path: string | null;
  status: "pending" | "approved" | "rejected";
  remarks: string | null;
  approved_at: string | null;
  approved_by_user_id: number | null;
  resident?: Resident;
  approved_by?: User;
  created_at: string;
  updated_at: string;
}

// ============================================
// BARANGAY INFO TYPES
// ============================================

export interface BarangayInfo {
  id: number;
  name: string | null;
  captain_name: string | null;
  municipality: string | null;
  province: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  logo_url: string | null;
  seal_url: string | null;
  barangay_secretary: string | null;
  barangay_treasurer: string | null;
  about_us: string | null;
  mission: string | null;
  vision: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================
// API RESPONSE TYPES
// ============================================

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data: T;
  errors?: any;
  meta?: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

// ============================================
// PAGINATION TYPES
// ============================================

export interface PaginatedResponse<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

// ============================================
// FILTER TYPES
// ============================================

export interface FilterParams {
  search?: string;
  status?: string;
  type?: string;
  date_from?: string;
  date_to?: string;
  page?: number;
  per_page?: number;
  sort_by?: string;
  sort_direction?: "asc" | "desc";
}
