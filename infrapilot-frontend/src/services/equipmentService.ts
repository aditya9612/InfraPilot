import api from './api';

export type EquipmentCostUnit = 'PER_DAY' | 'PER_WEEK' | 'PER_MONTH' | 'PER_HOUR' | 'LUMP_SUM';
export type EquipmentBillingMode = 'PER_DAY' | 'PER_WEEK' | 'PER_MONTH' | 'PER_HOUR' | 'LUMP_SUM';

export const normalizeEquipmentCostUnit = (value?: string | null): EquipmentCostUnit => {
    const normalized = String(value || '').toUpperCase();
    if (['PER_DAY', 'PER_WEEK', 'PER_MONTH', 'PER_HOUR', 'LUMP_SUM'].includes(normalized)) {
        return normalized as EquipmentCostUnit;
    }
    return 'PER_MONTH';
};

export const getEquipmentCostUnitLabel = (value?: string | null): string => ({
    PER_DAY: '/ Day',
    PER_WEEK: '/ Week',
    PER_MONTH: '/ Month',
    PER_HOUR: '/ Hour',
    LUMP_SUM: 'Lump Sum'
}[normalizeEquipmentCostUnit(value)]);

export interface EquipmentItem {
    id: number;
    project_id: number;
    equipment_name: string;
    equipment_code: string;
    operator_name: string;
    condition: string;
    rental_cost: number;
    cost_unit?: string;
    maintenance_date: string;
    status?: string;
    is_deleted: boolean;
    created_at: string;
    updated_at: string;
}

export interface EquipmentResponse {
    items: EquipmentItem[];
    meta: { total: number; limit: number; offset: number };
}

export interface UsageItem {
    id: number;
    equipment_id: number;
    working_hours: number;
    fuel_used: number;
    usage_date: string;
    notes: string;
    created_at: string;
}

export interface MaintenanceItem {
    id: number;
    equipment_id: number;
    description: string;
    maintenance_date: string;
    cost: number;
    next_maintenance_date: string;
    created_at: string;
    status: string;
    project_id?: number | null;
    boq_item_id?: number | null;
}

export interface RentalItem {
    id: number;
    equipment_id: number;
    start_date: string;
    end_date: string;
    expected_end_date?: string | null;
    actual_return_date?: string | null;
    rental_cost: number;
    client_name: string;
    notes: string;
    status: string;
    duration: number;
    per_day_cost: number;
    billing_mode?: EquipmentBillingMode | null;
    total_hours?: number | null;
    is_received?: boolean;
    is_returned?: boolean;
    created_at: string;
    client_id?: number | null;
    invoice_id?: number | null;
    project_id?: number | null;
    boq_item_id?: number | null;
    is_completed?: boolean;
}

export interface CreateRentalRequest {
    start_date: string;
    end_date: string;
    rental_cost: number;
    client_id?: number | null;
    client_name: string;
    notes?: string;
    expected_end_date?: string | null;
    actual_return_date?: string | null;
    is_received?: boolean;
    is_returned?: boolean;
    project_id?: number | null;
    boq_item_id?: number | null;
    billing_mode?: EquipmentBillingMode | null;
    total_hours?: number | null;
}

export interface UpdateRentalRequest {
    start_date: string;
    end_date: string;
    rental_cost: number;
    client_id?: number | null;
    client_name: string;
    notes?: string;
    expected_end_date?: string | null;
    actual_return_date?: string | null;
    is_received?: boolean;
    is_returned?: boolean;
    project_id?: number | null;
    boq_item_id?: number | null;
    billing_mode?: EquipmentBillingMode | null;
    total_hours?: number | null;
}

export interface ReturnInspectionRequest {
    rental_id: number;
    inspection_date: string;
    condition: string;
    damage_description?: string;
    repair_cost?: number;
    remarks?: string;
}

