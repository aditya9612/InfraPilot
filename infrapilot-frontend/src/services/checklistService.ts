import api from './api';

export interface ChecklistItem {
    id: number;
    project_id: number;
    name: string;
    type: string;
    description?: string;
    is_active?: boolean;
}

export interface ChecklistItemEntry {
    id: number;
    checklist_id: number;
    item: string;
}

export interface ChecklistItemStatus {
    item: string;
    status: string | boolean;
    remarks?: string;
    source?: string;
}

export interface ChecklistLog {
    id: number;
    project_id: number;
    checklist_id: number;
    checklist_item_id?: number | null;
    log_date?: string | null;
    status: string;
    remarks: string;
    item_statuses?: ChecklistItemStatus[] | null;
    created_at?: string;
    checklist_name?: string;
}

export interface ChecklistLogResponse {
    items: ChecklistLog[];
    meta: {
        total: number;
        limit: number;
        offset: number;
    };
}

export interface CreateChecklistRequest {
    project_id: number;
    name: string;
    type: string;
}

export interface AddItemRequest {
    checklist_id: number;
    item: string;
}

export interface ExecuteChecklistRequest {
    project_id: number;
    checklist_id: number;
    checklist_item_id?: number | null;
    log_date?: string | null;
    status: string;
    remarks: string;
    item_statuses?: ChecklistItemStatus[];
}



export const checklistService = {
    listChecklists: async (projectId?: number): Promise<ChecklistItem[]> => {
        const response = await api.get('/checklists', {
            params: projectId ? { project_id: projectId } : {}
        });
        return response.data;
    },

    createChecklist: async (data: CreateChecklistRequest): Promise<ChecklistItem> => {
        const response = await api.post('/checklists', data);
        return response.data;
    },

    addItem: async (data: AddItemRequest): Promise<ChecklistItemEntry> => {
        const response = await api.post('/checklists/items', data);
        return response.data;
    },

    getItems: async (checklistId: number): Promise<ChecklistItemEntry[]> => {
        const response = await api.get(`/checklists/${checklistId}/items`);
        return response.data;
    },

    updateItem: async (itemId: number, data: any): Promise<ChecklistItemEntry> => {
        const response = await api.put(`/checklists/items/${itemId}`, data);
        return response.data;
    },

    deleteItem: async (itemId: number): Promise<{ message: string }> => {
        const response = await api.delete(`/checklists/items/${itemId}`);
        return response.data;
    },

    executeChecklist: async (data: ExecuteChecklistRequest): Promise<ChecklistLog> => {
        const response = await api.post(`/checklists/${data.checklist_id}/execute`, data);
        return response.data;
    },

    listLogs: async (projectId?: number, logDate?: string): Promise<ChecklistLogResponse> => {
        const params: Record<string, any> = {};
        if (projectId) params.project_id = projectId;
        if (logDate) params.log_date = logDate;
        const response = await api.get('/checklists/logs', { params });
        return response.data;
    },

    updateChecklist: async (id: number, data: any): Promise<ChecklistItem> => {
        const response = await api.put(`/checklists/${id}`, data);
        return response.data;
    },

    deleteChecklist: async (id: number): Promise<{ message: string }> => {
        const response = await api.delete(`/checklists/${id}`);
        return response.data;
    }
};
