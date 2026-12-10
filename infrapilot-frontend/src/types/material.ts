export type RateType = 'FIXED' | 'PER_UNIT' | 'PER_KG' | 'PER_TON' | 'PER_BAG';
export type AlertType = 'LOW_STOCK' | 'IN_STOCK' | 'NEAR_LOW' | 'OUT_OF_STOCK';
export type IssueType = 'SITE' | 'SYSTEM' | 'STORE' | 'MANUAL' | 'DAMAGE' | 'LOSS' | 'VENDOR' | 'TRANSFER' | 'ADJUSTMENT' | 'PURCHASE';
export type POType = 'COMMON' | 'SITE_WISE';
export type POStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'PARTIALLY_RECEIVED'
  | 'FULLY_RECEIVED'
  | 'CLOSED'
  | 'CANCELLED'
  | 'CREATED'
  | 'PENDING'
  | 'COMPLETED';
export type ValuationMethod = 'WAC' | 'FIFO' | 'LPR';

export interface Supplier {
  id: number;
  name: string;
  supplier_name?: string;
  contact: string;
  contactPerson?: string;
  contact_person?: string | null;
  phone?: string;
  email?: string;
  phone_email?: string | null;
  gst?: string;
  gst_number?: string | null;
  address?: string | null;
  material_master_ids?: number[];
}

export interface SupplierCreate {
  supplier_name: string;
  contact_person?: string | null;
  phone_email?: string | null;
  gst_number?: string | null;
  address?: string | null;
  material_master_ids?: number[] | null;
  name?: string;
  contact?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  gst?: string;
}

// Full material object — returned by ALL material APIs
export interface Material {
  id: number;
  material_code: string;          // MAT001 — auto by system
  project_id: number;
  material_name: string;
  material_master_id?: number;    // from API response
  material_master_name?: string;  // from API response
  material_master_brand?: string; // from API response
  description?: string;
  status?: 'ACTIVE' | 'INACTIVE';
  category: string;
  unit: string;                   // Bags / Kg / Ton / Litre
  unit_name?: string;             // from API response
  supplier_id: number;
  supplier_name: string;          // auto-fetched from supplier
  purchase_rate: number;
  rate_type: RateType;
  quantity_purchased: number;     // cumulative total
  quantity_used: number;          // cumulative total
  remaining_stock: number;        // quantity_purchased - quantity_used
  total_amount: number;
  payment_given: number;
  payment_pending: number;        // total_amount - payment_given
  extra_paid: number;             // overpayment if any
  minimum_stock_level: number;
  alert_type: AlertType;          // system sets automatically

  // UI Compatibility aliases
  material_id: number;           // alias for id
  total_value: number;           // alias for total_amount
  avg_rate: number;              // alias for purchase_rate
}

export interface CreateMaterialPayload {
  project_id: number;
  material_master_id?: number;
  material_code?: string;
  material_name?: string;
  category?: string;
  unit?: string;
  description?: string;
  supplier_id: number;
  purchase_rate: number;
  rate_type: RateType;
  quantity_purchased: number;
  payment_given: number;
  minimum_stock_level: number;
}

export interface UpdateMaterialPayload {
  material_name?: string;
  category?: string;
  unit?: string;
  description?: string;
  status?: 'ACTIVE' | 'INACTIVE';
  supplier_id?: number;
  purchase_rate?: number;
  rate_type?: RateType;
  minimum_stock_level?: number;
}

// Aliases for backward compatibility
export type MaterialCreate = CreateMaterialPayload;
export type MaterialUpdate = UpdateMaterialPayload;

export interface UsagePayload {
  quantity: number;
  project_id: number;
  task_id?: number | null;
  issue_type?: IssueType;
  boq_item_id?: number | null;
}

export interface PurchasePayload {
  quantity: number;
  rate: number;
  amount_paid: number;
  project_id: number;
  task_id?: number;
  boq_item_id?: number | null;
  site_request_id?: number | null;
  issue_type: IssueType;
}

export interface POLineItem {
  id?: number;
  material_master_id?: number | null;
  material_id: number;
  material_name: string;
  material_code?: string;
  unit?: string;
  boq_item_id?: number;
  boq_item_name?: string;
  ordered_qty: number;
  received_qty: number;
  pending_balance_qty: number;
  rate: number;
  tax_percent?: number;
  discount_percent?: number;
  line_total: number;
}

