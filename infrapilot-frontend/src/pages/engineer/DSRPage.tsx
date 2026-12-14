import { useState, useEffect, useCallback, useMemo } from "react";
import Navbar from "../../components/common/Navbar";
import PageTransition from "../../components/common/PageTransition";
import NewDSREntryModal from "../../components/dashboard/NewDSREntryModal";
import EditDSRModal from "../../components/dashboard/EditDSRModal";
import DPRDetailModal from "../../components/dsr/DPRDetailModal";
import DsrRecordDetailsModal from "../../components/dsr/DsrRecordDetailsModal";
import ConfirmModal from "../../components/common/ConfirmModal";
import toast from "react-hot-toast";
import {
    Activity,
    Search,
    ClipboardList,
    ShieldCheck,
    Edit2,
    Eye,
    Loader2,
    MapPin,
    AlertCircle,
    Briefcase,
    Image as ImageIcon,
    RotateCcw,
    FileDown,
    CheckCircle,
    Trash2
} from "lucide-react";
import Pagination from "../../components/common/Pagination";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from "recharts";

import { dsrService } from "../../services/dsrService";
import { reportService } from "../../services/reportService";
import { useProject } from "../../context/ProjectContext";
import { sitePhotoService } from "../../services/sitePhotoService";
import { projectService } from "../../services/projectService";
import { contractorService } from "../../services/contractorService";
import { userService } from "../../services/userService";
import { formatApiDetail } from "../../utils/apiError";
import type { DsrItem, DprFullReport, LabourTrend, ContractorAnalytics, IssueAnalytics } from "../../types/dsr";

// ─── Helpers ──────────────────────────────────────────────────────────────────
const statusBadge: Record<string, string> = {
    Draft: "bg-slate-100 text-slate-500",
    Submitted: "bg-blue-100 text-primary",
    Checked: "bg-indigo-100 text-indigo-700",
    Approved: "bg-emerald-100 text-success",
    Verified: "bg-emerald-100 text-success",
    Rejected: "bg-red-100 text-red-600",
};


