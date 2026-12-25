import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import PageTransition from "../../components/common/PageTransition";
import Navbar from "../../components/common/Navbar";
import Modal from "../../components/common/Modal";
import ConfirmModal from "../../components/common/ConfirmModal";
import Pagination from "../../components/common/Pagination";
import toast from "react-hot-toast";
import { useProject } from "../../context/ProjectContext";
import { Plus, Search, Eye, Edit2, Trash2, RotateCcw, ChevronDown, Mail, ShieldCheck, User, FileText } from "lucide-react";
import ProjectSelector from "../../components/common/ProjectSelector";
import { qcService, extractQcMediaFiles } from "../../services/qcService";
import type { QcItem } from "../../services/qcService";
import { projectService } from "../../services/projectService";
import { dsrService } from "../../services/dsrService";
import { userService } from "../../services/userService";

const INSPECTION_TYPES = ["General", "Concrete", "Steel", "Electrical", "Plumbing", "Finishing"];
const TEST_TYPES = ["Visual Check", "Cube Test", "Slump Test", "Load Test", "Compression Test"];

const ManagerQualityPage = () => {
    const navigate = useNavigate();
    const { tab } = useParams();
    const activeTab = tab || "inspections";
    const { selectedProjectId, assignedProjects } = useProject();

    // ── Data States ───────────────────────────────────────────────
    const [qcList, setQcList] = useState<QcItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [tasks, setTasks] = useState<{ id: number; title: string }[]>([]);
    const [dsrs, setDsrs] = useState<{ id: number; label: string }[]>([]);
    const [engineers, setEngineers] = useState<{ id: number; label: string }[]>([]);

    // ── UI States ─────────────────────────────────────────────────
    const [filterStatus, setFilterStatus] = useState("All");
    const [filterType, setFilterType] = useState("All");
    const [searchTerm, setSearchTerm] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(10);
    const [breakdownPage, setBreakdownPage] = useState(0);
    const [sortOrder, setSortOrder] = useState<"latest" | "oldest">("latest");
    const [activeStatFilter, setActiveStatFilter] = useState<"All" | "Compliance" | "Failed" | "Momentum">("All");

    // ── Modal States ──────────────────────────────────────────────
    const [isNewModalOpen, setIsNewModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isViewModalOpen, setIsViewModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [viewLoadingId, setViewLoadingId] = useState<number | null>(null);

    // ── Selection States ──────────────────────────────────────────
    const [selectedQc, setSelectedQc] = useState<QcItem | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);

    interface QcFormData {
        project_id: number | "";
        task_id: number | null;
        dsr_id: number | null;
        inspection_type: string;
        test_type: string;
        result: number | "";
        standard_value: number | "";
        status: string;
        engineer_name: string;
        remarks: string;
        report_file?: string;
    }

    const [formData, setFormData] = useState<QcFormData>({
        project_id: selectedProjectId || "",
        task_id: null, dsr_id: null,
        inspection_type: "", test_type: "",
        result: "", standard_value: "",
        status: "", engineer_name: "", remarks: ""
    });
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [selectedTaskDetail, setSelectedTaskDetail] = useState<any | null>(null);
    const [selectedDsrDetail, setSelectedDsrDetail] = useState<any | null>(null);
    // ── DATA FETCH ────────────────────────────────────────────────
    const fetchData = useCallback(async () => {
        if (!selectedProjectId) return;
        setIsLoading(true);
        try {
            const res = await qcService.listQc(selectedProjectId);
            const items = (res.items || []).sort((a: QcItem, b: QcItem) => Number(b.id) - Number(a.id));
            setQcList(items);
        } catch {
            toast.error("Failed to sync QC logs");
        } finally {
            setIsLoading(false);
        }
    }, [selectedProjectId]);

    useEffect(() => { fetchData(); }, [fetchData]);
    useEffect(() => { setCurrentPage(1); }, [searchTerm, filterType, filterStatus, activeStatFilter, sortOrder]);

    // ── Fetch tasks for selected project ─────────────────────────
    useEffect(() => {
        const fetchTasks = async () => {
            if (!selectedProjectId) { setTasks([]); setDsrs([]); return; }
            try {
                const res = await projectService.getTasks(selectedProjectId);
                const items = Array.isArray(res) ? res : (res as any).items || (res as any).data || [];
                setTasks(items.map((t: any) => ({ id: t.id, title: t.title || t.name || `Task #${t.id}` })));
            } catch {
                setTasks([]);
            }
            try {
                const dsrRes = await dsrService.getDsrByProject(selectedProjectId);
                const dsrItems = (dsrRes as any).items || (Array.isArray(dsrRes) ? dsrRes : []);
                setDsrs(dsrItems.map((d: any) => ({ id: d.id, label: d.work_done ? `${d.work_done.substring(0, 40)}${d.work_done.length > 40 ? '...' : ''}` : `DSR #${d.id} — ${d.report_date || ""}` })));
            } catch {
                setDsrs([]);
            }
        };
        fetchTasks();
    }, [selectedProjectId]);

    // ── Fetch engineers for selected project in form (with fallback to active engineers) ──
    useEffect(() => {
        let active = true;
        const normalizeRole = (roleVal: any): string =>
            String(typeof roleVal === "string" ? roleVal : (roleVal?.name || ""))
                .toLowerCase()
                .replace(/[\s_-]+/g, "");

        const isEngineerRole = (roleVal: any): boolean => {
            const norm = normalizeRole(roleVal);
            return norm === "siteengineer" || norm === "engineer" || norm === "se";
        };

        const extractName = (obj: any, fallbackObj?: any, fallbackId?: number): string => {
            const candidates = [
                obj?.full_name,
                fallbackObj?.full_name,
                obj?.user_name,
                fallbackObj?.user_name,
                obj?.name,
                fallbackObj?.name,
                obj?.username,
                fallbackObj?.username,
            ];
            for (const c of candidates) {
                if (typeof c === "string" && c.trim()) return c.trim();
            }
            return fallbackId ? `User #${fallbackId}` : "";
        };

        const fetchEngineers = async () => {
            try {
                const projectIdNum = Number(formData.project_id);
                const [membersRes, usersRes] = await Promise.allSettled([
                    projectIdNum ? projectService.getProjectMembers(projectIdNum) : Promise.resolve([]),
                    userService.getAllUsers(100, 0),
                ]);

                const rawUsers = usersRes.status === "fulfilled"
                    ? (Array.isArray(usersRes.value) ? usersRes.value : ((usersRes.value as any)?.items || (usersRes.value as any)?.data || []))
                    : [];

                const allUsersById = new Map<number, { id: number; label: string; role: any; isActive: boolean }>();
                const globalEngineers: { id: number; label: string }[] = [];

                rawUsers.forEach((u: any) => {
                    const id = Number(u?.id || u?.user_id);
                    if (!id || isNaN(id)) return;
                    const isActive = u?.is_active !== false && String(u?.status || "").toLowerCase() !== "inactive";
                    const label = extractName(u, undefined, id);
                    allUsersById.set(id, { id, label, role: u?.role, isActive });
                    if (isActive && isEngineerRole(u?.role)) {
                        globalEngineers.push({ id, label });
                    }
                });

                const rawMembers = membersRes.status === "fulfilled"
                    ? (Array.isArray(membersRes.value) ? membersRes.value : ((membersRes.value as any)?.items || (membersRes.value as any)?.data || []))
                    : [];

                let mapped: { id: number; label: string }[] = rawMembers
                    .filter((m: any) => {
                        const u = m?.user || m || {};
                        const id = Number(u?.id || m?.user_id || m?.userId || m?.id);
                        const knownUser = id ? allUsersById.get(id) : undefined;
                        if (knownUser && !knownUser.isActive) return false;
                        const role = m?.role ?? u?.role ?? m?.user_role ?? knownUser?.role ?? "";
                        return isEngineerRole(role);
                    })
                    .map((m: any) => {
                        const u = m?.user || m || {};
                        const id = Number(u?.id || m?.user_id || m?.userId || m?.id);
                        const knownUser = id ? allUsersById.get(id) : undefined;
                        const resolvedName = extractName(u, m, 0) || knownUser?.label || (id ? `User #${id}` : "");
                        return { id, label: resolvedName };
                    })
                    .filter((e: any) => e.id && e.label);

                // If project has no assigned Site Engineers (or All Projects is active), fall back to active global Site Engineers
                if (mapped.length === 0) {
                    mapped = globalEngineers.length > 0
                        ? globalEngineers
                        : rawUsers
                            .filter((u: any) => u?.is_active !== false && normalizeRole(u?.role).includes("engineer"))
                            .map((u: any) => ({ id: Number(u.id), label: extractName(u, undefined, Number(u.id)) }))
                            .filter((e: any) => e.id);
                }

                // Resolve any remaining "User #<id>" placeholders
                const resolvedList = Array.from(new Map(mapped.map((item) => [item.id, item])).values());
                const needFetch = resolvedList.filter((m) => /^User #\d+$/.test(String(m.label)) || !m.label);
                if (needFetch.length > 0) {
                    await Promise.all(
                        needFetch.map(async (nf) => {
                            try {
                                const u = await userService.getUserById(Number(nf.id));
                                if (u) {
                                    nf.label = extractName(u, undefined, nf.id);
                                }
                            } catch {
                                // ignore individual user fetch errors
                            }
                        })
                    );
                }

                if (active) {
                    setEngineers(resolvedList);
                }
            } catch (err) {
                console.error("Failed to fetch engineers:", err);
                if (active) setEngineers([]);
            }
        };

        fetchEngineers();
        return () => { active = false; };
    }, [formData.project_id, selectedProjectId]);

    // ── ACTIONS ───────────────────────────────────────────────────
    const [formNotification, setFormNotification] = useState<{ type: 'error' | 'success', message?: string, fields?: string[] } | null>(null);
    const [errors, setErrors] = useState<Record<string, boolean>>({});

    const validateForm = () => {
        const missingFields: string[] = [];
        const newErrors: Record<string, boolean> = {};

        if (!formData.project_id) { missingFields.push("Target Project"); newErrors.project_id = true; }
        if (!formData.inspection_type) { missingFields.push("Inspection Type"); newErrors.inspection_type = true; }
        if (!formData.test_type) { missingFields.push("Test Type"); newErrors.test_type = true; }
        if (formData.result === "" || formData.result === null || formData.result === undefined) { missingFields.push("Result"); newErrors.result = true; }
        if (formData.standard_value === "" || formData.standard_value === null || formData.standard_value === undefined) { missingFields.push("Standard Threshold"); newErrors.standard_value = true; }
        if (!formData.status) { missingFields.push("Status"); newErrors.status = true; }
        if (!formData.engineer_name || !formData.engineer_name.trim()) { missingFields.push("Engineer In-Charge"); newErrors.engineer_name = true; }

        setErrors(newErrors);

        if (missingFields.length > 0) {
            setFormNotification({
                type: 'error',
                message: `Mandatory fields required: ${missingFields.join(", ")}`,
                fields: missingFields
            });
            toast.error(`Please fill all mandatory fields: ${missingFields.join(", ")}`);
            return false;
        }

        setFormNotification(null);
        return true;
    };

    const handleCreateSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!validateForm()) return;

        setIsSubmitting(true);
        try {
            const payload: any = { ...formData, project_id: selectedProjectId || formData.project_id };
            if (selectedFile) payload.report_file = selectedFile;
            await qcService.createQc(payload as any);
            toast.success("QC entry created!");
            setIsNewModalOpen(false);
            resetForm();
            fetchData();
        } catch (err: any) {
            toast.error(err.response?.data?.detail || "Failed to create QC entry");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleUpdateSubmit = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!selectedQc) return;
        if (!validateForm()) return;

        setIsSubmitting(true);
        try {
            const payload: any = { ...formData };
            if (selectedFile) payload.report_file = selectedFile;
            await qcService.updateQc(selectedQc.id, payload as any);
            toast.success("QC entry updated!");
            setIsEditModalOpen(false);
            fetchData();
        } catch (err: any) {
            toast.error(err.response?.data?.detail || "Failed to update");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deleteId) return;
        setIsSubmitting(true);
        try {
            await qcService.deleteQc(deleteId);
            toast.success("QC entry deleted!");
            setQcList(prev => prev.filter(q => q.id !== deleteId));
            setIsDeleteModalOpen(false);
            setDeleteId(null);
        } catch { toast.error("Failed to delete"); } finally { setIsSubmitting(false); }
    };

    const [selectedFilePreview, setSelectedFilePreview] = useState<string>("");
    useEffect(() => {
        if (!selectedFile || !selectedFile.type.startsWith("image/")) {
            setSelectedFilePreview("");
            return;
        }
        const url = URL.createObjectURL(selectedFile);
        setSelectedFilePreview(url);
        return () => URL.revokeObjectURL(url);
    }, [selectedFile]);

    const engineerOptions = useMemo(() => {
        const opts = engineers.map((e) => ({ value: e.id, label: e.label }));
        const curName = (formData.engineer_name || "").trim();
        if (curName && !opts.some((o) => o.label.trim().toLowerCase() === curName.toLowerCase())) {
            opts.unshift({ value: -1, label: curName });
        }
        return opts;
    }, [engineers, formData.engineer_name]);

    const resetForm = () => {
        setErrors({});
        setFormNotification(null);
        setSelectedFile(null);
        setFormData({
            project_id: selectedProjectId || "", task_id: null, dsr_id: null,
            inspection_type: "", test_type: "",
            result: "", standard_value: "", status: "", engineer_name: "", remarks: ""
        });
    };

    // ensure selected file resets with form
    useEffect(() => {
        if (!isNewModalOpen && !isEditModalOpen) setSelectedFile(null);
    }, [isNewModalOpen, isEditModalOpen]);

    const handleViewDetails = async (qc: QcItem) => {
        setViewLoadingId(qc.id);
        try {
            const data = await qcService.getQc(qc.id);
            setSelectedQc(data);
            setIsViewModalOpen(true);
        } catch {
            setSelectedQc(qc);
            setIsViewModalOpen(true);
        } finally { setViewLoadingId(null); }
    };

    // Fetch task and DSR details when viewing a QC entry
    useEffect(() => {
        if (!isViewModalOpen || !selectedQc) {
            setSelectedTaskDetail(null);
            setSelectedDsrDetail(null);
            return;
        }

        (async () => {
            setSelectedTaskDetail(null);
            try {
                if (selectedQc.task_id && selectedQc.project_id) {
                    const task = await projectService.getTask(Number(selectedQc.project_id), Number(selectedQc.task_id));
                    setSelectedTaskDetail(task || null);
                }
            } catch (err) {
                // ignore
            }
        })();

        (async () => {
            setSelectedDsrDetail(null);
            try {
                if (selectedQc.dsr_id) {
                    const dsr = await dsrService.getDsrById(Number(selectedQc.dsr_id));
                    setSelectedDsrDetail(dsr || null);
                }
            } catch (err) {
                // ignore
            }
        })();
    }, [isViewModalOpen, selectedQc]);

    const openEdit = (qc: QcItem) => {
        setSelectedQc(qc);
        setFormData({
            project_id: qc.project_id || selectedProjectId || "",
            task_id: qc.task_id, dsr_id: qc.dsr_id,
            inspection_type: qc.inspection_type, test_type: qc.test_type,
            result: qc.result, standard_value: qc.standard_value,
            status: qc.status, engineer_name: qc.engineer_name,
            remarks: qc.remarks || ""
        });
        setIsEditModalOpen(true);
    };

    // ── COMPUTED ──────────────────────────────────────────────────
    const filteredList = useMemo(() => {
        let data = qcList;
        if (activeStatFilter === "Compliance") data = data.filter(q => q.status === "Pass");
        else if (activeStatFilter === "Failed") data = data.filter(q => q.status === "Fail");

        const term = searchTerm.toLowerCase();
        data = data.filter(q =>
            !term ||
            q.engineer_name.toLowerCase().includes(term) ||
            q.test_type.toLowerCase().includes(term) ||
            q.inspection_type.toLowerCase().includes(term) ||
            q.status.toLowerCase().includes(term) ||
            (q.remarks || "").toLowerCase().includes(term) ||
            String(q.id).includes(term)
        ).filter(q =>
            (filterType === "All" || q.inspection_type?.toLowerCase() === filterType.toLowerCase()) &&
            (filterStatus === "All" || q.status?.toLowerCase() === filterStatus.toLowerCase())
        );

        return data.sort((a, b) => sortOrder === "latest" ? Number(b.id) - Number(a.id) : Number(a.id) - Number(b.id));
    }, [qcList, searchTerm, filterType, filterStatus, activeStatFilter, sortOrder]);

    const breakdown = useMemo(() => {
        const groups: Record<string, { total: number; passed: number; failed: number }> = {};
        filteredList.forEach(q => {
            if (!groups[q.test_type]) groups[q.test_type] = { total: 0, passed: 0, failed: 0 };
            groups[q.test_type].total++;
            if (q.status === "Pass") groups[q.test_type].passed++;
            else groups[q.test_type].failed++;
        });
        return Object.entries(groups).map(([type, d]) => ({ type, ...d, passRate: Math.round((d.passed / d.total) * 100) + "%" }));
    }, [filteredList]);

    const paginatedList = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return filteredList.slice(start, start + itemsPerPage);
    }, [filteredList, currentPage, itemsPerPage]);

    const stats = useMemo(() => {
        const total = filteredList.length;
        const passed = filteredList.filter(q => q.status === "Pass").length;
        const failed = filteredList.filter(q => q.status === "Fail").length;
        return {
            total, passed, failed,
            compliance: Math.round((passed / (total || 1)) * 100)
        };
    }, [filteredList]);

    const statusBadge: Record<string, string> = {
        Pass: "bg-emerald-100 text-emerald-600",
        Fail: "bg-rose-100 text-rose-600",
    };

    const inputCls = "w-full px-4 py-2.5 bg-white border-2 border-slate-300 rounded-xl text-sm text-slate-800 font-semibold outline-none focus:ring-4 focus:ring-primary/10 focus:border-primary hover:border-slate-400 transition-all shadow-sm";
    const labelCls = "block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 ml-1";

    const tabs = [
        { id: "inspections", label: "Inspection" },
        { id: "reports", label: "Test Reports" },
    ];

    return (
        <>
            <Navbar
                title="Quality Control (QC)"
                breadcrumb={["Manager", "Quality Control", activeTab === "inspections" ? "Inspection" : "Test Reports"]}
            />

            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
                {/* ── Header ── */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary border border-primary/20">
                            <ShieldCheck className="w-7 h-7" />
                        </div>
                        <div>
                            <h1 className="inline-block text-2xl font-extrabold text-slate-900 tracking-tight bg-blue-50/70 border-l-4 border-primary px-3 py-1 rounded-r-lg mb-1">QC Inspection Ledger</h1>
                            <p className="text-slate-500 text-sm">Historical record of site inspections and material quality audits.</p>
                        </div>
                    </div>
                    <div className="flex flex-col md:flex-row items-end gap-4">
                        <ProjectSelector variant="page" />
                        {activeTab !== "reports" && (
                            <div className="flex flex-wrap gap-2">
                                <button
                                    onClick={() => { resetForm(); setIsNewModalOpen(true); }}
                                    className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all font-inter"
                                >
                                    <Plus className="w-4 h-4" /> Log QC Entry
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* ── Stat Cards ── */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                    {[
                        { title: "Total Audits", value: stats.total.toString(), sub: "Verified Logs", accent: "text-slate-800", status: "All" },
                        { title: "Pass Tests", value: stats.passed.toString(), sub: "Compliance", accent: "text-emerald-500", status: "Compliance" },
                        { title: "Failed Tests", value: stats.failed.toString(), sub: "Non-Compliant", accent: "text-rose-500", status: "Failed" },
                        { title: "Audit Momentum", value: `${stats.compliance}%`, sub: "Overall Pass Percentage", accent: "text-blue-500", status: "Momentum" },
                    ].map(s => (
                        <div key={s.title} onClick={() => setActiveStatFilter(s.status as any)}
                            className="bg-white rounded-xl p-5 shadow-sm border border-slate-100 hover:shadow-md cursor-pointer active:scale-95 hover:border-primary/20 transition-all group">
                            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1 group-hover:text-primary">{s.title}</p>
                            <p className={`text-2xl font-bold ${s.accent}`}>{s.value}</p>
                            <p className="text-[10px] text-slate-400 mt-1.5 font-medium">{s.sub}</p>
                        </div>
                    ))}
                </div>

                {/* ── Tab Nav ── */}
                <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm w-fit mb-6 max-w-full overflow-x-auto scrollbar-none">
                    {tabs.map(t => (
                        <button key={t.id} onClick={() => navigate(`/manager/quality/${t.id}`)}
                            className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === t.id ? "bg-slate-100 text-slate-800 shadow-sm" : "text-slate-500 hover:bg-slate-50"}`}>
                            {t.label}
                        </button>
                    ))}
                </div>

                {/* ── Inspections Tab ── */}
                {activeTab === "inspections" && (
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6">
                        <div className="p-4 border-b border-slate-50 flex flex-col lg:flex-row lg:items-center gap-4">
                            <div className="relative flex-1 max-w-md">
                                <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input type="text" placeholder="Search by test description or auditor..." value={searchTerm}
                                    onChange={e => setSearchTerm(e.target.value)}
                                    className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 font-bold" />
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                                <select value={filterType} onChange={e => setFilterType(e.target.value)}
                                    className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-600 outline-none shadow-sm">
                                    <option value="All">All Types</option>
                                    {INSPECTION_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                </select>
                                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                                    className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-600 outline-none shadow-sm">
                                    <option value="All">All Status</option>
                                    <option value="Pass">Pass</option>
                                    <option value="Fail">Fail</option>
                                </select>
                                {activeStatFilter !== "All" && (
                                    <button onClick={() => setActiveStatFilter("All")} className="p-2 text-slate-400 hover:text-rose-500 transition-colors bg-white border border-slate-200 rounded-xl shadow-sm">
                                        <RotateCcw className="w-4 h-4" />
                                    </button>
                                )}
                                <select value={sortOrder} onChange={e => setSortOrder(e.target.value as any)}
                                    className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-600 outline-none shadow-sm">
                                    <option value="latest">Latest First</option>
                                    <option value="oldest">Oldest First</option>
                                </select>
                            </div>
                        </div>

                        <div className="overflow-auto">
                            {isLoading ? (
                                <div className="p-20 text-center text-slate-400">
                                    <div className="inline-block w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4" />
                                    <p className="text-[10px] font-bold uppercase tracking-widest">Syncing quality logs...</p>
                                </div>
                            ) : (
                                <table className="w-full text-left min-w-[900px]">
                                    <thead className="bg-slate-100 border-b border-slate-200">
                                        <tr className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200">
                                            <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Inspection Type</th>
                                            <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Project</th>
                                            <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Test Type</th>
                                            <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Remarks</th>
                                            <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Status</th>
                                            <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Result</th>
                                            <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Standard Value</th>
                                            <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Auditor</th>
                                            <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Photo</th>
                                            <th className="px-6 py-4 text-right font-extrabold text-slate-900 font-inter whitespace-nowrap">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50">
                                        {paginatedList.length > 0 ? paginatedList.map(qc => (
                                            <tr key={qc.id} className="hover:bg-slate-50/50 transition-colors group">
                                                <td className="px-6 py-4">
                                                    <span className="text-sm font-bold text-slate-800">{qc.inspection_type}</span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className="text-xs font-bold text-slate-700">
                                                        {assignedProjects.find((p: any) => p.id === qc.project_id)?.project_name || `Project #${qc.project_id}`}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className="text-xs font-bold text-slate-700">{qc.test_type || "—"}</span>
                                                </td>
                                                <td className="px-6 py-4 max-w-[240px]">
                                                    <span className="text-xs font-medium text-slate-600 line-clamp-2" title={qc.remarks || ""}>
                                                        {qc.remarks || "—"}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className={`px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest border ${statusBadge[qc.status] || "bg-slate-100 text-slate-500"}`}>
                                                        {qc.status}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <span className="text-xs font-bold text-slate-800 font-inter">
                                                        {qc.result !== undefined && qc.result !== null && String(qc.result) !== "" ? qc.result : "—"}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    <span className="text-xs font-semibold text-slate-600 font-inter">
                                                        {qc.standard_value !== undefined && qc.standard_value !== null && String(qc.standard_value) !== "" ? qc.standard_value : "—"}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-2">
                                                        <User className="w-3.5 h-3.5 text-slate-400" />
                                                        <p className="text-[10px] font-bold text-slate-800 uppercase tracking-widest">{qc.engineer_name}</p>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    {(() => {
                                                        const mediaFiles = extractQcMediaFiles(qc);
                                                        if (mediaFiles.length === 0) {
                                                            return <span className="text-xs font-semibold text-slate-400 font-inter">—</span>;
                                                        }
                                                        const first = mediaFiles[0];
                                                        return (
                                                            <div className="flex items-center gap-2">
                                                                {first.isImage ? (
                                                                    <a
                                                                        href={first.url}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        title={first.name}
                                                                        className="inline-flex items-center gap-1.5 group"
                                                                    >
                                                                        <img
                                                                            src={first.url}
                                                                            alt="QC Photo"
                                                                            className="w-10 h-10 object-cover rounded-lg border border-slate-200 bg-slate-50 shadow-sm group-hover:scale-105 transition-transform"
                                                                            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                                                                        />
                                                                    </a>
                                                                ) : (
                                                                    <a
                                                                        href={first.url}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 transition-colors w-fit"
                                                                        title={first.name}
                                                                    >
                                                                        <FileText className="w-3.5 h-3.5 shrink-0" />
                                                                        <span>{first.isPdf ? "View PDF" : "View Photo"}</span>
                                                                    </a>
                                                                )}
                                                                {mediaFiles.length > 1 && (
                                                                    <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                                                                        +{mediaFiles.length - 1}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        );
                                                    })()}
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button onClick={() => handleViewDetails(qc)} disabled={viewLoadingId === qc.id}
                                                            className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all">
                                                            {viewLoadingId === qc.id ? <div className="w-4 h-4 border-2 border-primary/20 border-t-primary rounded-full animate-spin" /> : <Eye className="w-4 h-4" />}
                                                        </button>
                                                        <button onClick={() => openEdit(qc)} className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all">
                                                            <Edit2 className="w-4 h-4" />
                                                        </button>
                                                        <button onClick={() => { setDeleteId(qc.id); setIsDeleteModalOpen(true); }}
                                                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all">
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        )) : (
                                            <tr>
                                                <td colSpan={10} className="px-6 py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                                                    No quality audits found.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            )}
                        </div>

                        {/* Pagination */}
                        {!isLoading && (
                            <Pagination
                                currentPage={Math.max(0, currentPage - 1)}
                                totalItems={filteredList.length}
                                pageSize={itemsPerPage}
                                onPageChange={(page) => setCurrentPage(page + 1)}
                                label="Audits"
                            />
                        )}
                    </div>
                )}

                {/* ── Test Reports Tab ── */}
                {activeTab === "reports" && (
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                        <div className="p-4 bg-slate-50/80 border-b border-slate-200">
                            <h3 className="inline-block text-sm font-extrabold text-slate-900 uppercase tracking-wider bg-blue-50/80 border-l-4 border-primary px-2.5 py-0.5 rounded-r">Test Protocol Breakdown</h3>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-left">
                                <thead className="bg-slate-100 border-b border-slate-200">
                                    <tr className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200">
                                        <th className="px-6 py-4 font-extrabold text-slate-900">Test Protocol</th>
                                        <th className="px-6 py-4 text-center font-extrabold text-slate-900">Sample Count</th>
                                        <th className="px-6 py-4 text-center font-extrabold text-slate-900">Compliant</th>
                                        <th className="px-6 py-4 text-center font-extrabold text-slate-900">Non-Compliant</th>
                                        <th className="px-6 py-4 text-right font-extrabold text-slate-900">Pass Rate</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50">
                                    {breakdown.slice(breakdownPage * itemsPerPage, (breakdownPage + 1) * itemsPerPage).map((row, idx) => (
                                        <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                                            <td className="px-6 py-4 text-sm font-bold text-slate-800">{row.type}</td>
                                            <td className="px-6 py-4 text-center text-sm text-slate-600">{row.total}</td>
                                            <td className="px-6 py-4 text-center">
                                                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-600 rounded-lg text-[10px] font-bold uppercase tracking-widest">{row.passed}</span>
                                            </td>
                                            <td className="px-6 py-4 text-center">
                                                <span className="px-2.5 py-1 bg-rose-50 text-rose-600 rounded-lg text-[10px] font-bold uppercase tracking-widest">{row.failed}</span>
                                            </td>
                                            <td className="px-6 py-4 text-right text-sm font-bold text-primary">{row.passRate}</td>
                                        </tr>
                                    ))}
                                    {breakdown.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="px-6 py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                                                No test data available.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <Pagination
                            currentPage={breakdownPage}
                            totalItems={breakdown.length}
                            pageSize={itemsPerPage}
                            onPageChange={setBreakdownPage}
                            label="Protocols"
                        />
                    </div>
                )}
            </PageTransition>

            {/* ── Create / Edit Modal ── */}
            <Modal
                isOpen={isNewModalOpen || isEditModalOpen}
                onClose={() => { setIsNewModalOpen(false); setIsEditModalOpen(false); resetForm(); }}
                title={isEditModalOpen ? "Modify QC Inspection" : "Log QC Entry"}
                maxWidth="max-w-2xl"
                footer={
                    <>
                        <button type="button" onClick={() => { setIsNewModalOpen(false); setIsEditModalOpen(false); resetForm(); }}
                            disabled={isSubmitting} className="px-6 py-2.5 text-sm font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-700 border border-rose-200 rounded-xl transition-all shadow-sm active:scale-95 disabled:opacity-50">
                            Cancel
                        </button>
                        <button type="button" onClick={isEditModalOpen ? handleUpdateSubmit : handleCreateSubmit}
                            disabled={isSubmitting}
                            className={`px-8 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all flex items-center gap-2 ${isSubmitting ? "opacity-70 cursor-not-allowed" : "active:scale-95"}`}>
                            {isSubmitting ? "Syncing..." : (isEditModalOpen ? "Save Changes" : "Save Entry")}
                        </button>
                    </>
                }
            >
                <form className="space-y-6 p-2" onSubmit={isEditModalOpen ? handleUpdateSubmit : handleCreateSubmit}>
                    {/* Inline Validation Error Banner */}
                    {formNotification && formNotification.type === 'error' && (
                        <div className="flex items-start gap-3 px-4 py-3 mb-4 rounded-xl bg-red-50 border border-red-200">
                            <svg className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                            </svg>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-bold text-red-600">Validation Error</p>
                                <p className="text-xs text-red-500 mt-0.5">
                                    Mandatory fields required: {(formNotification.fields || []).join(', ')}
                                </p>
                            </div>
                            <button type="button" onClick={() => setFormNotification(null)} className="text-red-300 hover:text-red-500 text-base leading-none transition-colors">×</button>
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="md:col-span-2">
                            <label className={labelCls}>Target Project <span className="text-rose-500">*</span></label>
                            <select
                                value={formData.project_id}
                                onChange={e => {
                                    setFormData(p => ({ ...p, project_id: Number(e.target.value) }));
                                    if (errors.project_id) setErrors(prev => ({ ...prev, project_id: false }));
                                }}
                                className={`${inputCls} ${errors.project_id ? "!border-rose-500 !bg-rose-50 ring-2 ring-rose-200" : ""}`}
                            >
                                <option value="">Select Project</option>
                                {assignedProjects.map(p => (
                                    <option key={p.id} value={p.id}>{p.project_name}</option>
                                ))}
                            </select>
                            {errors.project_id && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>}
                        </div>
                        <div>
                            <label className={labelCls}>Inspection Type <span className="text-rose-500">*</span></label>
                            <select
                                value={formData.inspection_type}
                                onChange={e => {
                                    setFormData(p => ({ ...p, inspection_type: e.target.value }));
                                    if (errors.inspection_type) setErrors(prev => ({ ...prev, inspection_type: false }));
                                }}
                                className={`${inputCls} ${errors.inspection_type ? "!border-rose-500 !bg-rose-50 ring-2 ring-rose-200" : ""}`}
                            >
                                <option value="">-- Select inspection type --</option>
                                {INSPECTION_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                            </select>
                            {errors.inspection_type && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>}
                        </div>
                        <div>
                            <label className={labelCls}>Test Type <span className="text-rose-500">*</span></label>
                            <select
                                value={formData.test_type}
                                onChange={e => {
                                    setFormData(p => ({ ...p, test_type: e.target.value }));
                                    if (errors.test_type) setErrors(prev => ({ ...prev, test_type: false }));
                                }}
                                className={`${inputCls} ${errors.test_type ? "!border-rose-500 !bg-rose-50 ring-2 ring-rose-200" : ""}`}
                            >
                                <option value="">-- Select test type --</option>
                                {TEST_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                            </select>
                            {errors.test_type && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>}
                        </div>
                        <div>
                            <label className={labelCls}>Result <span className="text-rose-500">*</span></label>
                            <input
                                type="number"
                                value={formData.result}
                                onChange={e => {
                                    setFormData(p => ({ ...p, result: e.target.value as any }));
                                    if (errors.result) setErrors(prev => ({ ...prev, result: false }));
                                }}
                                placeholder="e.g. 28"
                                className={`${inputCls} ${errors.result ? "!border-rose-500 !bg-rose-50 ring-2 ring-rose-200" : ""}`}
                            />
                            {errors.result && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>}
                        </div>
                        <div>
                            <label className={labelCls}>Standard Threshold <span className="text-rose-500">*</span></label>
                            <input
                                type="number"
                                value={formData.standard_value}
                                onChange={e => {
                                    setFormData(p => ({ ...p, standard_value: e.target.value as any }));
                                    if (errors.standard_value) setErrors(prev => ({ ...prev, standard_value: false }));
                                }}
                                placeholder="e.g. 25"
                                className={`${inputCls} ${errors.standard_value ? "!border-rose-500 !bg-rose-50 ring-2 ring-rose-200" : ""}`}
                                required
                            />
                            {errors.standard_value && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>}
                        </div>
                        <div>
                            <label className={labelCls}>Task Name</label>
                            <CustomDropdown
                                value={formData.task_id}
                                onChange={val => setFormData(p => ({ ...p, task_id: val }))}
                                options={tasks.map(t => ({ value: t.id, label: t.title }))}
                                placeholder="Select Task (optional)"
                                inputCls={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>DSR</label>
                            <CustomDropdown
                                value={formData.dsr_id}
                                onChange={val => setFormData(p => ({ ...p, dsr_id: val }))}
                                options={dsrs.map(d => ({ value: d.id, label: d.label }))}
                                placeholder="Select DSR (optional)"
                                inputCls={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>Status <span className="text-rose-500">*</span></label>
                            <select
                                value={formData.status}
                                onChange={e => {
                                    setFormData(p => ({ ...p, status: e.target.value }));
                                    if (errors.status) setErrors(prev => ({ ...prev, status: false }));
                                }}
                                className={`${inputCls} ${errors.status ? "!border-rose-500 !bg-rose-50 ring-2 ring-rose-200" : ""}`}
                                required
                            >
                                <option value="">-- Select status --</option>
                                <option value="Pass">Pass</option>
                                <option value="Fail">Fail</option>
                            </select>
                            {errors.status && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>}
                        </div>
                        <div>
                            <label className={labelCls}>Engineer In-Charge <span className="text-rose-500">*</span></label>
                            <div className={errors.engineer_name ? "border-2 border-rose-500 rounded-xl bg-rose-50 p-0.5" : ""}>
                                <CustomDropdown
                                    value={engineerOptions.find(e => e.label.trim().toLowerCase() === (formData.engineer_name || "").trim().toLowerCase())?.value || null}
                                    onChange={val => {
                                        const eng = engineerOptions.find(e => e.value === val);
                                        setFormData(p => ({ ...p, engineer_name: eng ? eng.label : "" }));
                                        if (errors.engineer_name) setErrors(prev => ({ ...prev, engineer_name: false }));
                                    }}
                                    options={engineerOptions}
                                    placeholder="Select Engineer"
                                    inputCls={inputCls}
                                />
                            </div>
                            {errors.engineer_name && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>}
                            <input type="hidden" value={formData.engineer_name || ""} required aria-hidden="false" />
                        </div>
                        <div className="md:col-span-2">
                            <label className={labelCls}>Remarks</label>
                            <textarea value={formData.remarks} onChange={e => setFormData(p => ({ ...p, remarks: e.target.value }))} placeholder="Additional observations..." rows={3} className={inputCls + " resize-none"} />
                        </div>
                        <div className="md:col-span-2 space-y-2.5">
                            <label className={labelCls}>Photo</label>
                            <div className="flex flex-wrap items-center gap-3">
                                <input
                                    type="file"
                                    id="manager_report_file"
                                    accept="image/*,application/pdf"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                            toast.success(`Selected: ${file.name}`);
                                            setSelectedFile(file);
                                            setFormData(p => ({ ...p, report_file: file.name } as any));
                                        }
                                    }}
                                />
                                <label htmlFor="manager_report_file" className="px-5 py-2.5 bg-white text-slate-700 text-sm font-bold rounded-xl cursor-pointer hover:bg-slate-50 transition-colors border-2 border-slate-300 hover:border-slate-400 font-inter shadow-sm flex items-center justify-center">
                                    Choose Photo / File
                                </label>
                                <span className="text-sm text-slate-500 font-medium truncate max-w-[240px]">
                                    {(formData as any).report_file || (selectedFile ? selectedFile.name : (isEditModalOpen && selectedQc ? (extractQcMediaFiles(selectedQc)[0]?.name || "No photo chosen") : "No photo chosen"))}
                                </span>
                                {(selectedFile || (formData as any).report_file) && (
                                    <button type="button" onClick={() => { setSelectedFile(null); setFormData(p => ({ ...p, report_file: "" } as any)); }} className="p-1.5 hover:bg-rose-100 rounded-lg transition-colors text-rose-600">
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                            {selectedFilePreview ? (
                                <div className="mt-2 inline-block">
                                    <img src={selectedFilePreview} alt="Selected Photo Preview" className="h-24 w-auto max-w-full object-contain rounded-xl border border-slate-200 bg-slate-50 p-1" />
                                </div>
                            ) : isEditModalOpen && selectedQc && !selectedFile ? (
                                (() => {
                                    const existingImg = extractQcMediaFiles(selectedQc).find(f => f.isImage);
                                    if (!existingImg) return null;
                                    return (
                                        <div className="mt-2 inline-block">
                                            <img src={existingImg.url} alt="Existing QC Photo" className="h-24 w-auto max-w-full object-contain rounded-xl border border-slate-200 bg-slate-50 p-1" />
                                        </div>
                                    );
                                })()
                            ) : null}
                        </div>
                    </div>
                </form>
            </Modal>

            {/* ── View Modal ── */}
            <Modal
                isOpen={isViewModalOpen}
                onClose={() => setIsViewModalOpen(false)}
                title="QC Intelligence Insight"
                maxWidth="max-w-xl"
            >
                {selectedQc && (
                    <div className="p-6 font-inter">
                        <div className="bg-primary rounded-xl p-8 mb-8 text-white shadow-2xl relative overflow-hidden font-inter">
                            <div className="absolute top-0 right-0 w-40 h-40 bg-white/10 rounded-full -mr-20 -mt-20 blur-3xl" />
                            <div className="relative z-10 flex items-center gap-8 font-inter">
                                <div className="w-24 h-24 bg-white/20 backdrop-blur-xl rounded-xl flex items-center justify-center border border-white/20 shadow-inner font-inter relative">
                                    <span className="text-4xl font-bold font-inter">{selectedQc.test_type ? selectedQc.test_type.charAt(0) : "Q"}</span>
                                    <div className={`absolute -bottom-1 -right-1 w-6 h-6 border-4 border-slate-800 rounded-full animate-pulse ${selectedQc.status === 'Pass' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                                </div>
                                <div className="font-inter">
                                    <div className="flex items-center gap-3 mb-2 font-inter">
                                        <h3 className="text-2xl font-bold tracking-tight font-inter truncate max-w-[200px]">{selectedQc.test_type}</h3>
                                        <span className={`px-2 py-0.5 rounded-lg text-[9px] font-bold uppercase tracking-widest ${selectedQc.status === 'Pass' ? 'bg-emerald-500/20 text-emerald-100' : 'bg-rose-500/20 text-rose-100'}`}>
                                            {selectedQc.status}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-white/60 mb-4 font-inter">
                                        <Mail className="w-3 h-3" />
                                        <span className="text-[10px] font-bold font-inter uppercase tracking-widest">qc.ref-#{selectedQc.id}</span>
                                    </div>
                                    <div className="px-4 py-1.5 bg-white/15 rounded-xl border border-white/10 inline-block font-inter shadow-sm">
                                        <span className="text-[9px] font-bold uppercase tracking-widest font-inter">INSPECTION: {selectedQc.inspection_type}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-8 px-2 mb-10 font-inter">
                            <div className="font-inter">
                                <div className="grid grid-cols-2 gap-x-12 gap-y-6 font-inter">
                                    <div className="font-inter">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Project</p>
                                        <p className="text-sm font-bold text-slate-800 font-inter truncate">{assignedProjects.find(p => p.id === selectedQc.project_id)?.project_name || `Project #${selectedQc.project_id}`}</p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Task</p>
                                        <p className="text-sm font-bold text-slate-800 font-inter truncate" title={selectedTaskDetail?.title || (selectedQc.task_id ? `Task #${selectedQc.task_id}` : "N/A")}>{selectedTaskDetail ? (selectedTaskDetail.title || `Task #${selectedQc.task_id}`) : (selectedQc.task_id ? `Task #${selectedQc.task_id}` : "N/A")}</p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">DSR</p>
                                        <p className="text-sm font-bold text-slate-800 font-inter truncate" title={
                                            selectedQc.dsr_id
                                                 ? (selectedDsrDetail
                                                     ? (selectedDsrDetail.work_done || `DSR #${selectedQc.dsr_id} — ${selectedDsrDetail.report_date || ""}`)
                                                     : dsrs.find(d => Number(d.id) === Number(selectedQc.dsr_id))?.label || `DSR #${selectedQc.dsr_id}`)
                                                 : "N/A"
                                        }>
                                            {selectedQc.dsr_id
                                                ? (selectedDsrDetail
                                                    ? (selectedDsrDetail.work_done || `DSR #${selectedQc.dsr_id} — ${selectedDsrDetail.report_date || ""}`)
                                                    : dsrs.find(d => Number(d.id) === Number(selectedQc.dsr_id))?.label || `DSR #${selectedQc.dsr_id}`)
                                                : "N/A"}
                                        </p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Inspection Type</p>
                                        <p className="text-sm font-bold text-slate-800 font-inter">{selectedQc.inspection_type || "N/A"}</p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Test Type</p>
                                        <p className="text-sm font-bold text-slate-800 font-inter">{selectedQc.test_type || "N/A"}</p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Result</p>
                                        <p className="text-sm font-bold text-slate-800 font-inter">{selectedQc.result !== undefined && selectedQc.result !== null ? String(selectedQc.result) : "N/A"}</p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Standard Value</p>
                                        <p className="text-sm font-bold text-slate-800 font-inter">{selectedQc.standard_value !== undefined && selectedQc.standard_value !== null ? String(selectedQc.standard_value) : "N/A"}</p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Status</p>
                                        <p className={`text-sm font-bold font-inter ${selectedQc.status === 'Pass' ? 'text-emerald-500' : 'text-rose-500'}`}>
                                            {selectedQc.status || "N/A"}
                                        </p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Engineer Name</p>
                                        <p className="text-sm font-bold text-slate-800 font-inter truncate" title={selectedQc.engineer_name}>{selectedQc.engineer_name || 'N/A'}</p>
                                    </div>
                                    <div className="font-inter col-span-2">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Remarks</p>
                                        <p className="text-sm font-medium text-slate-600 font-inter whitespace-pre-wrap">{selectedQc.remarks || 'N/A'}</p>
                                    </div>
                                    <div className="font-inter col-span-2">
                                        <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-2 font-inter">Photo</p>
                                        {(() => {
                                            const mediaFiles = extractQcMediaFiles(selectedQc);
                                            if (mediaFiles.length === 0) {
                                                return <span className="text-sm font-medium text-slate-600 font-inter">N/A</span>;
                                            }
                                            return (
                                                <div className="flex flex-col gap-3">
                                                    {mediaFiles.map((file, idx) => (
                                                        <div key={idx} className="flex flex-col gap-2">
                                                            {file.isImage && (
                                                                <img
                                                                    src={file.url}
                                                                    alt={`QC Photo ${idx + 1}`}
                                                                    className="w-full max-h-72 object-contain rounded-xl border border-slate-200 bg-slate-50"
                                                                />
                                                            )}
                                                            <a
                                                                href={file.url}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                className="text-sm font-bold text-primary hover:underline font-inter inline-flex items-center gap-1.5 w-fit bg-primary/5 px-3 py-1.5 rounded-lg"
                                                            >
                                                                <Eye className="w-4 h-4" />
                                                                {file.isImage ? `Open Photo ${mediaFiles.length > 1 ? idx + 1 : ""} Full Size` : `View Attached Report ${mediaFiles.length > 1 ? idx + 1 : ""}`}
                                                            </a>
                                                        </div>
                                                    ))}
                                                </div>
                                            );
                                        })()}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <button
                            onClick={() => setIsViewModalOpen(false)}
                            className="w-full py-4 bg-primary text-white rounded-xl text-xs font-bold transition-all shadow-xl shadow-primary/20 active:scale-95 font-inter"
                        >
                            Close
                        </button>
                    </div>
                )}
            </Modal>

            {/* ── Delete Confirm ── */}
            <ConfirmModal isOpen={isDeleteModalOpen} onClose={() => setIsDeleteModalOpen(false)} onConfirm={handleDeleteConfirm}
                title="Delete QC Entry" message="Are you sure you want to delete this QC entry? This action cannot be undone." confirmText="Delete" type="danger" />
        </>
    );
};

// ── Custom Dropdown (always opens downward) ───────────────────────────────────
const CustomDropdown: React.FC<{
    value: number | null;
    onChange: (val: number | null) => void;
    options: { value: number; label: string }[];
    placeholder: string;
    inputCls: string;
}> = ({ value, onChange, options, placeholder, inputCls }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    const selectedLabel = options.find(o => o.value === value)?.label || placeholder;

    return (
        <div ref={ref} className="relative">
            <button
                type="button"
                onClick={() => setOpen(o => !o)}
                className={inputCls + " flex items-center justify-between text-left " + (value ? "text-slate-800" : "text-slate-400")}
            >
                <span className="truncate">{selectedLabel}</span>
                <ChevronDown className={`w-4 h-4 shrink-0 ml-2 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
                <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-48 overflow-y-auto">
                    <div
                        className="px-4 py-2.5 text-sm text-slate-400 hover:bg-slate-50 cursor-pointer"
                        onClick={() => { onChange(null); setOpen(false); }}
                    >
                        {placeholder}
                    </div>
                    {options.map(o => (
                        <div
                            key={o.value}
                            className={`px-4 py-2.5 text-sm cursor-pointer hover:bg-primary/5 truncate ${value === o.value ? "bg-primary/10 text-primary font-bold" : "text-slate-700"}`}
                            onClick={() => { onChange(o.value); setOpen(false); }}
                        >
                            {o.label}
                        </div>
                    ))}
                    {options.length === 0 && (
                        <div className="px-4 py-3 text-xs text-slate-400 text-center">No options available</div>
                    )}
                </div>
            )}
        </div>
    );
};

export default ManagerQualityPage;
