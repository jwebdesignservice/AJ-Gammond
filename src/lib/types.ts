export type CheckValue = 'yes' | 'no' | 'na' | null

// Legacy type kept for reading old Supabase records
export type DayOfWeek = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

export interface CheckItem {
  id: string
  label: string
  value?: CheckValue                             // current: single day check
  values?: Record<DayOfWeek, CheckValue>         // legacy: old multi-day submissions
}

export type MachineType = 'Trencher' | 'Rocksaw' | 'Rock Hawg'
export type MachineCode = '030' | '066' | '1405' | '1408' | '1409' | '1415' | '1421' | '1428' | '1431' | '2401'

// Dust collector machine codes — used on the dust collectors checklist page only.
export type DustCollectorCode = 'JMS 10' | 'JMS 20' | 'JMS 30'

export interface FormData {
  /** 'dust_collector' for the Dust Collectors checklist; absent on Trencher forms. */
  formType?: 'dust_collector'
  date?: string
  contractor: string
  siteAddress: string
  machineType: MachineType | 'Dust Collector' | ''
  machineCode: MachineCode | DustCollectorCode | ''
  /** Dust collector only. */
  engineHours?: string
  siteInduction: CheckItem[]
  /** Dust collector only. */
  ppeEquipment?: CheckItem[]
  machineChecks: CheckItem[]
  comment: string
  name: string
  signature: string
}

export interface SiteRecordRow {
  date: string
  description: string
  width: string
  depth: string
  length: string
  shift: 'Day' | 'Night' | ''
  hrs: string
  picks: string
}

export interface SiteRecord {
  id: string
  user_id: string
  created_at: string
  status: SubmissionStatus
  customer: string
  machine_type: string
  site_address: string
  machine_code: string
  /** Optional dust collector unit (JMS 10/20/30) recorded on the site record. */
  dust_collector?: string | null
  /** Free-text notes: standing time or any on-site issues. */
  comment?: string | null
  /** Photo / video evidence URLs. */
  media_urls?: string[]
  rows: SiteRecordRow[]
  materials?: string[]
  works_agreed_by: string
  capacity: string
  /** Name of the person in whose presence the AJG rep signed */
  signed_in_presence_of: string
  /** Hand-drawn signature of the person in whose presence the AJG rep signed */
  signed_in_presence_of_signature?: string | null
  /** Printed name of the AJG rep */
  ajg_rep_name?: string | null
  /** Hand-drawn signature of the AJG rep */
  ajg_rep_signature: string
  /** Legacy — no longer used but kept to avoid breaking historic records. */
  onsite_signature?: string | null
  onsite_signed_at?: string | null
}

export type SubmissionStatus = 'pending' | 'approved' | 'rejected' | 'needs_review' | 'draft'

export interface Submission {
  id: string
  user_id: string
  created_at: string
  status: SubmissionStatus
  form_data: FormData
  comment: string
  name: string
  signature: string
  media_urls: string[]
  user_email?: string
  /** In-person client signature captured by an admin from the admin panel. */
  onsite_signature?: string | null
  onsite_signed_at?: string | null
}

export interface SubmissionNote {
  id: string
  submission_id: string
  admin_id: string
  note: string
  created_at: string
  admin_email?: string
}

export interface UserProfile {
  id: string
  email: string
  name: string | null
  role: 'user' | 'admin'
  created_at: string
  /** Working days of holiday per calendar year. */
  holiday_allowance?: number
  /** Test or non-staff accounts left out of the admin holiday planner. */
  hide_from_holiday_planner?: boolean
}

export type HolidayStatus = 'pending' | 'approved' | 'rejected'

export interface HolidayRequest {
  id: string
  user_id: string
  /** 'YYYY-MM-DD' — always read with parseISODate, never new Date(). */
  start_date: string
  end_date: string
  /** Working days in the range. Derived by the database, not the client. */
  days_count: number
  reason: string | null
  status: HolidayStatus
  /** Admin's explanation, shown to the employee when rejected. */
  admin_note: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  /** True when a manager booked this on the employee's behalf. */
  created_by_admin?: boolean
  /** Null until the employee has seen a manager-booked holiday. */
  acknowledged_at?: string | null
  created_at: string
}

/** A request joined with its owner, as the admin views list it. */
export interface HolidayRequestWithUser extends HolidayRequest {
  profiles?: { name: string | null; email: string } | null
}

/**
 * One permanent entry in the decision history. Dates are a snapshot of the
 * request at the moment it was decided, so resubmissions never rewrite it.
 */
export interface HolidayDecision {
  id: string
  request_id: string | null
  user_id: string
  admin_id: string | null
  decision: 'approved' | 'rejected'
  note: string | null
  start_date: string
  end_date: string
  days_count: number
  created_at: string
  employeeName: string
  adminName: string | null
  /** True when this is no longer the request's current state (e.g. resubmitted). */
  superseded: boolean
}
