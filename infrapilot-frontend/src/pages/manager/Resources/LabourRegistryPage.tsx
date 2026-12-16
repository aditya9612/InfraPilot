import { useState, useEffect, useCallback, useMemo } from "react";
import PageTransition from "../../../components/common/PageTransition";
import Navbar from "../../../components/common/Navbar";
import Modal from "../../../components/common/Modal";
import ConfirmModal from "../../../components/common/ConfirmModal";
import Pagination from "../../../components/common/Pagination";
import ProjectSelector from "../../../components/common/ProjectSelector";
import { CustomSelect } from "../../../components/common/CustomDropdown";
import toast from "react-hot-toast";
import {
    Search, Trash2, RotateCcw, FileDown, Activity, AlertCircle,
    LogIn, LogOut, Camera, MapPin, Eye, Filter, Calendar, Edit2,
    IndianRupee, Briefcase, UserPlus, Users, X
} from "lucide-react";
import { labourService, LABOUR_FIELD_LIMITS, sanitizeLabourEmail, getAttendanceStatusBadgeClasses } from "../../../services/labourService";
import { paymentService } from "../../../services/paymentService";
import { masterService } from "../../../services/masterService";
import { projectService } from "../../../services/projectService";
import { userService } from "../../../services/userService";
import { useProject } from "../../../context/ProjectContext";
import { useAuth } from "../../../context/AuthContext";
import type { LabourItem } from "../../../types/labour";
import CheckInModal from "../../../components/labour/CheckInModal";
import CheckOutModal from "../../../components/labour/CheckOutModal";

type TabType = "Registry" | "Site Engineers" | "Attendance" | "Payroll";

const formatAadhaar = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 12);
    const groups = digits.match(/.{1,4}/g);
    return groups ? groups.join("-") : digits;
};

const initialFormData = {
    aadhaar_number: "", labour_name: "", mobile_number: "", email: "",
    pan_number: "", address: "", labour_type_id: "" as number | "", custom_daily_wage_rate: "",
    custom_ot_rate_per_hour: "", contractor_id: "" as string | number,
    status: "Active", notes: "", profile_image: "", profile_image_file: null as File | null,
};

export const calculateTotalHours = (inTime?: string | null, outTime?: string | null) => {
    if (!inTime || inTime === "--:--" || !outTime || outTime === "--:--") return null;
    try {
        const parse = (t: string) => {
            if (t.includes("T")) { const d = new Date(t); return d.getHours() + d.getMinutes() / 60; }
            const parts = t.split(" "); const time = parts[0]; const mod = parts[1] || "";
            let [h, m] = time.split(":").map(Number);
            if (mod === "PM" && h < 12) h += 12;
            if (mod === "AM" && h === 12) h = 0;
            return h + (m || 0) / 60;
        };
        let diff = parse(outTime) - parse(inTime);
        if (diff < 0) diff += 24;
        return diff.toFixed(1).replace(/\.0$/, "");
    } catch { return null; }
};

