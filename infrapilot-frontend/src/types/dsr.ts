export interface SafetyChecklistEntry {
  item: string;
  status: boolean | "";
  remarks?: string;
  source?: string;
}

export interface TomorrowPlanEntry {
  activity_name: string;
  location?: string;
  target_quantity?: number | string | null;
  unit?: string;
  responsible_person_id?: number | null;
  responsible_person_name?: string;
}

export interface LabourPlanEntry {
  labour_type_id?: number | null;
  labour_category: string;
  required_count: number | "";
  present_count?: number | string | null;
  remarks?: string;
}

export interface DsrItem {
  id: number;
  project_id: number;
  company_id?: number | null;
  project_name?: string | null;
  company_name?: string | null;
  report_date: string;
  site_location: string;
  contractor_id?: number | null;
  contractor_name?: string;
  task_id?: number | null;
  task_name?: string | null;
  weather: string;
  work_done: string;
  work_planned: string;
  machinery_used: string;
  material_received: string;
  material_used: string;
  issues: string;
  safety_observations: string;
  remarks: string;
  latitude: number;
  longitude: number;
  business_id?: string;
  status?: string;
  report_type?: "Daily" | "Weekly" | "Monthly";
  resolved_address?: string;
  total_labour?: number;
  skilled_labour?: number;
  unskilled_labour?: number;
  created_at?: string;
  updated_at?: string;
  created_by_id?: number;
  created_by_name?: string;
  dsr_image?: string;
  photos?: DsrPhoto[];

  // Section 1: Supervision & Shift
  site_engineer_id?: number | null;
  site_engineer_name?: string | null;
  project_manager_id?: number | null;
  project_manager_name?: string | null;
  working_hours?: number | string | null;
  shift?: string | null;

  // Sections 4, 8, 9 Child Lists
  safety_checklist?: SafetyChecklistEntry[];
  tomorrow_plans?: TomorrowPlanEntry[];
  labour_plans?: LabourPlanEntry[];

  // Section H: Final Remarks (7 fields)
  today_work_summary?: string | null;
  pending_work_details?: string | null;
  reasons_for_delay?: string | null;
  additional_material_required?: string | null;
  additional_labour_required?: string | null;
  tomorrow_priority_work?: string | null;
  client_pm_remarks?: string | null;

  // Section 10: 3-Tier Approval Audit Trail
  checked_by_id?: number | null;
  checked_by_name?: string | null;
  checked_at?: string | null;
  checked_remarks?: string | null;
  approved_by_id?: number | null;
  approved_by_name?: string | null;
  approved_at?: string | null;
  approved_remarks?: string | null;
  rejected_by_id?: number | null;
  rejected_by_name?: string | null;
  rejected_at?: string | null;
  rejection_remarks?: string | null;
}

export interface CreateDsrRequest {
  project_id: number;
  task_id?: number | null;
  report_date: string;
  site_location?: string;
  contractor_id?: number | null;
  weather?: string;
  work_done: string;
  work_planned?: string;
  machinery_used?: string;
  material_received?: string;
  material_used?: string;
  issues?: string;
  safety_observations?: string;
  remarks?: string;
  latitude?: number;
  longitude?: number;
  resolved_address?: string;
  total_labour?: number;
  skilled_labour?: number;
  unskilled_labour?: number;
  dsr_image?: File | null;
  photos?: File[];

  // Section 1
  site_engineer_id?: number | null;
  project_manager_id?: number | null;
  working_hours?: number | string | null;
  shift?: string | null;

  // Sections 4, 8, 9 (either structured arrays or JSON strings)
  safety_checklist?: SafetyChecklistEntry[];
  tomorrow_plans?: TomorrowPlanEntry[];
  labour_plans?: LabourPlanEntry[];
  safety_checklist_json?: string;
  tomorrow_plans_json?: string;
  labour_plans_json?: string;

  // Section H
  today_work_summary?: string;
  pending_work_details?: string;
  reasons_for_delay?: string;
  additional_material_required?: string;
  additional_labour_required?: string;
  tomorrow_priority_work?: string;
  client_pm_remarks?: string;
}

export interface UpdateDsrRequest {
  project_id?: number;
  task_id?: number | null;
  report_date?: string;
  site_location?: string;
  contractor_id?: number | null;
  weather?: string;
  work_done?: string;
  work_planned?: string;
  machinery_used?: string;
  material_received?: string;
  material_used?: string;
  issues?: string;
  safety_observations?: string;
  remarks?: string;
  latitude?: number;
  longitude?: number;
  resolved_address?: string;
  total_labour?: number;
  skilled_labour?: number;
  unskilled_labour?: number;
  dsr_image?: File | null;
  photos?: File[];

  // Section 1
  site_engineer_id?: number | null;
  project_manager_id?: number | null;
  working_hours?: number | string | null;
  shift?: string | null;

  // Sections 4, 8, 9
  safety_checklist?: SafetyChecklistEntry[];
  tomorrow_plans?: TomorrowPlanEntry[];
  labour_plans?: LabourPlanEntry[];

  // Section H
  today_work_summary?: string | null;
  pending_work_details?: string | null;
  reasons_for_delay?: string | null;
  additional_material_required?: string | null;
  additional_labour_required?: string | null;
  tomorrow_priority_work?: string | null;
  client_pm_remarks?: string | null;
}

export interface DprFullReport {
  dsr?: DsrItem | null;
  company?: Record<string, any> | null;
  project_info?: Record<string, any> | null;
  work_progress?: any;
  material_consumption?: any;
  labour_attendance?: any;
  machinery_equipment?: any;
  daily_expenses?: any;
  site_issues?: any;
  safety_checklist?: any;
  tomorrow_planning?: any;
  approval_verification?: Record<string, any> | null;
  final_summary?: {
    work_completed_pending?: any;
    work_status_dashboard?: any;
    activity_wise_progress?: any[];
    material_stock_summary?: any;
    labour_summary?: any;
    machinery_summary?: any;
    financial_calculation?: any;
    formulas?: Record<string, any>;
    final_site_status?: any;
    site_engineer_final_remarks?: any;
    [key: string]: any;
  } | null;
  [key: string]: any;
}

export interface DsrMeta {
  total: number;
  limit: number;
  offset: number;
}

export interface DsrResponse {
  items: DsrItem[];
  meta: DsrMeta;
}

export interface DsrPhoto {
  id: number;
  url: string;
}

export interface DsrMapPoint {
  lat: number;
  lng: number;
  date: string;
}

export interface LabourTrend {
  date: string;
  labour: number;
}

export interface ContractorAnalytics {
  contractor: string;
  entries: number;
}

export interface IssueAnalytics {
  total_reports: number;
  reports_with_issues: number;
}