export interface PurchaseRequest {
    purchase_type: string;
    asset_id?: number | null;
    purchase_date: string;
    supplier_id?: number;
    vendor_name: string;
    invoice_number: string;
    quantity: number;
    unit_price: number;
    total_amount: number;
    warranty_end_date?: string;
    notes?: string;
    start_date?: string;
    expected_end_date?: string;
    actual_return_date?: string;
    is_received?: boolean;
    is_returned?: boolean;
    project_id?: number | null;
    boq_item_id?: number | null;
}

export interface AllocationStatus {
    equipment_id: number;
    project_id: number | null;
    allocated: boolean;
    // Batch response fields from POST /equipment/allocate
    success_count?: number;
    failed_count?: number;
    allocated_ids?: number[];
    failed?: { equipment_id: number; reason: string }[];
}

export interface MaintenanceAlert {
    equipment_id: number;
    equipment_code: string;
    maintenance_date: string;
    days_until: number;
    status: string;
}

export interface EquipmentAlert {
    equipment_id: number;
    equipment_code: string;
    equipment_name: string;
    project_id: number | null;
    issues: { type: string; severity: string; current_hours: number; limit: number }[];
    recommendation: string;
}

export interface UsageReport {
    equipment_id: number;
    equipment_code: string;
    total_hours: number;
    total_fuel: number;
    avg_hours: number;
    usage_count: number;
}

export interface CostReport {
    equipment_id: number;
    equipment_code: string;
    total_cost: number;
    rental_count: number;
    avg_cost: number;
    total_days: number;
    revenue_per_day: number;
}

export interface UtilizationReport {
    equipment_id: number;
    equipment_code: string;
    total_hours: number;
    utilization_rate: number;
}

export interface AvailabilityReport {
    equipment_id: number;
    equipment_code: string;
    equipment_name: string;
    is_available: boolean;
    project_id: number | null;
}

export interface AuditLog {
    id: number;
    equipment_id: number;
    action: string;
    old_values: Record<string, any> | null;
    new_values: Record<string, any> | null;
    user_id: number | null;
    ip_address: string | null;
    created_at: string;
}

export interface AuditLogResponse {
    items: AuditLog[];
    meta: { total: number; limit: number; offset: number };
}

export interface CreateEquipmentRequest {
    project_id?: number | null;
    equipment_name: string;
    equipment_code?: string;
    operator_name: string;
    condition: string;
    rental_cost: number;
    cost_unit?: EquipmentCostUnit;
    maintenance_date: string;
}

export interface EquipmentTransfer {
    id: number;
    equipment_id: number;
    source_project_id: number | null;
    target_project_id: number;
    transfer_date: string;
    transferred_by: number | null;
    reason: string;
    created_at: string;
}

