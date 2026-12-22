import api from "./api";

export interface MasterEntity {
    id: number;
    name: string;
    unique_code: string;
    category: string;
    system_tag?: string;
    unit?: string | null;
    is_active?: boolean;
    // Extended fields
    brand?: string;
    specification?: string;
    hsn_code?: string;
    default_rate?: number | string;
    minimum_stock_level?: number;
    skill_category?: string;
    default_daily_wage?: number;
    default_working_hours?: number;
    default_ot_rate_per_hour?: number;
}

export interface MasterStats {
    total_materials: number;
    total_labour_types: number;
    total_activity_types: number;
    total_units: number;
}

export interface MaterialMasterBulkItem {
    name: string;
    category?: string;
    unit_id?: number;
    unit_name?: string;
    brand?: string;
    specification?: string;
    hsn_code?: string;
    default_rate?: number;
    minimum_stock_level?: number;
    is_active?: boolean;
}

export interface MaterialMasterBulkPayload {
    items: MaterialMasterBulkItem[];
    skip_duplicates: boolean;
}

export interface MaterialMasterBulkResult {
    success?: boolean;
    message?: string;
    total_count?: number;
    total_rows?: number;
    created_count?: number;
    skipped_count?: number;
    materials?: MasterEntity[];
    created_items?: MasterEntity[];
    skipped_items?: Array<{ row: number; name: string; reason: string }>;
    errors?: string[];
}

export const masterService = {
    /**
     * Get overall master data statistics
     * GET /api/v1/master/stats
     */
    async getMasterStats(): Promise<MasterStats> {
        try {
            const response = await api.get("/master/stats");
            return response.data;
        } catch (error: any) {
            console.error("Get Master Stats Error:", error.response?.data || error.message);
            throw error;
        }
    },

    /**
     * Get all master data with search and optional tag filter
     * GET /api/v1/master/all
     */
    async getAllMasterData(search: string = "", tag: string = ""): Promise<MasterEntity[]> {
        try {
            const response = await api.get("/master/all", {
                params: { search, tag }
            });
            return response.data;
        } catch (error: any) {
            console.error("Get All Master Data Error:", error.response?.data || error.message);
            throw error;
        }
    },

    /**
     * Get entities for a specific master category
     * GET /api/v1/master/{entity}
     */
    async getEntities(entity: "units" | "labour-types" | "activity-types" | "materials", search: string = ""): Promise<MasterEntity[]> {
        try {
            const response = await api.get(`/master/${entity}`, {
                params: { search }
            });
            return response.data;
        } catch (error: any) {
            console.error(`Get ${entity} Error:`, error.response?.data || error.message);
            throw error;
        }
    },

    /**
     * Download a Material Master bulk-upload template.
     * GET /api/v1/master/materials/bulk-upload/template?format=xlsx|csv
     */
    async downloadMaterialBulkTemplate(format: "xlsx" | "csv" = "xlsx"): Promise<Blob> {
        const response = await api.get("/master/materials/bulk-upload/template", {
            params: { format },
            responseType: "blob"
        });
        const blob = response.data instanceof Blob ? response.data : new Blob([response.data]);
        if (blob.type.includes("application/json")) {
            throw new Error("Server returned JSON instead of a Material Master template.");
        }
        return blob;
    },

    /**
     * Upload a Material Master file.
     * POST /api/v1/master/materials/bulk-upload (multipart: file, skip_duplicates)
     */
    async bulkUploadMaterialFile(file: File, skipDuplicates: boolean): Promise<MaterialMasterBulkResult> {
        const formData = new FormData();
        formData.append("file", file);
        const response = await api.post<MaterialMasterBulkResult>(
            "/master/materials/bulk-upload",
            formData,
            { params: { skip_duplicates: skipDuplicates } }
        );
        return response.data;
    },

    /**
     * Create Material Master records from JSON rows.
     * POST /api/v1/master/materials/bulk
     */
    async bulkCreateMaterials(payload: MaterialMasterBulkPayload): Promise<MaterialMasterBulkResult> {
        const response = await api.post<MaterialMasterBulkResult>(
            "/master/materials/bulk",
            payload
        );
        return response.data;
    },

    /**
     * Create a new master entity
     * POST /api/v1/master/{entity}
     */
    async createEntity(entity: "units" | "labour-types" | "activity-types" | "materials", data: Partial<MasterEntity>): Promise<MasterEntity> {
        try {
            const response = await api.post(`/master/${entity}`, data);
            return response.data;
        } catch (error: any) {
            console.error(`Create ${entity} Error:`, error.response?.data || error.message);
            throw error;
        }
    },

    /**
     * Update an existing master entity
     * PUT /api/v1/master/{entity}/{id}
     */
    async updateEntity(entity: string, id: number, data: Partial<MasterEntity>): Promise<{ message: string }> {
        try {
            const response = await api.put(`/master/${entity.toLowerCase()}/${id}`, data);
            return response.data;
        } catch (error: any) {
            console.error(`Update ${entity} ${id} Error:`, error.response?.data || error.message);
            throw error;
        }
    },

    /**
     * Delete a master entity
     * DELETE /api/v1/master/{entity}/{id}
     */
    async deleteEntity(entity: string, id: number): Promise<{ message: string }> {
        try {
            const response = await api.delete(`/master/${entity.toLowerCase()}/${id}`);
            return response.data;
        } catch (error: any) {
            console.error(`Delete ${entity} ${id} Error:`, error.response?.data || error.message);
            throw error;
        }
    }
};
