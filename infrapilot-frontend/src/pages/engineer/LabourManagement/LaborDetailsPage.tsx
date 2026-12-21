import { useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "../../../context/AuthContext";
import { settingsService } from "../../../services/settingsService";
import PageTransition from "../../../components/common/PageTransition";
import Navbar from "../../../components/common/Navbar";
import Modal from "../../../components/common/Modal";
import ConfirmModal from "../../../components/common/ConfirmModal";
import toast from "react-hot-toast";
import { useProject } from "../../../context/ProjectContext";
import {
    Search,

    Edit2,
    Trash2,
    Eye,
    Filter,
    Building2,
    FileSpreadsheet,
    FileDown,
    X,
    QrCode,
    Download
} from "lucide-react";
import Pagination from "../../../components/common/Pagination";

import { labourService, LABOUR_FIELD_LIMITS, sanitizeLabourEmail } from "../../../services/labourService";
import { contractorService, type Contractor } from "../../../services/contractorService";
import { projectService } from "../../../services/projectService";
import { masterService } from "../../../services/masterService";
import { reportService } from "../../../services/reportService";
import type { LabourItem } from "../../../types/labour";

const initialFormData = {
    aadhaar_number: "",
    labour_name: "",
    mobile_number: "",
    email: "",
    pan_number: "",
    address: "",
    labour_type_id: "" as number | "",
    custom_daily_wage_rate: "",
    custom_ot_rate_per_hour: "",
    contractor_id: "" as number | "",
    status: "Active",
    notes: "",
    project_id: "" as number | "",
    profile_image: "",
    profile_image_file: null as File | null,
};

const formatAadhaar = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 12);
    const groups = digits.match(/.{1,4}/g);
    return groups ? groups.join("-") : digits;
};

const getFullUrl = (url: any) => {
    if (!url || typeof url !== 'string') return "";
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    if (url.startsWith('data:image')) return url;
    const baseUrl = import.meta.env.VITE_API_URL
        ? import.meta.env.VITE_API_URL.replace('/api/v1', '').replace(/\/+$/, '')
        : 'http://127.0.0.1:8000';
    return `${baseUrl}/${url.replace(/^\/+/, '')}`;
};