export interface PurchaseOrder {
  id: number;
  po_number?: string;
  po_type?: POType;
  is_company_wide?: boolean;
  material_master_id?: number | null;
  material_id: number;
  unit?: string;
  supplier_id: number;
  supplier_name?: string;
  project_id: number | null;
  project_name?: string;
  boq_item_id?: number | null;
  site_request_id?: number | null;
  material_name: string;
  quantity: number;
  rate: number;
  subtotal?: number;
  tax_total?: number;
  discount_total?: number;
  total_amount: number;
  delivery_date?: string;
  payment_terms?: string;
  notes?: string;
  overrun_reason?: string | null;
  attachment_url?: string;
  items?: POLineItem[];
  status: POStatus;
  cancellation_status?: 'NONE' | 'PENDING_ADMIN_OTP' | 'CANCELLED';
  created_by?: string;
  approved_by?: string;
  created_at?: string;
}

export interface POCreateItem {
  material_master_id?: number | null;
  material_id?: number | null;
  material_name?: string | null;
  unit?: string | null;
  quantity?: number;
  ordered_qty?: number;
  rate: number;
  line_total?: number;
}

export interface POCreate {
  company_id?: number;
  po_type?: POType;
  is_company_wide?: boolean;
  po_number?: string | null;
  supplier_id: number;
  project_id: number | null;
  material_id?: number;
  boq_item_id?: number | null;
  site_request_id?: number | null;
  quantity?: number;
  rate?: number;
  delivery_date?: string;
  payment_terms?: string;
  notes?: string;
  overrun_reason?: string | null;
  status?: POStatus;
  items?: Array<POCreateItem | Omit<POLineItem, 'id' | 'received_qty' | 'pending_balance_qty'>>;
}

export interface BulkPOItemPayload {
  material_master_id?: number | null;
  material_id?: number | null;
  material_name?: string | null;
  quantity: number;
  rate: number;
  unit?: string | null;
}

export interface SupplierPurchaseOrderGroupPayload {
  supplier_id: number;
  po_number?: string | null;
  overrun_reason?: string | null;
  items: BulkPOItemPayload[];
}

export interface PurchaseOrderBulkCreatePayload {
  company_id?: number | null;
  project_id?: number | null;
  is_company_wide?: boolean;
  boq_item_id?: number | null;
  site_request_id?: number | null;
  overrun_reason?: string | null;
  supplier_orders?: SupplierPurchaseOrderGroupPayload[] | null;
  supplier_ids?: number[] | null;
  items?: BulkPOItemPayload[] | null;
}

export interface PurchaseOrderBulkResult {
  created_count: number;
  purchase_orders: PurchaseOrder[];
}

export interface InwardReceiptItem {
  id?: number;
  po_item_id?: number | null;
  material_master_id?: number;
  accepted_quantity?: number;
  rejected_quantity?: number;
  batch_number?: string | null;
  qc_remarks?: string | null;
  material_id: number;
  material_name: string;
  material_code?: string;
  unit?: string;
  ordered_qty?: number;
  pending_qty?: number;
  received_qty: number;
  rate: number;
  total: number;
}

export interface InwardReceipt {
  id: number;
  receipt_no: string;
  po_id?: number | null;
  po_number?: string;
  po_type?: POType;
  supplier_id: number;
  supplier_name?: string;
  receiving_project_id: number;
  receiving_project_name?: string;
  challan_no: string;
  delivery_date: string;
  vehicle_no?: string;
  transporter?: string;
  driver_contact?: string;
  inspection_status: 'PENDING' | 'PASSED' | 'PARTIAL' | 'REJECTED';
  is_direct_inward?: boolean;
  justification?: string;
  attachment_name?: string;
  items: InwardReceiptItem[];
  total_amount: number;
  status: string;
  created_by?: string;
  created_at: string;
}

export interface CreateInwardPayload {
  company_id?: number;
  po_id?: number | null;
  supplier_id: number;
  receiving_project_id: number;
  challan_no?: string;
  delivery_date?: string;
  vehicle_no?: string;
  idempotency_key?: string;
  remarks?: string;
  transporter?: string;
  driver_contact?: string;
  inspection_status: 'PENDING' | 'PASSED' | 'PARTIAL' | 'REJECTED';
  is_direct_inward?: boolean;
  justification?: string;
  allow_over_delivery?: boolean;
  attachment_name?: string;
  items: InwardReceiptItem[];
}

export interface OutwardIssueItem {
  material_id: number;
  material_name: string;
  material_code?: string;
  unit?: string;
  available_stock?: number;
  issue_qty: number;
  rate?: number;
}

export interface OutwardIssueAllocation {
  id: number;
  batch_id: number;
  allocated_quantity: string | number;
  unit_rate: string | number;
  total_amount: string | number;
}