const LabourRegistryPage = () => {
    const { selectedProjectId, isLoading: isProjectLoading, selectedProject, assignedProjects } = useProject();
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState<TabType>("Registry");
    const [laborers, setLaborers] = useState<LabourItem[]>([]);
    const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
    const [payrollList, setPayrollList] = useState<any[]>([]);
    const [payrollStats, setPayrollStats] = useState<any>(null);
    const [_contractorLiability, setContractorLiability] = useState<any>(null);
    const [_weeklyVelocity, setWeeklyVelocity] = useState<any[]>([]);
    const [_disbursementHistory, setDisbursementHistory] = useState<any[]>([]);
    const [_fiscalSummary, setFiscalSummary] = useState<any>(null);
    const [_payrollMomentum, setPayrollMomentum] = useState<any[]>([]);
    const [_aggregateReport, setAggregateReport] = useState<any[]>([]);

    const [isLoading, setIsLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter] = useState("All");
    const [currentPage, setCurrentPage] = useState(0);
    const PAGE_SIZE = 10;
    const [payrollMonth, setPayrollMonth] = useState(new Date().getMonth() + 1);
    const [payrollYear, setPayrollYear] = useState(new Date().getFullYear());
    const [isGeneratingPayroll, setIsGeneratingPayroll] = useState(false);
    const [isExportingPayroll, setIsExportingPayroll] = useState(false);
    const [payingId, setPayingId] = useState<number | null>(null);
    const [payrollError, setPayrollError] = useState<string | null>(null);

    // Attendance filters
    const [empDurationFilter, setEmpDurationFilter] = useState("Today");
    const [empStatusFilter, setEmpStatusFilter] = useState("All Status");
    const [dashboardStats, setDashboardStats] = useState({ total_labour: 0, present: 0 });

    // Attendance check-in/out modals
    const [isCheckInOpen, setIsCheckInOpen] = useState(false);
    const [isCheckOutOpen, setIsCheckOutOpen] = useState(false);
    const [selectedLabour, setSelectedLabour] = useState<any>(null);
    const [isViewModalOpen, setIsViewModalOpen] = useState(false);

    // Location modal
    const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
    const [selectedLocationLabour, setSelectedLocationLabour] = useState<any>(null);

    // Image preview
    const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);

    const isGlobalView = selectedProjectId === null;
    const projectId = isGlobalView ? null : (selectedProjectId || (user as any)?.project_id);

    // Delete
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    // Assign Labour to Project
    const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
    const [allAvailableLabours, setAllAvailableLabours] = useState<LabourItem[]>([]);
    const [assignSearchTerm, setAssignSearchTerm] = useState("");
    const [selectedAssignLabourId, setSelectedAssignLabourId] = useState<string | number>("");
    const [isAssigning, setIsAssigning] = useState(false);
    const [isFetchingAll, setIsFetchingAll] = useState(false);

    // Site Engineers State
    const [siteEngineers, setSiteEngineers] = useState<any[]>([]);
    const [isAssignEngineerModalOpen, setIsAssignEngineerModalOpen] = useState(false);
    const [allUsers, setAllUsers] = useState<any[]>([]);
    const [selectedUserId, setSelectedUserId] = useState<string | number>("");
    const [isAssigningEngineer, setIsAssigningEngineer] = useState(false);
    const [selectedEngineer, setSelectedEngineer] = useState<any>(null);
    const [isViewEngineerModalOpen, setIsViewEngineerModalOpen] = useState(false);
    const [isEditEngineerModalOpen, setIsEditEngineerModalOpen] = useState(false);
    const [isFetchingEngineerDetail, setIsFetchingEngineerDetail] = useState(false);
    const [isSavingEngineer, setIsSavingEngineer] = useState(false);
    const [editEngineerErrors, setEditEngineerErrors] = useState<Record<string, string>>({});
    const [editEngineerForm, setEditEngineerForm] = useState({
        user_id: 0,
        full_name: "",
        email: "",
        mobile_number: "",
        designation: "",
        department: "",
        address: "",
        is_active: true
    });

    // Delete Engineer
    const [isDeleteEngineerModalOpen, setIsDeleteEngineerModalOpen] = useState(false);
    const [engineerToDelete, setEngineerToDelete] = useState<number | null>(null);
    const [isDeletingEngineer, setIsDeletingEngineer] = useState(false);

    // Create/Edit form
    const [isFormModalOpen, setIsFormModalOpen] = useState(false);
    const [formMode, setFormMode] = useState<"create" | "edit">("create");
    const [editId, setEditId] = useState<number | null>(null);
    const [formData, setFormData] = useState(initialFormData);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [labourTypes, setLabourTypes] = useState<any[]>([]);

    useEffect(() => {
        masterService.getEntities("labour-types")
            .then((res: any) => setLabourTypes(Array.isArray(res) ? res : (res?.items || res?.data || [])))
            .catch(() => { });
    }, []);

    useEffect(() => {
        if (isFormModalOpen && labourTypes.length === 0) {
            masterService.getEntities("labour-types")
                .then((res: any) => setLabourTypes(Array.isArray(res) ? res : (res?.items || res?.data || [])))
                .catch(() => { });
        }
    }, [isFormModalOpen, labourTypes.length]);

    const validate = () => {
        const newErrors: Record<string, string> = {};
        if (!formData.labour_name.trim()) newErrors.labour_name = "Labour name is required";
        else if (!/^[a-zA-Z\s]+$/.test(formData.labour_name)) newErrors.labour_name = "Name must contain only alphabets";
        else if (formData.labour_name.trim().length > LABOUR_FIELD_LIMITS.labour_name) newErrors.labour_name = `Labour name cannot exceed ${LABOUR_FIELD_LIMITS.labour_name} characters`;
        if (!formData.mobile_number || !formData.mobile_number.trim()) newErrors.mobile_number = "Mobile number is required";
        else if (!/^[6-9]\d{9}$/.test(formData.mobile_number.trim())) newErrors.mobile_number = "Enter a valid 10-digit Indian mobile number";
        if (formData.email && formData.email.trim().length > LABOUR_FIELD_LIMITS.email) newErrors.email = `Email cannot exceed ${LABOUR_FIELD_LIMITS.email} characters`;
        if (formData.address && formData.address.trim().length > LABOUR_FIELD_LIMITS.address) newErrors.address = `Address cannot exceed ${LABOUR_FIELD_LIMITS.address} characters`;
        if (formData.notes && formData.notes.trim().length > LABOUR_FIELD_LIMITS.notes) newErrors.notes = `Notes cannot exceed ${LABOUR_FIELD_LIMITS.notes} characters`;
        if (!formData.labour_type_id) newErrors.labour_type_id = "Labour type is required";
        const aadhaarDigits = formData.aadhaar_number.replace(/-/g, "");
        if (formData.aadhaar_number.trim()) {
            if (aadhaarDigits.length !== 12) newErrors.aadhaar_number = "Aadhaar must be exactly 12 digits";
        }
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    // ─── Fetch All Labours (for Assign Modal) ────────────────────────────────
    const fetchAllLabours = async () => {
        setIsFetchingAll(true);
        try {
            const response = await labourService.getLabours(undefined, { limit: 100, offset: 0 }).catch(() => ({ items: [] }));
            const allItems = response.items || [];
            // Filter out labourers who are already assigned to this project
            const currentIds = new Set(laborers.map((l: any) => l.id));
            setAllAvailableLabours(allItems.filter((l: any) => !currentIds.has(l.id)));
        } catch {
            setAllAvailableLabours([]);
        } finally {
            setIsFetchingAll(false);
        }
    };

    const handleAssignLabour = async () => {
        if (!selectedAssignLabourId || !projectId) return;
        setIsAssigning(true);
        try {
            await labourService.assignLabourToProject(selectedAssignLabourId, projectId);
            toast.success("Labour assigned to project successfully!");
            setIsAssignModalOpen(false);
            setSelectedAssignLabourId("");
            setAssignSearchTerm("");
            setTimeout(() => fetchLaborers(), 800);
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Failed to assign labour to project.");
        } finally {
            setIsAssigning(false);
        }
    };

    // ─── Fetch Registry ───────────────────────────────────────────────────────
    const fetchLaborers = useCallback(async () => {
        if (!isGlobalView && !projectId) return;
        setIsLoading(true);
        try {
            const response = await labourService.getLabours(projectId, { limit: 100, status: statusFilter === "All" ? undefined : statusFilter });
            const items = response.items || [];
            const localKey = `created_labourers_${projectId}`;
            const localSaved = localStorage.getItem(localKey);
            const localItems = localSaved ? JSON.parse(localSaved) : [];
            const deletedKey = `deleted_labourers_ids_${projectId}`;
            const deletedSaved = localStorage.getItem(deletedKey);
            const deletedIds = new Set(deletedSaved ? JSON.parse(deletedSaved) : []);
            const existingIds = new Set(items.map((l: any) => l.id));
            let merged = [...items];
            localItems.forEach((l: any) => { if (!existingIds.has(l.id)) merged.unshift(l); });



            setLaborers(merged.filter((l: any) => !deletedIds.has(l.id)));
        } catch { toast.error("Failed to sync registry"); }
        finally { setIsLoading(false); }
    }, [projectId, statusFilter]);

    // ─── Fetch Site Engineers ────────────────────────────────────────────────
    const fetchSiteEngineers = useCallback(async () => {
        if (!projectId) return;
        setIsLoading(true);
        try {
            const data = await projectService.getProjectMembers(Number(projectId));
            let members = Array.isArray(data) ? data : (data.items || []);
            // Strictly filter to only include Site Engineers to prevent admins/clients/labourers from showing up in the Engineer tab
            members = members.filter((m: any) => m.role && String(m.role).toLowerCase().includes('engineer'));
            setSiteEngineers(members);
        } catch (error) {
            console.error("Error fetching site engineers:", error);
            toast.error("Failed to fetch Site Engineers");
        } finally {
            setIsLoading(false);
        }
    }, [projectId]);

    // ─── Fetch Attendance (exact Site Engineer approach) ──────────────────────
    const fetchAttendance = useCallback(async () => {
        if (!projectId) return;
        setIsLoading(true);
        try {
            const today = new Date().toISOString().split("T")[0];
            let fromDate = today, toDate = today;
            if (empDurationFilter === "Current Month") {
                const d = new Date();
                fromDate = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split("T")[0];
                toDate = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split("T")[0];
            } else if (empDurationFilter === "Last Month") {
                const d = new Date();
                fromDate = new Date(d.getFullYear(), d.getMonth() - 1, 1).toISOString().split("T")[0];
                toDate = new Date(d.getFullYear(), d.getMonth(), 0).toISOString().split("T")[0];
            }
            try {
                const stats = await labourService.getAttendanceDashboard(projectId, fromDate, toDate);
                if (stats) setDashboardStats({ total_labour: stats.total_labour || 0, present: stats.present || 0 });
            } catch { }
            let allLabourers: any[] = [];
            try {
                const labRes = await labourService.getLabours(projectId, { limit: 100 });
                allLabourers = labRes.items || [];
                const localKey = `created_labourers_${projectId}`;
                const localSaved = localStorage.getItem(localKey);
                if (localSaved) {
                    const localItems = JSON.parse(localSaved);
                    const existingIds = new Set(allLabourers.map((l: any) => l.id));
                    localItems.forEach((l: any) => { if (!existingIds.has(l.id)) allLabourers.unshift(l); });
                }
                const deletedKey = `deleted_labourers_ids_${projectId}`;
                const deletedSaved = localStorage.getItem(deletedKey);
                const deletedIds = new Set(deletedSaved ? JSON.parse(deletedSaved) : []);
                allLabourers = allLabourers.filter((l: any) => !deletedIds.has(l.id));
            } catch { }

            setDashboardStats(prev => ({
                ...prev,
                total_labour: prev.total_labour || allLabourers.length
            }));

            const [data, usersRes, membersRes] = await Promise.all([
                labourService.getAttendanceList(projectId, fromDate, toDate),
                userService.getAllUsers(200, 0).catch(() => ({ items: [] })),
                projectService.getProjectMembers(Number(projectId)).catch(() => [])
            ]);
            const allUsers: any[] = Array.isArray(usersRes) ? usersRes : (usersRes?.items || (usersRes as any)?.data || []);
            const projectMembers: any[] = Array.isArray(membersRes) ? membersRes : (membersRes?.items || []);
            const attendances = data.items || [];

            const resolveWorkerName = (att: any) => {
                if (att?.labour_name && att.labour_name !== "Unknown Worker" && att.labour_name !== "Unknown") {
                    return att.labour_name;
                }
                const targetIds = [att?.labour_id, att?.user_id].filter((v) => v !== undefined && v !== null).map(Number);
                const fromLabour = allLabourers.find((l: any) => targetIds.includes(Number(l.id)) || (l.user_id && targetIds.includes(Number(l.user_id))));
                if (fromLabour?.labour_name && fromLabour.labour_name !== "Unknown") return fromLabour.labour_name;
                const fromMember = projectMembers.find((m: any) => targetIds.includes(Number(m.user_id || m.id)));
                if (fromMember) return fromMember.full_name || fromMember.name || fromMember.labour_name || fromMember.username || "Unknown Worker";
                const fromUsers = allUsers.find((u: any) => targetIds.includes(Number(u.user_id || u.id)));
                if (fromUsers) return fromUsers.full_name || fromUsers.name || fromUsers.username || "Unknown Worker";
                const fromSe = siteEngineers.find((se: any) => targetIds.includes(Number(se.user_id || se.id)));
                if (fromSe) return fromSe.full_name || fromSe.name || "Unknown Worker";
                return att?.name || "Unknown Worker";
            };

            const resolveProjName = (pid?: number | string | null) => {
                const numPid = Number(pid || projectId || 0);
                const found = assignedProjects.find((p: any) => Number(p.id) === numPid);
                return found?.project_name || (found as any)?.name || selectedProject?.project_name || (selectedProject as any)?.name || (numPid ? `Project #${numPid}` : "—");
            };

            const matchedAttendanceKeys = new Set<any>();
            const enriched = allLabourers.map((lab: any) => {
                const att = attendances.find((a: any) =>
                    Number(a.labour_id) === Number(lab.id) ||
                    (lab.user_id && Number(a.user_id) === Number(lab.user_id)) ||
                    Number(a.user_id) === Number(lab.id)
                );
                if (att) {
                    matchedAttendanceKeys.add(att);
                    const safeName = (lab.labour_name && lab.labour_name !== "Unknown") ? lab.labour_name : resolveWorkerName(att);
                    return {
                        ...lab,
                        ...att,
                        labour_name: safeName,
                        contractor_name: lab.contractor_name || att.contractor_name,
                        project_name: att.project_name || resolveProjName(att.project_id || lab.project_id),
                    };
                }
                return {
                    ...lab,
                    labour_id: lab.id,
                    attendance_date: fromDate,
                    status: "absent",
                    in_time: null,
                    out_time: null,
                    project_name: resolveProjName(lab.project_id),
                };
            });

            attendances.forEach((att: any) => {
                if (!matchedAttendanceKeys.has(att)) {
                    const resolvedName = resolveWorkerName(att);
                    const matchedUser = [...projectMembers, ...allUsers, ...siteEngineers].find(
                        (u: any) => Number(u.user_id || u.id) === Number(att.user_id || att.labour_id)
                    );
                    enriched.push({
                        ...att,
                        labour_name: resolvedName,
                        department: att.department || matchedUser?.role || matchedUser?.skill_type || "General",
                        project_name: att.project_name || resolveProjName(att.project_id),
                    });
                }
            });
            setAttendanceRecords(enriched);
        } catch { toast.error("Failed to sync attendance"); }
        finally { setIsLoading(false); }
    }, [projectId, empDurationFilter, assignedProjects, selectedProject]);

    const fetchPayrollData = useCallback(async () => {
        if (!projectId) return;
        setIsLoading(true);
        const params = {
            project_id: projectId,
            month: payrollMonth.toString().padStart(2, '0'),
            year: payrollYear.toString(),
        };
        try {
            const payrollRes = await paymentService.getActivePayroll(params);
            setPayrollList(Array.isArray(payrollRes) ? payrollRes : ((payrollRes as any).items || (payrollRes as any).data || (payrollRes as any).payroll || (payrollRes as any).results || []));

            const results = await Promise.allSettled([
                paymentService.getPayrollStats(params),
                paymentService.getPendingDues(params),
                paymentService.getWeeklyVelocity(params),
                paymentService.getPaymentHistory(params),
                paymentService.getFiscalSummary(params),
                paymentService.getPayrollMomentum(params),
                paymentService.getAggregateReport(params)
            ]);

            const [statsRes, liabilityRes, weeklyRes, historyRes, fiscalRes, momentumRes, aggregateRes] = results.map((result) => result.status === 'fulfilled' ? result.value : null);
            setPayrollStats(statsRes || null);
            setContractorLiability(liabilityRes || null);
            setWeeklyVelocity(Array.isArray(weeklyRes) ? weeklyRes : ((weeklyRes as any)?.items || []));
            setDisbursementHistory(Array.isArray(historyRes) ? historyRes : ((historyRes as any)?.items || []));
            setFiscalSummary(fiscalRes || null);
            setPayrollMomentum(Array.isArray(momentumRes) ? momentumRes : ((momentumRes as any)?.items || []));
            setAggregateReport(Array.isArray(aggregateRes) ? aggregateRes : ((aggregateRes as any)?.items || []));
        } catch (err) {
            toast.error("Failed to load payroll data");
        } finally {
            setIsLoading(false);
        }
    }, [projectId, payrollMonth, payrollYear]);

    useEffect(() => {
        if (!isProjectLoading && (isGlobalView || projectId)) {
            if (activeTab === "Registry") {
                fetchLaborers();
                fetchSiteEngineers();
                fetchAttendance();
            }
            else if (activeTab === "Site Engineers") fetchSiteEngineers();
            else if (activeTab === "Attendance") fetchAttendance();
            else if (activeTab === "Payroll") {
                setPayrollError(null);
                fetchPayrollData();
            }
        }
    }, [activeTab, fetchLaborers, fetchSiteEngineers, fetchAttendance, fetchPayrollData, isProjectLoading, projectId, isGlobalView]);

    const handleViewSiteEngineer = async (engineer: any) => {
        const targetId = Number(engineer?.id || engineer?.user_id || 0);
        setSelectedEngineer(engineer);
        setIsViewEngineerModalOpen(true);
        if (!targetId) return;
        setIsFetchingEngineerDetail(true);
        try {
            const detail = await userService.getUserById(targetId);
            if (detail) {
                setSelectedEngineer({ ...engineer, ...detail });
            }
        } catch {
            // Fall back to row data already shown in table
        } finally {
            setIsFetchingEngineerDetail(false);
        }
    };

    const handleOpenEditSiteEngineer = async (engineer: any) => {
        const targetId = Number(engineer?.id || engineer?.user_id || 0);
        setEditEngineerErrors({});
        setEditEngineerForm({
            user_id: targetId,
            full_name: engineer?.full_name || engineer?.name || "",
            email: engineer?.email || "",
            mobile_number: engineer?.mobile_number || engineer?.phone || "",
            designation: engineer?.designation || "",
            department: engineer?.department || "",
            address: engineer?.address || "",
            is_active: engineer?.is_active !== false
        });
        setIsEditEngineerModalOpen(true);
        if (!targetId) return;
        setIsFetchingEngineerDetail(true);
        try {
            const detail = await userService.getUserById(targetId);
            if (detail) {
                setEditEngineerForm({
                    user_id: targetId,
                    full_name: detail.full_name || detail.name || engineer?.full_name || engineer?.name || "",
                    email: detail.email || engineer?.email || "",
                    mobile_number: detail.mobile_number || (detail as any).phone || engineer?.mobile_number || engineer?.phone || "",
                    designation: detail.designation || engineer?.designation || "",
                    department: detail.department || engineer?.department || "",
                    address: detail.address || engineer?.address || "",
                    is_active: detail.is_active !== false
                });
            }
        } catch {
            // Fall back to row data
        } finally {
            setIsFetchingEngineerDetail(false);
        }
    };

    const handleSaveSiteEngineer = async (e: React.FormEvent) => {
        e.preventDefault();
        const nextErrors: Record<string, string> = {};
        if (!editEngineerForm.full_name.trim()) {
            nextErrors.full_name = "Engineer name is required.";
        }
        if (editEngineerForm.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editEngineerForm.email.trim())) {
            nextErrors.email = "Please enter a valid email address.";
        }
        if (Object.keys(nextErrors).length > 0) {
            setEditEngineerErrors(nextErrors);
            return;
        }
        if (!editEngineerForm.user_id) return;

        setIsSavingEngineer(true);
        try {
            await userService.updateUser(editEngineerForm.user_id, {
                full_name: editEngineerForm.full_name.trim(),
                email: editEngineerForm.email.trim() || undefined,
                mobile_number: editEngineerForm.mobile_number.trim() || undefined,
                designation: editEngineerForm.designation.trim() || undefined,
                department: editEngineerForm.department.trim() || undefined,
                address: editEngineerForm.address.trim() || undefined,
                is_active: editEngineerForm.is_active
            });
            toast.success("Site engineer updated successfully!");
            setIsEditEngineerModalOpen(false);
            fetchSiteEngineers();
        } catch (err: any) {
            const detail = err?.response?.data?.detail;
            const msg = typeof detail === "string"
                ? detail
                : Array.isArray(detail)
                    ? detail.map((d: any) => d?.msg).filter(Boolean).join(", ")
                    : "Failed to update site engineer";
            toast.error(msg || "Failed to update site engineer");
        } finally {
            setIsSavingEngineer(false);
        }
    };

    const handleGeneratePayroll = async () => {
        if (!projectId) return;
        setIsGeneratingPayroll(true);
        setPayrollError(null);
        try {
            await paymentService.generatePayroll({ month: payrollMonth, year: payrollYear, project_id: Number(projectId) });
            toast.success("Payroll generated successfully.");
            fetchPayrollData();
        } catch (err: any) {
            let errorMsg = "Failed to generate payroll.";
            const detail = err?.response?.data?.detail ?? err?.response?.data?.message;
            if (typeof detail === 'string') {
                errorMsg = detail;
            } else if (Array.isArray(detail)) {
                errorMsg = detail.map((d: any) => d?.msg || String(d)).filter(Boolean).join(', ');
            }

            // Resolve internal "Labour <id>" reference to actual worker name when available
            const labourMatch = errorMsg.match(/Labour\s+#?(\d+)/i);
            if (labourMatch) {
                const targetLabourId = Number(labourMatch[1]);
                const matched =
                    payrollList.find((p: any) => Number(p.labour_id || p.id) === targetLabourId) ||
                    laborers.find((l: any) => Number(l.id || l.labour_id) === targetLabourId);
                const workerName = matched?.labour_name || matched?.full_name;
                if (workerName) {
                    errorMsg = errorMsg.replace(/Labour\s+#?\d+/i, `${workerName} (Labour #${targetLabourId})`);
                }
            }

            if (errorMsg.toLowerCase().includes("partial") && errorMsg.toLowerCase().includes("regenerate")) {
                errorMsg = `${errorMsg}. Partial payroll records cannot be regenerated — settle the remaining balance via Pay or keep the existing payroll cycle.`;
            }

            setPayrollError(errorMsg);
            toast.error(errorMsg, { duration: 5000 });
        } finally {
            setIsGeneratingPayroll(false);
        }
    };

    const handleExportPayroll = async (format: 'excel' | 'pdf', labourId?: number) => {
        if (!projectId) return;
        setIsExportingPayroll(true);
        try {
            await paymentService.exportPayroll({ month: payrollMonth, year: payrollYear, format, labour_id: labourId });
            toast.success(`Payroll ${format.toUpperCase()} export started.`);
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Failed to export payroll.");
        } finally {
            setIsExportingPayroll(false);
        }
    };

    const handlePaySalary = async (labour: any) => {
        if (!labour?.labour_id) return;
        setPayingId(labour.labour_id);
        try {
            const amount = Number(labour.total_wage_earned || labour.daily_wage || 0);
            if (amount <= 0) {
                toast.error("Cannot pay zero amount.");
                return;
            }
            await paymentService.paySalary({ labour_id: labour.labour_id, payment_amount: amount });
            toast.success("Salary payment recorded.");
            fetchPayrollData();
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Failed to pay salary.");
        } finally {
            setPayingId(null);
        }
    };
    useEffect(() => { setCurrentPage(0); }, [activeTab, searchTerm]);
    useEffect(() => { if (activeTab === "Attendance") fetchAttendance(); }, [empDurationFilter]);

    // ─── Handlers ─────────────────────────────────────────────────────────────
    const handleDeleteClick = (id: number) => { setDeletingId(id); setIsDeleteModalOpen(true); };
    const handleDeleteConfirm = async () => {
        if (!deletingId) return;
        setIsDeleting(true);
        try {
            await labourService.deleteLabour(deletingId);
            toast.success("Worker deleted.");
            setLaborers(prev => prev.filter(l => l.id !== deletingId));
            const deletedKey = `deleted_labourers_ids_${projectId}`;
            const prev = localStorage.getItem(deletedKey);
            const arr = prev ? JSON.parse(prev) : [];
            if (!arr.includes(deletingId)) { arr.push(deletingId); localStorage.setItem(deletedKey, JSON.stringify(arr)); }
            setIsDeleteModalOpen(false); setDeletingId(null);
            fetchLaborers();
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Failed to delete worker.");
        } finally { setIsDeleting(false); }
    };

    const handleViewLabour = async (labor: any) => {
        const labourId = Number(labor.id ?? labor.labour_id);
        if (!labourId) {
            toast.error("Unable to determine labour id for details.");
            return;
        }
        try {
            const labourDetails = await labourService.getLabourById(labourId);
            setSelectedLabour(labourDetails);
            setIsViewModalOpen(true);
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Failed to fetch labour details.");
        }
    };

    const handleEditClick = (labor: any) => {
        setFormMode("edit"); setEditId(labor.id);
        setFormData({ aadhaar_number: labor.aadhaar_number || "", labour_name: labor.labour_name || "", mobile_number: labor.mobile_number || "", email: sanitizeLabourEmail(labor.email), pan_number: labor.pan_number || "", address: labor.address || "", labour_type_id: labor.labour_type_id || "", custom_daily_wage_rate: labor.custom_daily_wage_rate || "", custom_ot_rate_per_hour: labor.custom_ot_rate_per_hour || "", contractor_id: labor.contractor_id || "", status: labor.status || "Active", notes: labor.notes || "", profile_image: labor.profile_image || "", profile_image_file: null });
        setErrors({}); setIsFormModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validate()) { toast.error("Please correct the errors"); return; }
        setIsSubmitting(true);
        try {
            if (formMode === "edit" && editId) {
                const payload = { aadhaar_number: formData.aadhaar_number ? formData.aadhaar_number.replace(/-/g, "") : null, labour_name: formData.labour_name.trim(), mobile_number: formData.mobile_number || undefined, email: sanitizeLabourEmail(formData.email) || null, pan_number: formData.pan_number || null, address: formData.address?.trim() || null, labour_type_id: Number(formData.labour_type_id), custom_daily_wage_rate: formData.custom_daily_wage_rate ? Number(formData.custom_daily_wage_rate) : undefined, custom_ot_rate_per_hour: formData.custom_ot_rate_per_hour ? Number(formData.custom_ot_rate_per_hour) : undefined, contractor_id: formData.contractor_id ? Number(formData.contractor_id) : undefined, status: formData.status, notes: formData.notes?.trim() || null, profile_image: formData.profile_image_file || undefined };
                const updated = await labourService.updateLabour(editId, payload as any);
                setLaborers(prev => prev.map(l => l.id === editId ? { ...l, ...updated } : l));
                toast.success("Worker updated successfully!");
            } else {
                const cleanedMobile = formData.mobile_number ? formData.mobile_number.trim() : null;
                const cleanedEmail = sanitizeLabourEmail(formData.email) || null;

                const payload = {
                    project_id: null,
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
                    status: formData.status || "Active",
                    notes: formData.notes?.trim() || null,
                    profile_image: formData.profile_image_file || null
                };
                await labourService.createLabour(payload);
                toast.success("Personnel registered successfully! You can now assign them to a project.");
            }
            setIsFormModalOpen(false); setFormData(initialFormData); setErrors({});
            setTimeout(() => fetchLaborers(), 1000);
        } catch (err: any) {
            const detail = err?.response?.data?.detail;
            const rawMsg = typeof detail === 'string' ? detail : err.message || "Submission failed";
            const emailWasBlank = !formData.email || !formData.email.trim();
            const lower = rawMsg.toLowerCase();
            if (emailWasBlank && (lower.includes("already exists") || lower.includes("mobile"))) {
                const msg = "User with this mobile number already exists.";
                setErrors(prev => ({ ...prev, mobile_number: msg }));
                toast.error(msg);
            } else {
                toast.error(rawMsg);
            }
        } finally { setIsSubmitting(false); }
    };

    const handleExport = async (type: "pdf" | "excel") => {
        try {
            toast.loading(`Preparing ${type.toUpperCase()} report...`);
            let blob;
            if (activeTab === "Registry" || activeTab === "Site Engineers") {
                blob = await labourService.exportLabourReport({ project_id: projectId, format: type });
            } else {
                blob = type === "excel" ? await labourService.exportAttendanceExcel(projectId) : await labourService.exportAttendancePDF(projectId);
            }
            const url = window.URL.createObjectURL(new Blob([blob]));
            const link = document.createElement("a"); link.href = url;
            link.setAttribute("download", `Personnel_${activeTab}_${new Date().toISOString().split("T")[0]}.${type === "excel" ? "xlsx" : "pdf"}`);
            document.body.appendChild(link); link.click(); link.parentNode?.removeChild(link);
            toast.dismiss(); toast.success("Report downloaded!");
        } catch { toast.dismiss(); toast.error("Failed to generate report"); }
    };

    // ─── Derived data ─────────────────────────────────────────────────────────
    const filteredLaborers = laborers.filter(l => (l.labour_name || "").toLowerCase().includes(searchTerm.toLowerCase()));
    const filteredAttendance = attendanceRecords.filter(a => {
        const today = new Date().toISOString().split("T")[0];
        if (empDurationFilter === "Today" && a.attendance_date && a.attendance_date !== today) return false;
        if (empStatusFilter !== "All Status") {
            const status = a.status || (a.in_time ? "present" : "absent");
            if (empStatusFilter === "Present" && status !== "present") return false;
            if (empStatusFilter === "Absent" && status !== "absent") return false;
        }
        if (searchTerm) return (a.labour_name || "").toLowerCase().includes(searchTerm.toLowerCase());
        return true;
    });
    const filteredPayrollList = useMemo(() => {
        return payrollList.filter((item: any) => {
            const matchesSearch = !searchTerm || (item.labour_name || "").toLowerCase().includes(searchTerm.toLowerCase()) || String(item.labour_id || item.worker_code || "").toLowerCase().includes(searchTerm.toLowerCase());
            return matchesSearch;
        });
    }, [payrollList, searchTerm]);
    const currentListData = activeTab === "Registry"
        ? filteredLaborers
        : activeTab === "Attendance"
            ? filteredAttendance
            : activeTab === "Payroll"
                ? filteredPayrollList
                : [];
    const pagedData = currentListData.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

    const getProjectName = () => {
        if (selectedProject?.project_name) return selectedProject.project_name;
        if (projectId && String(projectId) !== "undefined") return `Project #${projectId}`;
        return "Global / All Projects";
    };
    const inputCls = "w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-normal text-slate-700 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all";
    const labelCls = "block text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 ml-1";

    // ─── Render helpers ───────────────────────────────────────────────────────
    const renderRegistry = () => (
        <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10">
                <tr>
                    <th className="px-6 py-4">Worker</th><th className="px-6 py-4">Skill Type</th>
                    <th className="px-6 py-4">Assigned Task</th><th className="px-6 py-4">Assigned Site Engg</th><th className="px-6 py-4 text-right">Daily Wage</th>
                    <th className="px-6 py-4">Status</th><th className="px-6 py-4 text-right">Actions</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
                {isLoading ? <tr><td colSpan={8} className="p-10 text-center text-slate-400">Loading registry...</td></tr>
                    : pagedData.length > 0 ? pagedData.map((labor: any) => {
                        const att = attendanceRecords.find((a: any) => Number(a.labour_id) === Number(labor.id) || Number(a.id) === Number(labor.id));
                        const taskName = labor.assigned_task || labor.task_name || labor.task_description || labor.task || att?.task_description || att?.task_name || "Pending Assignment";
                        let engName = labor.assigned_engineer || labor.site_engineer_name || labor.engineer_name || labor.site_engineer || labor.assigned_engineer_name || att?.assigned_engineer || att?.site_engineer_name || att?.engineer_name;
                        if (!engName && (labor.assigned_engineer_id || labor.site_engineer_id || labor.engineer_id || att?.assigned_engineer_id || att?.site_engineer_id || att?.engineer_id)) {
                            const engId = labor.assigned_engineer_id || labor.site_engineer_id || labor.engineer_id || att?.assigned_engineer_id || att?.site_engineer_id || att?.engineer_id;
                            const foundEng = siteEngineers.find((e: any) => (e.id || e.user_id) === Number(engId));
                            if (foundEng) engName = foundEng.name || foundEng.full_name || `Engineer #${engId}`;
                        }
                        if (!engName && siteEngineers.length > 0 && (labor.project_id || projectId)) {
                            // Safely fallback to the primary/first site engineer rather than dumping everyone
                            engName = siteEngineers[0].name || siteEngineers[0].full_name || "Unassigned";
                        }
                        return (
                            <tr key={labor.id} className="hover:bg-slate-50/50 transition-colors group">
                                <td className="px-6 py-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-400">{(labor.labour_name || "U").charAt(0)}</div>
                                        <div className="flex flex-col"><span className="text-sm font-bold text-slate-800">{labor.labour_name}</span></div>
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-xs font-bold text-slate-600">{labor.skill_category || labor.labour_type_name || labor.skill_type || "—"}</td>
                                <td className="px-6 py-4 text-xs font-medium text-slate-700">{taskName}</td>
                                <td className="px-6 py-4 text-xs font-medium text-blue-600">{engName || "—"}</td>
                                <td className="px-6 py-4 text-right text-sm font-bold text-emerald-600">₹{labor.effective_daily_wage || labor.daily_wage_rate || "—"}</td>
                                <td className="px-6 py-4"><span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest ${labor.status === "Active" ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>{labor.status}</span></td>
                                <td className="px-6 py-4 text-right">
                                    <div className="flex justify-end gap-2">
                                        <button onClick={() => handleViewLabour(labor)} className="p-2 text-slate-400 hover:text-primary rounded-lg transition-colors" title="View"><Eye className="w-4 h-4" /></button>
                                        <button onClick={() => handleEditClick(labor)} className="p-2 text-slate-400 hover:text-primary rounded-lg transition-colors"><Edit2 className="w-4 h-4" /></button>
                                        <button onClick={() => handleDeleteClick(labor.id)} className="p-2 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"><Trash2 className="w-4 h-4" /></button>
                                    </div>
                                </td>
                            </tr>
                        );
                    }) : <tr><td colSpan={8} className="p-10 text-center text-slate-400 font-medium">No workforce records found</td></tr>}
            </tbody>
        </table>
    );

    const renderAttendance = () => (
        <>
            {/* Stats */}
            <div className="grid grid-cols-2 gap-4 p-4 border-b border-slate-50">
                <div className="bg-slate-50 rounded-xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-500 flex items-center justify-center shrink-0">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a4 4 0 00-5-4M9 20H4v-2a4 4 0 015-4m0 0a4 4 0 100-8 4 4 0 000 8zm8 0a4 4 0 100-8 4 4 0 000 8z" /></svg>
                    </div>
                    <div><p className="text-[10px] font-extrabold text-slate-800 uppercase tracking-wider mb-0.5">Total Labour</p><h3 className="text-xl font-black text-slate-800">{dashboardStats.total_labour}</h3></div>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    </div>
                    <div><p className="text-[10px] font-extrabold text-slate-800 uppercase tracking-wider mb-0.5">Present Today</p><h3 className="text-xl font-black text-slate-800">{dashboardStats.present}</h3></div>
                </div>
            </div>
            {/* Attendance table */}
            <div className="overflow-x-auto">
                <table className="w-full text-left whitespace-nowrap">
                    <thead className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200">
                        <tr>
                            <th className="px-6 py-4">Date</th><th className="px-6 py-4">Labour Name</th>
                            <th className="px-6 py-4">Project Name</th>
                            <th className="px-6 py-4">Department</th>
                            <th className="px-6 py-4 text-center">Check In</th><th className="px-6 py-4 text-center">Check Out</th>
                            <th className="px-6 py-4 text-center">Hours</th><th className="px-6 py-4 text-center">Overtime Hours</th><th className="px-6 py-4">Location</th>
                            <th className="px-6 py-4">Status</th><th className="px-6 py-4 text-center">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {isLoading ? <tr><td colSpan={11} className="p-10 text-center text-slate-400">Syncing attendance...</td></tr>
                            : filteredAttendance.length === 0 ? <tr><td colSpan={11} className="p-10 text-center text-slate-400">No attendance records found</td></tr>
                                : filteredAttendance.map((lab, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="px-6 py-4"><span className="text-xs font-bold text-slate-800">{lab.attendance_date || "N/A"}</span></td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">{(lab.labour_name || "U").charAt(0).toUpperCase()}</div>
                                                <span className="text-xs font-bold text-slate-800 truncate max-w-[150px]">{lab.labour_name || "Unknown"}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="text-xs font-semibold text-slate-700">
                                                {lab.project_name || assignedProjects.find((p: any) => Number(p.id) === Number(lab.project_id || projectId))?.project_name || selectedProject?.project_name || (selectedProject as any)?.name || "—"}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4"><span className="px-3 py-1 border border-slate-200 rounded-full text-[10px] font-bold text-slate-600">{lab.department || lab.skill_type || "—"}</span></td>
                                        <td className="px-6 py-4 text-center">
                                            <div className="flex flex-col items-center gap-1">
                                                {lab.in_time && lab.check_in_image ? (
                                                    <div className="w-8 h-8 rounded-full border-2 border-emerald-400 overflow-hidden cursor-pointer" onClick={() => setPreviewImage({ url: lab.check_in_image, title: "Check-In – " + lab.labour_name })}><img src={lab.check_in_image} alt="" className="w-full h-full object-cover" /></div>
                                                ) : <div className="w-8 h-8 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400"><Camera className="w-3 h-3" /></div>}
                                                <span className={`text-[10px] font-bold flex items-center gap-1 ${lab.in_time ? "text-emerald-600" : "text-slate-400"}`}><LogIn className="w-3 h-3" />{lab.in_time || "—"}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <div className="flex flex-col items-center gap-1">
                                                {lab.out_time && lab.check_out_image ? (
                                                    <div className="w-8 h-8 rounded-full border-2 border-rose-400 overflow-hidden cursor-pointer" onClick={() => setPreviewImage({ url: lab.check_out_image, title: "Check-Out – " + lab.labour_name })}><img src={lab.check_out_image} alt="" className="w-full h-full object-cover" /></div>
                                                ) : <div className="w-8 h-8 rounded-full bg-slate-100 border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400"><Camera className="w-3 h-3" /></div>}
                                                <span className={`text-[10px] font-bold flex items-center gap-1 ${lab.out_time ? "text-rose-600" : "text-slate-400"}`}><LogOut className="w-3 h-3" />{lab.out_time || "—"}</span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <span className="text-xs font-bold text-slate-800">
                                                {(() => { const c = calculateTotalHours(lab.in_time, lab.out_time); return c ? `${c}/8 hr` : lab.working_hours != null ? `${lab.working_hours}/8 hr` : "-"; })()}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            {(() => {
                                                const ot = Number(lab.overtime_hours ?? lab.ot_hours ?? 0);
                                                return (
                                                    <span className={`text-xs font-bold tabular-nums ${ot > 0 ? "text-amber-600" : "text-slate-500"}`}>
                                                        {lab.overtime_hours != null || lab.ot_hours != null ? `${ot} hr` : "0 hr"}
                                                    </span>
                                                );
                                            })()}
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="text-[10px] font-bold text-blue-500 flex items-center gap-1 cursor-pointer hover:underline" onClick={() => { setSelectedLocationLabour(lab); setIsLocationModalOpen(true); }}>
                                                <MapPin className="w-3 h-3" /> View
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`px-2.5 py-0.5 border rounded-full text-[9px] font-bold uppercase tracking-widest ${getAttendanceStatusBadgeClasses(lab.status)}`}>{lab.status || "Present"}</span>
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            <div className="flex items-center justify-center gap-1">
                                                {(!lab.in_time || lab.in_time === "--:--") ? (
                                                    <button onClick={() => { setSelectedLabour(lab); setIsCheckInOpen(true); }} className="p-2 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-all border border-emerald-100" title="Check In"><LogIn className="w-4 h-4" /></button>
                                                ) : (!lab.out_time || lab.out_time === "--:--") ? (
                                                    <button onClick={() => { setSelectedLabour(lab); setIsCheckOutOpen(true); }} className="p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl transition-all border border-rose-100" title="Check Out"><LogOut className="w-4 h-4" /></button>
                                                ) : null}
                                                <button onClick={() => { setSelectedLabour(lab); setIsViewModalOpen(true); }} className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all" title="View"><Eye className="w-4 h-4" /></button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                    </tbody>
                </table>
            </div>
        </>
    );

    const renderPayroll = () => (
        <div className="space-y-6 p-4">
            {payrollError && (
                <div className="flex items-start justify-between gap-3 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 shadow-xs">
                    <div className="flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                            <p className="text-xs font-extrabold uppercase tracking-wider text-rose-900">Payroll Regeneration Blocked</p>
                            <p className="text-xs font-medium text-rose-700 mt-0.5 leading-relaxed">{payrollError}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setPayrollError(null)}
                        className="p-1 text-rose-400 hover:text-rose-700 rounded-lg transition-colors"
                        title="Dismiss"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* Payroll Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-b border-slate-50 pb-6">
                <div className="bg-slate-50 rounded-xl p-4 flex items-center gap-3 border border-slate-100 shadow-sm">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <IndianRupee className="w-5 h-5" />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Paid This Month</p>
                        <h3 className="text-xl font-black text-slate-800">₹{(payrollStats?.paid_this_month || 0).toLocaleString()}</h3>
                    </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 flex items-center gap-3 border border-slate-100 shadow-sm">
                    <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                        <AlertCircle className="w-5 h-5" />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Pending Due</p>
                        <h3 className="text-xl font-black text-slate-800">₹{(payrollStats?.pending_due || 0).toLocaleString()}</h3>
                    </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 flex items-center gap-3 border border-slate-100 shadow-sm">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <Briefcase className="w-5 h-5" />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Monthly Budget</p>
                        <h3 className="text-xl font-black text-slate-800">₹{(payrollStats?.monthly_budget || 0).toLocaleString()}</h3>
                    </div>
                </div>
                <div className="bg-slate-50 rounded-xl p-4 flex items-center gap-3 border border-slate-100 shadow-sm">
                    <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                        <Activity className="w-5 h-5" />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Advance Logs</p>
                        <h3 className="text-xl font-black text-slate-800">{payrollStats?.advance_logs || 0}</h3>
                    </div>
                </div>
            </div>

            <div className="overflow-x-auto font-inter">
                <table className="w-full text-left min-w-[980px]">
                    <thead className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200">
                        <tr>
                            <th className="px-6 py-4">Labour Name</th>
                            <th className="px-6 py-4">Skill Type</th>
                            <th className="px-6 py-4 text-center">Daily Wage</th>
                            <th className="px-6 py-4 text-center">OT Hours</th>
                            <th className="px-6 py-4 text-center">Total Wage Earned</th>
                            <th className="px-6 py-4 text-center">Status</th>
                            <th className="px-6 py-4 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                        {isLoading ? (
                            <tr><td colSpan={7} className="p-20 text-center text-slate-400">Syncing payroll intelligence...</td></tr>
                        ) : currentListData.length === 0 ? (
                            <tr><td colSpan={7} className="p-12 text-center text-slate-400">No payroll data available</td></tr>
                        ) : pagedData.map((labour: any, index: number) => (
                            <tr key={labour.labour_id ?? index} className="hover:bg-slate-50/50 transition-colors">
                                <td className="px-6 py-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 font-bold text-xs">{(labour.labour_name || "?").charAt(0)}</div>
                                        <div className="flex flex-col">
                                            <span className="text-sm font-bold text-slate-800">{labour.labour_name || "Unknown"}</span>
                                            <span className="text-[10px] text-slate-400 uppercase tracking-widest">{String(labour.labour_id || labour.worker_code || "—")}</span>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-slate-500">{labour.skill_category || "—"}</td>
                                <td className="px-6 py-4 text-center text-slate-500">₹{(labour.daily_wage_rate?.toLocaleString?.() ?? labour.daily_wage_rate ?? labour.daily_wage) || "—"}</td>
                                <td className="px-6 py-4 text-center">
                                    <span className="text-sm font-bold text-slate-700 tabular-nums">{labour.ot_hours != null ? `${labour.ot_hours}h` : (labour.total_overtime_hours != null ? `${labour.total_overtime_hours}h` : "—")}</span>
                                </td>
                                <td className="px-6 py-4 text-center text-slate-800 font-bold">₹{(labour.total_wage || labour.total_wage_earned || 0).toLocaleString()}</td>
                                <td className="px-6 py-4 text-center">
                                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest border ${
                                        String(labour.status || "").toLowerCase() === "paid" || String(labour.status || "").toLowerCase() === "active"
                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                            : String(labour.status || "").toLowerCase() === "partial"
                                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                                : String(labour.status || "").toLowerCase() === "pending" || String(labour.status || "").toLowerCase() === "unpaid"
                                                    ? "bg-rose-50 text-rose-700 border-rose-200"
                                                    : "bg-slate-50 text-slate-500 border-slate-200"
                                    }`}>
                                        {labour.status || "Inactive"}
                                    </span>
                                </td>
                                <td className="px-6 py-4 text-right">
                                    <div className="inline-flex items-center gap-2 justify-end">
                                        <button onClick={() => handlePaySalary(labour)} disabled={payingId === labour.labour_id || isLoading} className="px-3 py-2 rounded-xl bg-emerald-500 text-white text-[10px] font-bold uppercase tracking-widest hover:bg-emerald-600 transition-all disabled:cursor-not-allowed disabled:opacity-60">
                                            {payingId === labour.labour_id ? "Paying..." : "Pay"}
                                        </button>
                                        <button onClick={() => handleExportPayroll('excel', labour.labour_id)} disabled={isExportingPayroll || isLoading} className="px-3 py-2 rounded-xl bg-slate-100 text-emerald-700 text-[10px] font-bold uppercase tracking-widest hover:bg-slate-200 transition-all disabled:cursor-not-allowed disabled:opacity-60">
                                            Excel
                                        </button>
                                        <button onClick={() => handleExportPayroll('pdf', labour.labour_id)} disabled={isExportingPayroll || isLoading} className="px-3 py-2 rounded-xl bg-slate-100 text-rose-700 text-[10px] font-bold uppercase tracking-widest hover:bg-slate-200 transition-all disabled:cursor-not-allowed disabled:opacity-60">
                                            PDF
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );

    return (
        <>
            <Navbar title="Personnel Registry" breadcrumb={["Manager", "Resources", "Personnel"]} />
            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter flex flex-col">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div><h1 className="inline-block text-2xl font-extrabold text-slate-900 tracking-tight bg-blue-100/80 border-l-4 border-primary px-3.5 py-1.5 rounded-r-lg shadow-xs mb-1">Site Engineer & Labour</h1><p className="text-slate-500 text-sm">Deployment oversight, attendance metrics, and payroll compliance auditing.</p></div>
                    <div className="flex flex-wrap items-center gap-3">
                        <ProjectSelector variant="page" />
                        {activeTab === "Registry" && (
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => {
                                        setAssignSearchTerm("");
                                        setSelectedAssignLabourId("");
                                        setIsAssignModalOpen(true);
                                        fetchAllLabours();
                                    }}
                                    className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-bold shadow-sm hover:bg-slate-50 transition-all active:scale-95"
                                >
                                    <UserPlus className="w-4 h-4 text-primary" /> Assign Labour
                                </button>
                                <button onClick={() => { setFormMode("create"); setFormData(initialFormData); setErrors({}); setIsFormModalOpen(true); }} className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95">
                                    New Register Labour
                                </button>
                            </div>
                        )}
                        {activeTab === "Site Engineers" && (
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => {
                                        setSelectedUserId("");
                                        setIsAssignEngineerModalOpen(true);
                                        userService.getAllUsers(100, 0).then((res: any) => {
                                            const users = Array.isArray(res) ? res : (res.items || res.data || []);
                                            setAllUsers(users);
                                        }).catch(() => toast.error("Failed to fetch users"));
                                    }}
                                    className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95"
                                >
                                    <UserPlus className="w-4 h-4" /> Assign Engineer
                                </button>
                            </div>
                        )}
                        {activeTab === "Attendance" && (
                            <div className="flex bg-white border border-slate-200 rounded-xl overflow-hidden h-10 shadow-sm">
                                <button onClick={() => handleExport("excel")} className="px-4 text-xs font-bold text-slate-600 hover:bg-slate-50 flex items-center gap-2 transition-all active:scale-95"><FileDown className="w-4 h-4 text-emerald-500" /> Excel</button>
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm w-fit mb-6 overflow-x-auto max-w-full no-scrollbar">
                    {(["Registry", "Site Engineers", "Attendance", "Payroll"] as TabType[]).map(tab => (
                        <button key={tab} onClick={() => setActiveTab(tab)} className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === tab ? "bg-slate-100 text-slate-800 shadow-inner" : "text-slate-500 hover:bg-slate-50"}`}>{tab}</button>
                    ))}
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex-1 flex flex-col min-h-0">
                    {/* Toolbar */}
                    <div className="p-4 border-b border-slate-50 flex items-center justify-between gap-4 flex-wrap">
                        <div className="relative max-w-md w-full">
                            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="text" placeholder={`Search in ${activeTab}...`} value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full pl-11 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                        </div>
                        <div className="flex items-center gap-2">
                            {activeTab === "Attendance" && (
                                <>
                                    <div className="relative">
                                        <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary" />
                                        <select value={empStatusFilter} onChange={e => setEmpStatusFilter(e.target.value)} className="pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none appearance-none bg-white">
                                            <option value="All Status">All Status</option>
                                            <option value="Present">Present</option>
                                            <option value="Absent">Absent</option>
                                        </select>
                                    </div>
                                    <div className="relative">
                                        <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary" />
                                        <select value={empDurationFilter} onChange={e => setEmpDurationFilter(e.target.value)} className="pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none appearance-none bg-white">
                                            <option value="Today">Today</option>
                                            <option value="Current Month">Current Month</option>
                                            <option value="Last Month">Last Month</option>
                                        </select>
                                    </div>
                                </>
                            )}

                            {activeTab === "Payroll" && (
                                <div className="flex items-center gap-2">
                                    <select value={payrollMonth} onChange={e => setPayrollMonth(Number(e.target.value))} className="px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary">
                                        {Array.from({ length: 12 }, (_, i) => i + 1).map(month => (
                                            <option key={month} value={month}>{new Date(0, month - 1).toLocaleString("default", { month: "short" })}</option>
                                        ))}
                                    </select>
                                    <select value={payrollYear} onChange={e => setPayrollYear(Number(e.target.value))} className="px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary">
                                        {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i).map(year => (
                                            <option key={year} value={year}>{year}</option>
                                        ))}
                                    </select>
                                    <button onClick={handleGeneratePayroll} disabled={isGeneratingPayroll || isLoading} className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-blue-600 transition-all disabled:cursor-not-allowed disabled:opacity-60">
                                        {isGeneratingPayroll ? "Generating..." : "Generate Payroll"}
                                    </button>
                                    <button onClick={() => handleExportPayroll('excel')} disabled={isExportingPayroll || isLoading} className="px-4 py-2 bg-slate-100 text-emerald-700 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-slate-200 transition-all disabled:cursor-not-allowed disabled:opacity-60">
                                        Export Excel
                                    </button>
                                    <button onClick={() => handleExportPayroll('pdf')} disabled={isExportingPayroll || isLoading} className="px-4 py-2 bg-slate-100 text-rose-700 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-slate-200 transition-all disabled:cursor-not-allowed disabled:opacity-60">
                                        Export PDF
                                    </button>
                                </div>
                            )}
                            <button onClick={() => {
                                if (activeTab === "Attendance") fetchAttendance();
                                else if (activeTab === "Payroll") fetchPayrollData();
                                else fetchLaborers();
                            }} className="p-2 text-slate-400 hover:text-primary transition-all"><RotateCcw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} /></button>
                        </div>
                    </div>

                    <div className="flex-1 overflow-auto">
                        {activeTab === "Registry" && renderRegistry()}
                        {activeTab === "Site Engineers" && (
                            <>
                                <div className="px-6 py-3 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
                                    <h2 className="inline-block text-sm font-extrabold text-slate-900 bg-blue-100/80 border-l-4 border-primary px-3 py-1 rounded-r-md">
                                        Assigned Site Engineers ({siteEngineers.length})
                                    </h2>
                                </div>
                                <table className="w-full text-left whitespace-nowrap">
                                    <thead className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10">
                                        <tr>
                                            <th className="px-6 py-4">Engineer Name</th>
                                            <th className="px-6 py-4">Email / Contact</th>
                                            <th className="px-6 py-4">Role</th>
                                            <th className="px-6 py-4">Status</th>
                                            <th className="px-6 py-4 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50">
                                        {isLoading ? <tr><td colSpan={5} className="p-10 text-center text-slate-400">Loading site engineers...</td></tr>
                                            : siteEngineers.length > 0 ? siteEngineers.map((engineer: any) => (
                                                <tr key={engineer.id || engineer.user_id} className="hover:bg-slate-50/50 transition-colors group">
                                                    <td className="px-6 py-4">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-[10px] font-bold text-blue-600">{(engineer.name || engineer.full_name || "E").charAt(0)}</div>
                                                            <div className="flex flex-col"><span className="text-sm font-bold text-slate-800">{engineer.name || engineer.full_name || "Unknown"}</span></div>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 text-xs font-medium text-slate-600">{engineer.email || engineer.phone || engineer.mobile_number || "—"}</td>
                                                    <td className="px-6 py-4 text-xs font-bold uppercase tracking-widest text-slate-500">{engineer.role || "Site Engineer"}</td>
                                                    <td className="px-6 py-4">
                                                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest ${engineer.is_active === false ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"}`}>
                                                            {engineer.is_active === false ? "Inactive" : "Active"}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="inline-flex items-center justify-end gap-1">
                                                            <button
                                                                onClick={() => handleViewSiteEngineer(engineer)}
                                                                className="p-2 text-slate-500 hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                                                                title="View Engineer Details"
                                                            >
                                                                <Eye className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                onClick={() => handleOpenEditSiteEngineer(engineer)}
                                                                className="p-2 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                                                                title="Edit Engineer"
                                                            >
                                                                <Edit2 className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                onClick={() => {
                                                                    const targetId = engineer.id || engineer.user_id;
                                                                    if (!targetId || !projectId) return;
                                                                    setEngineerToDelete(Number(targetId));
                                                                    setIsDeleteEngineerModalOpen(true);
                                                                }}
                                                                className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                                                title="Remove from Project"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )) : <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-medium">No site engineers assigned to this project</td></tr>}
                                    </tbody>
                                </table>
                            </>
                        )}
                        {activeTab === "Attendance" && renderAttendance()}
                        {activeTab === "Payroll" && renderPayroll()}
                    </div>
                    {activeTab !== "Attendance" && <Pagination currentPage={currentPage} totalItems={currentListData.length} pageSize={PAGE_SIZE} onPageChange={setCurrentPage} label={activeTab === "Registry" ? "Workers" : "Records"} />}
                </div>
            </PageTransition>

            {/* Assign Labour to Project Modal */}
            <Modal
                isOpen={isAssignModalOpen}
                onClose={() => { setIsAssignModalOpen(false); setSelectedAssignLabourId(""); setAssignSearchTerm(""); }}
                title="Assign Labour to Project"
                maxWidth="max-w-md"
                footer={
                    <div className="flex justify-end gap-3">
                        <button
                            onClick={() => { setIsAssignModalOpen(false); setSelectedAssignLabourId(""); setAssignSearchTerm(""); }}
                            className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleAssignLabour}
                            disabled={!selectedAssignLabourId || isAssigning}
                            className="px-8 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isAssigning ? "Assigning..." : "Assign"}
                        </button>
                    </div>
                }
            >
                <div className="p-5 space-y-5">
                    {/* Project info banner */}
                    <div className="bg-slate-50 rounded-xl border border-slate-100 p-3 flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                            <Users className="w-4 h-4 text-primary" />
                        </div>
                        <div>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Assigning to Project</p>
                            <p className="text-sm font-bold text-slate-800">{getProjectName()}</p>
                        </div>
                    </div>

                    {/* Search input */}
                    <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Search Labour</label>
                        <div className="relative">
                            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search by name or worker code..."
                                value={assignSearchTerm}
                                onChange={e => { setAssignSearchTerm(e.target.value); setSelectedAssignLabourId(""); }}
                                className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                            />
                        </div>
                    </div>

                    {/* Labour list */}
                    <div>
                        <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Select Labour</label>
                        {isFetchingAll ? (
                            <div className="flex items-center justify-center h-24 text-slate-400">
                                <div className="w-5 h-5 border-2 border-primary/20 border-t-primary rounded-full animate-spin mr-2" />
                                <span className="text-xs font-medium">Loading available labour...</span>
                            </div>
                        ) : (() => {
                            const filtered = allAvailableLabours.filter(l => {
                                const term = assignSearchTerm.toLowerCase();
                                return !term ||
                                    (l.labour_name || "").toLowerCase().includes(term) ||
                                    (l.worker_code || "").toLowerCase().includes(term);
                            });
                            return filtered.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-24 text-slate-400 border border-dashed border-slate-200 rounded-xl">
                                    <Users className="w-6 h-6 mb-1" />
                                    <span className="text-xs font-medium">{allAvailableLabours.length === 0 ? "No unassigned labour found" : "No matches found"}</span>
                                </div>
                            ) : (
                                <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-50">
                                    {filtered.map((l: any) => (
                                        <button
                                            key={l.id}
                                            type="button"
                                            onClick={() => setSelectedAssignLabourId(l.id)}
                                            className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-all hover:bg-slate-50 ${selectedAssignLabourId === l.id
                                                ? "bg-primary/5 border-l-2 border-primary"
                                                : ""
                                                }`}
                                        >
                                            <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-500 shrink-0">
                                                {(l.labour_name || "U").charAt(0).toUpperCase()}
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <span className="text-sm font-bold text-slate-800 truncate">{l.labour_name}</span>
                                                <span className="text-[10px] font-mono text-slate-400">{l.worker_code}</span>
                                            </div>
                                            {selectedAssignLabourId === l.id && (
                                                <div className="ml-auto w-4 h-4 rounded-full bg-primary flex items-center justify-center shrink-0">
                                                    <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                                                </div>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            );
                        })()}
                    </div>
                </div>
            </Modal>

            {/* Delete Confirm */}
            <ConfirmModal isOpen={isDeleteModalOpen} onClose={() => { setIsDeleteModalOpen(false); setDeletingId(null); }} onConfirm={handleDeleteConfirm} title="Delete Labour" message="This will permanently remove the labour record." confirmText="Delete" type="danger" isLoading={isDeleting} />

            {/* Delete Site Engineer Confirm */}
            <ConfirmModal
                isOpen={isDeleteEngineerModalOpen}
                onClose={() => { setIsDeleteEngineerModalOpen(false); setEngineerToDelete(null); }}
                onConfirm={async () => {
                    if (!engineerToDelete || !projectId) return;
                    setIsDeletingEngineer(true);
                    try {
                        await projectService.removeMember(Number(projectId), engineerToDelete);
                        toast.success("Engineer removed from project");
                        setIsDeleteEngineerModalOpen(false);
                        setEngineerToDelete(null);
                        fetchSiteEngineers();
                    } catch (err: any) {
                        toast.error(err?.response?.data?.detail || "Failed to remove engineer");
                    } finally {
                        setIsDeletingEngineer(false);
                    }
                }}
                title="Remove Site Engineer"
                message="Are you sure you want to remove this site engineer from the project?"
                confirmText="Remove"
                type="danger"
                isLoading={isDeletingEngineer}
            />

            {/* Create / Edit Form Modal — exact Site Engineer fields */}
            <Modal isOpen={isFormModalOpen} onClose={() => setIsFormModalOpen(false)} title={formMode === "edit" ? "Edit Personnel" : "Register Labour"} maxWidth="max-w-2xl"
                footer={<div className="flex justify-end gap-3"><button onClick={() => setIsFormModalOpen(false)} disabled={isSubmitting} className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-xl">Cancel</button><button form="personnel-form" type="submit" disabled={isSubmitting} className="px-8 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all">{isSubmitting ? "Saving..." : formMode === "edit" ? "Save Changes" : "Save labour"}</button></div>}>
                <form id="personnel-form" onSubmit={handleSubmit}>
                    <div className="p-4 space-y-4">
                        <div className="bg-blue-50/80 border-l-4 border-primary px-3.5 py-2 rounded-r-xl">
                            <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider">
                                {formMode === "edit" ? "Personnel Profile Details" : "Labour Registration Details"}
                            </h3>
                        </div>
                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                            <p className={labelCls}>Project</p>
                            <p className="text-sm font-normal text-slate-700">{getProjectName()}</p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div><label className={labelCls}>Aadhaar Number</label><input value={formData.aadhaar_number} onChange={e => setFormData(p => ({ ...p, aadhaar_number: formatAadhaar(e.target.value) }))} className={`${inputCls} ${errors.aadhaar_number ? "border-rose-300" : ""}`} />{errors.aadhaar_number && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.aadhaar_number}</p>}</div>
                            <div>
                                <div className="flex items-center justify-between mb-1.5 ml-1">
                                    <label className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Labour Name <span className="text-rose-500">*</span></label>
                                    <span className={`text-[10px] font-bold ${formData.labour_name.length > LABOUR_FIELD_LIMITS.labour_name ? "text-rose-600" : "text-slate-400"}`}>
                                        {formData.labour_name.length}/{LABOUR_FIELD_LIMITS.labour_name}
                                    </span>
                                </div>
                                <input
                                    value={formData.labour_name}
                                    onChange={e => {
                                        const cleaned = e.target.value.replace(/[^a-zA-Z\s]/g, "");
                                        setFormData(p => ({ ...p, labour_name: cleaned }));
                                        if (cleaned.trim().length > LABOUR_FIELD_LIMITS.labour_name) {
                                            setErrors(prev => ({ ...prev, labour_name: `Labour name cannot exceed ${LABOUR_FIELD_LIMITS.labour_name} characters` }));
                                        } else if (errors.labour_name) {
                                            setErrors(prev => ({ ...prev, labour_name: "" }));
                                        }
                                    }}
                                    placeholder="Ramesh Shinde"
                                    className={`${inputCls} ${errors.labour_name ? "border-rose-300" : ""}`}
                                />
                                {errors.labour_name && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.labour_name}</p>}
                            </div>
                            <div>
                                <label className={labelCls}>Mobile Number <span className="text-rose-500">*</span></label>
                                <input
                                    type="tel"
                                    placeholder="e.g. 9876543210"
                                    value={formData.mobile_number}
                                    onChange={e => {
                                        setFormData(p => ({ ...p, mobile_number: e.target.value.replace(/\D/g, "").slice(0, 10) }));
                                        if (errors.mobile_number) setErrors(prev => ({ ...prev, mobile_number: "" }));
                                    }}
                                    className={`${inputCls} ${errors.mobile_number ? "border-rose-300" : ""}`}
                                />
                                {errors.mobile_number && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.mobile_number}</p>}
                            </div>
                            <div>
                                <div className="flex items-center justify-between mb-1.5 ml-1">
                                    <label className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Email</label>
                                    <span className={`text-[10px] font-bold ${formData.email.length > LABOUR_FIELD_LIMITS.email ? "text-rose-600" : "text-slate-400"}`}>
                                        {formData.email.length}/{LABOUR_FIELD_LIMITS.email}
                                    </span>
                                </div>
                                <input
                                    type="email"
                                    value={formData.email}
                                    onChange={e => {
                                        const val = e.target.value;
                                        setFormData(p => ({ ...p, email: val }));
                                        if (val.trim().length > LABOUR_FIELD_LIMITS.email) {
                                            setErrors(prev => ({ ...prev, email: `Email cannot exceed ${LABOUR_FIELD_LIMITS.email} characters` }));
                                        } else if (errors.email) {
                                            setErrors(prev => ({ ...prev, email: "" }));
                                        }
                                    }}
                                    className={`${inputCls} ${errors.email ? "border-rose-300" : ""}`}
                                />
                                {errors.email && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.email}</p>}
                            </div>
                            <div><label className={labelCls}>PAN Number</label><input value={formData.pan_number} onChange={e => setFormData(p => ({ ...p, pan_number: e.target.value.toUpperCase().slice(0, 10) }))} className={inputCls} /></div>
                            <div>
                                <div className="flex items-center justify-between mb-1.5 ml-1">
                                    <label className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Address</label>
                                    <span className={`text-[10px] font-bold ${formData.address.length > LABOUR_FIELD_LIMITS.address ? "text-rose-600" : "text-slate-400"}`}>
                                        {formData.address.length}/{LABOUR_FIELD_LIMITS.address}
                                    </span>
                                </div>
                                <input
                                    value={formData.address}
                                    onChange={e => {
                                        const val = e.target.value;
                                        setFormData(p => ({ ...p, address: val }));
                                        if (val.trim().length > LABOUR_FIELD_LIMITS.address) {
                                            setErrors(prev => ({ ...prev, address: `Address cannot exceed ${LABOUR_FIELD_LIMITS.address} characters` }));
                                        } else if (errors.address) {
                                            setErrors(prev => ({ ...prev, address: "" }));
                                        }
                                    }}
                                    placeholder="Pune, Maharashtra"
                                    className={`${inputCls} ${errors.address ? "border-rose-300" : ""}`}
                                />
                                {errors.address && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.address}</p>}
                            </div>
                            <div><label className={labelCls}>Labour Type <span className="text-rose-500">*</span></label>
                                <select
                                    value={formData.labour_type_id || ""}
                                    onChange={e => {
                                        const val = e.target.value;
                                        setFormData(p => ({ ...p, labour_type_id: val ? Number(val) : "" }));
                                        if (errors.labour_type_id) setErrors(prev => ({ ...prev, labour_type_id: "" }));
                                    }}
                                    className={`${inputCls} ${errors.labour_type_id ? "border-rose-300" : ""}`}
                                >
                                    <option value="">Select Labour Type</option>
                                    {labourTypes.map((t: any) => <option key={t.id} value={t.id}>{t.name || t.type_name || `Type ${t.id}`}</option>)}
                                </select>
                                {errors.labour_type_id && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.labour_type_id}</p>}
                            </div>
                            <div><label className={labelCls}>Custom Daily Wage (₹)</label><input type="number" value={formData.custom_daily_wage_rate} onChange={e => setFormData(p => ({ ...p, custom_daily_wage_rate: e.target.value }))} min={0} className={inputCls} /></div>
                            <div><label className={labelCls}>Custom OT Rate / Hour (₹)</label><input type="number" value={formData.custom_ot_rate_per_hour} onChange={e => setFormData(p => ({ ...p, custom_ot_rate_per_hour: e.target.value }))} min={0} className={inputCls} /></div>

                            <div><label className={labelCls}>Status</label>
                                <select value={formData.status} onChange={e => setFormData(p => ({ ...p, status: e.target.value }))} className={inputCls}>
                                    <option value="Active">Active</option><option value="Inactive">Inactive</option>
                                </select>
                            </div>
                            <div className="md:col-span-2">
                                <div className="flex items-center justify-between mb-1.5 ml-1">
                                    <label className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">Notes</label>
                                    <span className={`text-[10px] font-bold ${formData.notes.length > LABOUR_FIELD_LIMITS.notes ? "text-rose-600" : formData.notes.length >= LABOUR_FIELD_LIMITS.notes * 0.9 ? "text-amber-600" : "text-slate-400"}`}>
                                        {formData.notes.length} / {LABOUR_FIELD_LIMITS.notes} characters
                                    </span>
                                </div>
                                <textarea
                                    value={formData.notes}
                                    onChange={e => {
                                        const val = e.target.value;
                                        setFormData(p => ({ ...p, notes: val }));
                                        if (val.trim().length > LABOUR_FIELD_LIMITS.notes) {
                                            setErrors(prev => ({ ...prev, notes: `Notes cannot exceed ${LABOUR_FIELD_LIMITS.notes} characters` }));
                                        } else if (errors.notes) {
                                            setErrors(prev => ({ ...prev, notes: "" }));
                                        }
                                    }}
                                    rows={2}
                                    placeholder="notes"
                                    className={`${inputCls} resize-none ${errors.notes ? "border-rose-300" : ""}`}
                                />
                                {errors.notes && <p className="text-[10px] text-rose-500 font-bold mt-1 ml-1">{errors.notes}</p>}
                            </div>
                            <div className="md:col-span-2"><label className={labelCls}>Profile Image</label>
                                <input type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) { const r = new FileReader(); r.onloadend = () => setFormData(p => ({ ...p, profile_image: r.result as string, profile_image_file: f })); r.readAsDataURL(f); } }} className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-normal text-slate-600 outline-none transition-all file:mr-4 file:py-1.5 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer" />
                            </div>
                        </div>
                    </div>
                </form>
            </Modal>

            {/* Check In/Out Modals */}
            {isCheckInOpen && selectedLabour && (
                <CheckInModal isOpen={isCheckInOpen} onClose={() => { setIsCheckInOpen(false); setSelectedLabour(null); }} workers={[selectedLabour as any]} onSubmit={async (data) => { await labourService.checkIn(selectedLabour.id || (selectedLabour as any).labour_id, data); setIsCheckInOpen(false); setSelectedLabour(null); fetchAttendance(); }} projectId={projectId} />
            )}
            {isCheckOutOpen && selectedLabour && (
                <CheckOutModal isOpen={isCheckOutOpen} onClose={() => { setIsCheckOutOpen(false); setSelectedLabour(null); }} attendanceId={selectedLabour.id || (selectedLabour as any).labour_id} onSubmit={async (data) => { await labourService.checkOut(selectedLabour.id || (selectedLabour as any).labour_id, data); setIsCheckOutOpen(false); setSelectedLabour(null); fetchAttendance(); }} />
            )}

            {/* View Details Modal */}
            <Modal
                isOpen={isViewModalOpen}
                onClose={() => setIsViewModalOpen(false)}
                title={selectedLabour?.attendance_date ? "Attendance Details" : "Labour Details"}
                maxWidth="max-w-2xl"
                footer={
                    <button
                        type="button"
                        onClick={() => setIsViewModalOpen(false)}
                        className="px-6 py-2.5 bg-primary hover:bg-blue-600 text-white text-sm font-bold rounded-xl shadow-sm transition-colors"
                    >
                        Close
                    </button>
                }
            >
                {selectedLabour && (
                    <div className="space-y-5">
                        {selectedLabour.attendance_date ? (
                            <>
                                <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                    <div>
                                        <h3 className="text-base font-extrabold text-slate-900">{selectedLabour.labour_name || "Worker"}</h3>
                                        <p className="text-xs font-medium text-slate-500 mt-0.5">
                                            {selectedLabour.attendance_date || "—"} • {selectedLabour.department || selectedLabour.skill_type || "General"}
                                        </p>
                                    </div>
                                    <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                                        {selectedLabour.status || "Present"}
                                    </span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {[
                                        ["Contractor", selectedLabour.contractor_name || "—"],
                                        ["Check In", selectedLabour.in_time || "—"],
                                        ["Check Out", selectedLabour.out_time || "—"],
                                        ["Working Hours", selectedLabour.working_hours != null ? `${selectedLabour.working_hours} hrs` : "—"],
                                        ["Overtime Hours", selectedLabour.overtime_hours != null ? `${selectedLabour.overtime_hours} hrs` : "—"],
                                        ["Overtime Rate", selectedLabour.overtime_rate != null ? `₹${selectedLabour.overtime_rate}` : "—"],
                                        ["Work Location", selectedLabour.work_location_type || "—"],
                                        ["Task Description", selectedLabour.task_description || "—"],
                                        ["Approved", typeof selectedLabour.is_approved === "boolean" ? (selectedLabour.is_approved ? "Yes" : "No") : "—"],
                                        ["Late Status", typeof selectedLabour.is_late === "boolean" ? (selectedLabour.is_late ? `Yes (${selectedLabour.late_minutes ?? 0}m)` : "On Time") : "—"],
                                        ["Early Minutes", selectedLabour.early_minutes != null ? `${selectedLabour.early_minutes}m` : "—"],
                                        ["Remarks", selectedLabour.remarks || "—"],
                                    ].map(([label, value]) => (
                                        <div key={label as string} className="bg-white p-3.5 rounded-xl border border-slate-200/80">
                                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{label}</p>
                                            <p className="text-xs font-bold text-slate-800 break-words">{value}</p>
                                        </div>
                                    ))}
                                </div>

                                {selectedLabour.work_summary && (
                                    <div className="bg-white p-4 rounded-xl border border-slate-200/80">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Work Summary</p>
                                        <p className="text-xs font-semibold text-slate-700 leading-relaxed">{selectedLabour.work_summary}</p>
                                    </div>
                                )}

                                {(selectedLabour.check_in_image || selectedLabour.check_out_image) && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {selectedLabour.check_in_image && (
                                            <button type="button" onClick={() => setPreviewImage({ url: selectedLabour.check_in_image, title: "Check-In Image" })} className="group rounded-2xl border border-slate-200 bg-white p-3 text-left hover:border-primary transition-all">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Check-In Image</p>
                                                <div className="h-28 overflow-hidden rounded-xl bg-slate-100 flex items-center justify-center">
                                                    <img src={selectedLabour.check_in_image} alt="Check In" className="h-full object-cover" />
                                                </div>
                                            </button>
                                        )}
                                        {selectedLabour.check_out_image && (
                                            <button type="button" onClick={() => setPreviewImage({ url: selectedLabour.check_out_image, title: "Check-Out Image" })} className="group rounded-2xl border border-slate-200 bg-white p-3 text-left hover:border-primary transition-all">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Check-Out Image</p>
                                                <div className="h-28 overflow-hidden rounded-xl bg-slate-100 flex items-center justify-center">
                                                    <img src={selectedLabour.check_out_image} alt="Check Out" className="h-full object-cover" />
                                                </div>
                                            </button>
                                        )}
                                    </div>
                                )}
                            </>
                        ) : (
                            <>
                                {/* Top Summary Card */}
                                <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                                    <div className="flex items-center gap-3.5 min-w-0">
                                        <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-extrabold text-lg shrink-0 overflow-hidden">
                                            {selectedLabour.profile_image ? (
                                                <img src={selectedLabour.profile_image} alt={selectedLabour.labour_name || "Labour"} className="w-full h-full object-cover" />
                                            ) : (
                                                (selectedLabour.labour_name || "L").charAt(0).toUpperCase()
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-base font-extrabold text-slate-900 truncate">{selectedLabour.labour_name || "—"}</h3>
                                            <div className="flex flex-wrap items-center gap-2 mt-1">
                                                {selectedLabour.worker_code && (
                                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono text-[11px] font-bold text-slate-700">
                                                        {selectedLabour.worker_code}
                                                    </span>
                                                )}
                                                <span className="text-xs font-semibold text-slate-500">
                                                    {selectedLabour.labour_type_name || selectedLabour.skill_type || "—"}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                                            String(selectedLabour.status || "Active").toLowerCase() === "active"
                                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                                : "bg-slate-100 text-slate-600 border border-slate-200"
                                        }`}>
                                            {selectedLabour.status || "Active"}
                                        </span>
                                    </div>
                                </div>

                                {/* Employment & Contact Information */}
                                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                                    <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                                        <div className="w-1 h-4 bg-primary rounded-full"></div>
                                        <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider bg-blue-50/70 px-2.5 py-0.5 rounded">Identity & Contact</h4>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        {[
                                            ["Contractor Name", selectedLabour.contractor_name || "—"],
                                            ["Mobile", selectedLabour.mobile_number || "—"],
                                            ["Email", sanitizeLabourEmail(selectedLabour.email) || "—"],
                                            ["Address", selectedLabour.address || "—"],
                                            ["Aadhaar", selectedLabour.aadhaar_number || "—"],
                                            ["PAN", selectedLabour.pan_number || "—"],
                                        ].map(([label, value]) => (
                                            <div key={label as string} className="bg-slate-50/70 p-3 rounded-xl border border-slate-100">
                                                <p className="text-[10px] font-extrabold text-slate-800 uppercase tracking-wider mb-1">{label}</p>
                                                <p className="text-xs font-normal text-slate-700 break-words">{value}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Compensation & Notes */}
                                <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                                    <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                                        <div className="w-1 h-4 bg-emerald-500 rounded-full"></div>
                                        <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider bg-emerald-50/70 px-2.5 py-0.5 rounded">Wage Rates & Notes</h4>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <div className="bg-emerald-50/50 p-3 rounded-xl border border-emerald-100">
                                            <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider mb-1">Daily Wage</p>
                                            <p className="text-sm font-black text-emerald-900">
                                                {selectedLabour.custom_daily_wage_rate || selectedLabour.daily_wage_rate
                                                    ? `₹${selectedLabour.custom_daily_wage_rate || selectedLabour.daily_wage_rate}`
                                                    : "—"}
                                            </p>
                                        </div>
                                        <div className="bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                                            <p className="text-[10px] font-bold text-blue-700 uppercase tracking-wider mb-1">OT Rate / Hr</p>
                                            <p className="text-sm font-black text-blue-900">
                                                {selectedLabour.custom_ot_rate_per_hour != null ? `₹${selectedLabour.custom_ot_rate_per_hour}` : "—"}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-100">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Notes</p>
                                        <p className="text-xs font-semibold text-slate-700 leading-relaxed">{selectedLabour.notes || "—"}</p>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                )}
            </Modal>

            {/* Location Modal */}
            <Modal isOpen={isLocationModalOpen} onClose={() => setIsLocationModalOpen(false)} title="Location Details" maxWidth="max-w-sm">
                {selectedLocationLabour && (
                    <div className="p-6 space-y-4">
                        <div><p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" /> Check-in Location</p><div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3 flex gap-2"><MapPin className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" /><p className="text-sm font-semibold text-emerald-700">{selectedLocationLabour.check_in_address || "—"}</p></div></div>
                        <div><p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> Check-out Location</p><div className="bg-rose-50 border border-rose-100 rounded-xl p-3 flex gap-2"><MapPin className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" /><p className="text-sm font-semibold text-rose-700">{selectedLocationLabour.check_out_address || "—"}</p></div></div>
                    </div>
                )}
            </Modal>

            {/* Image Preview */}
            <Modal isOpen={!!previewImage} onClose={() => setPreviewImage(null)} title={previewImage?.title || "Image Preview"} maxWidth="max-w-sm">
                {previewImage && <div className="w-full"><img src={previewImage.url} alt={previewImage.title} className="w-full h-auto object-cover rounded-b-2xl" /></div>}
            </Modal>

            {/* Assign Site Engineer Modal */}
            <Modal isOpen={isAssignEngineerModalOpen} onClose={() => setIsAssignEngineerModalOpen(false)} title="Assign Site Engineer to Project" maxWidth="max-w-md">
                <div className="p-6 space-y-4">
                    <div>
                        <CustomSelect
                            label="Select User"
                            icon={Users}
                            value={selectedUserId ? String(selectedUserId) : ""}
                            onChange={(val: any) => setSelectedUserId(val)}
                            options={allUsers
                                .filter((u: any) => u.is_active !== false)
                                .map((u: any) => {
                                    const uid = u.id || u.user_id;
                                    return {
                                        id: String(uid),
                                        label: u.name || u.full_name || `User #${uid}`,
                                        badge: u.role || "User"
                                    };
                                })}
                            placeholder="-- Select an Engineer --"
                            searchable={false}
                            maxHeight="max-h-56"
                            portal
                        />
                    </div>
                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setIsAssignEngineerModalOpen(false)}
                            className="px-5 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-slate-200 transition-all"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={!selectedUserId || isAssigningEngineer}
                            onClick={async () => {
                                if (!selectedUserId || !projectId) return;
                                setIsAssigningEngineer(true);
                                try {
                                    await projectService.assignMember(Number(projectId), Number(selectedUserId));
                                    toast.success("Engineer assigned successfully!");
                                    setIsAssignEngineerModalOpen(false);
                                    fetchSiteEngineers();
                                } catch (err: any) {
                                    toast.error(err?.response?.data?.detail || "Failed to assign engineer");
                                } finally {
                                    setIsAssigningEngineer(false);
                                }
                            }}
                            className="px-5 py-2.5 bg-primary text-white rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-blue-600 transition-all disabled:opacity-50"
                        >
                            {isAssigningEngineer ? "Assigning..." : "Assign Engineer"}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* View Site Engineer Modal */}
            <Modal isOpen={isViewEngineerModalOpen} onClose={() => setIsViewEngineerModalOpen(false)} title="Site Engineer Details" maxWidth="max-w-lg">
                {selectedEngineer && (
                    <div className="p-6 space-y-5 font-inter">
                        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-blue-50 text-primary flex items-center justify-center text-lg font-extrabold">
                                    {(selectedEngineer.full_name || selectedEngineer.name || "E").charAt(0)}
                                </div>
                                <div>
                                    <h3 className="text-base font-extrabold text-slate-900">
                                        {selectedEngineer.full_name || selectedEngineer.name || "Unknown Engineer"}
                                    </h3>
                                    <p className="text-xs font-semibold text-slate-500 mt-0.5">
                                        {selectedEngineer.designation || selectedEngineer.role || "Site Engineer"}
                                    </p>
                                </div>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest border ${selectedEngineer.is_active === false ? "bg-rose-50 text-rose-600 border-rose-200" : "bg-emerald-50 text-emerald-600 border-emerald-200"}`}>
                                {selectedEngineer.is_active === false ? "Inactive" : "Active"}
                            </span>
                        </div>

                        {isFetchingEngineerDetail && (
                            <p className="text-xs text-slate-400 font-medium">Loading latest profile details...</p>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/70 p-4 rounded-xl border border-slate-100">
                            <div>
                                <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider">Full Name</p>
                                <p className="text-sm font-normal text-slate-700 mt-1">{selectedEngineer.full_name || selectedEngineer.name || "—"}</p>
                            </div>
                            <div>
                                <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider">Role</p>
                                <p className="text-sm font-normal text-slate-700 mt-1">{selectedEngineer.role || "SiteEngineer"}</p>
                            </div>
                            <div>
                                <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider">Email Address</p>
                                <p className="text-sm font-normal text-slate-700 mt-1 break-all">{selectedEngineer.email || "—"}</p>
                            </div>
                            <div>
                                <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider">Mobile Number</p>
                                <p className="text-sm font-normal text-slate-700 mt-1">{selectedEngineer.mobile_number || selectedEngineer.phone || "—"}</p>
                            </div>
                            <div>
                                <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider">Designation</p>
                                <p className="text-sm font-normal text-slate-700 mt-1">{selectedEngineer.designation || "—"}</p>
                            </div>
                            <div>
                                <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider">Department</p>
                                <p className="text-sm font-normal text-slate-700 mt-1">{selectedEngineer.department || "—"}</p>
                            </div>
                            <div className="sm:col-span-2">
                                <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider">Address</p>
                                <p className="text-sm font-normal text-slate-700 mt-1">{selectedEngineer.address || "—"}</p>
                            </div>
                        </div>

                        <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setIsViewEngineerModalOpen(false)}
                                className="px-5 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-slate-200 transition-all"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Edit Site Engineer Modal */}
            <Modal isOpen={isEditEngineerModalOpen} onClose={() => setIsEditEngineerModalOpen(false)} title="Edit Site Engineer" maxWidth="max-w-lg">
                <form onSubmit={handleSaveSiteEngineer} className="p-6 space-y-4 font-inter">
                    {isFetchingEngineerDetail && (
                        <p className="text-xs text-slate-400 font-medium">Refreshing engineer details...</p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="sm:col-span-2">
                            <label className="block text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1.5">
                                Full Name <span className="text-rose-500">*</span>
                            </label>
                            <input
                                type="text"
                                value={editEngineerForm.full_name}
                                onChange={(e) => {
                                    setEditEngineerForm({ ...editEngineerForm, full_name: e.target.value });
                                    if (editEngineerErrors.full_name) setEditEngineerErrors({ ...editEngineerErrors, full_name: "" });
                                }}
                                placeholder="Enter full name"
                                className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none transition-all ${editEngineerErrors.full_name ? "border-rose-400 focus:ring-2 focus:ring-rose-200" : "border-slate-200 focus:ring-2 focus:ring-primary/20 focus:border-primary"}`}
                            />
                            {editEngineerErrors.full_name && <p className="text-xs text-rose-500 font-medium mt-1">{editEngineerErrors.full_name}</p>}
                        </div>

                        <div>
                            <label className="block text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1.5">Email Address</label>
                            <input
                                type="email"
                                value={editEngineerForm.email}
                                onChange={(e) => {
                                    setEditEngineerForm({ ...editEngineerForm, email: e.target.value });
                                    if (editEngineerErrors.email) setEditEngineerErrors({ ...editEngineerErrors, email: "" });
                                }}
                                placeholder="engineer@company.com"
                                className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none transition-all ${editEngineerErrors.email ? "border-rose-400 focus:ring-2 focus:ring-rose-200" : "border-slate-200 focus:ring-2 focus:ring-primary/20 focus:border-primary"}`}
                            />
                            {editEngineerErrors.email && <p className="text-xs text-rose-500 font-medium mt-1">{editEngineerErrors.email}</p>}
                        </div>

                        <div>
                            <label className="block text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1.5">Mobile Number</label>
                            <input
                                type="text"
                                value={editEngineerForm.mobile_number}
                                onChange={(e) => setEditEngineerForm({ ...editEngineerForm, mobile_number: e.target.value })}
                                placeholder="Enter mobile number"
                                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1.5">Designation</label>
                            <input
                                type="text"
                                value={editEngineerForm.designation}
                                onChange={(e) => setEditEngineerForm({ ...editEngineerForm, designation: e.target.value })}
                                placeholder="e.g. Senior Site Engineer"
                                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1.5">Department</label>
                            <input
                                type="text"
                                value={editEngineerForm.department}
                                onChange={(e) => setEditEngineerForm({ ...editEngineerForm, department: e.target.value })}
                                placeholder="e.g. Civil"
                                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                            />
                        </div>

                        <div className="sm:col-span-2">
                            <label className="block text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-1.5">Address</label>
                            <input
                                type="text"
                                value={editEngineerForm.address}
                                onChange={(e) => setEditEngineerForm({ ...editEngineerForm, address: e.target.value })}
                                placeholder="Enter address"
                                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                            />
                        </div>

                        <div className="sm:col-span-2 flex items-center gap-2.5 pt-1">
                            <input
                                id="edit-engineer-active"
                                type="checkbox"
                                checked={editEngineerForm.is_active}
                                onChange={(e) => setEditEngineerForm({ ...editEngineerForm, is_active: e.target.checked })}
                                className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary/20 cursor-pointer"
                            />
                            <label htmlFor="edit-engineer-active" className="text-xs font-extrabold text-slate-900 uppercase tracking-wider cursor-pointer">
                                Active Account
                            </label>
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setIsEditEngineerModalOpen(false)}
                            className="px-5 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-slate-200 transition-all"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isSavingEngineer}
                            className="px-5 py-2.5 bg-primary text-white rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-blue-600 transition-all disabled:opacity-50"
                        >
                            {isSavingEngineer ? "Saving..." : "Save Changes"}
                        </button>
                    </div>
                </form>
            </Modal>
        </>
    );
};

export default LabourRegistryPage;
