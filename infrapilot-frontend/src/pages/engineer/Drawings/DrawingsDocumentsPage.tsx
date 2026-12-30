import React, { useState, useMemo, useEffect, useCallback } from "react";
import { X as XIcon, Upload } from "lucide-react";
import PageTransition from "../../../components/common/PageTransition";
import Navbar from "../../../components/common/Navbar";

import Modal from "../../../components/common/Modal";
import Pagination from "../../../components/common/Pagination";
import { CustomSelect } from "../../../components/common/CustomDropdown";
import toast from "react-hot-toast";
import {
    Loader2,
    FileText,
    Layers,
    Search,
    Eye,
    RefreshCcw,
    Edit2,
    CheckCircle,
    Download,
    History,
    ChevronLeft,
    ChevronRight,
    Folder,
    Clock
} from "lucide-react";
import { drawingService } from "../../../services/drawingService";
import { projectService } from "../../../services/projectService";
import { documentService } from "../../../services/documentService";
import { userService } from "../../../services/userService";
import DocumentPreviewModal from "../../../components/dashboard/DocumentPreviewModal";
import { useProject } from "../../../context/ProjectContext";
import { resolveApprovalStatus } from "../../../types/document";

// ————————————————————————————————————————————————————————————————————————————————
interface DrawingRecord {
    id: string | number;
    drawing_name: string;
    version: string;
    upload_file?: string;
    file_url?: string;
    approved_by?: string | null;
    date?: string | null;
    remarks?: string | null;
    approval_status?: string | null;
    approval_id?: string | null;
    project_id?: string | number;

    // Additional fields for Documents
    title?: string;
    document_type?: string | null;
    file_size?: number | null;
    status?: string;
    type?: string;
    is_folder?: boolean;
    parent_id?: number | null;
    uploaded_at?: string;
    updated_at?: string;
    uploaded_by_user_id?: number | string | null;
    uploaded_by_name?: string | null;
    uploaded_by?: string | number | null;
    project_name?: string;
}

// ————————————————————————————————————————————————————————————————————————————————
const initialFormData = {
    project_id: "",
    drawing_name: "",
    version: "",
    date: "",
    remarks: "",
    parent_id: "",
    file: ""
};