const DSRPage = () => {
    const [dsrList, setDsrList] = useState<DsrItem[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const { selectedProjectId } = useProject();
    const projectId = selectedProjectId || 0;

    // Filter state for StatCards
    const [activeStatFilter, setActiveStatFilter] = useState<"All" | "Draft" | "Submitted" | "Checked" | "Approved">("All");
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(10);

    // Modal States
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [selectedDsr, setSelectedDsr] = useState<DsrItem | null>(null);
    const [selectedDsrDetails, setSelectedDsrDetails] = useState<DsrItem | null>(null);
    const [detailsLoadingId, setDetailsLoadingId] = useState<number | null>(null);
    const [selectedFullReport, setSelectedFullReport] = useState<DprFullReport | null>(null);
    const [loadingId, setLoadingId] = useState<number | null>(null);
    const [dsrToDelete, setDsrToDelete] = useState<number | null>(null);
    const [isDeletingDsr, setIsDeletingDsr] = useState(false);
    const [photoToDelete, setPhotoToDelete] = useState<number | null>(null);
    const [isDeletingPhoto, setIsDeletingPhoto] = useState(false);
    const [activeListPhotoPopup, setActiveListPhotoPopup] = useState<{ dsrId: number; photo: { id: number; url: string } } | null>(null);

    // Layout State
    const [activeTab, setActiveTab] = useState<"list" | "analytics">("list");

    // Analytics State
    const [labourTrend, setLabourTrend] = useState<LabourTrend[]>([]);
    const [contractorAnalytics, setContractorAnalytics] = useState<ContractorAnalytics[]>([]);
    const [issueAnalytics, setIssueAnalytics] = useState<IssueAnalytics | null>(null);

    // Tasks lookup map: task_id → task title
    const [tasksMap, setTasksMap] = useState<Record<number, string>>({});

    // ─── Export Filter State ───────────────────────────────────────────────────
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [exportFilters, setExportFilters] = useState({ start_date: "", end_date: "", contractor_name: "" });
    const [isExporting, setIsExporting] = useState(false);

    const handleExport = async () => {
        setIsExporting(true);
        const toastId = toast.loading("Generating Excel report...");
        try {
            const params: { start_date?: string; end_date?: string; contractor_name?: string } = {};
            if (exportFilters.start_date) params.start_date = exportFilters.start_date;
            if (exportFilters.end_date) params.end_date = exportFilters.end_date;
            if (exportFilters.contractor_name.trim()) params.contractor_name = exportFilters.contractor_name.trim();
            await dsrService.exportDsrExcel(projectId || 0, params);
            toast.success("Excel report exported!", { id: toastId });
            setIsExportModalOpen(false);
        } catch (err: any) {
            console.error("DSR Export failed:", err);
            if (err.response?.status === 404) {
                toast.error("No DSR records found for selected filters.", { id: toastId });
            } else {
                toast.error("Export failed", { id: toastId });
            }
        } finally {
            setIsExporting(false);
        }
    };
    // ──────────────────────────────────────────────────────────────────────────

    // ─── PDF Export State ──────────────────────────────────────────────────────
    const [isPdfExportModalOpen, setIsPdfExportModalOpen] = useState(false);
    const [pdfExportDate, setPdfExportDate] = useState("");
    const [isPdfExporting, setIsPdfExporting] = useState(false);

    const handlePdfExport = async () => {
        if (!pdfExportDate) {
            toast.error("Please select a report date");
            return;
        }
        setIsPdfExporting(true);
        const toastId = toast.loading("Generating PDF report...");
        try {
            const blob = await reportService.exportDailyPDF(projectId || 0, pdfExportDate);
            const url = window.URL.createObjectURL(new Blob([blob]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `DSR_Report_${pdfExportDate}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            toast.success("PDF report exported!", { id: toastId });
            setIsPdfExportModalOpen(false);
        } catch (err: any) {
            console.error("PDF Export failed:", err);
            toast.error("Export failed", { id: toastId });
        } finally {
            setIsPdfExporting(false);
        }
    };
    useEffect(() => {
        const preventScroll = (e: Event) => {
            e.preventDefault();
        };

        if (isExportModalOpen || isPdfExportModalOpen) {
            document.addEventListener('wheel', preventScroll, { passive: false });
            document.addEventListener('touchmove', preventScroll, { passive: false });
        } else {
            document.removeEventListener('wheel', preventScroll);
            document.removeEventListener('touchmove', preventScroll);
        }

        return () => {
            document.removeEventListener('wheel', preventScroll);
            document.removeEventListener('touchmove', preventScroll);
        };
    }, [isExportModalOpen, isPdfExportModalOpen]);

    const fetchDsr = useCallback(async () => {
        if (!projectId) return;
        setIsLoading(true);
        try {
            const response = await dsrService.getDsrByProject(projectId, {
                limit: 100,
                offset: 0
            });
            const rawItems = Array.isArray(response) ? response : (Array.isArray(response?.items) ? response.items : []);
            // Strictly enforce project isolation on the frontend
            const apiData = rawItems.filter((item: any) => Number(item.project_id) === Number(projectId));

            const itemsWithPhotos = apiData.map((item: any) => {
                let photos: any[] = [];
                if (item.photos && Array.isArray(item.photos)) {
                    photos = item.photos.map((p: any) => ({
                        id: p.id,
                        url: p.file_url || p.url || p.photo_url
                    })).filter((p: any) => p.url);
                } else if (item.dsr_image) {
                    photos = [{ id: 0, url: item.dsr_image }];
                }
                return { ...item, photos };
            });

            setDsrList(itemsWithPhotos);

        } catch (error) {
            console.error("Fetch DSR Error:", error);
            toast.error("Failed to sync DSR logs");
        } finally {
            setIsLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        fetchDsr();
    }, [fetchDsr]);

    const fetchAnalytics = useCallback(async () => {
        if (!projectId) return;
        try {
            const startDate = new Date();
            startDate.setFullYear(startDate.getFullYear() - 1);
            const endDate = new Date();

            const [labour, contractor, issues] = await Promise.all([
                dsrService.getLabourTrend(projectId, startDate.toISOString().split('T')[0], endDate.toISOString().split('T')[0]).catch(() => []),
                dsrService.getContractorAnalytics(projectId).catch(() => []),
                dsrService.getIssueAnalytics(projectId).catch(() => null)
            ]);
            setLabourTrend(Array.isArray(labour) ? labour : []);
            setContractorAnalytics(Array.isArray(contractor) ? contractor : []);
            setIssueAnalytics(issues && typeof issues === "object" ? issues : null);
        } catch (e) {
            console.error("Failed to fetch analytics", e);
        }
    }, [projectId]);

    useEffect(() => {
        fetchAnalytics();
    }, [fetchAnalytics]);

    // Fetch tasks and build id→title lookup map
    useEffect(() => {
        if (!projectId) return;
        projectService.getTasks(projectId, { limit: 100 }).then((res: any) => {
            const items: any[] = Array.isArray(res) ? res : (res?.items || []);
            const map: Record<number, string> = {};
            items.forEach((t: any) => {
                const taskId = Number(t.id ?? t.task_id);
                const taskName = t.title || t.task_name || t.name;
                if (taskId > 0 && taskName) map[taskId] = String(taskName);
            });
            setTasksMap(map);
        }).catch(() => { /* non-critical */ });
    }, [projectId]);

    const resolveDsrNames = async (record: DsrItem, fallback?: DsrItem): Promise<DsrItem> => {
        const resolved: DsrItem = { ...fallback, ...record };
        const aliases = resolved as DsrItem & Record<string, unknown>;
        const readBackendName = (value: unknown): string | undefined => {
            if (typeof value === "string") {
                const name = value.trim();
                return name && !/^\d+$/.test(name) ? name : undefined;
            }
            if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
            const person = value as Record<string, unknown>;
            const fullName = [person.first_name, person.last_name]
                .filter((part): part is string => typeof part === "string" && Boolean(part.trim()))
                .join(" ");
            return readBackendName(
                person.full_name || person.name || person.display_name || person.project_name ||
                person.contractor_name || person.task_name || person.title || fullName
            );
        };
        const readBackendId = (value: unknown): number | undefined => {
            const candidate = value && typeof value === "object" && !Array.isArray(value)
                ? (value as Record<string, unknown>).id
                : value;
            const id = Number(candidate);
            return Number.isInteger(id) && id > 0 ? id : undefined;
        };
        resolved.project_name = resolved.project_name || readBackendName(aliases.project);
        resolved.company_name = resolved.company_name || readBackendName(aliases.company);
        resolved.contractor_name = resolved.contractor_name || readBackendName(aliases.contractor);
        resolved.task_name = resolved.task_name || readBackendName(aliases.task);
        resolved.site_engineer_name = resolved.site_engineer_name || readBackendName(aliases.site_engineer);
        resolved.project_manager_name = resolved.project_manager_name || readBackendName(aliases.project_manager);
        resolved.created_by_name =
            resolved.created_by_name || readBackendName(aliases.created_by) || readBackendName(aliases.prepared_by);
        resolved.checked_by_name = resolved.checked_by_name || readBackendName(aliases.checked_by);
        resolved.approved_by_name = resolved.approved_by_name || readBackendName(aliases.approved_by);
        resolved.rejected_by_name = resolved.rejected_by_name || readBackendName(aliases.rejected_by);
        const contractorId = resolved.contractor_id ?? readBackendId(aliases.contractor_id) ?? readBackendId(aliases.contractor);
        const projectPromise =
            !resolved.project_name && resolved.project_id
                ? projectService.getProjectById(resolved.project_id).catch((error) => {
                    console.error("Failed to resolve DSR project name:", error);
                    return null;
                })
                : Promise.resolve(null);
        const contractorsPromise =
            !resolved.contractor_name && contractorId && resolved.project_id
                ? contractorService.getContractorsByProject(resolved.project_id).catch((error) => {
                    console.error("Failed to resolve DSR contractor name:", error);
                    return [];
                })
                : Promise.resolve([]);
        const userNameFields = [
            { id: resolved.site_engineer_id ?? readBackendId(aliases.site_engineer), nameKey: "site_engineer_name" },
            { id: resolved.project_manager_id ?? readBackendId(aliases.project_manager), nameKey: "project_manager_name" },
            { id: resolved.created_by_id ?? readBackendId(aliases.created_by) ?? readBackendId(aliases.prepared_by), nameKey: "created_by_name" },
            { id: resolved.checked_by_id ?? readBackendId(aliases.checked_by), nameKey: "checked_by_name" },
            { id: resolved.approved_by_id ?? readBackendId(aliases.approved_by), nameKey: "approved_by_name" },
            { id: resolved.rejected_by_id ?? readBackendId(aliases.rejected_by), nameKey: "rejected_by_name" },
        ] as const;
        const missingUserIds = Array.from(
            new Set(
                userNameFields
                    .filter(({ id, nameKey }) => id && !resolved[nameKey])
                    .map(({ id }) => Number(id))
            )
        );
        const usersPromise = Promise.allSettled(
            missingUserIds.map((userId) => userService.getUserById(userId))
        );
        const [project, contractors, userResults] = await Promise.all([
            projectPromise,
            contractorsPromise,
            usersPromise,
        ]);
        if (project) {
            resolved.project_name = project.project_name || project.name || project.title || null;
            resolved.company_name = resolved.company_name || project.company_name || null;
        }
        if (contractors.length > 0 && contractorId) {
            const contractor = contractors.find(
                (item) =>
                    Number(item.id) === Number(contractorId) ||
                    item.code === String(contractorId)
            );
            if (contractor?.name) resolved.contractor_name = contractor.name;
        }
        const userNamesById = new Map<number, string>();
        userResults.forEach((result, index) => {
            if (result.status === "fulfilled") {
                const user = result.value;
                const name = user?.full_name || user?.name;
                if (name) userNamesById.set(missingUserIds[index], String(name));
            } else {
                console.error(`Failed to resolve DSR user ${missingUserIds[index]}:`, result.reason);
            }
        });
        userNameFields.forEach(({ id, nameKey }) => {
            if (id && !resolved[nameKey]) {
                resolved[nameKey] = userNamesById.get(Number(id)) || null;
            }
        });
        if (!resolved.task_name && resolved.task_id) {
            resolved.task_name = tasksMap[Number(resolved.task_id)] || null;
        }
        return resolved;
    };

    const handleView = async (id: number) => {
        setLoadingId(id);
        try {
            const [fullResult, detailResult] = await Promise.allSettled([
                dsrService.getDsrFull(id),
                dsrService.getDsrById(id),
            ]);
            const fullReport: DprFullReport | null =
                fullResult.status === "fulfilled" ? fullResult.value : null;
            const latestDsr: DsrItem | null =
                detailResult.status === "fulfilled" ? detailResult.value : null;
            if (fullResult.status === "rejected") {
                console.error("Failed to load full DPR details:", fullResult.reason);
            }
            if (detailResult.status === "rejected") {
                console.error("Failed to load latest DSR details:", detailResult.reason);
            }
            const data: DsrItem | null = latestDsr || fullReport?.dsr || null;

            if (data) {
                const currentDsr = await resolveDsrNames(data, fullReport?.dsr || undefined);
                let photos: any[] = [];
                if (currentDsr.photos && Array.isArray(currentDsr.photos)) {
                    photos = currentDsr.photos.map((p: any) => ({
                        id: p.id,
                        url: p.file_url || p.url || p.photo_url
                    })).filter((p: any) => p.url);
                } else if ((currentDsr as any).dsr_image) {
                    photos = [{ id: 0, url: (currentDsr as any).dsr_image }];
                }
                const normalizedData = { ...currentDsr, photos };
                setSelectedDsr(normalizedData);
                setSelectedFullReport(fullReport ? { ...fullReport, dsr: normalizedData } : null);
            } else {
                const localItem = dsrList.find(item => item.id === id) || null;
                setSelectedDsr(localItem);
                setSelectedFullReport(fullReport);
            }
            setIsDetailOpen(true);
        } catch (error) {
            const localItem = dsrList.find(item => item.id === id);
            if (localItem) {
                setSelectedDsr(localItem);
                setSelectedFullReport(null);
                setIsDetailOpen(true);
            } else {
                toast.error("Failed to load project ledger details");
            }
        } finally {
            setLoadingId(null);
        }
    };

    const handleFetchDsrDetails = async (id: number) => {
        setDetailsLoadingId(id);
        try {
            const details = await dsrService.getDsrById(id);
            setSelectedDsrDetails(await resolveDsrNames(details));
        } catch (error: any) {
            toast.error(formatApiDetail(error?.response?.data?.detail, error?.message || "Failed to fetch DSR details."));
        } finally {
            setDetailsLoadingId(null);
        }
    };

    const handleDeleteDsrConfirm = async () => {
        if (!dsrToDelete) return;
        setIsDeletingDsr(true);
        try {
            await dsrService.deleteDsr(dsrToDelete);
            toast.success("DSR entry deleted successfully");
            setDsrToDelete(null);
            fetchDsr();
        } catch (err: any) {
            toast.error(formatApiDetail(err?.response?.data?.detail, err?.message || "Failed to delete DSR"));
        } finally {
            setIsDeletingDsr(false);
        }
    };

    const handleEdit = async (id: number) => {
        setIsLoading(true);
        try {
            const data = await dsrService.getDsrById(id);
            let photos: any[] = [];
            if (data.photos && Array.isArray(data.photos)) {
                photos = data.photos.map((p: any) => ({
                    id: p.id,
                    url: p.file_url || p.url || p.photo_url
                })).filter((p: any) => p.url);
            } else if ((data as any).dsr_image) {
                photos = [{ id: 0, url: (data as any).dsr_image }];
            }

            setSelectedDsr({ ...data, photos });
            setIsEditOpen(true);
        } catch (error) {
            const localItem = dsrList.find(item => item.id === id);
            if (localItem) {
                setSelectedDsr(localItem);
                setIsEditOpen(true);
            }
        } finally {
            setIsLoading(false);
        }
    };



    const handleDeletePhoto = (photoId: number) => {
        setPhotoToDelete(photoId);
    };

    const handleDeletePhotoConfirm = async () => {
        if (!photoToDelete) return;
        setIsDeletingPhoto(true);
        try {
            await dsrService.deleteDsrPhoto(photoToDelete);
            toast.success("Photo deleted successfully");
            if (selectedDsr && selectedDsr.photos) {
                const updatedPhotos = selectedDsr.photos.filter((p: any) => p.id !== photoToDelete);
                setSelectedDsr({ ...selectedDsr, photos: updatedPhotos });
            }
            setActiveListPhotoPopup(null);
            fetchDsr();
        } catch (error) {
            console.error("Delete photo error", error);
            toast.error("Failed to delete photo");
        } finally {
            setIsDeletingPhoto(false);
            setPhotoToDelete(null);
        }
    };
    const handleSubmitDsr = async (id: number) => {
        const toastId = toast.loading("Submitting report to audit...");
        try {
            await dsrService.submitDsr(id);
            toast.success("DSR submitted for audit!", { id: toastId });
            fetchDsr();
        } catch (err: any) {
            toast.error(formatApiDetail(err?.response?.data?.detail, "Submission failed"), { id: toastId });
        }
    };


    const filteredList = useMemo(() => {
        let data = dsrList;

        // Apply StatCard Filter
        if (activeStatFilter === "Draft") {
            data = data.filter(d => d.status === "Draft");
        } else if (activeStatFilter === "Submitted") {
            data = data.filter(d => d.status === "Submitted");
        } else if (activeStatFilter === "Checked") {
            data = data.filter(d => d.status === "Checked");
        } else if (activeStatFilter === "Approved") {
            data = data.filter(d => d.status === "Approved" || d.status === "Verified");
        }

        return data.filter(dsr => {
            const matchesSearch = (dsr.work_done?.toLowerCase() || "").includes(searchTerm.toLowerCase()) ||
                (dsr.business_id?.toLowerCase() || "").includes(searchTerm.toLowerCase()) ||
                (dsr.site_location?.toLowerCase() || "").includes(searchTerm.toLowerCase());
            const matchesStatus = statusFilter === "All" || dsr.status === statusFilter || (statusFilter === "Approved" && dsr.status === "Verified");
            return matchesSearch && matchesStatus;
        });
    }, [dsrList, searchTerm, statusFilter, activeStatFilter]);

    const stats = useMemo(() => {
        const total = filteredList.length;
        const draftCount = filteredList.filter(d => d.status === "Draft").length;
        const submittedCount = filteredList.filter(d => d.status === "Submitted").length;
        const checkedCount = filteredList.filter(d => d.status === "Checked").length;
        const approvedCount = filteredList.filter(d => d.status === "Approved" || d.status === "Verified").length;
        const totalLabour = filteredList.reduce((sum, d) => sum + (d.total_labour || 0), 0);

        return {
            total,
            draftCount,
            submittedCount,
            checkedCount,
            approvedCount,
            totalLabour
        };
    }, [dsrList, filteredList]);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, statusFilter, activeStatFilter, projectId]);

    const aggregatedLabourTrend = useMemo(() => {
        return labourTrend.map(item => {
            const date = new Date(item.date);
            return {
                date: `${date.toLocaleString('default', { month: 'short' })} ${date.getDate()}`,
                labour: item.labour
            };
        });
    }, [labourTrend]);

    const paginatedList = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return filteredList.slice(start, start + itemsPerPage);
    }, [filteredList, currentPage, itemsPerPage]);


    return (
        <>
            <Navbar title="Daily Site Reports" breadcrumb={["Engineer", "Site Records", "DSR Vault"]} />

            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
                {/* ── Header ──────────────────────────────────────────────── */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                            Project Daily Ledger
                        </h1>
                        <p className="text-slate-500 text-sm">
                            Historical record of activities, labour, and material movements.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={fetchDsr}
                            className="flex items-center gap-2 p-2.5 text-slate-400 hover:text-primary hover:bg-white rounded-xl transition-all border border-slate-100 bg-white/50 shadow-sm active:scale-95"
                            title="Sync Data"
                        >
                            <RotateCcw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
                            <span className="text-sm font-bold">Refresh</span>
                        </button>

                        <button
                            onClick={() => setIsPdfExportModalOpen(true)}
                            className="flex items-center gap-2 px-4 py-2 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-sm font-bold shadow-sm hover:bg-rose-100 transition-all active:scale-95"
                        >
                            <FileDown className="w-4 h-4" />
                            Export PDF
                        </button>
                        <button
                            onClick={() => setIsExportModalOpen(true)}
                            className="flex items-center gap-2 px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-sm font-bold shadow-sm hover:bg-emerald-100 transition-all active:scale-95"
                        >
                            <FileDown className="w-4 h-4" />
                            Export Excel
                        </button>
                        <button
                            onClick={() => setIsCreateOpen(true)}
                            className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95"
                        >
                            New DSR Entry
                        </button>
                    </div>
                </div>

                {/* ── Summary Stats with Interactive Filtering ───────────────────────────── */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 md:gap-5 mb-8">
                    {[
                        {
                            title: "Total Logs",
                            value: stats.total.toString(),
                            sub: "All Time Records",
                            accent: "text-slate-800",
                            status: "All",
                        },
                        {
                            title: "Draft Reports",
                            value: stats.draftCount.toString(),
                            sub: "Pending Submission",
                            accent: "text-slate-500",
                            status: "Draft",
                        },
                        {
                            title: "Submitted Reports",
                            value: stats.submittedCount.toString(),
                            sub: "Awaiting PM Check",
                            accent: "text-blue-500",
                            status: "Submitted",
                        },
                        {
                            title: "Checked Reports",
                            value: stats.checkedCount.toString(),
                            sub: "Awaiting Approval",
                            accent: "text-indigo-600",
                            status: "Checked",
                        },
                        {
                            title: "Approved Reports",
                            value: stats.approvedCount.toString(),
                            sub: "Verified & Locked",
                            accent: "text-emerald-500",
                            status: "Approved",
                        },
                    ].map((s) => (
                        <div
                            key={s.title}
                            onClick={() => setActiveStatFilter(s.status as any)}
                            className={`bg-white rounded-xl p-4 shadow-sm border transition-all cursor-pointer hover:shadow-md min-w-0 ${activeStatFilter === s.status ? "border-primary ring-2 ring-primary/15" : "border-slate-100"}`}
                        >
                            <p className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 truncate">
                                {s.title}
                            </p>
                            <p className={`text-xl sm:text-2xl font-bold truncate ${s.accent}`}>{s.value}</p>
                            <p className="text-[10px] text-slate-400 mt-1.5 font-medium truncate">
                                {s.sub}
                            </p>
                        </div>
                    ))}
                </div>

                {/* ── Tabs ───────────────────────────────────────────── */}
                <div className="flex p-1 bg-slate-200/50 rounded-xl w-fit mb-6 md:mb-8 border border-slate-200/50">
                    <button
                        onClick={() => setActiveTab("list")}
                        className={`px-6 py-2.5 text-sm font-bold rounded-lg transition-all ${activeTab === "list"
                            ? "bg-white text-primary shadow-sm border border-slate-200/50"
                            : "text-slate-500 hover:text-slate-700"
                            }`}
                    >
                        DSR Ledger
                    </button>
                    <button
                        onClick={() => setActiveTab("analytics")}
                        className={`px-6 py-2.5 text-sm font-bold rounded-lg transition-all ${activeTab === "analytics"
                            ? "bg-white text-primary shadow-sm border border-slate-200/50"
                            : "text-slate-500 hover:text-slate-700"
                            }`}
                    >
                        Analytics Overview
                    </button>
                </div>

                {activeTab === "analytics" && (
                    <div className="mb-8">
                        {/* ── Analytics Overview ───────────────────────────────────────────── */}
                        <h2 className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">Analytics Overview</h2>
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                            {/* Labour Trend Graph */}
                            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 font-inter">
                                <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
                                    <Activity className="w-4 h-4 text-primary" />
                                    Labour Trend
                                </h3>
                                {labourTrend.length > 0 ? (
                                    <div className="h-48 w-full">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <LineChart data={aggregatedLabourTrend}>
                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                                                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                                                <RechartsTooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                                                <Line type="monotone" dataKey="labour" stroke="#3b82f6" strokeWidth={3} dot={{ r: 4, fill: '#3b82f6' }} activeDot={{ r: 6 }} name="Labour Count" />
                                            </LineChart>
                                        </ResponsiveContainer>
                                    </div>
                                ) : (
                                    <p className="text-xs text-slate-400 font-bold uppercase tracking-widest text-center py-6">No Labour Data</p>
                                )}
                            </div>

                            {/* Contractor Analytics Graph */}
                            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 font-inter">
                                <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
                                    <Briefcase className="w-4 h-4 text-emerald-500" />
                                    Contractor Performance
                                </h3>
                                {contractorAnalytics.length > 0 ? (
                                    <div className="flex flex-col gap-4">
                                        <div className="h-40 w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={contractorAnalytics} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                                    <XAxis dataKey="contractor" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(val) => val.length > 8 ? val.substring(0, 8) + '...' : val} />
                                                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} allowDecimals={false} />
                                                    <RechartsTooltip cursor={{ fill: '#f1f5f9' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                                                    <Bar dataKey="entries" fill="#10b981" radius={[4, 4, 0, 0]} barSize={20} name="Entries" />
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                        <div className="overflow-y-auto max-h-32 custom-scrollbar border-t border-slate-100 pt-2">
                                            <table className="w-full text-left text-xs">
                                                <thead className="bg-slate-50 sticky top-0 z-10">
                                                    <tr>
                                                        <th className="px-3 py-2 font-bold text-slate-500 uppercase">Contractor</th>
                                                        <th className="px-3 py-2 font-bold text-slate-500 uppercase text-right">Entries</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100">
                                                    {contractorAnalytics.map((c, i) => (
                                                        <tr key={i} className="hover:bg-slate-50 transition-colors">
                                                            <td className="px-3 py-2 font-medium text-slate-700">{c.contractor}</td>
                                                            <td className="px-3 py-2 font-bold text-emerald-600 text-right">{c.entries}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-xs text-slate-400 font-bold uppercase tracking-widest text-center py-6">No Contractor Data</p>
                                )}
                            </div>

                            {/* Issue Analytics */}
                            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 font-inter">
                                <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4 text-rose-500" />
                                    Issue Analytics
                                </h3>
                                {issueAnalytics ? (
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="bg-rose-50 p-3 rounded-xl border border-rose-100 flex flex-col items-center justify-center text-center shadow-sm">
                                            <span className="text-2xl font-black text-rose-600">{issueAnalytics.total_reports}</span>
                                            <span className="text-[9px] font-bold text-rose-500 uppercase tracking-widest mt-1">Total Reports</span>
                                        </div>
                                        <div className="bg-amber-50 p-3 rounded-xl border border-amber-100 flex flex-col items-center justify-center text-center shadow-sm">
                                            <span className="text-2xl font-black text-amber-600">{issueAnalytics.reports_with_issues}</span>
                                            <span className="text-[9px] font-bold text-amber-500 uppercase tracking-widest mt-1">With Issues</span>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="text-xs text-slate-400 font-bold uppercase tracking-widest text-center py-6">No Issue Data</p>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === "list" && (
                    <div className="mb-8">
                        {/* ── DSR Ledger ───────────────────────────────────────────── */}
                        <div className="flex items-center gap-2.5 mb-4">
                            <span className="w-1.5 h-5 rounded-full bg-primary" />
                            <h2 className="text-sm font-extrabold text-slate-800 uppercase tracking-[0.15em]">DSR Ledger</h2>
                        </div>
                        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden font-inter flex flex-col">
                            {/* Integrated Filter Bar */}
                            <div className="p-4 border-b border-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white font-inter">
                                <div className="relative w-full lg:w-auto flex-1 max-w-md font-inter">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                                        <Search className="w-4 h-4" />
                                    </span>
                                    <input
                                        type="text"
                                        placeholder="Search by activity, location or ID..."
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 font-inter"
                                    />
                                </div>
                                <div className="flex flex-wrap items-center gap-3 font-inter">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Status:</span>
                                    <select
                                        value={statusFilter}
                                        onChange={(e) => setStatusFilter(e.target.value)}
                                        className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-[10px] font-bold text-slate-600 outline-none cursor-pointer font-inter uppercase tracking-widest"
                                    >
                                        <option value="All">All Status</option>
                                        <option value="Draft">Draft</option>
                                        <option value="Submitted">Submitted</option>
                                        <option value="Checked">Checked (PM)</option>
                                        <option value="Approved">Approved</option>
                                    </select>

                                    {activeStatFilter !== "All" && (
                                        <button
                                            onClick={() => {
                                                setActiveStatFilter("All");
                                            }}
                                            className="p-1.5 text-slate-400 hover:text-rose-500 transition-colors"
                                            title="Reset Filters"
                                        >
                                            <RotateCcw className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-slate-200 font-inter">
                                {isLoading ? (
                                    <div className="p-20 text-center text-slate-400 font-inter">
                                        <div className="inline-block w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4" />
                                        <p className="text-[10px] font-black uppercase tracking-widest">Syncing DSR vault...</p>
                                    </div>
                                ) : (
                                    <table className="w-full text-left font-inter min-w-[1150px]">
                                        <thead>
                                            <tr className="bg-slate-100/90 text-slate-800 text-[11px] font-extrabold uppercase tracking-wider border-y border-slate-200 font-inter">
                                                <th className="px-6 py-4 whitespace-nowrap font-inter">Report Details</th>
                                                <th className="px-6 py-4 whitespace-nowrap font-inter">DSR ID</th>
                                                <th className="px-6 py-4 whitespace-nowrap font-inter">Work Summary</th>
                                                <th className="px-6 py-4 whitespace-nowrap font-inter">Location</th>
                                                <th className="px-6 py-4 whitespace-nowrap font-inter">Personnel</th>
                                                <th className="px-6 py-4 whitespace-nowrap font-inter">Status</th>
                                                <th className="px-6 py-4 whitespace-nowrap font-inter">Checked By</th>
                                                <th className="px-6 py-4 whitespace-nowrap font-inter">Site Media</th>
                                                <th className="px-6 py-4 text-right whitespace-nowrap font-inter">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-50 font-inter">
                                            {paginatedList.length > 0 ? (
                                                paginatedList.map((dsr) => {
                                                    return <tr key={dsr.id} className="hover:bg-slate-50/50 transition-colors group font-inter">
                                                        <td className="px-6 py-4">
                                                            <div className="flex flex-col font-inter">
                                                                <span className="text-sm font-bold text-slate-800 font-inter">{dsr.report_date}</span>
                                                                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider font-inter">{dsr.report_type || "Daily Ledger"}</span>
                                                                {dsr.task_id && (
                                                                    <span className="text-[10px] text-primary font-bold mt-0.5 truncate max-w-[160px] font-inter">
                                                                        📌 {tasksMap[Number(dsr.task_id)] || "Task unavailable"}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4">
                                                            <div className="flex flex-col font-inter">
                                                                <span className="text-[11px] font-bold text-slate-700 font-inter">{dsr.business_id || "—"}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4">
                                                            <div className="flex flex-col max-w-[240px] font-inter">
                                                                <span className="text-xs font-bold text-slate-700 line-clamp-2 font-inter" title={dsr.work_done}>
                                                                    {dsr.work_done || "—"}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4">
                                                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 max-w-[190px] font-inter" title={dsr.site_location || ""}>
                                                                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                                <span className="truncate font-inter">{dsr.site_location || "—"}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4">
                                                            <div className="flex flex-col font-inter">
                                                                <span className="text-[11px] font-bold text-slate-700 font-inter truncate max-w-[150px]">Contractor: <span className="text-primary">{dsr.contractor_name || '-'}</span></span>
                                                                <span className="text-[10px] text-slate-400 font-bold font-inter truncate max-w-[150px] mt-0.5">By: {dsr.created_by_name || '-'}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4">
                                                            <div className="flex flex-col items-start gap-1">
                                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-widest uppercase ${dsr.status ? statusBadge[dsr.status] : "bg-slate-100 text-slate-500"} font-inter`}>
                                                                    {dsr.status || "Draft"}
                                                                </span>
                                                                {dsr.status === "Draft" && dsr.rejection_remarks && (
                                                                    <span className="text-[10px] font-semibold text-rose-600 truncate max-w-[150px]" title={dsr.rejection_remarks}>
                                                                        Returned: {dsr.rejection_remarks}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4">
                                                            {dsr.checked_by_name ? (
                                                                <div className="flex flex-col items-start gap-0.5 font-inter">
                                                                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${dsr.checked_by_name === "Admin" ? "bg-green-100 text-green-700 " : " bg-indigo-50 text-indigo-700 border border-indigo-100 "} inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap`} title={dsr.checked_remarks || undefined}>
                                                                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                                                        {dsr.checked_by_name}
                                                                    </span>
                                                                </div>
                                                            ) : (
                                                                <span className="text-xs font-medium text-slate-400">—</span>
                                                            )}
                                                        </td>

                                                        <td className="px-6 py-4">
                                                            <div className="flex -space-x-3 hover:space-x-1 transition-all">
                                                                {dsr.photos && dsr.photos.length > 0 ? (
                                                                    dsr.photos.slice(0, 3).map((photo) => (
                                                                        <div key={photo.id} className="relative">
                                                                            <button
                                                                                onClick={() => setActiveListPhotoPopup(
                                                                                    activeListPhotoPopup?.photo.id === photo.id && activeListPhotoPopup.dsrId === dsr.id
                                                                                        ? null
                                                                                        : { dsrId: dsr.id, photo }
                                                                                )}
                                                                                className="w-12 h-12 rounded-xl overflow-hidden border-2 border-white shadow-sm hover:z-10 transition-transform hover:scale-110 block"
                                                                            >
                                                                                <img
                                                                                    src={sitePhotoService.resolveUrl(photo.url) || ""}
                                                                                    alt="Site"
                                                                                    className="w-full h-full object-cover"
                                                                                />
                                                                            </button>
                                                                            {/* Popup card */}
                                                                            {activeListPhotoPopup?.photo.id === photo.id && activeListPhotoPopup.dsrId === dsr.id && (
                                                                                <div
                                                                                    className="absolute z-50 bottom-14 left-0 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 w-52"
                                                                                    style={{ minWidth: 200 }}
                                                                                >
                                                                                    <img
                                                                                        src={sitePhotoService.resolveUrl(photo.url) || ""}
                                                                                        alt="Site"
                                                                                        className="w-full h-36 object-cover rounded-xl mb-2"
                                                                                    />
                                                                                    <div className="flex gap-2">
                                                                                        <a
                                                                                            href={sitePhotoService.resolveUrl(photo.url) || ""}
                                                                                            target="_blank"
                                                                                            rel="noopener noreferrer"
                                                                                            className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-lg hover:bg-slate-200 transition-colors"
                                                                                        >
                                                                                            <Eye className="w-3 h-3" /> View
                                                                                        </a>
                                                                                        <button
                                                                                            onClick={() => {
                                                                                                setActiveListPhotoPopup(null);
                                                                                                handleDeletePhoto(photo.id);
                                                                                            }}
                                                                                            className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-rose-50 text-rose-600 text-[10px] font-bold rounded-lg hover:bg-rose-100 transition-colors"
                                                                                        >
                                                                                            <Trash2 className="w-3 h-3" /> Delete
                                                                                        </button>
                                                                                    </div>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    ))
                                                                ) : dsr.dsr_image ? (
                                                                    <div className="relative">
                                                                        <button
                                                                            onClick={() => setActiveListPhotoPopup(
                                                                                activeListPhotoPopup?.dsrId === dsr.id && activeListPhotoPopup.photo.id === -1
                                                                                    ? null
                                                                                    : { dsrId: dsr.id, photo: { id: -1, url: dsr.dsr_image! } }
                                                                            )}
                                                                            className="w-12 h-12 rounded-xl overflow-hidden border-2 border-white shadow-sm block"
                                                                        >
                                                                            <img src={sitePhotoService.resolveUrl(dsr.dsr_image) || ""} alt="Site" className="w-full h-full object-cover" />
                                                                        </button>
                                                                        {activeListPhotoPopup?.dsrId === dsr.id && activeListPhotoPopup.photo.id === -1 && (
                                                                            <div className="absolute z-50 bottom-14 left-0 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 w-52">
                                                                                <img
                                                                                    src={sitePhotoService.resolveUrl(dsr.dsr_image) || ""}
                                                                                    alt="Site"
                                                                                    className="w-full h-36 object-cover rounded-xl mb-2"
                                                                                />
                                                                                <a
                                                                                    href={sitePhotoService.resolveUrl(dsr.dsr_image) || ""}
                                                                                    target="_blank"
                                                                                    rel="noopener noreferrer"
                                                                                    className="flex items-center justify-center gap-1 py-1.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded-lg hover:bg-slate-200 transition-colors w-full"
                                                                                >
                                                                                    <Eye className="w-3 h-3" /> View Full
                                                                                </a>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                ) : (
                                                                    <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-300">
                                                                        <ImageIcon className="w-4 h-4" />
                                                                    </div>
                                                                )}
                                                                {dsr.photos && dsr.photos.length > 3 && (
                                                                    <div className="w-12 h-12 rounded-xl bg-slate-100 border-2 border-white flex items-center justify-center text-[10px] font-bold text-slate-500 z-0">
                                                                        +{dsr.photos.length - 3}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-6 py-4 text-right">
                                                            <div className="flex items-center justify-end gap-1.5 font-inter whitespace-nowrap">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleView(dsr.id)}
                                                                    disabled={loadingId === dsr.id}
                                                                    className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter disabled:opacity-50"
                                                                    title="View Full DPR"
                                                                    aria-label={`View Full DPR for report ${dsr.id}`}
                                                                >
                                                                    {loadingId === dsr.id ? (
                                                                        <Loader2 className="w-4 h-4 animate-spin text-primary" />
                                                                    ) : (
                                                                        <Eye className="w-4 h-4" />
                                                                    )}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleFetchDsrDetails(dsr.id)}
                                                                    disabled={detailsLoadingId === dsr.id}
                                                                    className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all font-inter disabled:opacity-50"
                                                                    title="View Details"
                                                                    aria-label={`View Details for report ${dsr.id}`}
                                                                >
                                                                    {detailsLoadingId === dsr.id ? (
                                                                        <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                                                                    ) : (
                                                                        <ClipboardList className="w-4 h-4" />
                                                                    )}
                                                                </button>
                                                                {(() => {
                                                                    const isApproved = ["approved", "verified"].includes((dsr.status || "").toLowerCase());
                                                                    return (
                                                                        <>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleEdit(dsr.id)}
                                                                                disabled={isApproved}
                                                                                className={`p-2 rounded-xl transition-all font-inter ${
                                                                                    isApproved
                                                                                        ? "text-slate-300 cursor-not-allowed opacity-50"
                                                                                        : "text-slate-400 hover:text-primary hover:bg-primary/10"
                                                                                }`}
                                                                                title={isApproved ? "Approved DSR cannot be edited" : "Modify Record"}
                                                                            >
                                                                                <Edit2 className="w-4 h-4" />
                                                                            </button>
                                                                            {dsr.status === 'Draft' && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => handleSubmitDsr(dsr.id)}
                                                                                    className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-all font-inter"
                                                                                    title="Submit DSR"
                                                                                    aria-label={`Submit DSR ${dsr.id}`}
                                                                                >
                                                                                    <CheckCircle className="w-4 h-4" />
                                                                                </button>
                                                                            )}
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => setDsrToDelete(dsr.id)}
                                                                                disabled={isApproved}
                                                                                className={`p-2 rounded-xl transition-all font-inter ${
                                                                                    isApproved
                                                                                        ? "text-slate-300 cursor-not-allowed opacity-50"
                                                                                        : "text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                                                                }`}
                                                                                title={isApproved ? "Approved DSR cannot be deleted" : "Delete DSR"}
                                                                            >
                                                                                <Trash2 className="w-4 h-4" />
                                                                            </button>
                                                                        </>
                                                                    );
                                                                })()}
                                                            </div>
                                                        </td>
                                                    </tr>;
                                                })
                                            ) : (
                                                <tr>
                                                    <td colSpan={8} className="px-6 py-20 text-center text-slate-400 font-inter">
                                                        No daily reports found in the project vault.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                )}
                            </div>

                            {/* ── Pagination Controls ──────────────────────────── */}
                            {!isLoading && (
                                <Pagination
                                    currentPage={Math.max(0, currentPage - 1)}
                                    totalItems={filteredList.length}
                                    pageSize={itemsPerPage}
                                    onPageChange={(page) => setCurrentPage(page + 1)}
                                    label="DSRs"
                                />
                            )}
                        </div>
                    </div>
                )}
            </PageTransition>

            {/* ── Full Auto-Calculated DPR Detail Modal (Sections 1-11) ── */}
            <DPRDetailModal
                isOpen={isDetailOpen}
                onClose={() => {
                    setIsDetailOpen(false);
                    setSelectedFullReport(null);
                }}
                report={selectedFullReport}
                fallbackDsr={selectedDsr}
                isLoading={loadingId !== null}
                tasksMap={tasksMap}
                onSubmitDsr={async (id) => {
                    await handleSubmitDsr(id);
                    await handleView(id);
                }}
                onDownloadPdf={async (pid, reportDate) => {
                    const toastId = toast.loading("Generating Full DPR PDF...");
                    try {
                        const blob = await reportService.exportDailyPDF(pid || projectId || 0, reportDate);
                        const url = window.URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
                        const link = document.createElement("a");
                        link.href = url;
                        link.setAttribute("download", `DPR_Report_${reportDate}.pdf`);
                        document.body.appendChild(link);
                        link.click();
                        link.remove();
                        window.URL.revokeObjectURL(url);
                        toast.success("Full DPR PDF downloaded!", { id: toastId });
                    } catch {
                        toast.error("Failed to download PDF", { id: toastId });
                    }
                }}
                onPhotoClick={(photo) => {
                    if (photo.id > 0) {
                        handleDeletePhoto(photo.id);
                    } else {
                        const resolved = sitePhotoService.resolveUrl(photo.url);
                        if (resolved) window.open(resolved, "_blank");
                    }
                }}
            />

            <DsrRecordDetailsModal
                record={selectedDsrDetails}
                tasksMap={tasksMap}
                onClose={() => setSelectedDsrDetails(null)}
            />

            {/* ── Delete DSR Confirm Modal ─────────────────────────────────── */}
            <ConfirmModal
                isOpen={dsrToDelete !== null}
                onClose={() => setDsrToDelete(null)}
                onConfirm={handleDeleteDsrConfirm}
                title="Delete DSR Entry"
                message="Are you sure you want to delete this DSR record? Approved records are permanently protected."
                confirmText="Delete DSR"
                cancelText="Cancel"
                type="danger"
                isLoading={isDeletingDsr}
            />

            {/* ── Form Modals ────────────────────────────────── */}
            <NewDSREntryModal
                isOpen={isCreateOpen}
                onClose={() => setIsCreateOpen(false)}
                onSuccess={() => {
                    setIsCreateOpen(false);
                    fetchDsr();
                }}
                projectId={projectId || 36}
            />

            <EditDSRModal
                isOpen={isEditOpen}
                onClose={() => setIsEditOpen(false)}
                onSuccess={() => {
                    setIsEditOpen(false);
                    fetchDsr();
                }}
                dsr={selectedDsr}
            />

            {/* ── Export Filter Modal ─────────────────────────────────────────── */}
            {isExportModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
                        <div className="flex items-center justify-between mb-6">
                            <div>
                                <h2 className="text-lg font-bold text-slate-800">Export DSR to Excel</h2>
                                <p className="text-xs text-slate-400 mt-0.5">Apply filters before downloading (all fields optional)</p>
                            </div>
                            <button
                                onClick={() => setIsExportModalOpen(false)}
                                className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors"
                            >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        <div className="space-y-4">
                            {/* Start Date */}
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Start Date</label>
                                <input
                                    type="date"
                                    value={exportFilters.start_date}
                                    onChange={e => setExportFilters(f => ({ ...f, start_date: e.target.value }))}
                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-emerald-100 focus:border-emerald-300 transition-all"
                                />
                            </div>
                            {/* End Date */}
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">End Date</label>
                                <input
                                    type="date"
                                    value={exportFilters.end_date}
                                    onChange={e => setExportFilters(f => ({ ...f, end_date: e.target.value }))}
                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-emerald-100 focus:border-emerald-300 transition-all"
                                />
                            </div>
                            {/* Contractor Name */}
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Contractor Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Shree Construction"
                                    value={exportFilters.contractor_name}
                                    onChange={e => setExportFilters(f => ({ ...f, contractor_name: e.target.value }))}
                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-emerald-100 focus:border-emerald-300 transition-all placeholder:text-slate-300"
                                />
                            </div>
                        </div>

                        <div className="flex items-center gap-3 mt-6">
                            <button
                                onClick={() => {
                                    setExportFilters({ start_date: "", end_date: "", contractor_name: "" });
                                }}
                                className="flex-1 px-4 py-2.5 text-sm font-bold text-slate-500 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors"
                            >
                                Clear Filters
                            </button>
                            <button
                                onClick={handleExport}
                                disabled={isExporting}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 text-white text-sm font-bold rounded-xl hover:bg-emerald-700 transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed shadow-lg shadow-emerald-200"
                            >
                                <FileDown className="w-4 h-4" />
                                {isExporting ? "Exporting..." : "Download Excel"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Export PDF Modal ─────────────────────────────────────────── */}
            {isPdfExportModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
                        <div className="flex items-center justify-between mb-6">
                            <div>
                                <h2 className="text-lg font-bold text-slate-800">Export DSR to PDF</h2>
                            </div>
                            <button
                                onClick={() => setIsPdfExportModalOpen(false)}
                                className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors"
                            >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Report Date <span className="text-rose-500">*</span></label>
                                <input
                                    type="date"
                                    value={pdfExportDate}
                                    onChange={e => setPdfExportDate(e.target.value)}
                                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-rose-100 focus:border-rose-300 transition-all"
                                    required
                                />
                            </div>
                        </div>

                        <div className="flex items-center gap-3 mt-6">
                            <button
                                type="button"
                                onClick={() => setIsPdfExportModalOpen(false)}
                                className="flex-1 h-10 px-6 bg-white text-slate-700 border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap inline-flex items-center justify-center"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handlePdfExport}
                                disabled={isPdfExporting || !pdfExportDate}
                                className="flex-1 h-10 inline-flex items-center justify-center gap-2 px-4 bg-rose-600 text-white text-sm font-bold rounded-xl hover:bg-rose-700 transition-all font-inter whitespace-nowrap active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed shadow-lg shadow-rose-200"
                            >
                                <FileDown className="w-4 h-4" />
                                {isPdfExporting ? "Exporting..." : "Download PDF"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Delete Photo Confirm Modal (same as Labour delete pattern) ── */}
            <ConfirmModal
                isOpen={photoToDelete !== null}
                onClose={() => setPhotoToDelete(null)}
                onConfirm={handleDeletePhotoConfirm}
                title="Delete Site Photo"
                message="Are you sure you want to delete this photo? This action cannot be undone."
                confirmText="Delete Photo"
                cancelText="Cancel"
                type="danger"
                isLoading={isDeletingPhoto}
            />
        </>
    );
};

export default DSRPage;