export interface BulkOutwardPreviewRow {
  row_number: number;
  project_id: number;
  material_id: number;
  material_name?: string | null;
  quantity: string | number;
  issue_type: string;
  issued_to?: string | null;
  contractor_id?: number | null;
  boq_item_id?: number | null;
  remarks?: string | null;
  is_valid: boolean;
  errors: string[];
}

export interface BulkOutwardPreview {
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  import_token?: string | null;
  preview_rows: BulkOutwardPreviewRow[];
  errors: string[];
}

export interface BulkOutwardCommitResult {
  success: boolean;
  message: string;
  committed_count: number;
  issue_numbers?: string[];
}

export interface BulkMaterialPreviewRow {
  row_number: number;
  project_id: number;
  project_name?: string | null;
  material_master_id: number;
  material_name?: string | null;
  unit_name?: string | null;
  category?: string | null;
  supplier_id: number;
  supplier_name?: string | null;
  purchase_rate: string | number;
  rate_type: string;
  quantity_purchased: string | number;
  payment_given: string | number;
  minimum_stock_level: string | number;
  total_amount: string | number;
  status: string;
  errors: string[];
}

export interface BulkMaterialPreview {
  total_rows: number;
  valid_rows: number;
  error_rows: number;
  can_commit: boolean;
  import_token?: string | null;
  errors: Array<{ row: number; column?: string | null; message: string; value?: string | null }>;
  preview_data: BulkMaterialPreviewRow[];
}

export interface BulkMaterialCommitResult {
  imported_count: number;
  materials: any[];
  message: string;
}

export interface OutwardIssue {
  issue_type?: string;
  allocations?: OutwardIssueAllocation[];
  id: number;
  issue_slip_no: string;
  project_id: number;
  project_name?: string;
  work_order_id?: number | null;
  parent_issue_id?: number | null;
  issue_date: string;
  issued_to: string;
  purpose: string;
  work_location?: string;
  remarks?: string;
  items: OutwardIssueItem[];
  total_value: number;
  status: string;
  created_by?: string;
  created_at: string;
}

export interface CreateOutwardPayload {
  company_id?: number;
  project_id: number;
  issue_type?: string;
  work_order_id?: number | null;
  contractor_id?: number | null;
  boq_item_id?: number | null;
  idempotency_key?: string;
  issue_date: string;
  issued_to: string;
  purpose: string;
  work_location?: string;
  issue_slip_no?: string;
  remarks?: string;
  items: OutwardIssueItem[];
}

export interface OutwardReturnPayload {
  company_id?: number;
  project_id: number;
  material_id: number;
  parent_issue_id?: number | null;
  quantity: number;
  work_order_id?: number | null;
  contractor_id?: number | null;
  boq_item_id?: number | null;
  returned_by?: string | null;
  idempotency_key?: string;
  remarks?: string | null;
}

export interface DailyStockRecountHistory {
  id: number;
  version: number;
  previous_count: string | number;
  new_count: string | number;
  variance: string | number;
  recounted_by_id: number;
  recount_notes?: string | null;
}

export interface DailyStockBulkPreviewRow {
  row_number: number;
  project_id: number;
  material_id: number;
  material_name?: string | null;
  physical_count: string | number;
  reconciliation_date: string;
  remarks?: string | null;
  is_valid: boolean;
  errors: string[];
}

export interface DailyStockBulkPreview {
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  import_token?: string | null;
  preview_rows: DailyStockBulkPreviewRow[];
  errors: string[];
}

export interface DailyStockBulkCommitResult {
  success: boolean;
  message: string;
  committed_count: number;
  reconciliation_numbers?: string[];
}

export interface DailyStockRecord {
  reconciliation_number?: string;
  company_id?: number;
  material_master_id?: number;
  reconciliation_date?: string;
  system_book_stock?: string | number;
  physical_count?: string | number;
  variance?: string | number;
  status?: string;
  version?: number;
  review_outcome?: string | null;
  recorded_by_id?: number;
  recorded_by_name?: string | null;
  reviewed_by_id?: number | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  remarks?: string | null;
  idempotency_key?: string;
  recounts?: DailyStockRecountHistory[];
  id: number;
  date: string;
  project_id: number;
  project_name?: string;
  material_id: number;
  material_name: string;
  material_code?: string;
  unit?: string;
  opening_stock: number;
  inward_qty: number;
  outward_qty: number;
  adjustment_qty?: number;
  closing_stock: number;
  rate: number;
  closing_value: number;
  entry_source: 'AUTO_TX' | 'MANUAL' | 'BULK_UPLOAD' | 'ADJUSTMENT';
  notes?: string;
  created_by?: string;
  created_at?: string;
}

