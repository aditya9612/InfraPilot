import api from './api';

const ensureWorkOrderMutationSucceeded = <T,>(data: T): T => {
  if (data && typeof data === "object" && "detail" in data) {
    throw Object.assign(new Error("Work order request was rejected"), {
      response: { data },
    });
  }
  return data;
};

export interface WorkOrder {
  id: number;
  project_id: number;
  contractor_id: number | null;
  contractor_name?: string | null;
  work_order_number: string;
  work_description: string;
  total_quantity: number;
  completed_quantity: number;
  rate: number;
  total_amount: number;
  status: string;
  quotation_id: number | null;
  boq_id?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  payment_terms?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface WorkOrderMaterialRecoverySummary {
  work_order_id?: number;
  work_order_number?: string;
  contractor_id?: number | null;
  project_id?: number;
  gross_material_issued_cost?: number;
  total_material_returned_cost?: number;
  total_returns_count?: number;
  total_material_issued_cost?: number;
  total_material_cost?: number;
  already_deducted_cost?: number;
  already_deducted?: number;
  already_recovered?: number;
  remaining_recovery?: number;
  issued_materials?: Array<{
    material_id?: number;
    material_name?: string;
    quantity?: number;
    unit?: string;
    rate?: number;
    total_amount?: number;
    status?: string;
    timestamp?: string;
    [k: string]: any;
  }>;
  returned_materials?: Array<any>;
  [k: string]: any;
}

export const workOrderService = {
  async getWorkOrders(params?: { project_id?: number, contractor_id?: number }) {
    const response = await api.get('/work-orders', { params });
    const data = response.data;
    const items = Array.isArray(data) ? data : (data.items || data.data || []);

    // Deduplicate items based on ID to fix React map key errors
    const seen = new Set();
    return items.filter((item: any) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  },

  async getWorkOrder(id: number) {
    const response = await api.get(`/work-orders/${id}`);
    return response.data;
  },

  async createWorkOrder(data: {
    project_id: number;
    contractor_id: number | null;
    work_description: string;
    total_quantity: number;
    rate: number;
    boq_id?: number | null;
    start_date?: string | null;
    end_date?: string | null;
    payment_terms?: string | null;
  }) {
    const response = await api.post('/work-orders', data);
    return ensureWorkOrderMutationSucceeded(response.data);
  },

  async updateWorkOrder(id: number, data: {
    contractor_id: number | null;
    work_description: string;
    total_quantity: number;
    completed_quantity: number;
    rate: number;
    status: string;
    boq_id?: number | null;
    start_date?: string | null;
    end_date?: string | null;
    payment_terms?: string | null;
  }) {
    const response = await api.put(`/work-orders/${id}`, data);
    return ensureWorkOrderMutationSucceeded(response.data);
  },

  async deleteWorkOrder(id: number) {
    const response = await api.delete(`/work-orders/${id}`);
    return response.data;
  },

  /**
   * GET /api/v1/billing/work-orders/{work_order_id}/material-recovery-summary
   */
  async getMaterialRecoverySummary(workOrderId: number): Promise<WorkOrderMaterialRecoverySummary> {
    const response = await api.get(`/billing/work-orders/${workOrderId}/material-recovery-summary`);
    return response.data;
  },

  /**
   * POST /api/v1/billing/work-orders/{work_order_id}/generate-ra-bill
   */
  async generateRABill(
    workOrderId: number,
    payload: {
      auto_deduct_materials?: boolean;
      material_deduction?: number | null;
      other_deduction?: number | null;
      gst_percent?: number;
      bill_date?: string;
      [k: string]: any;
    } = {}
  ) {
    const response = await api.post(`/billing/work-orders/${workOrderId}/generate-ra-bill`, payload);
    return response.data;
  }
};