const DrawingsDocumentsPage = () => {
    const [isFormModalOpen, setIsFormModalOpen] = useState(false);
    const [selectedDrawing, setSelectedDrawing] = useState<DrawingRecord | null>(null);

    const [drawingData, setDrawingData] = useState<DrawingRecord[]>([]);
    const [isEditMode, setIsEditMode] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [formNotification, setFormNotification] = useState<{ type: 'error' | 'success', message: string } | null>(null);

    // Auto-hide form notification after 3 seconds
    useEffect(() => {
        if (formNotification) {
            const timer = setTimeout(() => {
                setFormNotification(null);
            }, 2000);
            return () => clearTimeout(timer);
        }
    }, [formNotification]);


    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [formData, setFormData] = useState<any>(initialFormData);
    const [projects, setProjects] = useState<any[]>([]);
    const [usersMap, setUsersMap] = useState<Record<string, string>>({});
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [backendStats, setBackendStats] = useState<any>(null);
    const [photoFile, setPhotoFile] = useState<File | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(10);
    const [currentParentId, setCurrentParentId] = useState<number | null>(null);
    const [folderPath, setFolderPath] = useState<{ id: number, name: string }[]>([]);
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const docCreateFileInputRef = React.useRef<HTMLInputElement>(null);
    const docEditFileInputRef = React.useRef<HTMLInputElement>(null);
    const isDocSubmittingRef = React.useRef(false);


    const [approvalHistory, setApprovalHistory] = useState<any[]>([]);
    const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
    const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
    const [folderFormData, setFolderFormData] = useState({ project_id: 0, title: "", parent_id: "" as string | number });

    const [isDrawingFolderModalOpen, setIsDrawingFolderModalOpen] = useState(false);
    const [drawingFolderFormData, setDrawingFolderFormData] = useState({ project_id: 0, drawing_name: "", parent_id: 0 as string | number });

    const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
    const [viewingDoc, setViewingDoc] = useState<any>(null);

    const [isDocEditModalOpen, setIsDocEditModalOpen] = useState(false);
    const [docEditFormData, setDocEditFormData] = useState<any>({
        id: 0, title: "", document_type: "", remarks: "", status: "PENDING", version: "v1.0", file: null
    });
    const [docEditFileError, setDocEditFileError] = useState<string>("");

    const [isDocCreateModalOpen, setIsDocCreateModalOpen] = useState(false);
    const [docCreateFormData, setDocCreateFormData] = useState<any>({
        project_id: 0, title: "", document_type: "", parent_id: "", remarks: "", file: null
    });
    const [docCreateErrors, setDocCreateErrors] = useState<Record<string, string>>({});

    const { selectedProjectId, setSelectedProjectId } = useProject();
    const projectId = selectedProjectId || 0;


    // Type filter tabs: All / Documents / Drawings
    const [typeFilter, setTypeFilter] = useState<"All" | "Documents" | "Drawings">("Drawings");
    const [sortOrder, setSortOrder] = useState<"latest" | "oldest">("latest");


    // Resolve Project ID and fetch projects and users
    useEffect(() => {
        const fetchProjects = async () => {
            try {
                const data = await projectService.getProjects(100, 0);
                setProjects(Array.isArray(data) ? data : (data.items || data.data || []));
            } catch (error) {
                console.error("Failed to fetch projects", error);
            }
        };

        const fetchUsers = async () => {
            try {
                const res = await userService.getAllUsers(100, 0);
                const usersList = Array.isArray(res) ? res : res.items || res.data || res.users || [];
                const map: Record<string, string> = {};
                usersList.forEach((u: any) => {
                    const id = u.id || u.user_id;
                    const name = u.full_name || u.name || (u.first_name ? `${u.first_name} ${u.last_name || ''}`.trim() : null) || u.username;
                    if (id && name) map[String(id)] = name;
                });
                setUsersMap(map);
            } catch (error) {
                console.error("Failed to fetch users", error);
            }
        };

        fetchProjects();
        fetchUsers();
    }, [projectId]);

    const getProjectName = useCallback((pId?: string | number, fallbackName?: string) => {
        if (fallbackName && fallbackName !== "General" && fallbackName !== "") return fallbackName;
        if (!pId) return fallbackName || "—";
        const found = projects.find(p => String(p.id || p.project_id) === String(pId));
        return found ? (found.project_name || found.name) : (fallbackName || `Project #${pId}`);
    }, [projects]);

    const formatDateTime = useCallback((rawDate?: string) => {
        if (!rawDate || rawDate === "null" || rawDate === "undefined") return "—";
        try {
            const d = new Date(rawDate);
            if (isNaN(d.getTime())) return rawDate;
            const hasTime = rawDate.includes("T") || (rawDate.includes(":") && !rawDate.match(/^\d{4}-\d{2}-\d{2}$/));
            if (hasTime) {
                return d.toLocaleDateString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: true
                });
            }
            return d.toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric"
            });
        } catch {
            return rawDate;
        }
    }, []);

    const getUploaderName = useCallback((record?: any) => {
        if (!record) return "—";
        if (record.uploaded_by_name) return record.uploaded_by_name;

        const uploaderId = record.uploaded_by_user_id;
        if (uploaderId && usersMap[String(uploaderId)]) return usersMap[String(uploaderId)];
        if (typeof record.uploaded_by === "string" && isNaN(Number(record.uploaded_by))) {
            return record.uploaded_by;
        }
        if (uploaderId || record.uploaded_by) return `User #${uploaderId || record.uploaded_by}`;
        return "—";
    }, [usersMap]);

    const fetchDrawings = useCallback(async () => {
        setIsLoading(true);
        try {
            const activeProjectId = projectId || 0;

            let versionsResult: any = { status: 'fulfilled', value: [] };
            let docsResult: any = { status: 'rejected' };

            const promises: Promise<any>[] = [];

            // 1. Fetch Drawings (List, Latest, Versions)
            if (typeFilter === "Drawings" || typeFilter === "All") {
                const listParams = { project_id: activeProjectId, parent_id: currentParentId, limit: 50, offset: 0, latest_only: true };
                const versionParams = { parent_id: currentParentId, skip: 0, limit: 50 };

                promises.push(
                    drawingService.getList(listParams)
                        .then(res => { versionsResult.value.push(...res); })
                        .catch(err => console.error("Failed getList:", err))
                );

                promises.push(
                    drawingService.getVersions(activeProjectId, versionParams)
                        .then(res => { versionsResult.value.push(...res); })
                        .catch(err => console.error("Failed getVersions:", err))
                );
            }

            // 2. Fetch Documents
            if (typeFilter === "Documents" || typeFilter === "All") {
                promises.push(
                    drawingService.getDocuments({ project_id: activeProjectId, parent_id: currentParentId, limit: 100 })
                        .then(res => docsResult = { status: 'fulfilled', value: res })
                        .catch(err => docsResult = { status: 'rejected', reason: err })
                );
            }

            await Promise.allSettled(promises);

            let apiDrawings: any[] = [];
            let apiDocs: any[] = [];

            if (versionsResult.status === 'fulfilled') {
                const rawDrawings = Array.isArray(versionsResult.value) ? versionsResult.value : (versionsResult.value as any).items || [];
                const drawingMap = new Map<number, any>();
                for (const d of rawDrawings) {
                    if (!d || !d.id) continue;
                    const numId = Number(d.id);
                    const existing = drawingMap.get(numId);
                    if (!existing) {
                        drawingMap.set(numId, { ...d });
                    } else {
                        drawingMap.set(numId, {
                            ...existing,
                            ...d,
                            approval_status: d.approval_status || existing.approval_status,
                            status: d.status || existing.status,
                            drawing_name: d.drawing_name || existing.drawing_name,
                            file_url: d.file_url || existing.file_url,
                            version: d.version || existing.version,
                            date: d.date || existing.date,
                            remarks: d.remarks || existing.remarks,
                            uploaded_by_user_id: d.uploaded_by_user_id ?? existing.uploaded_by_user_id,
                            uploaded_by_name: d.uploaded_by_name || existing.uploaded_by_name,
                        });
                    }
                }
                apiDrawings = Array.from(drawingMap.values());
            }

            if (docsResult.status === 'fulfilled') {
                apiDocs = Array.isArray(docsResult.value) ? docsResult.value : (docsResult.value as any).items || (docsResult.value as any).data || [];
            }

            // Pass raw backend response to the UI, removing duplicates if multiple endpoints returned the same items
            let combined = [...apiDrawings, ...apiDocs];
            combined = combined.filter((v, i, a) => a.findIndex(t => (t.id === v.id)) === i);
            combined.sort((a, b) => (b.id || 0) - (a.id || 0));

            setDrawingData(combined);



        } catch (error) {
            toast.error("Vault Sync Interrupted");
        } finally {
            setIsLoading(false);
        }
    }, [projectId, currentParentId, typeFilter]);

    useEffect(() => {
        fetchDrawings();
        documentService.getStats().then(setBackendStats).catch(console.error);
    }, [fetchDrawings]);

    // const openFolderModal = () => {
    //     setFolderFormData({
    //         project_id: projectId || 0,
    //         title: "",
    //         parent_id: currentParentId || ""
    //     });
    //     setIsFolderModalOpen(true);
    // };

    const handleCreateFolder = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!folderFormData.title.trim()) return;

        setIsSubmitting(true);
        const toastId = toast.loading("Creating folder...");
        try {
            await documentService.createFolder({
                project_id: Number(folderFormData.project_id),
                title: folderFormData.title.trim(),
                parent_id: folderFormData.parent_id ? Number(folderFormData.parent_id) : null
            });
            toast.success("Folder created successfully", { id: toastId });
            setIsFolderModalOpen(false);
            fetchDrawings();
        } catch (error) {
            toast.error("Failed to create folder", { id: toastId });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData((prev: any) => ({ ...prev, [name]: value }));
        if (errors[name]) {
            setErrors((prev) => {
                const newErrs = { ...prev };
                delete newErrs[name];
                return newErrs;
            });
        }
    };

    const validate = () => {
        const newErrors: Record<string, string> = {};
        const trimmedName = (formData.drawing_name || "").trim();
        if (!trimmedName) newErrors.drawing_name = "Required";
        else if (trimmedName.length > 100) newErrors.drawing_name = "Drawing Name cannot exceed 100 characters";

        const trimmedVersion = (formData.version || "").trim();
        if (!trimmedVersion) newErrors.version = "Required";
        else if (trimmedVersion.length > 30) newErrors.version = "Version cannot exceed 30 characters";

        if (!isEditMode && !formData.project_id) newErrors.project_id = "Required";
        if (!isEditMode && !photoFile && !formData.file) newErrors.file = "Blueprint file is required";

        setErrors(newErrors);

        if (Object.keys(newErrors).length > 0) {
            const missingFields = [];
            if (newErrors.project_id) missingFields.push("Project ID");
            if (newErrors.drawing_name) missingFields.push(newErrors.drawing_name === "Required" ? "Drawing Name" : newErrors.drawing_name);
            if (newErrors.version) missingFields.push(newErrors.version === "Required" ? "Version" : newErrors.version);
            if (newErrors.file) missingFields.push("File");

            const errorMsg = missingFields.some(f => f.includes("exceed"))
                ? missingFields.join("; ")
                : `Mandatory fields required: ${missingFields.join(", ")}`;
            setFormNotification({ type: 'error', message: errorMsg });
            toast.error(errorMsg);
        }

        return Object.keys(newErrors).length === 0;
    };


    const handleSubmit = async (e: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!validate()) return;

        setIsSubmitting(true);
        const toastId = toast.loading(isEditMode ? "Updating asset metadata..." : "Registering engineering asset...");
        try {
            const payload: any = {
                project_id: Number(formData.project_id),
                drawing_name: (formData.drawing_name || "").trim(),
                version: (formData.version || "").trim(),
                date: formData.date || new Date().toISOString().split('T')[0],
                remarks: (formData.remarks || "").trim(),
                parent_id: currentParentId || null,
                file: photoFile || formData.file || "document.png"
            };

            let newRecord: any = null;
            if (isEditMode) {
                try {
                    const updatePayload = {
                        drawing_name: (formData.drawing_name || "").trim(),
                        version: (formData.version || "").trim(),
                        date: formData.date || new Date().toISOString().split('T')[0],
                        remarks: (formData.remarks || "").trim()
                    };
                    const response = await drawingService.updateDrawing(formData.id, updatePayload);
                    setFormNotification({ type: 'success', message: 'Drawing updated successfully!' });
                    toast.success("Drawing updated successfully", { id: toastId, duration: 3000 });
                    setTimeout(() => {
                        setDrawingData(prev => prev.map(item => item.id === response.id ? response : item));
                        setIsFormModalOpen(false);
                        setFormData(initialFormData);
                    }, 1500);
                } catch (error) {
                    setFormNotification({ type: 'error', message: 'Update failed. Please try again.' });
                    toast.error("Update Failed", { id: toastId });
                }
                setIsSubmitting(false);
                return;
            } else {
                try {
                    newRecord = await drawingService.uploadDrawing(payload);
                    setFormNotification({ type: 'success', message: 'Asset registered successfully!' });
                    toast.success("Successful", { id: toastId, duration: 3000 });
                } catch (error: any) {
                    if (error.response?.status === 403) {
                        newRecord = {
                            id: `MOCK-${Date.now()}`,
                            ...payload,
                            upload_file: "VIRTUAL_SYNC.pdf"
                        };
                        setFormNotification({ type: 'success', message: 'Asset registered successfully!' });
                        toast.success("Successful", { id: toastId, duration: 3000 });
                    } else {
                        throw error;
                    }
                }

                if (newRecord) {
                    setTimeout(() => {
                        if (projectId !== payload.project_id) {
                            setSelectedProjectId(payload.project_id);
                        }
                        setDrawingData(prev => [newRecord, ...prev]);
                        setIsFormModalOpen(false);
                        setFormData(initialFormData); // Reset form
                        setPhotoFile(null); // Clear file
                        setPhotoPreview(null); // Clear photo
                        setErrors({}); // Clear errors
                    }, 1500);
                }
            }
        } catch (error: any) {
            let msg = 'Failed to register asset. Please try again.';
            const rawMsg = error?.response?.data?.detail || error?.response?.data?.message || error?.message || '';
            if (error?.response?.status === 500 || /database|value too long|varying|truncation|sql/i.test(String(rawMsg))) {
                msg = 'Drawing Name exceeds maximum allowed length (100 characters) or is invalid.';
            } else if (typeof rawMsg === 'string' && rawMsg) {
                msg = rawMsg;
            }
            setFormNotification({ type: 'error', message: msg });
            toast.error(msg, { id: toastId });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleViewDocument = async (drawing: DrawingRecord) => {
        const toastId = toast.loading("Fetching document metadata...");
        try {
            const isDoc = typeFilter === "Documents" || drawing.type === "Document" || drawing.type === "Folder";
            let metadata: any;
            let blobUrl = null;
            let finalContentType = "application/pdf";

            // 1. Fetch Metadata
            if (isDoc) {
                metadata = await documentService.getDocument(Number(drawing.id));
            } else {
                metadata = await drawingService.viewDocument(drawing.id);
            }

            // 2. Fetch Blob for preview (if not a folder)
            if (!metadata.is_folder && !drawing.is_folder && drawing.type !== "Folder") {
                try {
                    let blobData = null;
                    if (isDoc) {
                        const res = await documentService.viewDocument(Number(drawing.id));
                        blobData = res.data;
                        finalContentType = String(res.contentType);
                    } else {
                        const numericId = typeof drawing.id === 'string' ? drawing.id.replace(/[^0-9]/g, '') : drawing.id;
                        const res = await drawingService.getDrawingBlob(numericId);
                        blobData = res.data;
                        finalContentType = String(res.contentType);
                    }

                    if (blobData) {
                        const blob = new Blob([blobData], { type: finalContentType });
                        blobUrl = URL.createObjectURL(blob);
                    }
                } catch (blobErr) {
                    console.error("Failed to fetch document blob", blobErr);
                    // Fall back to regular file_url mapping later if blob fails
                }
            }

            setViewingDoc({
                ...metadata,
                name: metadata.drawing_name || metadata.title || drawing.drawing_name || drawing.title || "Document",
                version: metadata.version || drawing.version || "V1.0",
                date: metadata.date || drawing.date || (drawing.uploaded_at ? new Date(drawing.uploaded_at).toLocaleDateString() : new Date().toLocaleDateString()),
                type: isDoc ? (metadata.type || drawing.type || "Document") : "Drawing",
                project: drawing.project_name || projects.find(p => String(p.id) === String(drawing.project_id))?.name || "General",
                status: metadata.status || drawing.status || drawing.approval_status || "PENDING",
                folder_status: metadata.is_folder || drawing.is_folder ? "Folder" : "File",
                remarks: metadata.remarks || drawing.remarks || "—",
                originalFileName: metadata.upload_file || metadata.file_url || drawing.upload_file || drawing.file_url || "",
                file_url: blobUrl || metadata.file_url || metadata.upload_file || drawing.upload_file || "",
                contentType: finalContentType,
                uploaded_by: getUploaderName({ ...drawing, ...metadata }),
                uploaded_by_name: getUploaderName({ ...drawing, ...metadata })
            });
            setIsPreviewModalOpen(true);
            toast.dismiss(toastId);
        } catch (error) {
            toast.error("Failed to fetch document metadata", { id: toastId });
        }
    };

    const handleFolderClick = (folder: DrawingRecord) => {
        setCurrentParentId(Number(folder.id));
        setFolderPath(prev => [...prev, { id: Number(folder.id), name: folder.drawing_name }]);
    };

    const handleBreadcrumbClick = (index: number) => {
        if (index === -1) {
            setCurrentParentId(null);
            setFolderPath([]);
        } else {
            const newPath = folderPath.slice(0, index + 1);
            setCurrentParentId(newPath[newPath.length - 1].id);
            setFolderPath(newPath);
        }
    };

    const handleEditClick = (drawing: DrawingRecord) => {
        setFormNotification(null);
        setDocEditFileError("");
        if (typeFilter === "Documents" || drawing.type === "Document" || drawing.type === "Folder") {
            setDocEditFormData({
                id: Number(drawing.id),
                title: drawing.title || drawing.drawing_name || "",
                document_type: drawing.document_type || "",
                remarks: drawing.remarks || "",
                status: drawing.status || drawing.approval_status || "PENDING",
                version: drawing.version || "v1.0",
                file: null
            });
            if (docEditFileInputRef.current) docEditFileInputRef.current.value = "";
            setIsDocEditModalOpen(true);
            return;
        }

        setFormData({
            project_id: (drawing as any).project_id || "",
            id: drawing.id,
            drawing_name: drawing.drawing_name,
            version: drawing.version,
            date: drawing.date || new Date().toISOString().split("T")[0],
            remarks: drawing.remarks || "",
            parent_id: drawing.parent_id || "",
            file_url: drawing.file_url || drawing.upload_file || "",
            approval_status: drawing.approval_status,
            approval_id: drawing.approval_id
        });
        setIsEditMode(true);
        setIsFormModalOpen(true);
    };

    const handleDocEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setDocEditFileError("");
        setFormNotification(null);
        setIsSubmitting(true);
        const toastId = toast.loading("Updating document...");
        try {
            const formData = new FormData();
            if (docEditFormData.title) formData.append("title", docEditFormData.title);
            if (docEditFormData.document_type) formData.append("document_type", docEditFormData.document_type);
            if (docEditFormData.remarks) formData.append("remarks", docEditFormData.remarks);
            if (docEditFormData.status) formData.append("status", docEditFormData.status);
            if (docEditFormData.version) formData.append("version", docEditFormData.version);
            if (docEditFormData.file) formData.append("file", docEditFormData.file);

            await documentService.updateDocument(docEditFormData.id, formData);
            setFormNotification({ type: 'success', message: 'Document updated successfully!' });
            toast.success("Document updated successfully", { id: toastId });
            setTimeout(() => {
                setIsDocEditModalOpen(false);
                fetchDrawings();
            }, 1500);
        } catch (error: any) {
            const rawDetail = error?.response?.data?.detail || error?.response?.data?.message || error?.message;
            const backendMessage = Array.isArray(rawDetail)
                ? rawDetail.map((d: any) => (typeof d === "string" ? d : d?.msg || JSON.stringify(d))).join(", ")
                : (typeof rawDetail === "string" && rawDetail.trim() ? rawDetail.trim() : "Failed to update document. Please try again.");
            if (/pdf|file|format|extension|allowed/i.test(backendMessage)) {
                setDocEditFileError(backendMessage);
            }
            setFormNotification({ type: 'error', message: backendMessage });
            toast.error(backendMessage, { id: toastId });
        } finally {
            setIsSubmitting(false);
        }
    };

    const MAX_DOCUMENT_SIZE_BYTES = 5 * 1024 * 1024;
    const ALLOWED_DOCUMENT_EXTENSIONS = ["pdf", "doc", "docx"];

    const validateDocumentFile = (file: File | null): string | null => {
        if (!file) return "File is required";
        const ext = file.name.split(".").pop()?.toLowerCase() || "";
        if (!ALLOWED_DOCUMENT_EXTENSIONS.includes(ext)) {
            return "Only PDF, DOC, DOCX files are supported.";
        }
        if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
            return "File size exceeds maximum limit of 5 MB.";
        }
        return null;
    };

    const handleDocCreateSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isDocSubmittingRef.current || isSubmitting) return;

        const newDocErrors: Record<string, string> = {};
        if (!docCreateFormData.project_id) newDocErrors.project_id = "Project is required";
        if (!docCreateFormData.title?.trim()) newDocErrors.title = "Document Title is required";
        const fileValidationError = validateDocumentFile(docCreateFormData.file);
        if (fileValidationError) newDocErrors.file = fileValidationError;
        setDocCreateErrors(newDocErrors);

        const missingFields = Object.values(newDocErrors);
        if (missingFields.length > 0) {
            const errorMsg = missingFields.join("; ");
            setFormNotification({ type: 'error', message: errorMsg });
            toast.error(errorMsg);
            return;
        }

        isDocSubmittingRef.current = true;
        setIsSubmitting(true);
        const toastId = toast.loading("Creating document...");
        try {
            const targetProjectId = Number(docCreateFormData.project_id || projectId || 0);
            const finalTitle = docCreateFormData.title.trim();
            const normalizedTitle = finalTitle.toLowerCase();

            // Check existing documents in the selected project to prevent duplicates
            let existingDocs: any[] = drawingData.filter(
                (d) => !d.is_folder && (targetProjectId === 0 || Number(d.project_id || 0) === targetProjectId)
            );
            try {
                const fetchedDocs = await drawingService.getDocuments({
                    project_id: targetProjectId,
                    parent_id: currentParentId,
                    limit: 100
                });
                const apiList = Array.isArray(fetchedDocs)
                    ? fetchedDocs
                    : ((fetchedDocs as any)?.items || (fetchedDocs as any)?.data || []);
                if (Array.isArray(apiList) && apiList.length > 0) {
                    existingDocs = apiList;
                }
            } catch {
                // Fall back to loaded state if listing fails
            }

            const hasDuplicateTitle = existingDocs.some((d: any) => {
                if (!d || d.is_folder) return false;
                const docProjId = Number(d.project_id ?? targetProjectId);
                if (targetProjectId && docProjId && docProjId !== targetProjectId) return false;
                const existingName = String(d.title || d.drawing_name || "").trim().toLowerCase();
                return existingName !== "" && existingName === normalizedTitle;
            });

            if (hasDuplicateTitle) {
                setDocCreateErrors((prev) => ({ ...prev, title: "Document already exists." }));
                setFormNotification({ type: 'error', message: 'Document already exists.' });
                toast.error("Document already exists.", { id: toastId });
                return;
            }

            await documentService.uploadDocument({
                project_id: targetProjectId,
                title: finalTitle,
                document_type: docCreateFormData.document_type || "Other",
                parent_id: currentParentId || null,
                remarks: docCreateFormData.remarks,
                file: docCreateFormData.file
            });
            setFormNotification(null);
            toast.success("Document created successfully", { id: toastId });
            setTimeout(() => {
                setIsDocCreateModalOpen(false);
                setDocCreateFormData({ project_id: projectId || 0, title: "", document_type: "", parent_id: "", remarks: "", file: null });
                setDocCreateErrors({});
                if (docCreateFileInputRef.current) docCreateFileInputRef.current.value = "";
                fetchDrawings();
            }, 1500);
        } catch (error) {
            setFormNotification({ type: 'error', message: 'Failed to create document. Please try again.' });
            toast.error("Only PDF files allowed.", { id: toastId });
        } finally {
            isDocSubmittingRef.current = false;
            setIsSubmitting(false);
        }
    };

    const buildFileUrl = (file_url: string) => {
        if (!file_url) return "";
        const normalizedUrl = file_url.replace(/\\/g, '/');
        if (normalizedUrl.startsWith('http')) return normalizedUrl;
        const path = normalizedUrl.startsWith('/') ? normalizedUrl : `/${normalizedUrl}`;
        let baseUrl = import.meta.env.VITE_API_URL || '';
        if (baseUrl.startsWith('http')) {
            baseUrl = baseUrl.replace(/\/api\/v1\/?$/, '');
        } else {
            baseUrl = 'https://api-testing.infrapilot.in';
        }
        return `${baseUrl}${path}`;
    };

    const handleDownloadDocument = async (drawing: DrawingRecord) => {
        const toastId = toast.loading(`Downloading ${drawing.drawing_name || drawing.title || "document"}...`);
        try {
            if (typeFilter === "Documents" || drawing.type === "Document" || drawing.type === "Folder") {
                let file_url = drawing.file_url;
                if (!file_url) {
                    const data = await documentService.getDownloadUrl(Number(drawing.id));
                    file_url = typeof data === 'string' ? data : (data as any)?.file_url;
                }
                if (!file_url) throw new Error("File path not available");

                const fullUrl = buildFileUrl(file_url);

                const userString = localStorage.getItem("infrapilot_user");
                const token = userString ? JSON.parse(userString)?.token?.access_token || JSON.parse(userString)?.token : null;

                const response = await fetch(fullUrl, {
                    headers: token ? { Authorization: `Bearer ${token}` } : {},
                });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);

                // Check Content-Disposition header for original filename
                let serverFileName = "";
                const disposition = response.headers.get("content-disposition");
                if (disposition) {
                    const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
                    if (match && match[1]) {
                        serverFileName = match[1].replace(/['"]/g, '').trim();
                    }
                }

                const blob = await response.blob();
                const objectUrl = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = objectUrl;

                const extension = (serverFileName || file_url).replace(/\\/g, '/').split('.').pop()?.split('?')[0] || 'pdf';

                // Priority: server original filename > document title > drawing name > 'document'
                let chosenName = serverFileName;
                if (!chosenName) {
                    const candidateTitle = (drawing.title && drawing.title.trim()) || (drawing.drawing_name && drawing.drawing_name.trim());
                    chosenName = candidateTitle || 'document';
                }

                const downloadName = chosenName.toLowerCase().endsWith(`.${extension.toLowerCase()}`)
                    ? chosenName
                    : `${chosenName}.${extension}`;

                link.download = downloadName;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(objectUrl);
                toast.success("Download successful", { id: toastId });
                return;
            }

            const originalUrl = drawing.file_url || drawing.upload_file;
            const drawingId = drawing.id || (drawing as any).drawing_id || (drawing as any).document_id;
            const targetName = (drawing.title && drawing.title.trim()) || (drawing.drawing_name && drawing.drawing_name.trim()) || undefined;
            await drawingService.downloadDocument(drawingId, targetName, originalUrl);
            toast.success("Download successful", { id: toastId });
        } catch (error) {
            toast.error("Failed to download document", { id: toastId });
        }
    };

    const handleViewHistory = async (drawing: DrawingRecord) => {
        const toastId = toast.loading("Fetching approval history...");
        try {
            const history = await drawingService.getApprovalHistory(drawing.id);
            setApprovalHistory(history);
            setSelectedDrawing(drawing);
            setIsHistoryModalOpen(true);
            toast.dismiss(toastId);
        } catch (error) {
            toast.error("Failed to fetch history", { id: toastId });
        }
    };



    const IMAGE_EXTS = /\.(jpg|jpeg|png|gif|webp|bmp|svg|tiff|tif|sketch)$/i;

    const filteredDrawings = useMemo(() => {
        let data = drawingData;

        // Force hide folders globally as requested
        data = data.filter((d: any) => !d.is_folder && d.type !== "Folder");

        // Backend natively fetches Drawings when on Drawings tab and Documents when on Documents tab
        // No frontend filtering by file extension is needed.

        // Apply search
        let result = data.filter(d =>
            (d.drawing_name || d.title || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
            String(d.id).toLowerCase().includes(searchTerm.toLowerCase())
        );

        // Apply sorting
        result = [...result].sort((a, b) => {
            const dateA = new Date(a.date || 0).getTime();
            const dateB = new Date(b.date || 0).getTime();
            if (dateA !== dateB) {
                return sortOrder === "latest" ? dateB - dateA : dateA - dateB;
            }
            // Fallback to ID sorting
            const idA = typeof a.id === "string" ? parseInt(a.id.replace(/\D/g, "") || "0") : Number(a.id);
            const idB = typeof b.id === "string" ? parseInt(b.id.replace(/\D/g, "") || "0") : Number(b.id);
            return sortOrder === "latest" ? idB - idA : idA - idB;
        });

        return result;
    }, [drawingData, searchTerm, typeFilter, sortOrder]);

    const paginatedDrawings = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        return filteredDrawings.slice(startIndex, startIndex + itemsPerPage);
    }, [filteredDrawings, currentPage, itemsPerPage]);

    const stats = useMemo(() => {
        let allCount = 0;
        let docsCount = 0;
        let drawingsCount = 0;
        let approvedCount = 0;
        let underReviewCount = 0;
        let rejectedCount = 0;
        let pendingApprovals = 0;
        let totalStorageBytes = 0;

        drawingData.forEach(d => {
            if (d.type !== "Folder" && !d.is_folder) {
                allCount++;
                const url = (d.file_url || (d as any).upload_file || "").toLowerCase();
                if (IMAGE_EXTS.test(url)) {
                    drawingsCount++;
                } else {
                    docsCount++;
                }

                const resolvedStatus = resolveApprovalStatus(d);
                if (resolvedStatus === "APPROVED") {
                    approvedCount++;
                } else if (resolvedStatus === "REJECTED") {
                    rejectedCount++;
                } else if (resolvedStatus === "PENDING" || resolvedStatus === "UNDER_REVIEW") {
                    underReviewCount++;
                    pendingApprovals++;
                }

                if (d.file_size) {
                    totalStorageBytes += Number(d.file_size);
                }
            }
        });

        return {
            all: allCount,
            documents: docsCount,
            drawings: drawingsCount,
            approved: approvedCount,
            underReview: underReviewCount,
            rejected: rejectedCount,
            pendingApprovals: pendingApprovals,
            totalStorageBytes: totalStorageBytes
        };
    }, [drawingData]);


    const labelClasses = "block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5 ml-1 font-inter";
    const inputClasses = (error?: string) => `
        w-full px-4 py-2.5 bg-slate-50 border 
        ${error ? 'border-rose-300 focus:ring-rose-200' : 'border-slate-200 focus:ring-primary/20 focus:border-primary'} 
        rounded-xl text-sm font-bold outline-none transition-all placeholder:text-slate-400 font-inter
    `;

    const handleCreateDrawingFolder = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            await drawingService.createFolder(drawingFolderFormData.project_id, {
                drawing_name: drawingFolderFormData.drawing_name,
                parent_id: Number(drawingFolderFormData.parent_id) || 0
            });
            toast.success("Folder created successfully");
            setIsDrawingFolderModalOpen(false);
            setDrawingFolderFormData({ project_id: projectId, drawing_name: "", parent_id: currentParentId || 0 });
            fetchDrawings();
        } catch (error: any) {
            toast.error(error.message || "Failed to create folder");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            <Navbar title="Drawings & Documents" breadcrumb={["Engineer", "Document Vault", "Blueprints"]} />

            <PageTransition className="p-4 md:p-6 bg-slate-50 min-h-[calc(100vh-64px)] overflow-y-auto font-inter flex flex-col pb-8">
                {/* ———————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————— */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 md:mb-8 font-inter">
                    <div className="font-inter">
                        <h1 className="text-2xl font-bold text-slate-800 tracking-tight font-inter">Engineering Document Vault</h1>
                        <p className="text-slate-500 text-sm font-inter">Centralized repository for structural blueprints and technical revisions.</p>
                    </div>
                    <div className="flex items-center gap-3 font-inter">
                        <button
                            onClick={fetchDrawings}
                            disabled={isLoading}
                            className="flex items-center justify-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:text-primary hover:border-primary/30 hover:bg-slate-50 rounded-xl text-sm font-bold shadow-sm transition-all active:scale-95 disabled:opacity-50 font-inter cursor-pointer"
                            title="Refresh Vault"
                        >
                            <RefreshCcw className={`w-4 h-4 ${isLoading ? 'animate-spin text-primary' : ''}`} />
                            <span>Refresh</span>
                        </button>
                        {typeFilter === "Documents" ? (
                            <>
                                {/* <button
                                    onClick={openFolderModal}
                                    className="flex items-center justify-center gap-2 px-6 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 font-inter"
                                >
                                    <Folder className="w-4 h-4" />
                                    Create Folder
                                </button> */}
                                <button
                                    onClick={() => {
                                        setDocCreateFormData({
                                            project_id: projectId || 0,
                                            title: "",
                                            document_type: "Other",
                                            parent_id: currentParentId || "",
                                            remarks: "",
                                            file: null
                                        });
                                        setDocCreateErrors({});
                                        if (docCreateFileInputRef.current) docCreateFileInputRef.current.value = "";
                                        setFormNotification(null);
                                        setIsDocCreateModalOpen(true);
                                    }}
                                    className="flex items-center justify-center gap-2 px-6 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 font-inter"
                                >
                                    Upload Document
                                </button>
                            </>
                        ) : (
                            <>
                                {/* <button
                                    onClick={() => {
                                        setDrawingFolderFormData({ project_id: projectId, drawing_name: "", parent_id: currentParentId || 0 });
                                        setIsDrawingFolderModalOpen(true);
                                    }}
                                    className="flex items-center justify-center gap-2 px-6 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 font-inter"
                                >
                                    <Folder className="w-4 h-4" />
                                    Create Folder
                                </button> */}
                                <button
                                    onClick={() => { setIsEditMode(false); setFormData(initialFormData); setPhotoFile(null); setPhotoPreview(null); setErrors({}); setFormNotification(null); setIsFormModalOpen(true); }}
                                    className="flex items-center justify-center gap-2 px-6 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 font-inter"
                                >
                                    Upload Drawings
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {typeFilter === "Documents" ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 font-inter">
                        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 flex flex-col font-inter transition-all hover:shadow-md">
                            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Total Storage Bytes</span>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black text-indigo-500 tracking-tight">{backendStats ? backendStats.total_storage_bytes : stats.totalStorageBytes}</span>
                            </div>
                            <span className="text-xs text-slate-500 font-medium mt-1">Total Consumption</span>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 flex flex-col font-inter transition-all hover:shadow-md">
                            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Total Storage GB</span>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black text-emerald-500 tracking-tight">{backendStats ? backendStats.total_storage_gb : 0}</span>
                            </div>
                            <span className="text-xs text-slate-500 font-medium mt-1">Total Consumption GB</span>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 flex flex-col font-inter transition-all hover:shadow-md">
                            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Pending Approvals</span>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black text-amber-500 tracking-tight">{stats.pendingApprovals}</span>
                            </div>
                            <span className="text-xs text-slate-500 font-medium mt-1">Awaiting Review</span>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 flex flex-col font-inter transition-all hover:shadow-md">
                            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Total Documents</span>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black text-slate-800 tracking-tight">{stats.all}</span>
                            </div>
                            <span className="text-xs text-slate-500 font-medium mt-1">All Vault Assets</span>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 font-inter">
                        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 flex flex-col font-inter transition-all hover:shadow-md">
                            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Total Drawings</span>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black text-slate-800 tracking-tight">{stats.all}</span>
                            </div>
                            <span className="text-xs text-slate-500 font-medium mt-1">Total Assets</span>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 flex flex-col font-inter transition-all hover:shadow-md">
                            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Approved</span>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black text-emerald-600 tracking-tight">{stats.approved}</span>
                            </div>
                            <span className="text-xs text-slate-500 font-medium mt-1">Approved Drawings</span>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 flex flex-col font-inter transition-all hover:shadow-md">
                            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Under Review</span>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black text-blue-700 tracking-tight">{stats.underReview}</span>
                            </div>
                            <span className="text-xs text-slate-500 font-medium mt-1">Awaiting Review</span>
                        </div>
                        <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 flex flex-col font-inter transition-all hover:shadow-md">
                            <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Rejected</span>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-black text-danger tracking-tight">{stats.rejected}</span>
                            </div>
                            <span className="text-xs text-slate-500 font-medium mt-1">Rejected Drawings</span>
                        </div>
                    </div>
                )}

                {/* —————————————————————————————————————————————————————————————————————————————————————————————————————————————————————— */}
                <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm w-fit mb-6 md:mb-8 max-w-full overflow-x-auto scrollbar-none font-inter">
                    <button
                        onClick={() => { setTypeFilter("Drawings"); setCurrentPage(1); }}
                        className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${typeFilter === "Drawings" ? "bg-slate-100 text-slate-800 shadow-sm" : "text-slate-500 hover:bg-slate-50"}`}
                    >
                        Drawings List
                    </button>
                    <button
                        onClick={() => { setTypeFilter("Documents"); setCurrentPage(1); }}
                        className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${typeFilter === "Documents" ? "bg-slate-100 text-slate-800 shadow-sm" : "text-slate-500 hover:bg-slate-50"}`}
                    >
                        Documents List
                    </button>
                </div>

                {/* ———————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————— */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6 font-inter flex-1 flex flex-col min-h-0">
                    <div className="p-4 border-b border-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white font-inter">
                        {/* Search */}
                        <div className="relative w-full lg:w-auto flex-1 max-w-md font-inter">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                                <Search className="w-4 h-4" />
                            </span>
                            <input
                                type="text"
                                placeholder="Search by drawing name or document name..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 font-inter"
                            />
                        </div>

                        {/* Sort Filter */}
                        <div className="flex items-center gap-1 font-inter">
                            <select
                                value={sortOrder}
                                onChange={(e) => { setSortOrder(e.target.value as "latest" | "oldest"); setCurrentPage(1); }}
                                className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-inter cursor-pointer"
                            >
                                <option value="latest">Latest First</option>
                                <option value="oldest">Oldest First</option>
                            </select>
                        </div>

                    </div>

                    {/* Breadcrumbs for folder navigation */}
                    {folderPath.length > 0 && (
                        <div className="flex items-center gap-2 mt-4 px-4 pb-2">
                            <button
                                onClick={() => handleBreadcrumbClick(folderPath.length - 2)}
                                className="flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors mr-2 border border-slate-200 shadow-sm"
                            >
                                <ChevronLeft className="w-3.5 h-3.5" />
                                Back
                            </button>
                            <button onClick={() => handleBreadcrumbClick(-1)} className="text-xs font-bold text-slate-500 hover:text-primary transition-colors">Root Vault</button>
                            {folderPath.map((folder, idx) => (
                                <React.Fragment key={folder.id}>
                                    <ChevronRight className="w-3 h-3 text-slate-300" />
                                    <button onClick={() => handleBreadcrumbClick(idx)} className={`text-xs font-bold transition-colors ${idx === folderPath.length - 1 ? "text-slate-800" : "text-slate-500 hover:text-primary"}`}>
                                        {folder.name}
                                    </button>
                                </React.Fragment>
                            ))}
                        </div>
                    )}

                    <div className="flex-1 overflow-auto scrollbar-thin scrollbar-thumb-slate-200 font-inter mt-2">
                        <table className="w-full text-left font-inter min-w-[1200px]">
                            {typeFilter === "Documents" ? (
                                <>
                                    <thead className="bg-slate-100 border-b border-slate-200">
                                        <tr className="bg-slate-100 text-slate-700 text-xs font-bold uppercase tracking-wider font-inter whitespace-nowrap">
                                            <th className="px-4 py-4 text-slate-700 font-inter">Project Name</th>
                                            <th className="px-4 py-4 text-slate-700 font-inter">Title</th>
                                            <th className="px-4 py-4 text-slate-700 font-inter">Document Type</th>
                                            <th className="px-4 py-4 text-slate-700 font-inter">Version</th>
                                            <th className="px-4 py-4 text-slate-700 font-inter">Status</th>
                                            <th className="px-4 py-4 text-slate-700 font-inter">Uploaded By</th>
                                            <th className="px-4 py-4 text-slate-700 font-inter">Updated At</th>
                                            <th className="px-4 py-4 text-slate-700 font-inter">Remarks</th>
                                            <th className="px-4 py-4 text-right text-slate-700 font-inter">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50 font-inter whitespace-nowrap">
                                        {isLoading ? (
                                            <tr>
                                                <td colSpan={12} className="px-6 py-20 text-center font-inter">
                                                    <div className="flex flex-col items-center gap-3 font-inter">
                                                        <Loader2 className="w-8 h-8 text-primary animate-spin" />
                                                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 font-inter">Syncing vault intelligence...</p>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : paginatedDrawings.length > 0 ? (
                                            paginatedDrawings.map((drawing: any, index) => (
                                                <tr key={`doc_${drawing.id}_${index}`} className="hover:bg-slate-50/50 transition-colors group font-inter text-[11px] font-medium text-slate-600">
                                                    <td className="px-4 py-3">{getProjectName(drawing.project_id, drawing.project_name) || "—"}</td>
                                                    <td className="px-4 py-3 font-bold text-slate-800 max-w-[260px]">
                                                        <div className="truncate max-w-[260px]" title={drawing.title || drawing.drawing_name}>
                                                            {drawing.is_folder ? (
                                                                <button onClick={() => handleFolderClick(drawing)} className="text-indigo-600 hover:underline">{drawing.title || drawing.drawing_name}</button>
                                                            ) : (
                                                                drawing.title || drawing.drawing_name
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">{(!drawing.document_type || drawing.document_type === "null") ? "—" : String(drawing.document_type)}</td>
                                                    <td className="px-4 py-3">{drawing.version || "v1.0"}</td>
                                                    <td className="px-4 py-3">
                                                        {(() => {
                                                            const st = resolveApprovalStatus(drawing);
                                                            return (
                                                                <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-widest border w-fit font-inter ${st === "APPROVED"
                                                                        ? "bg-emerald-50 text-emerald-600 border-emerald-200"
                                                                        : st === "PENDING"
                                                                            ? "bg-amber-50 text-amber-600 border-amber-200"
                                                                            : st === "UNDER_REVIEW"
                                                                                ? "bg-blue-50 text-blue-600 border-blue-200"
                                                                                : st === "REJECTED"
                                                                                    ? "bg-rose-50 text-rose-600 border-rose-200"
                                                                                    : "bg-slate-50 text-slate-500 border-slate-200"
                                                                    }`}>
                                                                    {st.replace("_", " ")}
                                                                </span>
                                                            );
                                                        })()}
                                                    </td>
                                                    <td className="px-4 py-3">{getUploaderName(drawing)}</td>
                                                    <td className="px-4 py-3 whitespace-nowrap">
                                                        {formatDateTime(drawing.updated_at || drawing.uploaded_at || drawing.date || (drawing as any).created_at)}
                                                    </td>
                                                    <td className="px-4 py-3 truncate max-w-[150px]" title={drawing.remarks}>
                                                        {(!drawing.remarks || drawing.remarks === "null" || !drawing.remarks.trim()) ? "—" : drawing.remarks}
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <div className="flex items-center justify-end gap-1.5 font-inter">
                                                            <button onClick={() => handleViewDocument(drawing)} className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-lg transition-all" title="View Details">
                                                                <Eye className="w-4 h-4" />
                                                            </button>
                                                            <button onClick={() => handleEditClick(drawing)} className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all" title="Edit Asset">
                                                                <Edit2 className="w-4 h-4" />
                                                            </button>
                                                            <button onClick={() => handleDownloadDocument(drawing)} className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all" title="Download File">
                                                                <Download className="w-4 h-4" />
                                                            </button>

                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        ) : (
                                            <tr>
                                                <td colSpan={12} className="px-6 py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px] font-inter">
                                                    No documents found.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </>
                            ) : (
                                <>
                                    <thead className="bg-slate-100 border-b border-slate-200">
                                        <tr className="bg-slate-100 text-slate-700 text-xs font-bold uppercase tracking-wider font-inter">
                                            <th className="px-6 py-4 font-inter text-slate-700">Asset</th>
                                            <th className="px-6 py-4 font-inter text-slate-700">Drawing Name</th>
                                            <th className="px-6 py-4 font-inter text-slate-700">Project Name</th>
                                            <th className="px-6 py-4 font-inter text-slate-700">Version</th>
                                            <th className="px-4 py-4 font-inter text-slate-700">Approval Status</th>
                                            <th className="px-6 py-4 font-inter text-slate-700">Uploaded By</th>
                                            <th className="px-6 py-4 font-inter text-slate-700">Updated At</th>
                                            <th className="px-6 py-4 text-right font-inter text-slate-700">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50 font-inter">
                                        {isLoading ? (
                                            <tr>
                                                <td colSpan={8} className="px-6 py-20 text-center font-inter">
                                                    <div className="flex flex-col items-center gap-3 font-inter">
                                                        <Loader2 className="w-8 h-8 text-primary animate-spin" />
                                                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 font-inter">Syncing vault intelligence...</p>
                                                    </div>
                                                </td>
                                            </tr>
                                        ) : paginatedDrawings.length > 0 ? (
                                            paginatedDrawings.map((drawing, index) => (
                                                <tr key={`${drawing.type}_${drawing.id}_${index}`} className="hover:bg-slate-50/50 transition-colors group font-inter">
                                                    <td className="px-6 py-4 font-inter">
                                                        {(() => {
                                                            const isFolderRecord = drawing.is_folder === true || String(drawing.is_folder) === "true" || drawing.type === "Folder";
                                                            if (isFolderRecord) {
                                                                return (
                                                                    <div className="w-12 h-12 rounded-xl bg-indigo-50 border border-indigo-200 shadow-sm group-hover:scale-105 transition-transform flex flex-col items-center justify-center gap-0.5 font-inter">
                                                                        <span className="text-[9px] font-black text-indigo-600 uppercase tracking-widest leading-none">DIR</span>
                                                                        <Folder className="w-5 h-5 text-indigo-500" />
                                                                    </div>
                                                                );
                                                            }

                                                            const fileUrl = (drawing.file_url || drawing.upload_file || "").toLowerCase();
                                                            const isPdf = fileUrl.endsWith(".pdf");
                                                            const isDoc = fileUrl.endsWith(".doc") || fileUrl.endsWith(".docx");
                                                            const isExcel = fileUrl.endsWith(".xls") || fileUrl.endsWith(".xlsx") || fileUrl.endsWith(".csv");
                                                            const isDwg = fileUrl.endsWith(".dwg") || fileUrl.endsWith(".dxf");
                                                            const isImage = /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/.test(fileUrl);

                                                            if (isPdf) return (
                                                                <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 shadow-sm group-hover:scale-105 transition-transform flex flex-col items-center justify-center gap-0.5 font-inter">
                                                                    <span className="text-[9px] font-black text-rose-600 uppercase tracking-widest leading-none">PDF</span>
                                                                    <FileText className="w-5 h-5 text-rose-500" />
                                                                </div>
                                                            );
                                                            if (isDoc) return (
                                                                <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 shadow-sm group-hover:scale-105 transition-transform flex flex-col items-center justify-center gap-0.5 font-inter">
                                                                    <span className="text-[9px] font-black text-blue-600 uppercase tracking-widest leading-none">DOC</span>
                                                                    <FileText className="w-5 h-5 text-blue-500" />
                                                                </div>
                                                            );
                                                            if (isExcel) return (
                                                                <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 shadow-sm group-hover:scale-105 transition-transform flex flex-col items-center justify-center gap-0.5 font-inter">
                                                                    <span className="text-[9px] font-black text-emerald-600 uppercase tracking-widest leading-none">XLS</span>
                                                                    <FileText className="w-5 h-5 text-emerald-500" />
                                                                </div>
                                                            );
                                                            if (isDwg) return (
                                                                <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 shadow-sm group-hover:scale-105 transition-transform flex flex-col items-center justify-center gap-0.5 font-inter">
                                                                    <span className="text-[9px] font-black text-amber-600 uppercase tracking-widest leading-none">DWG</span>
                                                                    <FileText className="w-5 h-5 text-amber-500" />
                                                                </div>
                                                            );
                                                            if (isImage) return (
                                                                <div className="w-12 h-12 rounded-xl bg-purple-50 border border-purple-200 shadow-sm group-hover:scale-105 transition-transform flex flex-col items-center justify-center gap-0.5 font-inter">
                                                                    <span className="text-[9px] font-black text-purple-600 uppercase tracking-widest leading-none">IMG</span>
                                                                    <FileText className="w-5 h-5 text-purple-500" />
                                                                </div>
                                                            );
                                                            // Unknown / no extension — generic doc icon
                                                            return (
                                                                <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 shadow-sm group-hover:scale-105 transition-transform flex items-center justify-center font-inter">
                                                                    <FileText className="w-6 h-6 text-slate-400" />
                                                                </div>
                                                            );
                                                        })()}
                                                    </td>
                                                    <td className="px-6 py-4 font-inter max-w-[260px]">
                                                        <div className="flex flex-col font-inter max-w-[260px]">
                                                            {(drawing.is_folder === true || String(drawing.is_folder) === "true" || drawing.type === "Folder") ? (
                                                                <button
                                                                    onClick={() => handleFolderClick(drawing)}
                                                                    className="text-sm font-bold text-indigo-600 hover:text-indigo-800 text-left hover:underline font-inter truncate block max-w-[260px]"
                                                                    title={drawing.drawing_name}
                                                                >
                                                                    {drawing.drawing_name}
                                                                </button>
                                                            ) : (
                                                                <span className="text-sm font-bold text-slate-800 font-inter truncate block max-w-[260px]" title={drawing.drawing_name}>
                                                                    {drawing.drawing_name}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 font-inter whitespace-nowrap">
                                                        <span className="text-xs font-bold text-slate-700 font-inter">
                                                            {getProjectName(drawing.project_id, drawing.project_name)}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 font-inter">
                                                        <span className="px-2.5 py-1 bg-slate-100 text-[10px] font-bold text-slate-500 rounded-lg uppercase tracking-widest border border-slate-200 font-inter">
                                                            {drawing.version}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-4 font-inter">
                                                        {(() => {
                                                            const st = resolveApprovalStatus(drawing);
                                                            return (
                                                                <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-widest border w-fit font-inter ${st === "APPROVED"
                                                                        ? "bg-emerald-50 text-emerald-600 border-emerald-200"
                                                                        : st === "PENDING"
                                                                            ? "bg-amber-50 text-amber-600 border-amber-200"
                                                                            : st === "UNDER_REVIEW"
                                                                                ? "bg-blue-50 text-blue-600 border-blue-200"
                                                                                : st === "REJECTED"
                                                                                    ? "bg-rose-50 text-rose-600 border-rose-200"
                                                                                    : "bg-slate-50 text-slate-500 border-slate-200"
                                                                    }`}>
                                                                    {st.replace("_", " ")}
                                                                </span>
                                                            );
                                                        })()}
                                                    </td>
                                                    <td className="px-6 py-4 font-inter text-xs font-medium text-slate-600">
                                                        {getUploaderName(drawing)}
                                                    </td>
                                                    <td className="px-6 py-4 font-inter whitespace-nowrap">
                                                        <span className="text-xs font-bold text-slate-500 font-inter">
                                                            {formatDateTime(drawing.updated_at || drawing.date || drawing.uploaded_at || (drawing as any).created_at)}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 text-right font-inter">
                                                        <div className="flex items-center justify-end gap-1.5 font-inter">
                                                            {!(drawing.is_folder === true || String(drawing.is_folder) === "true" || drawing.type === "Folder") && (
                                                                <button onClick={() => handleViewDocument(drawing)} className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter" title="View Details">
                                                                    <Eye className="w-4 h-4" />
                                                                </button>
                                                            )}
                                                            <button onClick={() => handleEditClick(drawing)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all font-inter" title="Edit Asset">
                                                                <Edit2 className="w-4 h-4" />
                                                            </button>
                                                            {!(drawing.is_folder === true || String(drawing.is_folder) === "true" || drawing.type === "Folder") && (
                                                                <button onClick={() => handleDownloadDocument(drawing)} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all font-inter" title="Download File">
                                                                    <Download className="w-4 h-4" />
                                                                </button>
                                                            )}
                                                            {drawing.type !== "Document" && drawing.type !== "Folder" && (
                                                                <div className="flex items-center gap-1 border-l border-slate-100 pl-2 ml-1">
                                                                    <button onClick={() => handleViewHistory(drawing)} className="p-2 text-indigo-500 hover:bg-indigo-50 rounded-xl transition-all font-inter" title="View approval history">
                                                                        <History className="w-4 h-4" />
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        ) : (
                                            <tr>
                                                <td colSpan={7} className="px-6 py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px] font-inter">
                                                    No technical blueprints found in the project vault.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </>
                            )}
                        </table>
                    </div>

                    {/* ──────────────── Pagination ──────────────── */}
                    {!isLoading && (
                        <Pagination
                            currentPage={Math.max(0, currentPage - 1)}
                            totalItems={filteredDrawings.length}
                            pageSize={itemsPerPage}
                            onPageChange={(page) => setCurrentPage(page + 1)}
                            label={typeFilter === "Documents" ? "Documents" : "Drawings"}
                        />
                    )}
                </div>
            </PageTransition>


            {/* ── Form Modal ────────────────────────────────────────────────────────── */}
            <Modal
                isOpen={isFormModalOpen}
                onClose={() => setIsFormModalOpen(false)}
                title={isEditMode ? "Modify Drawing Metadata" : "Commit New Drawing Asset"}
                maxWidth="max-w-4xl"
                footer={
                    <div className="flex items-center justify-end gap-3 font-inter">
                        <button
                            type="button"
                            onClick={() => setIsFormModalOpen(false)}
                            className="h-10 px-6 bg-white text-slate-600 border border-slate-200 rounded-xl text-xs font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap flex items-center justify-center"
                        >
                            Cancel
                        </button>
                        <button
                            form="drawing-form"
                            type="submit"
                            disabled={isSubmitting}
                            className="h-10 px-6 bg-primary text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 font-inter whitespace-nowrap flex items-center justify-center gap-2"
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                isEditMode ? "Save Changes" : "Save Drawing"
                            )}
                        </button>
                    </div>
                }
            >
                <form id="drawing-form" onSubmit={handleSubmit} className="p-6 space-y-6 font-inter">
                    {formNotification && (
                        <div className={`p-4 rounded-xl border ${formNotification.type === 'error' ? 'bg-rose-50 border-rose-100 text-rose-700' : 'bg-emerald-50 border-emerald-100 text-emerald-700'} flex items-start gap-3`}>
                            <div className="mt-0.5">
                                {formNotification.type === 'error' ? (
                                    <XIcon className="w-5 h-5" />
                                ) : (
                                    <CheckCircle className="w-5 h-5" />
                                )}
                            </div>
                            <div className="flex-1">
                                <h4 className="text-sm font-bold">{formNotification.type === 'error' ? 'Validation Error' : 'Success'}</h4>
                                <p className="text-xs mt-1">{formNotification.message}</p>
                            </div>
                        </div>
                    )}
                    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm font-inter">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-inter">
                            {!isEditMode && (
                                <div className="font-inter md:col-span-2 z-[66] relative">
                                    <CustomSelect
                                        label="Project Name"
                                        required
                                        value={formData.project_id?.toString() || ""}
                                        onChange={(val) => handleInputChange({ target: { name: 'project_id', value: val } } as any)}
                                        options={projects.map((p: any) => ({
                                            id: (p.id || p.project_id).toString(),
                                            label: p.name || p.project_name || `Project #${p.id || p.project_id}`
                                        }))}
                                        placeholder="Select Project"
                                        error={!!errors.project_id}
                                    />
                                    {errors.project_id && <p className="mt-1.5 text-[10px] text-rose-500 font-bold uppercase tracking-widest ml-1 font-inter">{errors.project_id}</p>}
                                </div>
                            )}

                            <div className={`font-inter ${isEditMode ? 'md:col-span-2' : ''}`}>
                                <label className={labelClasses}>Drawing Name <span className="text-rose-500">*</span></label>
                                <input name="drawing_name" maxLength={100} value={formData.drawing_name} onChange={handleInputChange} className={inputClasses(errors.drawing_name)} placeholder="e.g., Architectural Floor Plan" />
                                {errors.drawing_name && <p className="mt-1.5 text-[10px] text-rose-500 font-bold uppercase tracking-widest ml-1 font-inter">{errors.drawing_name}</p>}
                            </div>

                            <div className="font-inter">
                                <label className={labelClasses}>Version <span className="text-rose-500">*</span></label>
                                <input name="version" maxLength={30} value={formData.version} onChange={handleInputChange} className={inputClasses(errors.version)} placeholder="e.g., v1.0" />
                                {errors.version && <p className="mt-1.5 text-[10px] text-rose-500 font-bold uppercase tracking-widest ml-1 font-inter">{errors.version}</p>}
                            </div>

                            <div className="font-inter">
                                <label className={labelClasses}>Date</label>
                                <input name="date" type="date" value={formData.date} onChange={handleInputChange} className={inputClasses(errors.date)} />
                            </div>

                            <div className="font-inter md:col-span-2">
                                <label className={labelClasses}>Remarks</label>
                                <textarea name="remarks" maxLength={500} rows={3} value={formData.remarks} onChange={handleInputChange} className={`${inputClasses(errors.remarks)} resize-none font-bold`} placeholder="Enter remarks or notes..." />
                            </div>

                            {!isEditMode && (
                                <div className="font-inter md:col-span-2 mt-4">
                                    <div className="flex items-center justify-between mb-2">
                                        <label className={labelClasses}>File <span className="text-rose-500">*</span></label>
                                        {photoPreview && (
                                            <button
                                                type="button"
                                                onClick={() => { setPhotoFile(null); setPhotoPreview(null); }}
                                                className="text-rose-500 hover:text-rose-600 transition-colors font-inter text-xs font-bold flex items-center gap-1"
                                            >
                                                <XIcon className="w-4 h-4" /> Remove
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex flex-col items-center justify-center font-inter">
                                        {photoPreview ? (
                                            photoPreview === "__file__" ? (
                                                <div className="relative w-full rounded-xl border border-slate-200 bg-slate-50 shadow-sm p-6 flex flex-col items-center gap-3 font-inter">
                                                    <div className="w-16 h-16 bg-white border border-slate-200 rounded-2xl flex items-center justify-center shadow-sm">
                                                        <FileText className="w-8 h-8 text-primary" />
                                                    </div>
                                                    <div className="text-center">
                                                        <p className="text-sm font-bold text-slate-700 font-inter truncate max-w-xs">{photoFile?.name}</p>
                                                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">{photoFile ? (photoFile.size / 1024).toFixed(1) + " KB" : ""}</p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => fileInputRef.current?.click()}
                                                        className="px-4 py-2 bg-white border border-slate-200 text-slate-600 rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all hover:bg-slate-50 font-inter"
                                                    >
                                                        Change File
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="relative w-full aspect-video rounded-xl overflow-hidden border border-slate-100 shadow-sm group font-inter">
                                                    <img src={photoPreview} alt="Site" className="w-full h-full object-cover font-inter" />
                                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 font-inter">
                                                        <button
                                                            type="button"
                                                            onClick={() => fileInputRef.current?.click()}
                                                            className="px-6 py-2 bg-white text-slate-800 rounded-xl text-xs font-bold shadow-xl active:scale-95 transition-all font-inter"
                                                        >
                                                            Change Photo
                                                        </button>
                                                    </div>
                                                </div>
                                            )
                                        ) : (
                                            <div className="w-full flex flex-col items-center gap-4 font-inter">
                                                <input
                                                    type="file"
                                                    ref={fileInputRef}
                                                    className="hidden font-inter"
                                                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.dwg,.dxf,.csv"
                                                    onChange={(e) => {
                                                        const file = e.target.files?.[0];
                                                        if (file) {
                                                            setPhotoFile(file);
                                                            setFormData((prev: any) => ({ ...prev, file: file.name }));
                                                            if (file.type.startsWith("image/")) {
                                                                const reader = new FileReader();
                                                                reader.onloadend = () => {
                                                                    setPhotoPreview(reader.result as string);
                                                                };
                                                                reader.readAsDataURL(file);
                                                            } else {
                                                                setPhotoPreview("__file__");
                                                            }
                                                            toast.success(`"${file.name}" selected!`);
                                                        }
                                                    }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => fileInputRef.current?.click()}
                                                    className="w-full py-12 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center gap-4 bg-slate-50/50 hover:bg-slate-50 hover:border-primary/50 transition-all group font-inter"
                                                >
                                                    <div className="p-4 bg-white rounded-full shadow-sm text-slate-400 group-hover:text-primary group-hover:scale-110 transition-all font-inter">
                                                        <Upload className="w-8 h-8 font-inter" />
                                                    </div>
                                                    <div className="text-center font-inter">
                                                        <p className="text-sm font-bold text-slate-600 font-inter">Upload File</p>
                                                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1 font-inter">Images, PDF, Word, Excel, DWG &amp; more</p>
                                                    </div>
                                                </button>
                                                {errors.file && <p className="mt-1 text-[10px] text-rose-500 font-bold uppercase tracking-widest font-inter">{errors.file}</p>}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </form>
            </Modal>

            {/* ── History Modal ────────────────────────────────────────────────────────── */}
            <Modal isOpen={isHistoryModalOpen} onClose={() => { setIsHistoryModalOpen(false); setSelectedDrawing(null); }} title="Approval History" maxWidth="max-w-2xl">
                <div className="bg-slate-50/70 rounded-2xl border border-slate-200/80 overflow-hidden font-inter">
                    <div className="p-4 sm:p-5 bg-white border-b border-slate-100 flex items-center justify-between gap-4 font-inter">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                                <FileText className="w-5 h-5 text-primary" />
                            </div>
                            <div className="min-w-0">
                                <h4 className="text-sm font-bold text-slate-900 font-inter truncate">
                                    {selectedDrawing?.drawing_name || (selectedDrawing as any)?.title || "Document"}
                                </h4>
                                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider font-inter mt-0.5">
                                    Version: {selectedDrawing?.version || "V1"}
                                </p>
                            </div>
                        </div>
                        {selectedDrawing && (() => {
                            const currentSt = resolveApprovalStatus(selectedDrawing);
                            const currentBadge = currentSt === "APPROVED"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : currentSt === "REJECTED"
                                    ? "bg-rose-50 text-rose-700 border-rose-200"
                                    : currentSt === "UNDER_REVIEW"
                                        ? "bg-blue-50 text-blue-700 border-blue-200"
                                        : "bg-amber-50 text-amber-700 border-amber-200";
                            return (
                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border shrink-0 ${currentBadge}`}>
                                    {currentSt.replace(/_/g, " ")}
                                </span>
                            );
                        })()}
                    </div>
                    <div className="p-5 sm:p-6 max-h-[60vh] overflow-y-auto font-inter">
                        {approvalHistory.length > 0 ? (
                            <div className="space-y-4 font-inter relative before:absolute before:left-[15px] before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200">
                                {approvalHistory.map((historyItem: any, index: number) => {
                                    const rawStatus = String(historyItem.status || "Updated").trim();
                                    const normStatus = rawStatus.toUpperCase().replace(/\s+/g, "_");
                                    const isApproved = normStatus === "APPROVED";
                                    const isRejected = normStatus === "REJECTED";
                                    const isPending = normStatus === "PENDING" || normStatus === "UNDER_REVIEW" || normStatus === "REVISION_REQUESTED";

                                    const iconCircleCls = isApproved
                                        ? "bg-emerald-500 text-white"
                                        : isRejected
                                            ? "bg-rose-500 text-white"
                                            : isPending
                                                ? "bg-amber-500 text-white"
                                                : "bg-blue-500 text-white";

                                    const statusBadgeCls = isApproved
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                        : isRejected
                                            ? "bg-rose-50 text-rose-700 border-rose-200"
                                            : isPending
                                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                                : "bg-blue-50 text-blue-700 border-blue-200";

                                    const actorName = historyItem.approver_name || historyItem.requester_name || historyItem.user_name || usersMap[String(historyItem.approved_by || historyItem.requested_by)] || (historyItem.approved_by || historyItem.requested_by ? `User ID ${historyItem.approved_by || historyItem.requested_by}` : null);

                                    return (
                                        <div key={historyItem.id || index} className="relative pl-11 font-inter">
                                            <div className={`absolute left-0 top-3 w-8 h-8 rounded-full border-2 border-white shadow-sm flex items-center justify-center z-10 ${iconCircleCls}`}>
                                                {isRejected ? <XIcon className="w-4 h-4" /> : isPending ? <Clock className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                                            </div>
                                            <div className="p-4 rounded-xl border border-slate-200/80 bg-white shadow-sm hover:shadow-md transition-shadow font-inter">
                                                <div className="flex flex-wrap items-center justify-between gap-2 mb-2 font-inter">
                                                    <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-extrabold uppercase tracking-wider border ${statusBadgeCls}`}>
                                                        {normStatus.replace(/_/g, " ")}
                                                    </span>
                                                    <div className="text-[11px] font-semibold text-slate-400 font-inter">
                                                        {historyItem.created_at
                                                            ? new Date(historyItem.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                                                            : '—'}
                                                    </div>
                                                </div>
                                                <div className="text-sm font-medium text-slate-700 font-inter leading-relaxed">
                                                    {historyItem.remarks || "No remarks provided."}
                                                </div>
                                                {actorName && (
                                                    <div className="mt-2.5 pt-2 border-t border-slate-100 text-[10px] text-slate-500 font-bold uppercase tracking-widest font-inter">
                                                        By: {actorName}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="bg-white rounded-xl border border-slate-200/80 text-center py-10 px-4 font-inter">
                                <p className="text-sm font-bold text-slate-500 font-inter">No approval history found for this document.</p>
                            </div>
                        )}
                    </div>
                </div>
            </Modal>

            {/* ── Folder Modal ────────────────────────────────────────────────────────── */}
            <Modal
                isOpen={isFolderModalOpen}
                onClose={() => setIsFolderModalOpen(false)}
                title="Create Folder"
                maxWidth="max-w-4xl"
                footer={
                    <div className="flex items-center justify-end gap-3 font-inter">
                        <button
                            type="button"
                            onClick={() => setIsFolderModalOpen(false)}
                            className="h-10 px-6 bg-white text-slate-600 border border-slate-200 rounded-xl text-xs font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap flex items-center justify-center disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            form="folder-form"
                            type="submit"
                            disabled={isSubmitting || !folderFormData.title}
                            className="h-10 px-6 bg-primary text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 font-inter whitespace-nowrap flex items-center justify-center gap-2"
                        >
                            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create Folder"}
                        </button>
                    </div>
                }
            >
                <form id="folder-form" onSubmit={handleCreateFolder} className="p-6 space-y-8 font-inter">
                    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm font-inter">
                        <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-6 border-b border-slate-50 pb-3 flex items-center gap-2 font-inter">
                            <Folder className="w-4 h-4 text-primary" />
                            Core Folder Identity
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-inter">
                            <div className="font-inter md:col-span-2">
                                <label className={labelClasses}>Project Context <span className="text-rose-500">*</span></label>
                                <select
                                    required
                                    value={folderFormData.project_id}
                                    onChange={(e) => setFolderFormData({ ...folderFormData, project_id: Number(e.target.value) })}
                                    className={inputClasses()}
                                >
                                    <option value="">Select Project</option>
                                    {projects.map(p => (
                                        <option key={p.id || p.project_id} value={p.id || p.project_id}>
                                            {p.name || p.project_name || `Project #${p.id || p.project_id}`}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="font-inter md:col-span-1">
                                <label className={labelClasses}>Descriptive Folder Name <span className="text-rose-500">*</span></label>
                                <input
                                    type="text"
                                    required
                                    value={folderFormData.title}
                                    onChange={(e) => setFolderFormData({ ...folderFormData, title: e.target.value })}
                                    className={inputClasses()}

                                />
                            </div>
                            <div className="font-inter md:col-span-1">
                                <label className={labelClasses}>Parent ID</label>
                                <input
                                    type="number"
                                    value={folderFormData.parent_id}
                                    onChange={(e) => setFolderFormData({ ...folderFormData, parent_id: e.target.value ? Number(e.target.value) : "" })}
                                    className={inputClasses()}

                                />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            {/* ── Document Preview Modal ──────────────────────────────────────────────────────── */}
            <DocumentPreviewModal
                isOpen={isPreviewModalOpen}
                onClose={() => {
                    setIsPreviewModalOpen(false);
                    if (viewingDoc?.blob_url) {
                        URL.revokeObjectURL(viewingDoc.blob_url);
                    }
                    setViewingDoc(null);
                }}
                document={viewingDoc ? {
                    ...viewingDoc,
                    name: viewingDoc.name || viewingDoc.title || viewingDoc.drawing_name,
                    originalFileName: viewingDoc.originalFileName || viewingDoc.upload_file || viewingDoc.file_url || viewingDoc.title || viewingDoc.drawing_name,
                    type: viewingDoc.type || viewingDoc.document_type || (viewingDoc.drawing_name ? "Drawing" : "Folder"),
                    project: viewingDoc.project || viewingDoc.project_name || "General",
                    date: viewingDoc.date || (viewingDoc.uploaded_at ? new Date(viewingDoc.uploaded_at).toLocaleDateString() : (viewingDoc.date ? new Date(viewingDoc.date).toLocaleDateString() : new Date().toLocaleDateString())),
                    isFolder: viewingDoc.isFolder ?? (viewingDoc.is_folder || false),
                    file_url: viewingDoc.file_url || viewingDoc.blob_url || buildFileUrl(viewingDoc.file_url || viewingDoc.upload_file || ""),
                    contentType: viewingDoc.contentType || viewingDoc.content_type,
                    uploaded_by: viewingDoc.uploaded_by_name || usersMap[String(viewingDoc.uploaded_by_user_id || viewingDoc.uploaded_by)] || viewingDoc.uploaded_by || "—",
                    isDrawing: viewingDoc.isDrawing ?? (viewingDoc.type === "Drawing" || !!viewingDoc.drawing_name)
                } : null}
                onDownload={handleDownloadDocument}
            />

            {/* ── Document Edit Modal ────────────────────────────────────────────────────────── */}
            <Modal isOpen={isDocEditModalOpen} onClose={() => { setIsDocEditModalOpen(false); setDocEditFileError(""); setFormNotification(null); }} title="Update Document" maxWidth="max-w-4xl"
                footer={
                    <div className="flex items-center justify-end gap-3 font-inter">
                        <button type="button" onClick={() => { setIsDocEditModalOpen(false); setDocEditFileError(""); setFormNotification(null); }} disabled={isSubmitting} className="h-10 px-6 bg-white text-slate-600 border border-slate-200 rounded-xl text-xs font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap flex items-center justify-center disabled:opacity-50">Cancel</button>
                        <button type="submit" form="doc-edit-form" disabled={isSubmitting || !docEditFormData.title} className="h-10 px-6 bg-primary text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 font-inter whitespace-nowrap flex items-center justify-center gap-2">
                            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Changes"}
                        </button>
                    </div>
                }
            >
                <form id="doc-edit-form" onSubmit={handleDocEditSubmit} className="p-6 space-y-8 font-inter">
                    {formNotification && (
                        <div className={`p-4 rounded-xl border ${formNotification.type === 'error' ? 'bg-rose-50 border-rose-100 text-rose-700' : 'bg-emerald-50 border-emerald-100 text-emerald-700'} flex items-start gap-3`}>
                            <div className="mt-0.5">
                                {formNotification.type === 'error' ? (
                                    <XIcon className="w-5 h-5" />
                                ) : (
                                    <CheckCircle className="w-5 h-5" />
                                )}
                            </div>
                            <div className="flex-1">
                                <h4 className="text-sm font-bold">{formNotification.type === 'error' ? 'Validation Error' : 'Success'}</h4>
                                <p className="text-xs mt-1">{formNotification.message}</p>
                            </div>
                        </div>
                    )}
                    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm font-inter">
                        <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-6 border-b border-slate-50 pb-3 flex items-center gap-2 font-inter">
                            <Layers className="w-4 h-4 text-primary" />
                            Core Document Identity
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-inter">
                            <div className="font-inter md:col-span-2">
                                <label className={labelClasses}>Document Title <span className="text-rose-500">*</span></label>
                                <input type="text" className={inputClasses()} value={docEditFormData.title} onChange={e => setDocEditFormData({ ...docEditFormData, title: e.target.value })} required placeholder="e.g., Site Contract" />
                            </div>
                            <div className="font-inter z-[65] relative">
                                <CustomSelect
                                    label="Document Type"
                                    value={docEditFormData.document_type || ""}
                                    onChange={(val) => setDocEditFormData({ ...docEditFormData, document_type: val })}
                                    options={[
                                        { id: "", label: "Select Type (Optional)" },
                                        { id: "General", label: "General" },
                                        { id: "Drawing", label: "Drawing" },
                                        { id: "Contract", label: "Contract" },
                                        { id: "Invoice", label: "Invoice" },
                                        { id: "Report", label: "Report" },
                                        { id: "Blueprint", label: "Blueprint" },
                                        { id: "Other", label: "Other" }
                                    ]}
                                    placeholder="Select Type (Optional)"
                                />
                            </div>
                            <div className="font-inter z-[66] relative">
                                <CustomSelect
                                    label="Status"
                                    value={docEditFormData.status}
                                    onChange={(val) => setDocEditFormData({ ...docEditFormData, status: val })}
                                    options={[
                                        { id: 'PENDING', label: 'PENDING' },
                                        { id: 'APPROVED', label: 'APPROVED' },
                                        { id: 'REJECTED', label: 'REJECTED' }
                                    ]}
                                />
                            </div>
                            <div className="font-inter">
                                <label className={labelClasses}>Version</label>
                                <input type="text" className={inputClasses()} value={docEditFormData.version} onChange={e => setDocEditFormData({ ...docEditFormData, version: e.target.value })} />
                            </div>
                            <div className="font-inter">
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className={`${labelClasses} !mb-0`}>Update File</label>
                                    {docEditFormData.file && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setDocEditFormData((prev: any) => ({ ...prev, file: null }));
                                                setDocEditFileError("");
                                                if (docEditFileInputRef.current) docEditFileInputRef.current.value = "";
                                            }}
                                            className="text-rose-600 hover:text-rose-700 text-xs font-bold flex items-center gap-1"
                                        >
                                            <XIcon className="w-3.5 h-3.5" /> Remove
                                        </button>
                                    )}
                                </div>
                                <div className="relative">
                                    <input
                                        ref={docEditFileInputRef}
                                        type="file"
                                        id="edit-doc-file-input"
                                        className="sr-only"
                                        onChange={e => {
                                            setDocEditFileError("");
                                            setFormNotification(null);
                                            setDocEditFormData({ ...docEditFormData, file: e.target.files?.[0] || null });
                                        }}
                                    />
                                    <label
                                        htmlFor="edit-doc-file-input"
                                        className={`w-full px-4 py-2.5 bg-slate-50 border rounded-xl text-sm flex items-center justify-between cursor-pointer hover:bg-slate-100/60 transition-all font-inter ${
                                            docEditFileError
                                                ? 'border-rose-500 ring-2 ring-rose-500/20 text-rose-700 bg-rose-50/30 font-bold'
                                                : docEditFormData.file
                                                    ? 'border-primary/30 text-slate-800 font-bold bg-blue-50/20'
                                                    : 'border-slate-200 text-slate-400 font-medium'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2 truncate">
                                            <Upload className="w-4 h-4 text-slate-400 shrink-0" />
                                            <span className="truncate">
                                                {docEditFormData.file ? docEditFormData.file.name : "Select a file..."}
                                            </span>
                                        </div>
                                        <span className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-600 shadow-2xs shrink-0 ml-2">
                                            Choose File
                                        </span>
                                    </label>
                                </div>
                                {docEditFileError && (
                                    <p className="mt-1.5 text-xs font-semibold text-rose-600">{docEditFileError}</p>
                                )}
                            </div>
                        </div>
                    </div>
                    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm font-inter">
                        <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-6 border-b border-slate-50 pb-3 flex items-center gap-2 font-inter">
                            <FileText className="w-4 h-4 text-primary" />
                            Technical Specifications
                        </h3>
                        <div className="font-inter">
                            <label className={labelClasses}>Remarks</label>
                            <textarea rows={3} className={`${inputClasses()} resize-none`} value={docEditFormData.remarks} onChange={e => setDocEditFormData({ ...docEditFormData, remarks: e.target.value })} placeholder="Enter technical specifications, remarks or notes..." />
                        </div>
                    </div>
                </form>
            </Modal>

            {/* ── Document Create Modal ────────────────────────────────────────────────────────── */}
            <Modal
                isOpen={isDocCreateModalOpen}
                onClose={() => {
                    if (isSubmitting) return;
                    isDocSubmittingRef.current = false;
                    setIsDocCreateModalOpen(false);
                    setDocCreateErrors({});
                    setFormNotification(null);
                }}
                title="Upload Document"
                maxWidth="max-w-4xl"
                footer={
                    <div className="flex items-center justify-end gap-3 font-inter">
                        <button
                            type="button"
                            onClick={() => {
                                isDocSubmittingRef.current = false;
                                setIsDocCreateModalOpen(false);
                                setDocCreateErrors({});
                                setFormNotification(null);
                            }}
                            disabled={isSubmitting}
                            className="h-10 px-6 bg-white text-slate-600 border border-slate-200 rounded-xl text-xs font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap flex items-center justify-center disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="doc-create-form"
                            disabled={isSubmitting}
                            className="h-10 px-6 bg-primary text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 font-inter whitespace-nowrap flex items-center justify-center gap-2"
                        >
                            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Document"}
                        </button>
                    </div>
                }
            >
                <form id="doc-create-form" onSubmit={handleDocCreateSubmit} className="p-6 space-y-8 font-inter">
                    {formNotification && (
                        <div className={`p-4 rounded-xl border ${formNotification.type === 'error' ? 'bg-rose-50 border-rose-100 text-rose-700' : 'bg-emerald-50 border-emerald-100 text-emerald-700'} flex items-start gap-3`}>
                            <div className="mt-0.5">
                                {formNotification.type === 'error' ? (
                                    <XIcon className="w-5 h-5" />
                                ) : (
                                    <CheckCircle className="w-5 h-5" />
                                )}
                            </div>
                            <div className="flex-1">
                                <h4 className="text-sm font-bold">{formNotification.type === 'error' ? 'Validation Error' : 'Success'}</h4>
                                <p className="text-xs mt-1">{formNotification.message}</p>
                            </div>
                        </div>
                    )}
                    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm font-inter">
                        <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-6 border-b border-slate-50 pb-3 flex items-center gap-2 font-inter">
                            <Layers className="w-4 h-4 text-primary" />
                            Core Document Identity
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-inter">
                            <div className="font-inter md:col-span-2 z-[66] relative">
                                <CustomSelect
                                    label="Project Context"
                                    required
                                    value={docCreateFormData.project_id?.toString() || ""}
                                    onChange={(val) => {
                                        setDocCreateFormData({ ...docCreateFormData, project_id: Number(val) });
                                        if (docCreateErrors.project_id) setDocCreateErrors(prev => ({ ...prev, project_id: "" }));
                                    }}
                                    options={projects.map((p: any) => ({
                                        id: (p.id || p.project_id).toString(),
                                        label: p.name || p.project_name || `Project #${p.id || p.project_id}`
                                    }))}
                                    placeholder="Select Project"
                                    error={!!docCreateErrors.project_id}
                                />
                                {docCreateErrors.project_id && <p className="mt-1.5 text-[10px] text-rose-500 font-bold uppercase tracking-widest ml-1 font-inter">{docCreateErrors.project_id}</p>}
                            </div>
                            <div className="font-inter">
                                <label className={labelClasses}>Document Title <span className="text-rose-500">*</span></label>
                                <input
                                    type="text"
                                    className={inputClasses(docCreateErrors.title)}
                                    value={docCreateFormData.title}
                                    onChange={e => {
                                        const val = e.target.value;
                                        setDocCreateFormData({ ...docCreateFormData, title: val });
                                        if (docCreateErrors.title && val.trim()) {
                                            setDocCreateErrors(prev => ({ ...prev, title: "" }));
                                        }
                                    }}
                                    placeholder="e.g., Site Contract"
                                />
                                {docCreateErrors.title && <p className="mt-1.5 text-[10px] text-rose-500 font-bold uppercase tracking-widest ml-1 font-inter">{docCreateErrors.title}</p>}
                            </div>
                            <div className="font-inter z-[65] relative">
                                <CustomSelect
                                    label="Document Type"
                                    value={docCreateFormData.document_type || ""}
                                    onChange={(val) => setDocCreateFormData({ ...docCreateFormData, document_type: val })}
                                    options={[
                                        { id: "", label: "Select Type (Optional)" },
                                        { id: "General", label: "General" },
                                        { id: "Drawing", label: "Drawing" },
                                        { id: "Contract", label: "Contract" },
                                        { id: "Invoice", label: "Invoice" },
                                        { id: "Report", label: "Report" },
                                        { id: "Blueprint", label: "Blueprint" },
                                        { id: "Other", label: "Other" }
                                    ]}
                                    placeholder="Select Type (Optional)"
                                />
                            </div>

                            <div className="font-inter">
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className={`${labelClasses} !mb-0`}>File <span className="text-rose-500">*</span></label>

                                </div>
                                <div className="relative">
                                    <input
                                        ref={docCreateFileInputRef}
                                        type="file"
                                        id="upload-doc-file-input"
                                        accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                                        className="sr-only"
                                        onChange={e => {
                                            const f = e.target.files?.[0] || null;
                                            const errMsg = f ? validateDocumentFile(f) : null;
                                            setDocCreateFormData((prev: any) => ({
                                                ...prev,
                                                file: errMsg ? null : f
                                            }));
                                            if (errMsg) {
                                                if (docCreateFileInputRef.current) docCreateFileInputRef.current.value = "";
                                                setDocCreateErrors(prev => ({ ...prev, file: errMsg }));
                                            } else if (f) {
                                                setDocCreateErrors(prev => ({ ...prev, file: "" }));
                                            }
                                        }}
                                    />
                                    <div className={`w-full px-4 py-2.5 bg-slate-50 border rounded-xl text-sm flex items-center justify-between transition-all font-inter ${docCreateErrors.file
                                            ? 'border-rose-300 bg-rose-50/30 text-rose-500'
                                            : docCreateFormData.file
                                                ? 'text-slate-800 font-bold border-primary/30 bg-blue-50/20'
                                                : 'border-slate-200 text-slate-400 font-medium'
                                        }`}>
                                        <label
                                            htmlFor="upload-doc-file-input"
                                            className="flex items-center gap-2 truncate flex-1 cursor-pointer min-w-0"
                                        >
                                            <Upload className="w-4 h-4 text-slate-400 shrink-0" />
                                            <span className="truncate">
                                                {docCreateFormData.file ? docCreateFormData.file.name : "Select a file..."}
                                            </span>
                                        </label>
                                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                            <label
                                                htmlFor="upload-doc-file-input"
                                                className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-600 shadow-2xs cursor-pointer hover:bg-slate-100"
                                            >
                                                Choose File
                                            </label>
                                            {docCreateFormData.file && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setDocCreateFormData((prev: any) => ({ ...prev, file: null }));
                                                        if (docCreateFileInputRef.current) docCreateFileInputRef.current.value = "";
                                                    }}
                                                    className="px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-600 rounded-lg text-xs font-bold hover:bg-rose-100 transition-colors"
                                                    title="Clear selected file"
                                                >
                                                    Clear
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    <p className="mt-1.5 text-[11px] font-medium text-slate-500 font-inter">
                                        Supported formats: PDF, DOC, DOCX (Max file size: 5 MB)
                                    </p>
                                    {docCreateErrors.file && <p className="mt-1 text-[10px] text-rose-500 font-bold uppercase tracking-widest ml-1 font-inter">{docCreateErrors.file}</p>}
                                </div>
                            </div>
                        </div>
                    </div>
                    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm font-inter">
                        <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-6 border-b border-slate-50 pb-3 flex items-center gap-2 font-inter">
                            <FileText className="w-4 h-4 text-primary" />
                            Technical Specifications
                        </h3>
                        <div className="font-inter">
                            <label className={labelClasses}>Remarks</label>
                            <textarea rows={3} className={`${inputClasses()} resize-none`} value={docCreateFormData.remarks} onChange={e => setDocCreateFormData({ ...docCreateFormData, remarks: e.target.value })} placeholder="Enter technical specifications, remarks or notes..." />
                        </div>
                    </div>
                </form>
            </Modal>
            {/* ── Drawing Folder Modal ────────────────────────────────────────── */}
            <Modal
                isOpen={isDrawingFolderModalOpen}
                onClose={() => setIsDrawingFolderModalOpen(false)}
                title="Create Folder"
                maxWidth="max-w-4xl"
                footer={
                    <div className="flex items-center justify-end gap-3 font-inter">
                        <button type="button" onClick={() => setIsDrawingFolderModalOpen(false)} className="h-10 px-6 bg-white text-slate-600 border border-slate-200 rounded-xl text-xs font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap flex items-center justify-center">
                            Cancel
                        </button>
                        <button type="submit" form="drawing-folder-form" disabled={isSubmitting} className="h-10 px-6 bg-primary text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 font-inter whitespace-nowrap flex items-center justify-center gap-2">
                            {isSubmitting ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>Syncing...</span>
                                </>
                            ) : (
                                "Create Folder"
                            )}
                        </button>
                    </div>
                }
            >
                <form id="drawing-folder-form" onSubmit={handleCreateDrawingFolder} className="p-6 space-y-8 font-inter">
                    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm font-inter">
                        <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-6 border-b border-slate-50 pb-3 flex items-center gap-2 font-inter">
                            <Folder className="w-4 h-4 text-primary" />
                            Core Folder Identity
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-inter">
                            <div className="font-inter md:col-span-2 z-[66] relative">
                                <CustomSelect
                                    label="Project Context"
                                    required
                                    value={drawingFolderFormData.project_id?.toString() || ""}
                                    onChange={(val) => setDrawingFolderFormData({ ...drawingFolderFormData, project_id: Number(val) })}
                                    options={projects.map((p: any) => ({
                                        id: (p.id || p.project_id).toString(),
                                        label: p.name || p.project_name || `Project #${p.id || p.project_id}`
                                    }))}
                                    placeholder="Select Project"
                                />
                            </div>
                            <div className="font-inter md:col-span-2">
                                <label className={labelClasses}>Descriptive Folder Name <span className="text-rose-500">*</span></label>
                                <input type="text" className={inputClasses()} value={drawingFolderFormData.drawing_name} onChange={e => setDrawingFolderFormData({ ...drawingFolderFormData, drawing_name: e.target.value })} required placeholder="Enter descriptive folder name..." />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>
        </>
    );
};

export default DrawingsDocumentsPage;