export interface StockLedgerEntry {
  id: number;
  created_at: string;
  project_id: number;
  project_name?: string;
  material_id: number;
  material_name: string;
  material_code?: string;
  unit?: string;
  tx_type: 'INWARD' | 'OUTWARD' | 'TRANSFER_IN' | 'TRANSFER_OUT' | 'ADJUSTMENT' | 'REVERSAL';
  ref_no: string;
  in_qty: number;
  out_qty: number;
  running_balance: number;
  rate?: number;
  value?: number;
  user_name?: string;
  notes?: string;
  is_reversal?: boolean;
}

export interface OTPCancellationRequest {
  id: number;
  request_id?: number;
  entity_type: 'PO' | 'INWARD' | 'OUTWARD' | 'DAILY_STOCK';
  entity_id: number;
  entity_ref: string;
  project_id?: number;
  requested_by: string;
  requested_by_id?: number;
  requested_by_name?: string;
  requested_at: string;
  created_at?: string;
  reason: string;
  status: 'PENDING_OTP' | 'APPROVED' | 'REJECTED';
  raw_status?: 'PENDING' | 'VERIFIED' | 'EXPIRED' | 'FAILED' | 'CANCELLED' | string;
  otp_hint?: string;
  approved_by?: string;
  approved_at?: string;
  verified_by_id?: number | null;
  verified_by_name?: string | null;
  verified_at?: string | null;
  reversal_id?: string;
  company_id?: number;
  document_type?: string;
  document_id?: number;
  document_number?: string;
  expires_at?: string;
  attempts?: number;
  max_attempts?: number;
  is_expired?: boolean;
  can_approve?: boolean;
  message?: string;
}

export interface BulkMaterialRow {
  row_number: number;
  material_code: string;
  material_name: string;
  category: string;
  unit: string;
  description?: string;
  minimum_stock_level?: number;
  purchase_rate?: number;
  status: 'VALID' | 'DUPLICATE' | 'ERROR';
  error_reason?: string;
  conflict_action?: 'SKIP' | 'OVERWRITE';
}

export interface MaterialThresholdConfig {
  material_id: number;
  project_id: number;
  minimum_stock_level: number;
  updated_at?: string;
}

export type TransferStatus = "PENDING" | "COMPLETED" | "CANCELLED" | "IN_TRANSIT" | "DELIVERED";

export interface Transfer {
  id: number;
  material: {
    id: number;
    name: string;
  };
  from_project: {
    id: number;
    name: string;
  };
  to_project: {
    id: number;
    name: string;
  };
  quantity: number;
  status: TransferStatus;
  created_at: string;
  remarks?: string;
}

export interface TransferCreate {
  material_id: number;
  from_project_id: number;
  to_project_id: number;
  quantity: number;
}

export interface InventoryLog {
  id: number;
  material_id: number;
  material_name?: string;
  type: string;
  quantity: number;
  rate: number;
  avg_rate: number;
  total_amount: number;
  amount_paid: number;
  payment_pending: number;
  issue_type: string;
  project_id: number;
  boq_item_id?: number | null;
  task_id?: number | null;
  created_at: string;
}

export interface MaterialReport {
  material_id: number;
  material_name: string;
  total_purchased: number;
  total_used: number;
  remaining_stock: number;
  total_cost: number;
  payment_pending: number;
  project_id?: number;
  alert_type?: string;
}

export interface PriceHistory {
  rate: number;
  date: string;
}

export interface InventorySummary {
  total_materials: number;
  total_stock_value: number;
  total_pending_payments: number;
}

// Aliases for the UI pages
export type MaterialItem = Material;
export type InventoryItem = Material;
export type MaterialLog = InventoryLog;
export type CreateMaterialRequest = CreateMaterialPayload;

export interface MaterialUsageReversePayload {
  quantity: number;
  reason: string;
}

export interface AIMaterialRecommendationRequest {
  project_id: number;
  target_days?: number;
}

export interface SupplierRecommendationDetail {
  supplier_id: number;
  supplier_name: string;
  last_purchase_rate: number;
  average_delivery_days: number;
  supplier_score: number;
  recommendation_reason: string;
}

export interface RecommendationSummary {
  critical_items: number;
  warning_items: number;
  estimated_budget: number;
}

export interface MaterialRecommendationDetail {
  material_id: number;
  material_name: string;
  current_stock: number;
  remaining_days: number;
  recommended_purchase: number;
  estimated_cost: number;
  priority: string;
  reason: string;
  risk: string;
  unit_name?: string | null;
  supplier_name?: string | null;
  minimum_stock?: number | null;
  recommended_supplier?: SupplierRecommendationDetail | null;
}

export interface AIMaterialRecommendationResponse {
  project_id: number;
  summary: RecommendationSummary;
  recommendations: MaterialRecommendationDetail[];
}
