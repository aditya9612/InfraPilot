import api from './api';

export interface QcItem {
    id: number;
    project_id: number;
    task_id: number | null;
    dsr_id: number | null;
    inspection_type: string;
    test_type: string;
    result: number;
    standard_value: number;
    status: string;
    engineer_name: string;
    remarks: string | null;
    report_file?: string | null;
    report_file_url?: string | null;
    report_files?: string[] | null;
    report_file_urls?: string[] | null;
    file_url?: string | null;
}

export interface CreateQcRequest {
    project_id: number;          // required
    inspection_type: string;     // required
    test_type: string;           // required
    result: number;              // required
    task_id?: number | null;     // optional
    dsr_id?: number | null;      // optional
    standard_value?: number | null; // optional
    status?: string | null;      // optional
    engineer_name?: string | null; // optional
    remarks?: string | null;     // optional
    report_file?: File | File[] | string | null; // Support multiple files
}

export interface UpdateQcRequest {
    project_id: number;          // required
    inspection_type: string;     // required
    test_type: string;           // required
    result: number;              // required
    task_id?: number | null;     // optional
    dsr_id?: number | null;      // optional
    standard_value?: number | null; // optional
    status?: string | null;      // optional
    engineer_name?: string | null; // optional
    remarks?: string | null;     // optional
    report_file?: File | File[] | string | null; // Support multiple files
}

export interface QcResponse {
    items: QcItem[];
    meta: {
        total: number;
        limit: number;
        offset: number;
    };
}

export const qcService = {
    listQc: async (project_id: number, filters?: { task_id?: number; status?: string; inspection_type?: string }): Promise<QcResponse> => {
        const params: any = { project_id, limit: 100 };
        if (filters?.task_id) params.task_id = filters.task_id;
        if (filters?.status) params.status = filters.status;
        if (filters?.inspection_type) params.inspection_type = filters.inspection_type;

        const response = await api.get('/qc', { params });
        return response.data;
    },

    getQc: async (qc_id: number): Promise<QcItem> => {
        const response = await api.get(`/qc/${qc_id}`);
        return response.data;
    },

    createQc: async (data: CreateQcRequest): Promise<QcItem> => {
        // POST /api/v1/qc — all fields as query params + optional file as multipart
        const params: any = {
            project_id: data.project_id,
            inspection_type: data.inspection_type,
            test_type: data.test_type,
            result: data.result,
        };
        if (data.task_id != null) params.task_id = data.task_id;
        if (data.dsr_id != null) params.dsr_id = data.dsr_id;
        if (data.standard_value != null) params.standard_value = data.standard_value;
        if (data.status) params.status = data.status;
        if (data.engineer_name) params.engineer_name = data.engineer_name;
        if (data.remarks) params.remarks = data.remarks;

        const formData = new FormData();
        if (data.report_file) {
            if (Array.isArray(data.report_file)) {
                data.report_file.forEach(file => {
                    formData.append("report_files", file); // Appending as report_files to match array format (or just report_file depending on backend)
                    // Let's use report_file since we don't know the backend. Wait, backend usually expects a list. If it accepts multiple files, it might be report_file or report_files. Let's append as 'report_file' since it's the existing key.
                    formData.append("report_file", file);
                });
            } else if (typeof data.report_file !== 'string') {
                formData.append("report_file", data.report_file as Blob);
            }
        }

        const response = await api.post('/qc', formData, {
            params,
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    },

    updateQc: async (qc_id: number, data: UpdateQcRequest): Promise<QcItem> => {
        // PUT /api/v1/qc/{qc_id} — request body as application/json
        const body: any = {
            project_id: data.project_id,
            inspection_type: data.inspection_type,
            test_type: data.test_type,
            result: data.result,
            task_id: data.task_id ?? null,
            dsr_id: data.dsr_id ?? null,
            standard_value: data.standard_value ?? null,
            status: data.status ?? null,
            engineer_name: data.engineer_name ?? null,
            remarks: data.remarks ?? null,
        };

        // If there's a new file, use multipart; otherwise send JSON
        if (data.report_file) {
            const formData = new FormData();
            if (Array.isArray(data.report_file)) {
                data.report_file.forEach(file => {
                    formData.append("report_file", file);
                });
            } else if (typeof data.report_file !== 'string') {
                formData.append("report_file", data.report_file as Blob);
            }
            
            // Only use multipart if we actually appended files
            if (Array.isArray(data.report_file) || typeof data.report_file !== 'string') {
                const response = await api.put(`/qc/${qc_id}`, formData, {
                    params: body,
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
                return response.data;
            }
        }

        const response = await api.put(`/qc/${qc_id}`, body, {
            headers: { 'Content-Type': 'application/json' }
        });
        return response.data;
    },

    deleteQc: async (qc_id: number): Promise<{ message: string }> => {
        const response = await api.delete(`/qc/${qc_id}`);
        return response.data;
    }
};

export interface QcMediaFile {
    url: string;
    name: string;
    isPdf: boolean;
    isImage: boolean;
}

export function extractQcMediaFiles(qc: Partial<QcItem> | null | undefined, apiUrl: string = import.meta.env.VITE_API_URL || ""): QcMediaFile[] {
    if (!qc) return [];
    const anyQc = qc as any;
    const rawCandidates: unknown[] = [
        anyQc.report_file_urls,
        anyQc.report_files,
        anyQc.report_file_url,
        anyQc.report_file,
        anyQc.file_url,
        anyQc["report file"],
    ];

    const collected: string[] = [];
    const pushRaw = (val: unknown) => {
        if (!val) return;
        if (Array.isArray(val)) {
            val.forEach(pushRaw);
            return;
        }
        if (typeof val === "string") {
            const trimmed = val.trim();
            if (!trimmed) return;
            if (trimmed.startsWith("[")) {
                try {
                    const parsed = JSON.parse(trimmed);
                    if (Array.isArray(parsed)) {
                        parsed.forEach(pushRaw);
                        return;
                    }
                } catch {
                    // fall through to comma split
                }
            }
            trimmed
                .split(",")
                .map((s) => s.trim().replace(/^['"\[\]]+|['"\[\]]+$/g, ""))
                .filter(Boolean)
                .forEach((s) => collected.push(s));
        }
    };

    rawCandidates.forEach(pushRaw);
    const uniqueRaw = Array.from(new Set(collected));

    const cleanBase = String(apiUrl || "")
        .replace(/\/api\/v1\/?$/, "")
        .replace(/\/+$/, "");

    return uniqueRaw.map((raw, idx) => {
        const normalized = raw.replace(/\\/g, "/");
        let finalUrl = normalized;
        if (!/^(https?:|blob:|data:)/i.test(normalized)) {
            const path = normalized.startsWith("/") ? normalized : `/${normalized}`;
            finalUrl = `${cleanBase}${path}`;
        }
        const isPdf = /\.pdf(\?.*)?$/i.test(finalUrl);
        const isImage = /\.(jpeg|jpg|gif|png|webp|bmp|svg)(\?.*)?$/i.test(finalUrl);
        const name = normalized.split("/").pop()?.split("?")[0] || `Photo ${idx + 1}`;
        return { url: finalUrl, name, isPdf, isImage };
    });
}
