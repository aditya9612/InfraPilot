export interface AccountantReceipt {
  id?: number | string;
  project_id?: number | string | null;
  project_name?: string | null;
  amount?: number | string;
  type?: string;
  mode?: string;
  linked_to?: string;
  invoice_id?: number | string | null;
  vendor_bill_id?: number | string | null;
  journal_entry_id?: number | string | null;
  invoice_name?: string | null;
  reference?: string | null;
  status?: string;
  created_by?: number | string | null;
  date?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  [key: string]: unknown;
}

export interface CreateAccountantReceiptPayload {
  project_id: number;
  amount: number;
  mode?: string;
  reference?: string;
}

export interface CreateAccountantReceiptResponse extends AccountantReceipt {
  message?: string;
}

export interface AccountantReceiptsSummary {
  total_count?: number;
  total_amount?: number | string;
  total_receipts?: number | string;
}

export interface AccountantReceiptsParams {
  project_id?: number | string;
}
