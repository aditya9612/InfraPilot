export interface ActivityItem {
  id: number;
  activity_name: string;
  unit: string;
  total_completed: number;
  completion_percentage: number;
  start_date: string;
  created_at: string;
  boq_code?: number | null;
  boq_item_id?: number | null;
  project_id: number;
  planned_quantity: number;
  engineer_id: number | null;
  remaining_quantity: number;
  status: string;
  end_date: string;
  work_order_id?: number | null;
  discipline?: string | null;
  location?: string | null;
  updated_at?: string;
}

export interface DailyEntry {
  id: number;
  activity_id: number;
  entry_date: string;
  today_progress: number;
  remarks: string;
  created_by: number;
  created_by_name?: string;
  created_at: string;
  photos?: string[];
  planned_today_quantity?: number;
  actual_today_quantity?: number; // alias for today_progress if needed
  updated_at?: string;
}

export interface ProjectSummary {
  total_activities: number;
  completed_activities: number;
  delayed_activities: number;
  on_track_activities?: number;
  not_started_activities?: number;
  completion_percentage?: number;
}

export interface CreateActivityRequest {
  project_id: number;
  boq_item_id?: number | null;
  work_order_id?: number | null;
  engineer_id?: number | null;
  start_date: string;
  end_date: string;
  location?: string | null;
}

export interface UpdateActivityRequest {
  boq_item_id?: number | null;
  work_order_id?: number | null;
  engineer_id?: number | null;
  start_date: string;
  end_date: string;
  location?: string | null;
}

export interface DailyProgressRequest {
  activity_id: number;
  entry_date: string;
  today_progress: number;
  remarks: string;
  created_by: number;
  photos?: string[];
}
