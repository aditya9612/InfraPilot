export interface SitePhoto {
    id: number;
    project_id?: number;
    task_id?: number | null;
    url?: string;
    photo_url?: string;
    date: string;
    time: string;
    activity_tag: string;
    location_tag: string;
    category?: string;
    domain?: string;
    description: string;
    uploaded_by: string;
    uploaded_by_id?: number | string | null;
    uploaded_by_user_id?: number | string | null;
    user_id?: number | string | null;
    created_by_id?: number | string | null;
    uploaded_by_name?: string | null;
    user_name?: string | null;
    created_by_name?: string | null;
    uploaded_by_role?: string | null;
    user_role?: string | null;
    role?: string | null;
}

export interface UploadPhotoRequest {
    date: string;
    activity_tag: string;
    location_tag: string;
    description: string;
    photo: File | null;
}

export interface SitePhotoResponse {
    items: SitePhoto[];
    meta?: {
        total: number;
        limit: number;
        offset: number;
    };
}