export const equipmentService = {
    // ==========================================
    // 1. CRUD Equipment
    // ==========================================
    async listEquipment(params?: { limit?: number; offset?: number; project_id?: number, is_deleted?: boolean }): Promise<EquipmentResponse> {
        const response = await api.get<any>('/equipment', { params });
        const data = response.data;
        const items = Array.isArray(data) ? data : (data.items || data.data || []);
        const meta = data.meta || { total: items.length, limit: params?.limit || 50, offset: 0 };
        return { items, meta };
    },

    async getEquipment(id: number): Promise<EquipmentItem> {
        const response = await api.get<EquipmentItem>(`/equipment/${id}`);
        return response.data;
    },

    async createEquipment(data: CreateEquipmentRequest): Promise<EquipmentItem> {
        const response = await api.post<EquipmentItem>('/equipment', data);
        return response.data;
    },

    async updateEquipment(equipment_id: number, data: Partial<EquipmentItem>): Promise<EquipmentItem> {
        const response = await api.put<EquipmentItem>(`/equipment/${equipment_id}`, data);
        return response.data;
    },


    async deleteEquipment(equipment_id: number): Promise<any> {
        await api.delete(`/equipment/${equipment_id}`);
    },

    async restoreEquipment(equipment_id: number): Promise<any> {
        const response = await api.put(`/equipment/${equipment_id}/restore`);
        return response.data;
    },

    // ==========================================
    // 2. Allocation
    // ==========================================
    async allocateEquipment(id: number, project_id: number): Promise<AllocationStatus> {
        const response = await api.post<AllocationStatus>(`/equipment/allocate`, {
            equipment_ids: [id],
            project_id: project_id
        });
        return response.data;
    },

    async getAllocation(id: number): Promise<AllocationStatus> {
        const response = await api.get<AllocationStatus>(`/equipment/${id}/allocation`);
        return response.data;
    },

    async deallocateEquipment(id: number, currentProjectId?: number): Promise<AllocationStatus> {
        // The endpoint strictly requires project_id as an integer. If the frontend doesn't supply it, fallback to 0.
        const payload = { equipment_ids: [id], project_id: currentProjectId || 0 };
        await api.put(`/equipment/deallocate`, payload);
        return { equipment_id: id, allocated: false, project_id: null };
    },

    // ==========================================
    // 3. Usage
    // ==========================================
    async createUsage(equipment_id: number, data: { working_hours: number, fuel_used: number, fuel_cost?: number, usage_date: string, notes?: string, boq_item_id?: number | null }): Promise<UsageItem> {
        const payload: any = {
            working_hours: data.working_hours,
            fuel_used: data.fuel_used,
            usage_date: data.usage_date,
            notes: data.notes,
            boq_item_id: data.boq_item_id
        };
        if (data.fuel_cost !== undefined && data.fuel_cost !== null && !isNaN(Number(data.fuel_cost))) {
            payload.fuel_cost = Number(data.fuel_cost);
        }
        const response = await api.post<UsageItem>(`/equipment/${equipment_id}/usage`, payload);
        return response.data;
    },

    async updateUsage(usage_id: number, data: { equipment_id: number, working_hours: number, fuel_used: number, fuel_cost?: number, usage_date: string, notes?: string, boq_item_id?: number | null }): Promise<UsageItem> {
        const payload: any = {
            equipment_id: data.equipment_id,
            working_hours: data.working_hours,
            fuel_used: data.fuel_used,
            usage_date: data.usage_date,
            notes: data.notes,
            boq_item_id: data.boq_item_id
        };
        if (data.fuel_cost !== undefined && data.fuel_cost !== null && !isNaN(Number(data.fuel_cost))) {
            payload.fuel_cost = Number(data.fuel_cost);
        }
        const response = await api.put<UsageItem>(`/equipment/usage/${usage_id}`, payload);
        return response.data;
    },

    async deleteUsage(usage_id: number): Promise<void> {
        await api.delete(`/equipment/usage/${usage_id}`);
    },

    async getUsage(usage_id: number): Promise<UsageItem> {
        const response = await api.get<UsageItem>(`/equipment/usage/${usage_id}`);
        return response.data;
    },

    async listUsage(equipment_id?: number, params?: { project_id?: number }): Promise<UsageItem[]> {
        const queryParams: any = { ...params };
        if (equipment_id) queryParams.equipment_id = equipment_id;
        const response = await api.get<UsageItem[]>(`/equipment/usage`, { params: queryParams });
        return response.data;
    },

    async getUsageReport(params?: { equipment_id?: number, date_from?: string, date_to?: string, limit?: number, offset?: number, project_id?: number }): Promise<UsageReport[]> {
        const queryParams = { limit: 100, offset: 0, ...params };
        const response = await api.get<any>('/equipment/usage/report', { params: queryParams });
        const data = response.data;
        return Array.isArray(data) ? data : (data.items || data.data || []);
    },

    // ==========================================
    // 4. Maintenance
    // ==========================================
    async createMaintenance(equipment_id: number, data: { description: string, maintenance_date: string, cost: number, next_maintenance_date?: string, project_id?: number, boq_item_id?: number | null }): Promise<MaintenanceItem> {
        const payload: any = {
            description: data.description,
            maintenance_date: data.maintenance_date,
            cost: data.cost,
            next_maintenance_date: data.next_maintenance_date || null,
            project_id: data.project_id || undefined,
            boq_item_id: data.boq_item_id
        };
        const response = await api.post<MaintenanceItem>(`/equipment/${equipment_id}/maintenance`, payload);
        return response.data;
    },

    async updateMaintenance(_equipment_id: number, maintenance_id: number, data: Partial<MaintenanceItem>): Promise<MaintenanceItem> {
        const payload = {
            description: data.description,
            maintenance_date: data.maintenance_date,
            cost: data.cost ? Number(data.cost) : 0,
            next_maintenance_date: data.next_maintenance_date || null,
            project_id: data.project_id ? Number(data.project_id) : undefined,
            boq_item_id: data.boq_item_id ? Number(data.boq_item_id) : undefined
        };
        // Ensure to keep update route unchanged, assuming it worked as /equipment/maintenance/...
        const response = await api.put<MaintenanceItem>(`/equipment/maintenance/${maintenance_id}`, payload);
        return response.data;
    },

    async completeMaintenance(_equipment_id: number, maintenance_id: number): Promise<any> {
        const response = await api.put<any>(`/equipment/maintenance/${maintenance_id}/complete`);
        return response.data;
    },

    async deleteMaintenance(_equipment_id: number, maintenance_id: number): Promise<any> {
        const response = await api.delete<any>(`/equipment/maintenance/${maintenance_id}`);
        return response.data;
    },

    async getMaintenance(_equipment_id: number, maintenance_id: number): Promise<MaintenanceItem> {
        const response = await api.get<MaintenanceItem>(`/equipment/maintenance/${maintenance_id}`);
        return response.data;
    },

    async listMaintenance(equipment_id?: number, params?: { project_id?: number }): Promise<MaintenanceItem[]> {
        const queryParams: any = { limit: 500 };
        if (equipment_id) {
            queryParams.equipment_id = equipment_id;
        }

        try {
            const response = await api.get<MaintenanceItem[]>(`/equipment/maintenance`, { params: queryParams });
            let data = Array.isArray(response.data) ? response.data : ((response.data as any)?.items || []);
            if (params?.project_id) {
                data = data.filter((d: any) => d.project_id === params.project_id);
            }
            return data;
        } catch {
            return []; // Return empty so Promise.all won't fail
        }
    },

    async getAllMaintenance(_params?: { project_id?: number }): Promise<MaintenanceItem[]> {
        try {
            const res = await api.get<any>('/equipment/maintenance', { params: { limit: 500 } })
                .catch(() => ({ data: [] }));
            let allMaint = Array.isArray(res.data) ? res.data : (res.data?.items || res.data?.data || []);

            if (allMaint.length === 0) {
                const eqRes = await api.get<any>('/equipment', { params: { limit: 100 } }).catch(() => ({ data: [] }));
                const equipments = Array.isArray(eqRes.data) ? eqRes.data : (eqRes.data?.items || []);
                if (equipments.length > 0) {
                    const maintPromises = equipments.slice(0, 10).map((eq: any) => this.listMaintenance(eq.id));
                    const maintResults = await Promise.all(maintPromises);
                    allMaint = maintResults.flat();
                }
            }

            // Removed broken project filtering as maintenance objects do not reliably have project_id attached to them; they use equipment_id.

            return allMaint.sort((a: any, b: any) => new Date(b.created_at || b.maintenance_date).getTime() - new Date(a.created_at || a.maintenance_date).getTime());
        } catch (error) {
            console.error("Failed to fetch all maintenance:", error);
            return [];
        }
    },

    // ==========================================
    // 5. Rental
    // ==========================================
    async createRental(equipment_id: number, data: CreateRentalRequest): Promise<RentalItem> {
        const payload: Record<string, any> = {
            start_date: data.start_date,
            end_date: data.end_date,
            rental_cost: data.rental_cost,
            client_name: data.client_name,
            notes: data.notes ?? '',
        };
        if (data.client_id !== undefined) payload.client_id = data.client_id || null;
        if (data.billing_mode) payload.billing_mode = data.billing_mode;
        if (data.total_hours !== undefined) payload.total_hours = data.total_hours !== null ? data.total_hours : null;
        if (data.expected_end_date !== undefined) payload.expected_end_date = data.expected_end_date || null;
        if (data.actual_return_date !== undefined) payload.actual_return_date = data.actual_return_date || null;
        if (data.is_received !== undefined) payload.is_received = Boolean(data.is_received);
        if (data.is_returned !== undefined) payload.is_returned = Boolean(data.is_returned);
        if (data.project_id !== undefined) payload.project_id = data.project_id || null;
        if (data.boq_item_id !== undefined) payload.boq_item_id = data.boq_item_id || null;
        const response = await api.post<RentalItem>(`/equipment/${equipment_id}/rental`, payload);
        return response.data;
    },

    async listRental(equipment_id?: number, params?: { project_id?: number }): Promise<RentalItem[]> {
        const queryParams: any = { ...params };
        if (equipment_id) queryParams.equipment_id = equipment_id;
        const response = await api.get<RentalItem[]>(`/equipment/rental`, { params: queryParams });
        return response.data;
    },

    async getAllRentals(params?: { project_id?: number }): Promise<RentalItem[]> {
        try {
            try {
                const directRes = await api.get<RentalItem[]>('/equipment/rental', { params });
                if (Array.isArray(directRes.data)) {
                    return directRes.data.sort((a, b) => new Date(b.created_at || b.start_date).getTime() - new Date(a.created_at || a.start_date).getTime());
                }
            } catch (e) {
                // ignore and fallback
            }

            const eqRes = await api.get<any>('/equipment', { params: { project_id: params?.project_id, limit: 100 } });
            const data = eqRes.data;
            const eqList = Array.isArray(data) ? data : (data.items || data.data || []);

            const rentalPromises = eqList.map((eq: any) => this.listRental(eq.id));
            const results = await Promise.allSettled(rentalPromises);

            const allRentals = results
                .filter((r): r is PromiseFulfilledResult<RentalItem[]> => r.status === 'fulfilled')
                .map(r => r.value)
                .flat();

            return allRentals.sort((a, b) => new Date(b.created_at || b.start_date).getTime() - new Date(a.created_at || a.start_date).getTime());
        } catch (error) {
            console.error("Failed to fetch all rentals:", error);
            return [];
        }
    },

    async getRental(rental_id: number): Promise<RentalItem> {
        const response = await api.get<RentalItem>(`/equipment/rental/${rental_id}`);
        return response.data;
    },

    async updateRental(equipment_id: number, rental_id: number, data: UpdateRentalRequest): Promise<RentalItem> {
        const payload: Record<string, any> = {
            start_date: data.start_date,
            end_date: data.end_date,
            rental_cost: data.rental_cost,
            client_name: data.client_name,
            notes: data.notes ?? '',
            project_id: data.project_id || null,
            boq_item_id: data.boq_item_id || null,
            billing_mode: data.billing_mode || undefined,
            total_hours: data.total_hours !== undefined ? data.total_hours : null,
        };
        if (data.client_id !== undefined) payload.client_id = data.client_id || null;
        if (data.expected_end_date !== undefined) payload.expected_end_date = data.expected_end_date || null;
        if (data.actual_return_date !== undefined) payload.actual_return_date = data.actual_return_date || null;
        if (data.is_received !== undefined) payload.is_received = Boolean(data.is_received);
        if (data.is_returned !== undefined) payload.is_returned = Boolean(data.is_returned);
        try {
            const response = await api.put<RentalItem>(`/equipment/rental/${rental_id}`, payload);
            return response.data;
        } catch (err: any) {
            if (err?.response?.status === 404 || err?.response?.status === 405) {
                const fallbackRes = await api.put<RentalItem>(`/equipment/${equipment_id}/rental/${rental_id}`, payload);
                return fallbackRes.data;
            }
            throw err;
        }
    },

    async completeRental(rental_id: number): Promise<any> {
        const response = await api.put(`/equipment/rental/${rental_id}/complete`);
        return response.data;
    },

    async deleteRental(rental_id: number): Promise<void> {
        await api.delete(`/equipment/rental/${rental_id}`);
    },

    async generateQR(equipment_id: number): Promise<any> {
        const response = await api.get(`/equipment/${equipment_id}/qr`, { responseType: 'blob' });
        return new Blob([response.data as any]);
    },

    async createReturnInspection(equipment_id: number, data: ReturnInspectionRequest): Promise<any> {
        const response = await api.post(`/equipment/${equipment_id}/return-inspection`, data);
        return response.data;
    },

    async receiveRentalIn(purchase_id: number, data: { equipment_name: string; equipment_code: string; condition: string; expected_end_date?: string }): Promise<any> {
        const payload: any = {
            equipment_name: data.equipment_name,
            equipment_code: data.equipment_code,
            condition: data.condition
        };
        if (data.expected_end_date) {
            payload.expected_end_date = data.expected_end_date;
        }
        const response = await api.post(`/equipment/rental-in/${purchase_id}/receive`, payload);
        return response.data;
    },

    async receiveRentalInLegacy(equipment_id: number, purchase_id: number): Promise<any> {
        const response = await api.post(`/equipment/${equipment_id}/rental-in/${purchase_id}/receive`);
        return response.data;
    },

    async returnRentalIn(equipment_id: number, purchase_id: number): Promise<any> {
        const response = await api.post(`/equipment/${equipment_id}/rental-in/${purchase_id}/return`);
        return response.data;
    },

    async generateRentalInVendorBill(equipment_id: number, purchase_id: number): Promise<any> {
        const response = await api.post(`/equipment/${equipment_id}/rental-in/${purchase_id}/vendor-bill`);
        return response.data;
    },

    async generateRentalOutInvoice(equipment_id: number, rental_id: number): Promise<any> {
        const response = await api.post(`/equipment/${equipment_id}/rental-out/${rental_id}/invoice`);
        return response.data;
    },

    async getRentalOutInvoice(equipment_id: number, rental_id: number): Promise<any> {
        const response = await api.get(`/equipment/${equipment_id}/rental-out/${rental_id}/invoice`);
        return response.data;
    },

    async getCostReport(params?: { equipment_id?: number, date_from?: string, date_to?: string, limit?: number, offset?: number, project_id?: number }): Promise<CostReport[]> {
        const response = await api.get<any>('/equipment/cost/report', { params });
        const data = response.data;
        return Array.isArray(data) ? data : (data.items || data.data || []);
    },

    // ==========================================
    // 6. Purchases & Transfer
    // ==========================================
    async createPurchase(data: PurchaseRequest): Promise<any> {
        const response = await api.post('/equipment/purchase', data);
        return response.data;
    },

    async listPurchase(params?: { purchase_type?: string, asset_id?: number, project_id?: number, boq_item_id?: number, vendor_name?: string, purchase_date_from?: string, purchase_date_to?: string, limit?: number; offset?: number }): Promise<any> {
        const response = await api.get('/equipment/purchase/history', { params });
        return response.data;
    },

    async getPurchase(purchase_id: number): Promise<any> {
        const response = await api.get(`/equipment/purchase/${purchase_id}`);
        return response.data;
    },

    async updatePurchase(purchase_id: number, data: any): Promise<any> {
        const response = await api.put(`/equipment/purchase/${purchase_id}`, data);
        return response.data;
    },

    async deletePurchase(purchase_id: number): Promise<void> {
        await api.delete(`/equipment/purchase/${purchase_id}`);
    },

    async getEquipmentPurchaseHistory(equipment_id: number): Promise<any> {
        const response = await api.get(`/equipment/purchase/history`, { params: { equipment_id } });
        return response.data;
    },

    async transferEquipment(data: { equipment_id: number, to_project_id: number, transfer_date?: string, condition_notes?: string }): Promise<any> {
        const response = await api.post('/equipment/transfer', data);
        return response.data;
    },

    async getTransferHistory(equipment_id: number): Promise<any[]> {
        const response = await api.get<any>(`/equipment/${equipment_id}/transfer-history`);
        const data = response.data;
        return Array.isArray(data) ? data : (data.items || data.data || []);
    },

    async listTransferHistory(params?: { limit?: number; offset?: number, project_id?: number }): Promise<any[]> {
        const response = await api.get<any>('/equipment/transfer-history', { params });
        const data = response.data;
        if (Array.isArray(data)) return data;
        if (typeof data === 'object' && data !== null) {
            if (Array.isArray(data.items)) return data.items;
            if (Array.isArray(data.data)) return data.data;
            for (const key of Object.keys(data)) {
                if (Array.isArray(data[key])) return data[key];
            }
        }
        return [];
    },

    // ==========================================
    // 7. Reports & Alerts
    // ==========================================
    async getKpi(params?: { project_id?: number }): Promise<any> {
        const response = await api.get<any>('/equipment/kpi', { params });
        return response.data;
    },

    async getUtilizationReport(params?: { equipment_id?: number, limit?: number, offset?: number, project_id?: number }): Promise<UtilizationReport[]> {
        const response = await api.get<any>('/equipment/report/utilization', { params });
        const data = response.data;
        return Array.isArray(data) ? data : (data.items || data.data || []);
    },

    async getPurchaseReport(params?: { project_id?: number, purchase_type?: string, limit?: number, offset?: number }): Promise<any[]> {
        const response = await api.get<any>('/equipment/purchase/report', { params });
        const data = response.data;
        return Array.isArray(data) ? data : (data.items || data.data || []);
    },

    async getAvailabilityReport(params?: { project_id?: number, is_available?: boolean, limit?: number, offset?: number }): Promise<any[]> {
        const response = await api.get<any>('/equipment/eq/availability', { params });
        const data = response.data;
        return Array.isArray(data) ? data : (data.items || data.data || []);
    },

    async getMaintenanceAlerts(params?: { project_id?: number; equipment_id?: number; days_ahead?: number }): Promise<MaintenanceAlert[]> {
        const queryParams = { days_ahead: 30, ...params };
        const response = await api.get<any>('/equipment/alerts/maintenance', { params: queryParams });
        const data = response.data;
        return Array.isArray(data) ? data : (data?.items || data?.data || []);
    },

    async getEquipmentAlerts(params?: { project_id?: number }): Promise<EquipmentAlert[]> {
        const response = await api.get<EquipmentAlert[]>('/equipment/alerts/equipment', { params });
        return response.data;
    },

    // ==========================================
    // 8. Audit Logs & Exports
    // ==========================================
    async getAuditLogs(equipment_id: number, params?: { limit?: number, offset?: number, action?: string }): Promise<AuditLogResponse> {
        const response = await api.get<AuditLogResponse>(`/equipment/${equipment_id}/logs`, { params });
        return response.data;
    },

    async exportPdf(project_id?: number): Promise<void> {
        const params = project_id ? { project_id } : {};
        const response = await api.get('/equipment/reports/pdf', { params, responseType: 'blob' });
        const blob = response.data instanceof Blob
            ? response.data
            : new Blob([response.data as any], { type: 'application/pdf' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', 'equipment_report.pdf');
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    },

    async exportExcel(project_id?: number): Promise<void> {
        const params = project_id ? { project_id } : {};
        const response = await api.get('/equipment/reports/excel', { params, responseType: 'blob' });
        const url = window.URL.createObjectURL(new Blob([response.data as any]));
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', 'equipment_report.xlsx');
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    }
};

export default equipmentService;
export type { EquipmentItem as Equipment };