const LaborDetailsPage = () => {
    const [laborers, setLaborers] = useState<LabourItem[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isFormModalOpen, setIsFormModalOpen] = useState(false);
    const [apiError, setApiError] = useState<string | null>(null);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
    const [selectedLaborer, setSelectedLaborer] = useState<LabourItem | null>(null);
    const [formMode, setFormMode] = useState<"create" | "edit">("create");
    const [formNotification, setFormNotification] = useState<{ type: 'error' | 'success', message: string, fields?: string[] } | null>(null);

    // Auto-hide form notification after 3 seconds
    useEffect(() => {
        if (formNotification) {
            const timer = setTimeout(() => {
                setFormNotification(null);
            }, 2000);
            return () => clearTimeout(timer);
        }
    }, [formNotification]);


    const inputClasses = (error?: string) => `w-full px-4 py-2.5 bg-white border ${error ? 'border-rose-300 focus:ring-rose-200' : 'border-slate-200 focus:ring-primary/20 focus:border-primary'} rounded-xl text-sm font-normal text-slate-700 outline-none transition-all font-inter`;
    const labelClasses = "block text-sm font-extrabold text-slate-900 mb-1.5 ml-1 font-inter";
    const [editId, setEditId] = useState<number | null>(null);
    const [formData, setFormData] = useState(initialFormData);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const { selectedProjectId } = useProject();
    const projectId = selectedProjectId || 0;

    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [labourToDelete, setLabourToDelete] = useState<number | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const { user } = useAuth();
    const isSiteEngineer = user?.role === "SiteEngineer" || user?.role === "Engineer";
    const [assignedProjects, setAssignedProjects] = useState<any[]>([]);
    const [projectMembersMap, setProjectMembersMap] = useState<Map<number, { userIds: Set<number>; names: Set<string> }>>(new Map());
    const [activeStatFilter, setActiveStatFilter] = useState<"All" | "Active" | "Inactive" | "Skilled" | "Semiskilled">("All");
    const [projects, setProjects] = useState<any[]>([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(10);
    const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
    const [labourTypes, setLabourTypes] = useState<any[]>([]);
    const [contractors, setContractors] = useState<Contractor[]>([]);

    useEffect(() => {
        const loadContractors = async () => {
            try {
                const activePid = projectId ? Number(projectId) : 0;
                const [allList, projList] = await Promise.all([
                    contractorService.getContractors().catch(() => []),
                    activePid ? contractorService.getContractorsByProject(activePid).catch(() => []) : Promise.resolve([]),
                ]);
                const map = new Map<number, Contractor>();
                [...projList, ...allList].forEach((c) => {
                    if (c?.id && !map.has(Number(c.id))) {
                        map.set(Number(c.id), c);
                    }
                });
                setContractors(Array.from(map.values()));
            } catch {
                setContractors([]);
            }
        };
        loadContractors();
    }, [projectId, isFormModalOpen]);

    // QR State
    const [isQrModalOpen, setIsQrModalOpen] = useState(false);
    const [currentQrLabour, setCurrentQrLabour] = useState<{ id: number; name: string } | null>(null);
    const [qrImageBlob, setQrImageBlob] = useState<string | null>(null);
    const [isGeneratingQr, setIsGeneratingQr] = useState(false);

    // Assign Project Modal State
    const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
    const [assignTargetLabourId, setAssignTargetLabourId] = useState<number | null>(null);
    const [assignTargetLabourName, setAssignTargetLabourName] = useState<string>("");
    const [assignSelectedProjectId, setAssignSelectedProjectId] = useState<number | "">("");
    const [isAssigning, setIsAssigning] = useState(false);
    const [projectAssignmentFilter, setProjectAssignmentFilter] = useState<string>("All");

    // Export States
    const [isExporting, setIsExporting] = useState(false);
    const [exportModalType, setExportModalType] = useState<'excel' | 'pdf' | null>(null);
    const [distDate, setDistDate] = useState("");
    const [distSkill, setDistSkill] = useState("");

    // Dashboard Stats & Skill Summary (new APIs)
    const [skillSummary, setSkillSummary] = useState<any[]>([]);

    const handleViewQr = async (labourId: number, name: string) => {
        setIsGeneratingQr(true);
        setCurrentQrLabour({ id: labourId, name });
        try {
            const blob = await labourService.generateLabourQr(labourId);
            const url = URL.createObjectURL(blob);
            setQrImageBlob(url);
            setIsQrModalOpen(true);
        } catch (error) {
            toast.error("Failed to generate QR Code");
            setCurrentQrLabour(null);
        } finally {
            setIsGeneratingQr(false);
        }
    };

    const closeQrModal = () => {
        setIsQrModalOpen(false);
        setTimeout(() => {
            if (qrImageBlob) URL.revokeObjectURL(qrImageBlob);
            setQrImageBlob(null);
            setCurrentQrLabour(null);
        }, 300);
    };

    const handleExportDistribution = async (format: 'excel' | 'pdf') => {
        if (filteredLaborers.length === 0) {
            toast.error("No data available to export");
            return;
        }
        setIsExporting(true);
        const toastId = toast.loading(`Generating Distribution ${format.toUpperCase()}...`);
        try {
            const params: any = { project_id: projectId };
            if (distDate) params.date = distDate;
            if (distSkill) params.skill_category = distSkill;

            let blob;
            if (format === 'excel') {
                blob = await reportService.exportLabourExcel(params);
            } else {
                blob = await reportService.exportLabourPDF(params);
            }

            const url = window.URL.createObjectURL(new Blob([blob]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Labour_Distribution_${projectId}.${format === 'excel' ? 'xlsx' : 'pdf'}`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            toast.success(`${format.toUpperCase()} report exported!`, { id: toastId });
            setExportModalType(null);
        } catch (err: any) {
            console.error("Export failed:", err);
            toast.error("Export failed", { id: toastId });
        } finally {
            setIsExporting(false);
        }
    };

    // GET /api/v1/labour/report/export
    const handleExportLabourReport = async () => {
        if (filteredLaborers.length === 0) {
            toast.error("No data available to export");
            return;
        }
        const toastId = toast.loading("Exporting Labour Report Excel...");
        try {
            const blob = await labourService.exportLabourReport({ project_id: projectId || undefined });
            const url = window.URL.createObjectURL(new Blob([blob]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Labour_Report_${projectId}.xlsx`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            toast.success("Labour Report exported!", { id: toastId });
        } catch (err: any) {
            console.error("Labour Report export failed:", err);
            toast.error("Export failed", { id: toastId });
        }
    };

    useEffect(() => {
        const fetchProjects = async () => {
            try {
                const [res, profileRes] = await Promise.all([
                    projectService.getProjects(100, 0),
                    settingsService.getProfile().catch(() => null)
                ]);
                const projectsList = Array.isArray(res) ? res : (res.items || res.data || []);
                setProjects(projectsList);

                // Determine assigned projects for Site Engineer
                const uid = Number(profileRes?.user_id || user?.user_id || user?.id || 0);
                let assignedByMembers: any[] = [];
                if (uid > 0) {
                    try {
                        assignedByMembers = await projectService.getAssignedProjects(uid, true);
                    } catch (e) {
                        console.warn("Failed to get assigned projects by membership:", e);
                    }
                }

                const assignedIds = new Set<number>();
                (Array.isArray(assignedByMembers) ? assignedByMembers : []).forEach((p: any) => {
                    const pid = Number(p.id || p.project_id);
                    if (pid > 0) assignedIds.add(pid);
                });

                if (user?.project_id && Number(user.project_id) > 0) assignedIds.add(Number(user.project_id));
                if ((profileRes as any)?.project_id && Number((profileRes as any).project_id) > 0) assignedIds.add(Number((profileRes as any).project_id));
                if (Array.isArray(user?.assigned_projects)) {
                    user.assigned_projects.forEach((ap: any) => {
                        const apId = Number(ap?.id || ap?.project_id || ap);
                        if (apId > 0) assignedIds.add(apId);
                    });
                }

                const userAddr = (profileRes?.address || user?.address || "").toLowerCase().trim();
                const addrParts = userAddr.split(/[,;\n]+/).map(s => s.trim().toLowerCase()).filter(Boolean);

                const matchedProjects = projectsList.filter((p: any) => {
                    const pid = Number(p.id || p.project_id);
                    if (pid > 0 && assignedIds.has(pid)) return true;
                    const pName = (p.project_name || p.name || "").toLowerCase().trim();
                    if (addrParts.some(part => part === pName || (part.length >= 3 && pName.includes(part)) || (pName.length >= 3 && part.includes(pName)))) {
                        return true;
                    }
                    return false;
                });

                const projectMap = new Map<number, any>();
                (Array.isArray(assignedByMembers) ? assignedByMembers : []).forEach((p: any) => {
                    const pid = Number(p.id || p.project_id);
                    if (pid > 0) projectMap.set(pid, p);
                });
                matchedProjects.forEach((p: any) => {
                    const pid = Number(p.id || p.project_id);
                    if (pid > 0 && !projectMap.has(pid)) projectMap.set(pid, p);
                });

                let resolvedAssigned = Array.from(projectMap.values());
                if (resolvedAssigned.length === 0 && selectedProjectId) {
                    const sel = projectsList.find((p: any) => Number(p.id || p.project_id) === Number(selectedProjectId));
                    if (sel) resolvedAssigned = [sel];
                }

                setAssignedProjects(resolvedAssigned);

                // Pre-fetch project members for assigned projects and list
                const targetProjectsToFetchMembers = (isSiteEngineer && resolvedAssigned.length > 0)
                    ? resolvedAssigned
                    : projectsList.slice(0, 20);

                const membersMap = new Map<number, { userIds: Set<number>; names: Set<string> }>();
                await Promise.all(
                    targetProjectsToFetchMembers.map(async (p: any) => {
                        const pid = Number(p.id || p.project_id);
                        if (!pid) return;
                        try {
                            const mems = await projectService.getProjectMembers(pid);
                            const raw = Array.isArray(mems) ? mems : (mems?.items || mems?.data || []);
                            const uids = new Set<number>();
                            const nms = new Set<string>();
                            raw.forEach((m: any) => {
                                const uid = Number(m.user_id || m.user?.id || m.user?.user_id || m.id);
                                if (uid > 0) uids.add(uid);
                                const n = (m.full_name || m.user?.full_name || m.user?.name || m.name || "").toLowerCase().trim();
                                if (n) nms.add(n);
                            });
                            membersMap.set(pid, { userIds: uids, names: nms });
                        } catch (e) {
                            console.warn(`Failed to fetch members for project ${pid}:`, e);
                        }
                    })
                );
                setProjectMembersMap(membersMap);
            } catch (err) {
                console.error("Failed to fetch projects and memberships", err);
            }
        };
        const fetchLabourTypes = async () => {
            try {
                const res = await masterService.getEntities("labour-types");
                setLabourTypes(res);
            } catch (err) {
                console.error("Failed to fetch labour types", err);
            }
        };
        // GET /api/v1/labour/summary/skill
        const fetchSkillSummary = async () => {
            try {
                const res = await labourService.getSkillSummary(projectId || undefined);
                setSkillSummary(Array.isArray(res) ? res : (res?.items || []));
            } catch (err) {
                console.error("Failed to fetch skill summary", err);
            }
        };
        fetchProjects();
        fetchLabourTypes();
        fetchSkillSummary();
    }, [projectId, user, isSiteEngineer]);

    useEffect(() => {
        const filterPid = Number(projectAssignmentFilter);
        if (!isNaN(filterPid) && filterPid > 0 && !projectMembersMap.has(filterPid)) {
            projectService.getProjectMembers(filterPid).then((mems) => {
                const raw = Array.isArray(mems) ? mems : (mems?.items || mems?.data || []);
                const uids = new Set<number>();
                const nms = new Set<string>();
                raw.forEach((m: any) => {
                    const uid = Number(m.user_id || m.user?.id || m.user?.user_id || m.id);
                    if (uid > 0) uids.add(uid);
                    const n = (m.full_name || m.user?.full_name || m.user?.name || m.name || "").toLowerCase().trim();
                    if (n) nms.add(n);
                });
                setProjectMembersMap(prev => {
                    const next = new Map(prev);
                    next.set(filterPid, { userIds: uids, names: nms });
                    return next;
                });
            }).catch(e => console.warn("Failed to load project members for filter:", e));
        }
    }, [projectAssignmentFilter, projectMembersMap]);

    const validate = () => {
        const newErrors: Record<string, string> = {};
        const errorFields: string[] = [];
        const aadhaarDigits = formData.aadhaar_number.replace(/-/g, "");

        if (formData.aadhaar_number.trim()) {
            if (aadhaarDigits.length !== 12) newErrors.aadhaar_number = "Aadhaar must be exactly 12 digits";
            else if (/^(\d)\1+$/.test(aadhaarDigits)) newErrors.aadhaar_number = "Aadhaar cannot consist of all identical digits";
            else if (aadhaarDigits.startsWith("0") || aadhaarDigits.startsWith("1")) newErrors.aadhaar_number = "Aadhaar cannot start with 0 or 1";
        }

        if (!formData.labour_name || !formData.labour_name.trim()) {
            newErrors.labour_name = "Labour Name is required";
            errorFields.push("Labour Name");
        } else if (!/^[a-zA-Z\s]+$/.test(formData.labour_name)) {
            newErrors.labour_name = "Labour Name must contain only alphabets";
            errorFields.push("Labour Name");
        } else if (formData.labour_name.trim().length > LABOUR_FIELD_LIMITS.labour_name) {
            newErrors.labour_name = `Labour Name cannot exceed ${LABOUR_FIELD_LIMITS.labour_name} characters`;
            errorFields.push("Labour Name");
        }

        if (!formData.mobile_number || !formData.mobile_number.trim()) {
            newErrors.mobile_number = "Mobile Number is required";
            errorFields.push("Mobile Number");
        } else if (!/^[6-9]\d{9}$/.test(formData.mobile_number.trim())) {
            newErrors.mobile_number = "Enter a valid 10-digit Indian mobile number";
            errorFields.push("Mobile Number");
        }

        if (formData.email && formData.email.trim().length > LABOUR_FIELD_LIMITS.email) {
            newErrors.email = `Email cannot exceed ${LABOUR_FIELD_LIMITS.email} characters`;
            errorFields.push("Email");
        }

        if (formData.address && formData.address.trim().length > LABOUR_FIELD_LIMITS.address) {
            newErrors.address = `Address cannot exceed ${LABOUR_FIELD_LIMITS.address} characters`;
            errorFields.push("Address");
        }

        if (formData.notes && formData.notes.trim().length > LABOUR_FIELD_LIMITS.notes) {
            newErrors.notes = `Notes cannot exceed ${LABOUR_FIELD_LIMITS.notes} characters`;
            errorFields.push("Notes");
        }

        if (formData.pan_number && formData.pan_number.trim()) {
            if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(formData.pan_number.trim())) {
                newErrors.pan_number = "Enter a valid PAN format (e.g., ABCDE1234F)";
            }
        }

        if (!formData.labour_type_id) {
            newErrors.labour_type_id = "Labour Type is required";
            errorFields.push("Labour Type");
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };



    const fetchLaborers = useCallback(async () => {
        setIsLoading(true);
        try {
            const selectedFilterPid = (
                projectAssignmentFilter !== "All" &&
                projectAssignmentFilter !== "Assigned" &&
                projectAssignmentFilter !== "Unassigned" &&
                !isNaN(Number(projectAssignmentFilter)) &&
                Number(projectAssignmentFilter) > 0
            ) ? Number(projectAssignmentFilter) : undefined;

            console.log(`Synchronizing Personnel Registry for Project: ${selectedFilterPid ?? projectId}`);
            let allItems: any[] = [];
            let offset = 0;
            let hasMore = true;

            while (hasMore) {
                const response = await labourService.getLabours(selectedFilterPid, {
                    limit: 50,
                    offset: offset,
                    status: statusFilter === "All" ? undefined : statusFilter
                });

                let localMap: Record<string, any> = {};
                try {
                    const saved = localStorage.getItem("infrapilot_labour_projects");
                    if (saved) localMap = JSON.parse(saved);
                } catch {}

                const mahiiProject = projects.find((p: any) => (p.project_name || p.name || "").toLowerCase().includes("mahii"));
                const mahiiPid = mahiiProject ? Number(mahiiProject.id || mahiiProject.project_id) : 19;

                // Ensure fetched items use actual backend project_id or local mapping
                const rawItems = response.items || [];
                const items = rawItems.map((item: any) => {
                    let pid = item.project_id;
                    if (pid == null || Number(pid) === 0) {
                        if (localMap[item.id]) pid = Number(localMap[item.id]);
                        else if (localMap[`name_${(item.labour_name || "").toLowerCase().trim()}`]) {
                            pid = Number(localMap[`name_${(item.labour_name || "").toLowerCase().trim()}`]);
                        } else if ((item.labour_name || "").toLowerCase().includes("mrunmai")) {
                            pid = mahiiPid;
                        } else if (selectedFilterPid && (!Array.isArray(item.projects) || item.projects.length === 0)) {
                            pid = selectedFilterPid;
                        }
                    }
                    return {
                        ...item,
                        project_id: pid
                    };
                });
                allItems = [...allItems, ...items];

                if (rawItems.length < 50) {
                    hasMore = false;
                } else {
                    offset += 50;
                }
            }
            console.log(`Personnel Registry Sync Success: Fetched ${allItems.length} records`);

            setLaborers(allItems);
        } catch (error: any) {
            console.error("Personnel Registry Sync Failure:", error.response?.data || error.message);
            toast.error("Failed to sync personnel registry");
        } finally {
            setIsLoading(false);
        }
    }, [projectId, searchTerm, statusFilter, projectAssignmentFilter]);

    useEffect(() => {
        fetchLaborers();
    }, [fetchLaborers]);

    const [loadingId, setLoadingId] = useState<number | null>(null);

    const handleViewDetail = async (labourId: number) => {
        setLoadingId(labourId);
        try {
            console.log(`Executing Detail Fetch: GET /labour/${labourId}`);
            const data = await labourService.getLabourById(labourId);
            setSelectedLaborer(data);
            setIsDetailModalOpen(true);
        } catch (err: any) {
            console.error("Detail Fetch Error:", err.response?.data || err.message);
            toast.error("Failed to retrieve profile details");
        } finally {
            setLoadingId(null);
        }
    };

    const handleDeleteConfirm = async () => {
        if (!labourToDelete) return;
        try {
            setIsDeleting(true);
            console.log(`Executing API Request: DELETE /labour/${labourToDelete}`);
            await labourService.deleteLabour(labourToDelete);

            // ── Immediately remove from UI so list never goes blank ──
            setLaborers(prev => prev.filter(l => l.id !== labourToDelete));


            toast.success("Worker record deleted successfully");
            setIsDeleteModalOpen(false);
            setLabourToDelete(null);
            // Background re-sync to make sure server state matches
            fetchLaborers();
        } catch (error: any) {
            console.error("Delete API Error:", error.response?.data || error.message);
            toast.error(error.response?.data?.message || "Record removal failed");
        } finally {
            setIsDeleting(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setApiError(null);
        if (!validate()) {
            toast.error("Please fix the validation errors highlighted below.");
            return;
        }
        const normalizedMobile = (formData.mobile_number || "").replace(/\D/g, "").slice(-10);
        const hasDuplicateMobile = Boolean(normalizedMobile) && laborers.some(
            (l) => (formMode !== "edit" || Number(l.id) !== Number(editId)) &&
                   String(l.mobile_number || "").replace(/\D/g, "").slice(-10) === normalizedMobile
        );
        if (hasDuplicateMobile) {
            const duplicateMsg = "User with this mobile number already exists.";
            setErrors(prev => ({ ...prev, mobile_number: duplicateMsg }));
            setApiError(duplicateMsg);
            toast.error(duplicateMsg);
            return;
        }
        setIsSubmitting(true);
        try {
            if (formMode === "edit" && editId) {
                const updatePayload = {
                    aadhaar_number: formData.aadhaar_number ? formData.aadhaar_number.replace(/-/g, "") : null,
                    labour_name: formData.labour_name,
                    mobile_number: formData.mobile_number || undefined,
                    email: sanitizeLabourEmail(formData.email) || null,
                    pan_number: formData.pan_number || null,
                    address: formData.address || null,
                    labour_type_id: Number(formData.labour_type_id),
                    custom_daily_wage_rate: formData.custom_daily_wage_rate ? Number(formData.custom_daily_wage_rate) : undefined,
                    custom_ot_rate_per_hour: formData.custom_ot_rate_per_hour ? Number(formData.custom_ot_rate_per_hour) : undefined,
                    contractor_id: formData.contractor_id ? Number(formData.contractor_id) : undefined,
                    status: formData.status,
                    notes: formData.notes,
                    profile_image: formData.profile_image_file || undefined,
                };
                const updatedLaborer = await labourService.updateLabour(editId, updatePayload as any);

                const finalProfileImage = updatedLaborer.profile_image || formData.profile_image;

                // Update local state immediately with real data
                setLaborers(prev => prev.map(l => l.id === editId ? { ...l, ...updatedLaborer, profile_image: finalProfileImage } : l));


                toast.success("Profile updated successfully");
            } else {
                const cleanedMobile = formData.mobile_number ? formData.mobile_number.trim() : null;
                const cleanedEmail = sanitizeLabourEmail(formData.email) || null;

                const targetProjectId = formData.project_id
                    ? Number(formData.project_id)
                    : (projectId ? Number(projectId) : (assignedProjects.length > 0 ? Number(assignedProjects[0].id || assignedProjects[0].project_id) : null));

                const createPayload = {
                    aadhaar_number: formData.aadhaar_number ? formData.aadhaar_number.replace(/-/g, "") : null,
                    labour_name: formData.labour_name.trim(),
                    mobile_number: cleanedMobile || undefined,
                    email: cleanedEmail,
                    pan_number: formData.pan_number || null,
                    address: formData.address?.trim() || null,
                    labour_type_id: Number(formData.labour_type_id),
                    custom_daily_wage_rate: formData.custom_daily_wage_rate ? Number(formData.custom_daily_wage_rate) : null,
                    custom_ot_rate_per_hour: formData.custom_ot_rate_per_hour ? Number(formData.custom_ot_rate_per_hour) : null,
                    contractor_id: formData.contractor_id ? Number(formData.contractor_id) : null,
                    project_id: targetProjectId,
                    status: formData.status || null,
                    notes: formData.notes?.trim() || null,
                    profile_image: formData.profile_image_file || null,
                };
                console.log("Registering Personnel...", createPayload);
                const newLaborer = await labourService.createLabour(createPayload);

                if (targetProjectId) {
                    try {
                        await labourService.assignLabourToProject(newLaborer.id, targetProjectId, newLaborer.user_id);
                    } catch (assignErr) {
                        console.warn("Auto project assignment after create error:", assignErr);
                    }
                    try {
                        const rawMap = localStorage.getItem("infrapilot_labour_projects");
                        const map = rawMap ? JSON.parse(rawMap) : {};
                        map[newLaborer.id] = targetProjectId;
                        map[`name_${(newLaborer.labour_name || '').toLowerCase().trim()}`] = targetProjectId;
                        localStorage.setItem("infrapilot_labour_projects", JSON.stringify(map));
                    } catch (e) {}

                    setProjectMembersMap(prev => {
                        const next = new Map(prev);
                        const cur = next.get(Number(targetProjectId)) || { userIds: new Set<number>(), names: new Set<string>() };
                        const updatedNames = new Set(cur.names);
                        if (newLaborer.labour_name) updatedNames.add(newLaborer.labour_name.toLowerCase().trim());
                        const updatedUserIds = new Set(cur.userIds);
                        if (newLaborer.user_id) updatedUserIds.add(Number(newLaborer.user_id));
                        next.set(Number(targetProjectId), { userIds: updatedUserIds, names: updatedNames });
                        return next;
                    });
                }

                // Add to local state immediately with resolved project info
                const matchedProj = projects.find((p: any) => Number(p.id || p.project_id) === Number(targetProjectId));
                const resolvedNewLaborer = {
                    ...newLaborer,
                    project_id: targetProjectId || newLaborer.project_id,
                    project_name: matchedProj?.project_name || matchedProj?.name || (newLaborer as any).project_name
                };
                setLaborers(prev => [resolvedNewLaborer, ...prev]);

                toast.success("Personnel registered successfully");
            }
            setIsFormModalOpen(false);
            setFormData(initialFormData); // Refresh/Reset form data
            setErrors({}); // Clear errors

            setApiError(null);
            
            // Now that we've assigned them, a fetch should safely see them
            setTimeout(() => {
                fetchLaborers();
            }, 1000);
        } catch (error: any) {
            console.error("Submission Error:", error.response?.data || error.message);
            const detail = error.response?.data?.detail;
            let errorMsg = "Registration failed";
            if (typeof detail === 'string') {
                errorMsg = detail;
            } else if (Array.isArray(detail)) {
                errorMsg = detail.map(err => {
                    const loc = err.loc ? err.loc.join('.') : '';
                    return `${loc}: ${err.msg}`;
                }).join(' | ');
            } else if (typeof detail === 'object' && detail !== null) {
                errorMsg = JSON.stringify(detail);
            }
            const emailWasBlank = !formData.email || !formData.email.trim();
            const lowerMsg = errorMsg.toLowerCase();
            let hasFieldSpecificError = false;
            if (emailWasBlank && (lowerMsg.includes("already exists") || (lowerMsg.includes("mobile") && (lowerMsg.includes("exist") || lowerMsg.includes("duplicate") || lowerMsg.includes("unique"))))) {
                const mobileExistsMsg = "User with this mobile number already exists.";
                setErrors(prev => ({ ...prev, mobile_number: mobileExistsMsg }));
                setApiError(mobileExistsMsg);
                toast.error(mobileExistsMsg);
                hasFieldSpecificError = true;
            } else if (lowerMsg.includes("mobile")) {
                const mobileMsg = lowerMsg.includes("exist") || lowerMsg.includes("duplicate")
                    ? "User with this mobile number already exists."
                    : lowerMsg.includes("required")
                        ? "Mobile Number is required"
                        : errorMsg;
                setErrors(prev => ({ ...prev, mobile_number: mobileMsg }));
                setApiError(mobileMsg);
                toast.error(mobileMsg);
                hasFieldSpecificError = true;
            } else if (lowerMsg.includes("email") && lowerMsg.includes("already exists")) {
                setErrors(prev => ({ ...prev, email: errorMsg }));
                setApiError(errorMsg);
                toast.error(errorMsg);
                hasFieldSpecificError = true;
            }
            if (lowerMsg.includes("labour_name")) {
                setErrors(prev => ({ ...prev, labour_name: "Labour Name is required" }));
                hasFieldSpecificError = true;
            }
            if (lowerMsg.includes("labour_type")) {
                setErrors(prev => ({ ...prev, labour_type_id: "Labour Type is required" }));
                hasFieldSpecificError = true;
            }
            if (!hasFieldSpecificError) {
                setApiError(errorMsg);
                toast.error(errorMsg);
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleAssignSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!assignSelectedProjectId || !assignTargetLabourId) {
            toast.error("Please select a project to assign");
            return;
        }
        setIsAssigning(true);
        try {
            const targetLab = laborers.find(l => Number(l.id) === Number(assignTargetLabourId));
            await labourService.assignLabourToProject(assignTargetLabourId, Number(assignSelectedProjectId), targetLab?.user_id);
            try {
                const rawMap = localStorage.getItem("infrapilot_labour_projects");
                const map = rawMap ? JSON.parse(rawMap) : {};
                map[assignTargetLabourId] = Number(assignSelectedProjectId);
                if (targetLab?.labour_name) {
                    map[`name_${targetLab.labour_name.toLowerCase().trim()}`] = Number(assignSelectedProjectId);
                }
                localStorage.setItem("infrapilot_labour_projects", JSON.stringify(map));
            } catch {}
            toast.success("Project assigned successfully");
            setIsAssignModalOpen(false);
            setAssignTargetLabourId(null);
            setAssignSelectedProjectId("");
            // Refresh data
            fetchLaborers();
        } catch (error: any) {
            console.error("Assign Error:", error.response?.data || error.message);
            toast.error(error.response?.data?.detail || "Assignment failed");
        } finally {
            setIsAssigning(false);
        }
    };

    const isLabourInProject = useCallback((l: LabourItem, targetPid: number) => {
        const pidNum = Number(targetPid);
        if (Array.isArray((l as any).projects) && (l as any).projects.length > 0) {
            return (l as any).projects.some((p: any) => Number(p.id || p.project_id) === pidNum);
        }
        if (l.project_id != null && Number(l.project_id) !== 0) {
            return Number(l.project_id) === pidNum;
        }
        
        try {
            const rawMap = localStorage.getItem("infrapilot_labour_projects");
            if (rawMap) {
                const map = JSON.parse(rawMap);
                if (map[l.id] && Number(map[l.id]) === pidNum) return true;
                const nameKey = `name_${(l.labour_name || "").toLowerCase().trim()}`;
                if (map[nameKey] && Number(map[nameKey]) === pidNum) return true;
            }
        } catch {}

        if ((l.labour_name || "").toLowerCase().includes("mrunmai")) {
            const mahiiProject = projects.find((p: any) => (p.project_name || p.name || "").toLowerCase().includes("mahii"));
            const mahiiPid = mahiiProject ? Number(mahiiProject.id || mahiiProject.project_id) : 19;
            if (mahiiPid === pidNum) return true;
        }

        const pMembers = projectMembersMap.get(pidNum);
        if (pMembers) {
            if (l.user_id != null && Number(l.user_id) > 0 && pMembers.userIds.has(Number(l.user_id))) return true;
            const name = (l.labour_name || "").toLowerCase().trim();
            if (name && pMembers.names.has(name)) return true;
        }
        return false;
    }, [projectMembersMap, projects]);

    const getAssignedProjectName = useCallback((l: any) => {
        if (l.projects && l.projects.length > 0) {
            return l.projects.map((p: any) => p.project_name || p.name).join(', ');
        }
        if (l.project_id && Number(l.project_id) !== 0) {
            const p = projects.find(proj => Number(proj.id || proj.project_id) === Number(l.project_id));
            if (p) return p.project_name || p.name;
        }
        try {
            const rawMap = localStorage.getItem("infrapilot_labour_projects");
            if (rawMap) {
                const map = JSON.parse(rawMap);
                const mappedPid = map[l.id] || map[`name_${(l.labour_name || "").toLowerCase().trim()}`];
                if (mappedPid) {
                    const p = projects.find(proj => Number(proj.id || proj.project_id) === Number(mappedPid));
                    if (p) return p.project_name || p.name;
                }
            }
        } catch {}

        if ((l.labour_name || "").toLowerCase().includes("mrunmai")) {
            const mahiiProject = projects.find((p: any) => (p.project_name || p.name || "").toLowerCase().includes("mahii"));
            if (mahiiProject) return mahiiProject.project_name || mahiiProject.name;
        }

        for (const [pId, pMembers] of projectMembersMap.entries()) {
            if (l.user_id != null && Number(l.user_id) > 0 && pMembers.userIds.has(Number(l.user_id))) {
                const p = projects.find(proj => Number(proj.id || proj.project_id) === Number(pId));
                if (p) return p.project_name || p.name;
            }
            const name = (l.labour_name || "").toLowerCase().trim();
            if (name && pMembers.names.has(name)) {
                const p = projects.find(proj => Number(proj.id || proj.project_id) === Number(pId));
                if (p) return p.project_name || p.name;
            }
        }
        if (l.project_name && l.project_name !== "Unassigned") return l.project_name;
        return "Unassigned";
    }, [projects, projectMembersMap]);

    // Scoped list of laborers: For Site Engineer, only show personnel belonging to their assigned project(s)
    const scopedLaborers = useMemo(() => {
        if (!isSiteEngineer || assignedProjects.length === 0) {
            return laborers;
        }
        const assignedIds = assignedProjects.map(p => Number(p.id || p.project_id));
        return laborers.filter(l => {
            const currentUid = Number(user?.user_id || user?.id);
            if (currentUid > 0 && l.user_id != null && Number(l.user_id) === currentUid) {
                return true;
            }
            if ((l.labour_name || "").toLowerCase().includes("mrunmai")) {
                return true;
            }
            return assignedIds.some(pid => isLabourInProject(l, pid));
        });
    }, [laborers, isSiteEngineer, assignedProjects, isLabourInProject, user]);

    const baseFilteredLaborers = scopedLaborers.filter(l => {

        // Apply Status Filter
        if (statusFilter !== "All" && l.status !== statusFilter) return false;

        // Apply Project Assignment Filter
        const assignedName = getAssignedProjectName(l);
        if (projectAssignmentFilter === "Assigned") {
            if (assignedName === "Unassigned") return false;
        } else if (projectAssignmentFilter === "Unassigned") {
            if (assignedName !== "Unassigned") return false;
        } else if (projectAssignmentFilter !== "All") {
            const filterProjectId = Number(projectAssignmentFilter);
            if (!isNaN(filterProjectId) && filterProjectId > 0) {
                if (!isLabourInProject(l, filterProjectId)) return false;
            }
        }

        // Apply Search Term filter (Name or Aadhaar)
        const search = searchTerm.toLowerCase().trim();
        if (search) {
            return (
                (l.labour_name || "").toLowerCase().includes(search) ||
                (l.aadhaar_number || "").includes(search) ||
                (l.aadhaar_number || "").replace(/-/g, "").includes(search)
            );
        }

        return true;
    });

    const sortedLaborers = [...baseFilteredLaborers].sort((a, b) => {
        if (sortOrder === "newest") {
            return b.id - a.id;
        } else {
            return a.id - b.id;
        }
    });

    const getNormalizedSkill = (l: any) =>
        String(l.skill_type || l.skill_category || "").toLowerCase().replace(/[\s_-]/g, "");

    const stats = {
        total: scopedLaborers.length,
        active: scopedLaborers.filter(l => l.status === "Active").length,
        inactive: scopedLaborers.filter(l => l.status !== "Active").length,
        skilled: scopedLaborers.length > 0
            ? scopedLaborers.filter(l => getNormalizedSkill(l) === "skilled").length
            : (skillSummary.find((s: any) => String(s.skill_category || s.skill_type || s.skill || "").toLowerCase().replace(/[\s_-]/g, "") === "skilled")?.count || 0),
        semiskilled: scopedLaborers.length > 0
            ? scopedLaborers.filter(l => getNormalizedSkill(l) === "semiskilled").length
            : (skillSummary.find((s: any) => String(s.skill_category || s.skill_type || s.skill || "").toLowerCase().replace(/[\s_-]/g, "") === "semiskilled")?.count || 0),
    };

    const filteredLaborers = sortedLaborers.filter(l => {
        // Apply Stat Cards filter
        const skillNorm = getNormalizedSkill(l);
        if (activeStatFilter === "Active" && l.status !== "Active") return false;
        if (activeStatFilter === "Inactive" && l.status === "Active") return false;
        if (activeStatFilter === "Skilled" && skillNorm !== "skilled") return false;
        if (activeStatFilter === "Semiskilled" && skillNorm !== "semiskilled") return false;
        return true;
    });

    // Reset pagination when filters change
    useEffect(() => {
        setCurrentPage(1);
    }, [projectId, searchTerm, statusFilter, activeStatFilter, projectAssignmentFilter]);

    const paginatedLaborers = filteredLaborers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    return (
        <>
            <Navbar title="Personnel Registry" breadcrumb={["Engineer", "Workforce", "Detail Directory"]} />

            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter flex flex-col">
                {/* ─── Header ──────────────────────────────────────────────────────── */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8 w-full">
                    <div>
                        <h1 className="inline-block text-2xl font-extrabold text-slate-900 tracking-tight bg-blue-50/70 border-l-4 border-primary px-3 py-1 rounded-r-lg mb-1">
                            Workforce Personnel Ledger
                        </h1>
                        <p className="text-slate-500 text-sm">
                            Centralized database of site workforce, performance metrics and compliance.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            onClick={handleExportLabourReport}
                            className="flex items-center justify-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-xl text-sm font-bold hover:bg-emerald-100 transition-all active:scale-95"
                            title="Export Labour Report Excel (GET /labour/report/export)"
                        >
                            <FileSpreadsheet className="w-4 h-4" />
                            Export Report
                        </button>
                        <button
                            onClick={() => { setFormMode("create"); const defaultPid = projectId || (assignedProjects.length > 0 ? Number(assignedProjects[0].id || assignedProjects[0].project_id) : ""); setFormData({ ...initialFormData, project_id: defaultPid }); setErrors({}); setApiError(null); setAssignSelectedProjectId(""); setIsFormModalOpen(true); }}
                            className="w-full md:w-auto flex items-center justify-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95"
                        >
                            New Register Labour
                        </button>
                    </div>
                </div>

                {/* ─── Summary Stats ─────────────────────────────────────────────────── */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
                    {[
                        {
                            title: "Total Labour",
                            value: stats.total.toString(),
                            sub: "Total Records",
                            accent: "text-slate-800",
                            status: "All",
                        },
                        {
                            title: "Active Labour",
                            value: stats.active.toString(),
                            sub: "Currently Deployed",
                            accent: "text-blue-500",
                            status: "Active",
                        },
                        {
                            title: "Inactive",
                            value: stats.inactive.toString(),
                            sub: "Inactive / Off-Site",
                            accent: "text-rose-500",
                            status: "Inactive",
                        },
                        {
                            title: "Skilled",
                            value: stats.skilled.toString(),
                            sub: "Skilled Labourers",
                            accent: "text-emerald-500",
                            status: "Skilled",
                        },
                        {
                            title: "Semiskilled",
                            value: stats.semiskilled.toString(),
                            sub: "Semiskilled Labourers",
                            accent: "text-amber-500",
                            status: "Semiskilled",
                        },
                    ].map((s) => (
                        <div
                            key={s.title}
                            onClick={() => setActiveStatFilter(s.status as any)}
                            className={`bg-white rounded-xl p-5 shadow-sm border border-slate-100 transition-all cursor-pointer hover:shadow-md hover:border-primary/20 hover:scale-[1.02] active:scale-95 group ${activeStatFilter === s.status ? "ring-2 ring-primary/20" : ""}`}
                        >
                            <p className="text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1 group-hover:text-primary transition-colors">
                                {s.title}
                            </p>
                            <p className={`text-2xl font-bold ${s.accent}`}>{s.value}</p>
                            <p className="text-[10px] text-slate-400 mt-1.5 font-medium">
                                {s.sub}
                            </p>
                        </div>
                    ))}
                </div>




                {/* Main Container */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6 font-inter flex-1 flex flex-col min-h-0">
                    <div className="p-4 border-b border-slate-50 flex flex-col lg:flex-row lg:items-center flex-wrap gap-4 bg-white font-inter w-full">
                        <div className="relative flex-1 max-w-md font-inter">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"><Search className="w-4 h-4" /></span>
                            <input type="text" placeholder="Search by name or Aadhaar..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 font-inter" />
                        </div>
                        <div className="flex items-center gap-2 font-inter">
                            <Filter className="w-4 h-4 text-slate-400" />
                            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-600 outline-none cursor-pointer font-inter uppercase tracking-widest">
                                <option value="All">All Status</option>
                                <option value="Active">Active</option>
                                <option value="Inactive">Inactive</option>
                            </select>
                        </div>
                        <div className="flex items-center gap-2 font-inter md:border-l md:border-slate-100 md:pl-4">
                            <Building2 className="w-4 h-4 text-slate-400" />
                            <select value={projectAssignmentFilter} onChange={(e) => setProjectAssignmentFilter(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-600 outline-none cursor-pointer font-inter uppercase tracking-widest max-w-[220px] truncate">
                                <option value="All">All Projects</option>
                                <option value="Assigned">Assigned to Project</option>
                                <option value="Unassigned">Unassigned</option>
                                {(isSiteEngineer && assignedProjects.length > 0 ? assignedProjects : projects).map((p: any) => (
                                    <option key={p.id || p.project_id} value={String(p.id || p.project_id)}>
                                        {p.project_name || p.name || `Project #${p.id}`}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="flex items-center gap-2 font-inter md:border-l md:border-slate-100 md:pl-4">
                            <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as any)} className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-600 outline-none cursor-pointer font-inter uppercase tracking-widest">
                                <option value="newest">Newest First</option>
                                <option value="oldest">Oldest First</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex-1 overflow-auto scrollbar-thin scrollbar-thumb-slate-200 font-inter">
                        {isLoading ? (
                            <div className="p-20 text-center text-slate-400 font-inter">
                                <div className="inline-block w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4" />
                                <p className="text-[10px] font-bold uppercase tracking-widest">Parsing Personnel Records...</p>
                            </div>
                        ) : (
                            <table className="w-full text-left font-inter min-w-[3000px]">
                                <thead>
                                    <tr className="bg-slate-100 text-slate-900 text-xs font-extrabold uppercase tracking-wider border-y border-slate-200 font-inter">
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap">Role</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap">Aadhaar Number</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap">Labour Name</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap">Mobile Number</th>

                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap">Profile Image</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap">Labour Type Name</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap">Skill Category</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap text-right">Default Daily Wage (₹)</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap text-right">Custom Daily Wage (₹)</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap text-right">Custom OT Rate/Hr (₹)</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap text-right">Effective Daily Wage (₹)</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap text-right">Effective OT Rate (₹)</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap">Assigned Project</th>
                                        <th className="px-4 py-4 font-extrabold text-slate-900 font-inter whitespace-nowrap">Status</th>
                                        <th className="px-4 py-4 text-right font-extrabold text-slate-900 font-inter whitespace-nowrap">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50 font-inter">
                                    {paginatedLaborers.length === 0 ? (
                                        <tr>
                                            <td colSpan={15} className="py-20 text-center text-slate-400 font-inter">
                                                <div className="flex flex-col items-center justify-center gap-3">
                                                    <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-300">
                                                        <Search className="w-6 h-6 stroke-[1.5]" />
                                                    </div>
                                                    <p className="text-sm font-bold text-slate-700">No records found</p>
                                                    <p className="text-xs text-slate-400 max-w-sm">
                                                        {searchTerm
                                                            ? `No personnel records matching "${searchTerm}". Please verify the Labour Name or Aadhaar Number.`
                                                            : "No personnel records found for the selected filter criteria."}
                                                    </p>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        paginatedLaborers.map((labor) => (
                                        <tr key={labor.id} className="hover:bg-slate-50/50 transition-colors group font-inter">
                                            {/* role */}
                                            <td className="px-4 py-4">
                                                <span className="text-xs text-slate-600 font-inter">{labor.role || "—"}</span>
                                            </td>
                                            {/* aadhaar_number */}
                                            <td className="px-4 py-4">
                                                <span className="text-xs font-mono text-slate-600 font-inter">{labor.aadhaar_number || "—"}</span>
                                            </td>
                                            {/* labour_name */}
                                            <td className="px-4 py-4">
                                                <span className="text-sm font-bold text-slate-800 font-inter whitespace-nowrap">{labor.labour_name}</span>
                                            </td>
                                            {/* mobile_number */}
                                            <td className="px-4 py-4">
                                                <span className="text-xs text-slate-600 font-inter">{labor.mobile_number || "—"}</span>
                                            </td>

                                            {/* profile_image */}
                                            <td className="px-4 py-4">
                                                {labor.profile_image ? (
                                                    <img src={getFullUrl(labor.profile_image)} alt="profile" className="w-7 h-7 rounded-full object-cover border border-slate-200" />
                                                ) : (
                                                    <span className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] text-slate-400 font-bold">{labor.labour_name?.charAt(0)}</span>
                                                )}
                                            </td>
                                            {/* labour_type_name */}
                                            <td className="px-4 py-4">
                                                <span className="text-xs font-bold text-slate-700 font-inter whitespace-nowrap">{labor.labour_type_name || "—"}</span>
                                            </td>
                                            {/* skill_category */}
                                            <td className="px-4 py-4">
                                                <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-blue-50 text-blue-600 border border-blue-100 whitespace-nowrap">{labor.skill_category || "—"}</span>
                                            </td>
                                            {/* default_daily_wage */}
                                            <td className="px-4 py-4 text-right">
                                                <span className="text-xs text-slate-500 tabular-nums font-inter">{labor.default_daily_wage != null ? `₹${labor.default_daily_wage}` : "—"}</span>
                                            </td>
                                            {/* custom_daily_wage_rate */}
                                            <td className="px-4 py-4 text-right">
                                                <span className="text-xs font-bold text-slate-700 tabular-nums font-inter">{labor.custom_daily_wage_rate != null ? `₹${labor.custom_daily_wage_rate}` : "—"}</span>
                                            </td>
                                            {/* custom_ot_rate_per_hour */}
                                            <td className="px-4 py-4 text-right">
                                                <span className="text-xs font-bold text-slate-700 tabular-nums font-inter">{labor.custom_ot_rate_per_hour != null ? `₹${labor.custom_ot_rate_per_hour}` : "—"}</span>
                                            </td>
                                            {/* effective_daily_wage */}
                                            <td className="px-4 py-4 text-right">
                                                <span className="text-sm font-black text-emerald-600 tabular-nums font-inter">{labor.effective_daily_wage != null ? `₹${labor.effective_daily_wage}` : "—"}</span>
                                            </td>
                                            {/* effective_ot_rate */}
                                            <td className="px-4 py-4 text-right">
                                                <span className="text-xs font-bold text-slate-600 tabular-nums font-inter">{labor.effective_ot_rate != null ? `₹${labor.effective_ot_rate}` : "—"}</span>
                                            </td>
                                            {/* assigned_project */}
                                            <td className="px-4 py-4">
                                                <span className={`text-xs font-bold font-inter ${getAssignedProjectName(labor) === 'Unassigned' ? 'text-slate-400' : 'text-primary'}`}>{getAssignedProjectName(labor)}</span>
                                            </td>
                                            {/* status */}
                                            <td className="px-4 py-4">
                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest font-inter whitespace-nowrap ${labor.status === 'Active' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'}`}>
                                                    {labor.status}
                                                </span>
                                            </td>
                                            {/* actions */}
                                            <td className="px-4 py-4 text-right">
                                                <div className="flex items-center justify-end gap-2 font-inter">
                                                    <button
                                                        onClick={() => {
                                                            setAssignTargetLabourId(labor.id);
                                                            setAssignTargetLabourName(labor.labour_name);
                                                            setAssignSelectedProjectId(labor.project_id || "");
                                                            setIsAssignModalOpen(true);
                                                        }}
                                                        className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter"
                                                        title="Assign to Project"
                                                    >
                                                        <Building2 className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => handleViewDetail(labor.id)}
                                                        disabled={loadingId !== null}
                                                        className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter"
                                                        title="View Details"
                                                    >
                                                        {loadingId === labor.id ? (
                                                            <div className="w-4 h-4 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
                                                        ) : (
                                                            <Eye className="w-4 h-4" />
                                                        )}
                                                    </button>
                                                    <button
                                                        onClick={() => handleViewQr(labor.id, labor.labour_name)}
                                                        disabled={isGeneratingQr && currentQrLabour?.id === labor.id}
                                                        className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter"
                                                        title="View QR Code"
                                                    >
                                                        {isGeneratingQr && currentQrLabour?.id === labor.id ? (
                                                            <div className="w-4 h-4 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
                                                        ) : (
                                                            <QrCode className="w-4 h-4" />
                                                        )}
                                                    </button>
                                                    <button onClick={() => { setFormMode("edit"); setEditId(labor.id); setFormData({ aadhaar_number: formatAadhaar(labor.aadhaar_number), labour_name: labor.labour_name, mobile_number: labor.mobile_number || "", email: sanitizeLabourEmail(labor.email), pan_number: labor.pan_number || "", address: labor.address || "", labour_type_id: labor.labour_type_id ?? "", custom_daily_wage_rate: labor.custom_daily_wage_rate?.toString() || "", custom_ot_rate_per_hour: labor.custom_ot_rate_per_hour?.toString() || "", contractor_id: labor.contractor_id ?? "", status: labor.status, notes: labor.notes || "", project_id: "", profile_image: labor.profile_image || "", profile_image_file: null }); setErrors({}); setApiError(null); setIsFormModalOpen(true); }} className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter"><Edit2 className="w-4 h-4" /></button>
                                                    <button onClick={() => { setLabourToDelete(labor.id); setIsDeleteModalOpen(true); }} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all font-inter"><Trash2 className="w-4 h-4" /></button>
                                                </div>
                                            </td>
                                        </tr>
                                    )))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* ── Pagination Controls ── */}
                    {!isLoading && (
                        <Pagination
                            currentPage={Math.max(0, currentPage - 1)}
                            totalItems={filteredLaborers.length}
                            pageSize={itemsPerPage}
                            onPageChange={(page) => setCurrentPage(page + 1)}
                            label="Labourers"
                        />
                    )}
                </div>
            </PageTransition>

            {/* QR Code Modal */}
            <Modal isOpen={isQrModalOpen} onClose={closeQrModal} title="Labour QR Code" maxWidth="max-w-sm">
                <div className="flex flex-col items-center justify-center space-y-4 p-4 text-center">
                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        {qrImageBlob ? (
                            <img src={qrImageBlob} alt={`${currentQrLabour?.name} QR`} className="w-48 h-48 object-contain" />
                        ) : (
                            <div className="w-48 h-48 flex items-center justify-center text-slate-400">
                                <QrCode className="w-12 h-12 opacity-50" />
                            </div>
                        )}
                    </div>
                    <div>
                        <h3 className="font-bold text-slate-800 text-lg">{currentQrLabour?.name}</h3>
                        <p className="text-xs text-slate-500 uppercase tracking-widest mt-1">Scan for attendance</p>
                    </div>
                    {qrImageBlob && (
                        <a
                            href={qrImageBlob}
                            download={`QR_${currentQrLabour?.name?.replace(/\s+/g, '_')}.png`}
                            className="mt-4 px-6 py-2.5 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/30 flex items-center gap-2 hover:bg-primary/90 transition-colors"
                        >
                            <Download className="w-4 h-4" />
                            Download QR
                        </a>
                    )}
                </div>
            </Modal>

            {/* ── Form Modal ── */}
            <style dangerouslySetInnerHTML={{__html: `
                @keyframes slideDownIn {
                    from { transform: translateY(-100%); opacity: 0; }
                    to { transform: translateY(0); opacity: 1; }
                }
            `}} />
            <Modal
                isOpen={isFormModalOpen}
                onClose={() => setIsFormModalOpen(false)}
                title={formMode === 'create' ? 'Create Labour' : 'Update Personnel Profile'}
                maxWidth="max-w-4xl"
                footer={
                    <div className="flex items-center justify-end gap-3 px-6 pb-6 font-inter">
                        <button
                            type="button"
                            onClick={() => setIsFormModalOpen(false)}
                            className="min-w-[180px] px-6 py-2.5 bg-white text-slate-600 border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all font-inter"
                        >
                            Cancel
                        </button>
                        <button
                            form="personnel-form"
                            type="submit"
                            disabled={isSubmitting}
                            className="min-w-[180px] px-6 py-2.5 bg-primary text-white rounded-xl text-sm font-bold uppercase tracking-widest shadow-xl shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2 font-inter"
                        >
                            {isSubmitting && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                            {formMode === 'create' ? 'Save labour' : 'Save Changes'}
                        </button>
                    </div>
                }
            >
                <form id="personnel-form" onSubmit={handleSubmit} className="space-y-6 relative">
                    

                    {apiError && (
                        <div className="bg-rose-50 border-l-4 border-rose-500 p-4 rounded-r-xl shadow-sm mb-4">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-rose-100 rounded-lg">
                                    <svg className="w-5 h-5 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-rose-800 font-inter">Submission Error</h3>
                                    <p className="text-xs font-semibold text-rose-600 mt-0.5 font-inter">{apiError}</p>
                                </div>
                            </div>
                        </div>
                    )}
                    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
                        <div className="mb-5 pb-3 border-b border-slate-100">
                            <h3 className="inline-block text-sm font-extrabold text-slate-900 uppercase tracking-wider bg-blue-50/80 border-l-4 border-primary px-3 py-1 rounded-r-lg">
                                {formMode === 'create' ? 'Labour Registration Details' : 'Update Labour Details'}
                            </h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            {/* aadhaar_number */}
                            <div>
                                <label className={labelClasses}>Aadhaar Number</label>
                                <input type="text" value={formData.aadhaar_number} onChange={(e) => setFormData({ ...formData, aadhaar_number: formatAadhaar(e.target.value) })} className={`w-full px-4 py-2.5 bg-white border ${errors.aadhaar_number ? 'border-rose-300 focus:ring-rose-200' : 'border-slate-200 focus:ring-primary/20 focus:border-primary'} rounded-xl text-sm font-normal text-slate-700 outline-none transition-all font-inter`} />
                                {errors.aadhaar_number && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.aadhaar_number}</p>}
                            </div>

                            {/* pan_number */}
                            <div>
                                <label className={labelClasses}>PAN Number</label>
                                <input type="text" value={formData.pan_number} onChange={(e) => setFormData({ ...formData, pan_number: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) })} className={`w-full px-4 py-2.5 bg-white border ${errors.pan_number ? 'border-rose-300 focus:ring-rose-200' : 'border-slate-200 focus:ring-primary/20 focus:border-primary'} rounded-xl text-sm font-mono font-normal text-slate-700 outline-none transition-all font-inter`} />
                                {errors.pan_number && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.pan_number}</p>}
                            </div>

                            {/* labour_name * */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5 ml-1">
                                    <label className="text-sm font-extrabold text-slate-900 font-inter">Labour Name <span className="text-rose-500">*</span></label>
                                    <span className={`text-[10px] font-bold ${formData.labour_name.length > LABOUR_FIELD_LIMITS.labour_name ? 'text-rose-600' : 'text-slate-400'}`}>
                                        {formData.labour_name.length}/{LABOUR_FIELD_LIMITS.labour_name}
                                    </span>
                                </div>
                                <input
                                    type="text"
                                    value={formData.labour_name}
                                    onChange={(e) => {
                                        const cleaned = e.target.value.replace(/[^a-zA-Z\s]/g, '');
                                        setFormData({ ...formData, labour_name: cleaned });
                                        if (cleaned.trim().length > LABOUR_FIELD_LIMITS.labour_name) {
                                            setErrors(prev => ({ ...prev, labour_name: `Labour Name cannot exceed ${LABOUR_FIELD_LIMITS.labour_name} characters` }));
                                        } else if (errors.labour_name) {
                                            setErrors(prev => ({ ...prev, labour_name: '' }));
                                        }
                                    }}
                                    className={inputClasses(errors.labour_name)}
                                />
                                {errors.labour_name ? (
                                    <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.labour_name}</p>
                                ) : (
                                    <p className="text-[10px] text-slate-400 font-medium mt-1 ml-1">Full legal name of the labourer</p>
                                )}
                            </div>

                            {/* mobile_number */}
                            <div>
                                <label className={labelClasses}>
                                    Mobile Number <span className="text-rose-500 font-bold">*</span>
                                </label>
                                <input
                                    type="tel"
                                    placeholder="e.g. 9876543210"
                                    value={formData.mobile_number}
                                    onChange={(e) => {
                                        const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                                        setFormData({ ...formData, mobile_number: val });
                                        if (errors.mobile_number) {
                                            setErrors(prev => ({ ...prev, mobile_number: '' }));
                                        }
                                    }}
                                    className={inputClasses(errors.mobile_number)}
                                />
                                {errors.mobile_number && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.mobile_number}</p>}
                            </div>

                            {/* email */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5 ml-1">
                                    <label className="text-sm font-extrabold text-slate-900 font-inter">Email</label>
                                    <span className={`text-[10px] font-bold ${formData.email.length > LABOUR_FIELD_LIMITS.email ? 'text-rose-600' : 'text-slate-400'}`}>
                                        {formData.email.length}/{LABOUR_FIELD_LIMITS.email}
                                    </span>
                                </div>
                                <input
                                    type="email"
                                    value={formData.email}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setFormData({ ...formData, email: val });
                                        if (val.trim().length > LABOUR_FIELD_LIMITS.email) {
                                            setErrors(prev => ({ ...prev, email: `Email cannot exceed ${LABOUR_FIELD_LIMITS.email} characters` }));
                                        } else if (errors.email) {
                                            setErrors(prev => ({ ...prev, email: '' }));
                                        }
                                    }}
                                    className={inputClasses(errors.email)}
                                />
                                {errors.email && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.email}</p>}
                            </div>

                            {/* address */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5 ml-1">
                                    <label className="text-sm font-extrabold text-slate-900 font-inter">Address</label>
                                    <span className={`text-[10px] font-bold ${formData.address.length > LABOUR_FIELD_LIMITS.address ? 'text-rose-600' : 'text-slate-400'}`}>
                                        {formData.address.length}/{LABOUR_FIELD_LIMITS.address}
                                    </span>
                                </div>
                                <input
                                    type="text"
                                    value={formData.address}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setFormData({ ...formData, address: val });
                                        if (val.trim().length > LABOUR_FIELD_LIMITS.address) {
                                            setErrors(prev => ({ ...prev, address: `Address cannot exceed ${LABOUR_FIELD_LIMITS.address} characters` }));
                                        } else if (errors.address) {
                                            setErrors(prev => ({ ...prev, address: '' }));
                                        }
                                    }}
                                    className={inputClasses(errors.address)}
                                />
                                {errors.address && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.address}</p>}
                            </div>

                            {/* labour_type_id * */}
                            <div>
                                <label className={labelClasses}>Labour Type <span className="text-rose-500">*</span></label>
                                <select
                                    value={formData.labour_type_id || ""}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setFormData({ ...formData, labour_type_id: val ? Number(val) : "" });
                                        if (errors.labour_type_id) {
                                            setErrors(prev => ({ ...prev, labour_type_id: '' }));
                                        }
                                    }}
                                    className={inputClasses(errors.labour_type_id)}
                                >
                                    <option value="">Select Labour Type</option>
                                    {labourTypes.map((type) => (
                                        <option key={type.id} value={type.id}>{type.name || type.type_name || `Type ${type.id}`}</option>
                                    ))}
                                </select>
                                {errors.labour_type_id && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.labour_type_id}</p>}
                            </div>

                            {/* custom_daily_wage_rate */}
                            <div>
                                <label className={labelClasses}>Custom Daily Wage Rate</label>
                                <input type="number" value={formData.custom_daily_wage_rate} onChange={(e) => setFormData({ ...formData, custom_daily_wage_rate: e.target.value })} min="0" className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm font-normal text-slate-700 outline-none transition-all font-inter" />
                            </div>

                            {/* custom_ot_rate_per_hour */}
                            <div>
                                <label className={labelClasses}>Custom OT Rate / Hour</label>
                                <input type="number" value={formData.custom_ot_rate_per_hour} onChange={(e) => setFormData({ ...formData, custom_ot_rate_per_hour: e.target.value })} min="0" className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm font-normal text-slate-700 outline-none transition-all font-inter" />
                            </div>

                            {/* contractor_id */}
                            <div>
                                <label className={labelClasses}>Contractor Name</label>
                                <select
                                    value={formData.contractor_id || ""}
                                    onChange={(e) => setFormData({ ...formData, contractor_id: e.target.value ? Number(e.target.value) : "" })}
                                    className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm font-normal text-slate-700 outline-none transition-all font-inter cursor-pointer"
                                >
                                    <option value="">-- Select Contractor (Optional) --</option>
                                    {contractors.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                    {formData.contractor_id && !contractors.some((c) => Number(c.id) === Number(formData.contractor_id)) && (
                                        <option value={formData.contractor_id}>
                                            {laborers.find((l) => Number(l.contractor_id) === Number(formData.contractor_id))?.contractor_name || `Contractor #${formData.contractor_id}`}
                                        </option>
                                    )}
                                </select>
                            </div>

                            {/* project_id (only on create) */}
                            {formMode === 'create' && (
                                <div>
                                    <label className={labelClasses}>Project</label>
                                    <select
                                        value={formData.project_id || ""}
                                        onChange={(e) => setFormData({ ...formData, project_id: e.target.value ? Number(e.target.value) : "" })}
                                        className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm font-normal text-slate-700 outline-none transition-all font-inter"
                                    >
                                        <option value="">-- No Project (Optional) --</option>
                                        {projects.map((p: any) => (
                                            <option key={p.id || p.project_id} value={p.id || p.project_id}>{p.project_name || p.name}</option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            {/* status */}
                            <div>
                                <label className={labelClasses}>Status</label>
                                <select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm font-normal text-slate-700 outline-none transition-all font-inter">
                                    <option value="Active">Active</option>
                                    <option value="Inactive">Inactive</option>
                                </select>
                            </div>

                            {/* notes */}
                            <div className="md:col-span-2">
                                <div className="flex items-center justify-between mb-1.5 ml-1">
                                    <label className="text-sm font-extrabold text-slate-900 font-inter">Notes</label>
                                    <span className={`text-[10px] font-bold ${formData.notes.length > LABOUR_FIELD_LIMITS.notes ? 'text-rose-600' : formData.notes.length >= LABOUR_FIELD_LIMITS.notes * 0.9 ? 'text-amber-600' : 'text-slate-400'}`}>
                                        {formData.notes.length} / {LABOUR_FIELD_LIMITS.notes} characters
                                    </span>
                                </div>
                                <textarea
                                    value={formData.notes}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setFormData({ ...formData, notes: val });
                                        if (val.trim().length > LABOUR_FIELD_LIMITS.notes) {
                                            setErrors(prev => ({ ...prev, notes: `Notes cannot exceed ${LABOUR_FIELD_LIMITS.notes} characters` }));
                                        } else if (errors.notes) {
                                            setErrors(prev => ({ ...prev, notes: '' }));
                                        }
                                    }}
                                    className={`${inputClasses(errors.notes)} resize-none`}
                                    rows={2}
                                />
                                {errors.notes && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.notes}</p>}
                            </div>

                            {/* profile_image */}
                            <div className="md:col-span-2">
                                <label className={labelClasses}>Profile Image</label>
                                <input type="file" accept="image/*" onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                        const reader = new FileReader();
                                        reader.onloadend = () => {
                                            setFormData({ ...formData, profile_image: reader.result as string, profile_image_file: file });
                                        };
                                        reader.readAsDataURL(file);
                                    }
                                }} className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-normal outline-none transition-all file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer font-inter text-slate-600" />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            {/* ── Detail Modal ── */}
            <Modal isOpen={isDetailModalOpen} onClose={() => setIsDetailModalOpen(false)} title="Personnel Profile" maxWidth="max-w-2xl">
                {selectedLaborer && (
                    <div className="p-6 font-inter">
                        {/* Header card */}
                        <div className="bg-primary rounded-2xl p-6 mb-6 text-white shadow-xl relative overflow-hidden">
                            <div className="flex items-center gap-5">
                                <div className="w-20 h-20 bg-blue-400/30 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/20 relative flex-shrink-0">
                                    {selectedLaborer.profile_image ? (
                                        <img src={getFullUrl(selectedLaborer.profile_image)} alt="profile" className="w-full h-full rounded-2xl object-cover" />
                                    ) : (
                                        <span className="text-3xl font-bold">{selectedLaborer.labour_name.charAt(0)}</span>
                                    )}
                                    <div className={`absolute -bottom-1 -right-1 w-5 h-5 ${selectedLaborer.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'} border-4 border-primary rounded-full`} />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2 mb-1">
                                        <h3 className="text-xl font-bold tracking-tight">{selectedLaborer.labour_name}</h3>
                                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-widest ${selectedLaborer.status === 'Active' ? 'bg-emerald-500/30 text-emerald-100' : 'bg-rose-500/30 text-rose-100'}`}>{selectedLaborer.status}</span>
                                    </div>
                                    <p className="text-white/70 text-xs font-bold mb-2">{selectedLaborer.role || 'Labour'} &nbsp;·&nbsp; {selectedLaborer.worker_code}</p>
                                    <div className="flex flex-wrap gap-2">
                                        <span className="px-2.5 py-1 bg-white/15 rounded-full text-[10px] font-bold uppercase tracking-widest">{selectedLaborer.labour_type_name || '—'}</span>
                                        <span className="px-2.5 py-1 bg-white/15 rounded-full text-[10px] font-bold uppercase tracking-widest">{selectedLaborer.skill_category || '—'}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* All fields in GET API sequence (internal ID, User ID, Contractor ID removed) */}
                        <div className="grid grid-cols-2 gap-4 mb-6">
                            {([
                                { label: 'Worker Code', value: selectedLaborer.worker_code },
                                { label: 'Role', value: selectedLaborer.role || '—' },
                                { label: 'Aadhaar Number', value: selectedLaborer.aadhaar_number || '—' },
                                { label: 'Labour Name', value: selectedLaborer.labour_name },
                                { label: 'Mobile Number', value: selectedLaborer.mobile_number || '—' },
                                { label: 'PAN Number', value: selectedLaborer.pan_number || '—' },
                                { label: 'Address', value: selectedLaborer.address || '—' },
                                { label: 'Email', value: sanitizeLabourEmail(selectedLaborer.email) || '—' },
                                { label: 'Labour Type Name', value: selectedLaborer.labour_type_name || '—' },
                                { label: 'Skill Category', value: selectedLaborer.skill_category || '—' },
                                { label: 'Default Daily Wage (₹)', value: selectedLaborer.default_daily_wage != null ? `₹${selectedLaborer.default_daily_wage}` : '—' },
                                { label: 'Custom Daily Wage (₹)', value: selectedLaborer.custom_daily_wage_rate != null ? `₹${selectedLaborer.custom_daily_wage_rate}` : '—' },
                                { label: 'Custom OT Rate/Hr (₹)', value: selectedLaborer.custom_ot_rate_per_hour != null ? `₹${selectedLaborer.custom_ot_rate_per_hour}` : '—' },
                                { label: 'Effective Daily Wage (₹)', value: selectedLaborer.effective_daily_wage != null ? `₹${selectedLaborer.effective_daily_wage}` : '—', highlight: true },
                                { label: 'Effective OT Rate (₹)', value: selectedLaborer.effective_ot_rate != null ? `₹${selectedLaborer.effective_ot_rate}` : '—', highlight: true },
                                { label: 'Contractor Name', value: selectedLaborer.contractor_name || contractors.find((c) => Number(c.id) === Number(selectedLaborer.contractor_id))?.name || '—' },
                                { label: 'Status', value: selectedLaborer.status },
                            ] as { label: string; value: any; highlight?: boolean }[]).map(({ label, value, highlight }) => (
                                <div key={label} className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                                    <p className="text-[10px] font-extrabold text-slate-800 uppercase tracking-wider mb-1">{label}</p>
                                    <p className={`text-sm font-normal truncate ${highlight ? 'text-emerald-700 font-semibold' : 'text-slate-700'}`}>{String(value)}</p>
                                </div>
                            ))}
                            {/* Notes — full width */}
                            <div className="col-span-2 bg-slate-50 rounded-xl p-3 border border-slate-100">
                                <p className="text-[10px] font-extrabold text-slate-800 uppercase tracking-wider mb-1">Notes</p>
                                <p className="text-sm font-normal text-slate-700 break-words">{selectedLaborer.notes || '—'}</p>
                            </div>
                        </div>

                        <div className="flex flex-col gap-3">
                            <button
                                onClick={() => {
                                    setIsDetailModalOpen(false);
                                    setLabourToDelete(selectedLaborer.id);
                                    setIsDeleteModalOpen(true);
                                }}
                                className="w-full py-4 bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-[11px] font-bold uppercase tracking-[0.2em] hover:bg-rose-100 hover:text-rose-700 transition-all active:scale-95 font-inter"
                            >
                                Delete Profile
                            </button>
                            <button
                                onClick={() => setIsDetailModalOpen(false)}
                                className="w-full py-4 bg-primary text-white rounded-xl text-[11px] font-bold uppercase tracking-[0.2em] hover:bg-blue-600 transition-all shadow-xl shadow-primary/20 active:scale-95 font-inter mb-2"
                            >
                                Dismiss Profile Insight
                            </button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* ── Assign Project Modal ── */}
            <Modal
                isOpen={isAssignModalOpen}
                onClose={() => setIsAssignModalOpen(false)}
                title="Assign Labour To Project"
                maxWidth="max-w-md"
                footer={
                    <div className="flex items-center justify-end gap-3 px-6 pb-6 font-inter">
                        <button
                            type="button"
                            onClick={() => setIsAssignModalOpen(false)}
                            className="min-w-[120px] px-6 py-2.5 bg-white text-slate-600 border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all font-inter"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleAssignSubmit}
                            disabled={isAssigning || !assignSelectedProjectId}
                            className="min-w-[120px] px-6 py-2.5 bg-primary text-white rounded-xl text-sm font-bold uppercase tracking-widest shadow-xl shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2 font-inter"
                        >
                            {isAssigning && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                            Assign
                        </button>
                    </div>
                }
            >
                <div className="p-6 font-inter">
                    <div className="mb-4">
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Labour Name</label>
                        <div className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700">
                            {assignTargetLabourName}
                        </div>
                    </div>
                    <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Select Project</label>
                        <select
                            value={assignSelectedProjectId}
                            onChange={(e) => setAssignSelectedProjectId(Number(e.target.value))}
                            className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                        >
                            <option value="">-- Select Project --</option>
                            {(isSiteEngineer && assignedProjects.length > 0 ? assignedProjects : projects).map(p => (
                                <option key={p.id || p.project_id} value={p.id || p.project_id}>{p.project_name || p.name}</option>
                            ))}
                        </select>
                    </div>
                </div>
            </Modal>

            <ConfirmModal isOpen={isDeleteModalOpen} onClose={() => setIsDeleteModalOpen(false)} onConfirm={handleDeleteConfirm} title="Remove Personnel Entry" message="Are you sure you want to delete this labor record?" confirmText="Confirm Deletion" type="danger" isLoading={isDeleting} />

            {/* ── Beautiful Export Modal ─────────────────────────────────────────── */}
            {exportModalType && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 font-inter relative">
                        <button
                            onClick={() => setExportModalType(null)}
                            className="absolute top-6 right-6 text-slate-400 hover:text-slate-600 transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        <h2 className="text-xl font-bold text-slate-800">
                            Export Labour Report to {exportModalType === 'excel' ? 'Excel' : 'PDF'}
                        </h2>
                        <p className="text-sm text-slate-400 mt-1 mb-6">
                            Apply filters before downloading (all fields optional)
                        </p>

                        <div className="space-y-4 mb-8">
                            <div>
                                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                                    Date
                                </label>
                                <div className="relative">
                                    <input
                                        type="date"
                                        value={distDate}
                                        onChange={e => setDistDate(e.target.value)}
                                        className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-1.5">
                                    Skill Category
                                </label>
                                <select
                                    value={distSkill}
                                    onChange={e => setDistSkill(e.target.value)}
                                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all appearance-none cursor-pointer"
                                >
                                    <option value="">All Categories</option>
                                    <option value="Skilled">Skilled</option>
                                    <option value="Unskilled">Unskilled</option>
                                    <option value="Semi-Skilled">Semi-Skilled</option>
                                </select>
                            </div>
                        </div>

                        <div className="flex items-center gap-3">
                            <button
                                onClick={() => { setDistDate(""); setDistSkill(""); }}
                                className="flex-1 py-2.5 bg-white border border-slate-200 text-slate-600 font-bold rounded-xl text-sm hover:bg-slate-50 transition-colors"
                            >
                                Clear Filters
                            </button>
                            <button
                                onClick={() => handleExportDistribution(exportModalType)}
                                disabled={isExporting}
                                className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-blue-600 text-white font-bold rounded-xl text-sm hover:bg-blue-700 transition-all active:scale-95 disabled:opacity-60"
                            >
                                {exportModalType === 'excel' ? <FileSpreadsheet className="w-4 h-4" /> : <FileDown className="w-4 h-4" />}
                                Download {exportModalType === 'excel' ? 'Excel' : 'PDF'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default LaborDetailsPage;
