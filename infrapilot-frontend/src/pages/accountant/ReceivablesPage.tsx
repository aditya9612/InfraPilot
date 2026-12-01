import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import Navbar from "../../components/common/Navbar";
import PageTransition from "../../components/common/PageTransition";
import ConfirmModal from "../../components/common/ConfirmModal";
import Modal from "../../components/common/Modal";
import toast from "react-hot-toast";
import { quotationService } from "../../services/quotationService";
import api from "../../services/api";
import { projectService } from "../../services/projectService";
import { measurementService } from "../../services/measurementService";
import { financeService } from "../../services/financeService";
import { ownerService } from "../../services/ownerService";
import { Zap, Eye, Download, Trash, Pencil, CheckCircle, XCircle, ChevronLeft, ChevronRight, FileText, Send, Banknote, Check, X, User, Briefcase, AlertCircle, Plus, ChevronDown, Search, Layers, Clock, Trash2 } from "lucide-react";
import SortDropdown from "../../components/common/SortDropdown";
import StatCard from "../../components/common/StatCard";
import RejectReasonModal from "../../components/common/RejectReasonModal";
import InvoiceViewModal from "./InvoiceViewModal";
import InvoiceEditModal from "./InvoiceEditModal";
import CreateManualReceivableModal from "../../components/forms/CreateManualReceivableModal";
import { PROJECTS } from "../../config/projectSeed";

const KNOWN_PROJECT_MAP: Record<string, string> = {
  "1": "Sara City",
  "2": "Metro Heights",
  "3": "Green Gardens",
  "4": "Skyline Towers",
  "5": "Riverfront Residency",
  "6": "Emerald Park",
  "7": "City Plaza",
  "8": "Royal Palms",
  "9": "Grand Horizons",
  "10": "Ocean View Residences",
};

const ProjectNameCell = ({ projectId, projects }: { projectId: number | string, projects: any[] }) => {
  const strId = String(projectId ?? "").trim();
  const [name, setName] = useState<string>(() => {
    if (!projectId || projectId === "-" || projectId === "null" || projectId === "undefined" || projectId === 0) return "—";
    if (typeof projectId === "string" && isNaN(Number(projectId)) && projectId.trim() !== "") return projectId;
    const p = (Array.isArray(projects) ? projects : []).find(proj => String(proj.id ?? proj.project_id) === strId);
    if (p) return p.name || p.project_name || p.client_name || p.title;
    const seed = PROJECTS.find(proj => String(proj.id) === strId);
    if (seed) return seed.project_name || (seed as any).name;
    return KNOWN_PROJECT_MAP[strId] || `Project #${strId}`;
  });

  useEffect(() => {
    if (!projectId || projectId === "-" || projectId === "null" || projectId === "undefined" || projectId === 0) {
      setName("—");
      return;
    }
    if (typeof projectId === "string" && isNaN(Number(projectId)) && projectId.trim() !== "") {
      setName(projectId);
      return;
    }
    const p = (Array.isArray(projects) ? projects : []).find(proj => String(proj.id ?? proj.project_id) === strId);
    if (p) {
      setName(p.name || p.project_name || p.client_name || p.title || KNOWN_PROJECT_MAP[strId] || `Project #${strId}`);
      return;
    }
    const seed = PROJECTS.find(proj => String(proj.id) === strId);
    if (seed) {
      setName(seed.project_name || (seed as any).name || KNOWN_PROJECT_MAP[strId] || `Project #${strId}`);
      return;
    }
    if (KNOWN_PROJECT_MAP[strId]) {
      setName(KNOWN_PROJECT_MAP[strId]);
      return;
    }
    const numId = Number(projectId);
    if (!isNaN(numId) && numId > 0) {
      projectService.getProjectById(numId).then(proj => {
        if (proj && (proj.name || proj.project_name)) {
          setName(proj.name || proj.project_name);
        } else {
          setName(KNOWN_PROJECT_MAP[strId] || `Project #${strId}`);
        }
      }).catch(() => {
        setName(KNOWN_PROJECT_MAP[strId] || `Project #${strId}`);
      });
    } else {
      setName(KNOWN_PROJECT_MAP[strId] || `Project #${strId}`);
    }
  }, [projectId, projects, strId]);

  return <>{name || KNOWN_PROJECT_MAP[strId] || (strId ? `Project #${strId}` : "—")}</>;
};

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

const fmt = (v: any) => {
  const num = Number(v);
  if (isNaN(num)) return "₹0";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(num);
};

const fmtExact = (v: any) => {
  const num = Number(v);
  if (isNaN(num)) return "₹0";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num);
};

const statusBadge = (s: any) => {
  if (!s || typeof s !== 'string') return "bg-slate-100 text-slate-500";
  const map: Record<string, string> = {
    paid: "bg-emerald-200 text-emerald-800",
    partial: "bg-amber-100 text-amber-700",
    draft: "bg-slate-100 text-slate-600",
    pending: "bg-slate-100 text-slate-600",
    overdue: "bg-rose-100 text-rose-700",
    received: "bg-emerald-100 text-emerald-700",
    certified: "bg-emerald-100 text-emerald-700",
    submitted: "bg-blue-100 text-blue-700",
    "pending approval": "bg-amber-100 text-amber-700",
    approved: "bg-emerald-100 text-emerald-700",
    rejected: "bg-rose-100 text-rose-700",
  };
  return map[s.toLowerCase()] || "bg-slate-100 text-slate-500";
};



// ─────────────────────────────────────────────────────────────────────────────
// Sub-sections
// ─────────────────────────────────────────────────────────────────────────────



const QuotationsSection = () => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [searchQuery, setSearchQuery] = useState("");
    const initialTab = useMemo<"quotations" | "dummy_quotations">(() => {
        const tabParam = searchParams.get("tab");
        if (tabParam === "dummy_quotations" || tabParam === "draft" || tabParam === "draft_quotations") {
            return "dummy_quotations";
        }
        const sessionTab = sessionStorage.getItem("admin_quotations_active_tab");
        if (sessionTab === "dummy_quotations") {
            return "dummy_quotations";
        }
        return "quotations";
    }, [searchParams]);
    const [activeTab, setActiveTab] = useState<"quotations" | "dummy_quotations">(initialTab);
    const [quotations, setQuotations] = useState<any[]>([]);
    const [dummyQuotations, setDummyQuotations] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState("all");
    const [currentPage, setCurrentPage] = useState(1);
    const [recordsPerPage, setRecordsPerPage] = useState(10);
    const [sortOrder, setSortOrder] = useState<"latest" | "oldest">("latest");

    // Modal state
    const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [rejectTarget, setRejectTarget] = useState<number | null>(null);
    const [isRejecting, setIsRejecting] = useState(false);
    const [isFetchingPreview, setIsFetchingPreview] = useState(false);
    const [isCreateDropdownOpen, setIsCreateDropdownOpen] = useState(false);

    const fetchQuotations = async () => {
        try {
            setIsLoading(true);
            const [data, dummyData] = await Promise.all([
                quotationService.getQuotations(),
                quotationService.getDummyQuotations()
            ]);
            setQuotations(data);
            setDummyQuotations(dummyData);
        } catch (error) {
            toast.error("Failed to fetch quotations");
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchQuotations();
    }, []);

    useEffect(() => {
        const tabParam = searchParams.get("tab");
        if (tabParam === "dummy_quotations" || tabParam === "draft" || tabParam === "draft_quotations") {
            setActiveTab("dummy_quotations");
            sessionStorage.setItem("admin_quotations_active_tab", "dummy_quotations");
        } else if (tabParam === "quotations") {
            setActiveTab("quotations");
            sessionStorage.setItem("admin_quotations_active_tab", "quotations");
        }
    }, [searchParams]);

    const handleDelete = async () => {
        if (!deleteTarget) return;

        const target = (activeTab === "dummy_quotations" ? dummyQuotations : quotations).find(q => q.id === deleteTarget);
        const targetStatus = target?.status?.toLowerCase();
        if (targetStatus === "approved") {
            toast.error("Approved quotations cannot be deleted.");
            setDeleteTarget(null);
            return;
        }
        if (targetStatus === "converted") {
            toast.error("Converted quotations cannot be deleted.");
            setDeleteTarget(null);
            return;
        }

        setIsDeleting(true);
        try {
            if (activeTab === "dummy_quotations") {
                await quotationService.deleteDummyQuotation(deleteTarget);
            } else {
                await quotationService.deleteQuotation(deleteTarget);
            }
            toast.success("Quotation deleted");
            fetchQuotations();
        } catch (error: any) {
            const detail = error.response?.data?.detail || error.response?.data?.message || error.message;
            toast.error(typeof detail === "string" ? detail : "Failed to delete quotation");
        } finally {
            setIsDeleting(false);
            setDeleteTarget(null);
        }
    };

    const filteredQuotations = useMemo(() => {
        const sourceData = activeTab === "dummy_quotations" ? dummyQuotations : quotations;
        const term = searchQuery.toLowerCase().trim();
        const filtered = sourceData.filter(q => {
            const rawId = String(q.id || "").toLowerCase();
            const qtnId = `qtn-${q.id}`.toLowerCase();
            const formattedId = q.id ? `qt/2026/${String(q.id).padStart(4, "0")}`.toLowerCase() : "";
            const matchSearch = !term ||
                (q.client_name || "").toLowerCase().includes(term) ||
                (q.project_name || "").toLowerCase().includes(term) ||
                (q.quotation_no || "").toLowerCase().includes(term) ||
                rawId === term || rawId.includes(term) ||
                qtnId.includes(term) ||
                formattedId.includes(term);
            const matchStatus = statusFilter === "all" ||
                q.status?.toLowerCase() === statusFilter.toLowerCase();
            return matchSearch && matchStatus;
        });
        return [...filtered].sort((a, b) => {
            const aDate = new Date(a.created_at || 0).getTime();
            const bDate = new Date(b.created_at || 0).getTime();
            return sortOrder === "latest" ? bDate - aDate : aDate - bDate;
        });
    }, [quotations, dummyQuotations, activeTab, searchQuery, statusFilter, sortOrder]);

    const displayData = filteredQuotations;
    const totalPages = Math.ceil(displayData.length / recordsPerPage);
    const pagedQuotations = displayData.slice((currentPage - 1) * recordsPerPage, currentPage * recordsPerPage);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, statusFilter, activeTab]);

    const getStatusColor = (status: string) => {
        switch (status?.toLowerCase()) {
            case "approved": return "bg-emerald-100 text-emerald-700 border border-emerald-300 font-bold";
            case "pending": return "bg-amber-100 text-amber-700 border border-amber-300 font-bold";
            case "draft": return "bg-slate-100 text-slate-700 border border-slate-300 font-bold";
            case "declined": case "rejected": return "bg-rose-100 text-rose-700 border border-rose-300 font-bold";
            case "converted": return "bg-blue-100 text-blue-700 border border-blue-300 font-bold";
            default: return "bg-slate-100 text-slate-600 border border-slate-200 font-bold";
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status?.toLowerCase()) {
            case "approved": return <CheckCircle className="w-3 h-3 text-emerald-600" />;
            case "pending": return <Clock className="w-3 h-3 text-amber-600" />;
            case "draft": return <FileText className="w-3 h-3 text-slate-500" />;
            case "declined": case "rejected": return <XCircle className="w-3 h-3 text-rose-600" />;
            case "converted": return <Zap className="w-3 h-3 text-blue-600" />;
            default: return null;
        }
    };

    const totalValue = quotations.reduce((sum, q) => sum + (q.grand_total || 0), 0);
    const approvedCount = quotations.filter(q => q.status?.toLowerCase() === "approved" || q.is_approved).length;
    const approvalRate = quotations.length > 0 ? Math.round((approvedCount / quotations.length) * 100) : 0;
    const pendingDrafts = quotations.filter(q => {
        const s = (q.status || "").toLowerCase();
        return s === "draft" || s === "pending";
    }).length;

    const handleApprove = async (id: number) => {
        const target = quotations.find(q => q.id === id);
        const status = target?.status?.toLowerCase();
        if (status === "rejected" || status === "declined" || status === "cancelled") {
            toast.error("Cannot approve a rejected quotation.");
            return;
        }
        try {
            await quotationService.approveQuotation(id);
            toast.success("Quotation approved successfully");
            fetchQuotations();
        } catch (error: any) {
            const errorMsg = error?.response?.data?.detail || error?.response?.data?.message || "";
            if (typeof errorMsg === "string" && (errorMsg.toLowerCase().includes("reject") || errorMsg.toLowerCase().includes("cannot approve"))) {
                toast.error("Cannot approve a rejected quotation.");
            } else {
                toast.error(errorMsg || "Failed to approve quotation");
            }
        }
    };

    const handleConvertQuotation = async (quotationId: number) => {
        try {
            setIsLoading(true);
            await financeService.convertQuotationToInvoice(quotationId);
            toast.success("Converted to invoice successfully!");
            navigate("/accountant/receivables?tab=invoices");
        } catch (error: any) {
            let msg = "Failed to convert quotation";
            if (error.response?.data?.detail) {
                msg = typeof error.response.data.detail === 'string' ? error.response.data.detail : JSON.stringify(error.response.data.detail);
            } else if (error.response?.data?.message) {
                msg = error.response.data.message;
            } else if (error.message) {
                msg = error.message;
            }
            toast.error(msg);
        } finally {
            setIsLoading(false);
        }
    };

    const handleReject = async (reason: string) => {
        if (!rejectTarget) return;
        setIsRejecting(true);
        try {
            await quotationService.rejectQuotation(rejectTarget, reason);
            toast.success("Quotation rejected");
            fetchQuotations();
        } catch (error) {
            toast.error("Failed to reject quotation");
        } finally {
            setIsRejecting(false);
            setRejectTarget(null);
        }
    };

    const handleSendQuotation = async (id: number) => {
        const toastId = toast.loading("Sending quotation...");
        try {
            await quotationService.sendQuotation(id);
            toast.success("Quotation sent successfully", { id: toastId });
            fetchQuotations();
        } catch (error: any) {
            let msg = "Failed to send quotation";
            if (error.response?.data?.detail) {
                msg = typeof error.response.data.detail === 'string' ? error.response.data.detail : JSON.stringify(error.response.data.detail);
            }
            toast.error(msg, { id: toastId });
        }
    };

    const handlePreviewPDF = async (id: number) => {
        try {
            setIsFetchingPreview(true);
            const toastId = toast.loading("Downloading PDF...");

            const isDummy = activeTab === "dummy_quotations";
            const sourceList = isDummy ? dummyQuotations : quotations;
            const q = sourceList.find(item => item.id === id);
            const quotationNo = q?.quotation_no || `QTN-${id}`;

            let blob;
            if (isDummy) {
                blob = await quotationService.downloadDummyQuotationPDF(id);
            } else {
                blob = await quotationService.downloadQuotationPDF(id);
            }

            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Quotation_${quotationNo}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);

            toast.success("Download complete!", { id: toastId });
        } catch (error) {
            toast.error("Failed to download PDF", { id: "preview-loading" });
        } finally {
            setIsFetchingPreview(false);
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Client Quotations</h1>
                    <p className="text-slate-500 text-sm font-medium">Manage and track all project proposals and estimates.</p>
                </div>
                <div className="relative">
                    <button
                        onClick={() => setIsCreateDropdownOpen(!isCreateDropdownOpen)}
                        className="flex items-center gap-2 px-6 py-2.5 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95"
                    >
                        <Plus className="w-5 h-5" /> Create New Quotation <ChevronDown className={`w-4 h-4 transition-transform ${isCreateDropdownOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isCreateDropdownOpen && (
                        <>
                            <div className="fixed inset-0 z-10" onClick={() => setIsCreateDropdownOpen(false)} />
                            <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden z-20 py-2">
                                <button
                                    onClick={() => {
                                        setIsCreateDropdownOpen(false);
                                        navigate("/accountant/quotations/draft/new");
                                    }}
                                    className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex flex-col gap-0.5"
                                >
                                    <span className="text-sm font-bold text-slate-800">Draft Quotation</span>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Client & Items Only</span>
                                </button>
                                <div className="border-t border-slate-50 my-1" />
                                <button
                                    onClick={() => {
                                        setIsCreateDropdownOpen(false);
                                        navigate("/accountant/invoices/create");
                                    }}
                                    className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex flex-col gap-0.5"
                                >
                                    <span className="text-sm font-bold text-slate-800">Standard Quotation</span>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Full Detailed Editor</span>
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* TABS */}
            <div className="flex items-center gap-1 bg-white border border-slate-100 rounded-2xl p-1.5 shadow-sm w-fit mb-6">
                <button
                    onClick={() => {
                        setActiveTab("quotations");
                        setCurrentPage(1);
                        setSearchQuery("");
                        setStatusFilter("all");
                        sessionStorage.setItem("admin_quotations_active_tab", "quotations");
                        setSearchParams({});
                    }}
                    className={`flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-bold transition-all ${activeTab === "quotations"
                        ? "bg-primary text-white shadow-md shadow-primary/20"
                        : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                        }`}
                >
                    <FileText className="w-4 h-4" />
                    Quotations
                    <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-md ${activeTab === "quotations" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"}`}>{quotations.length}</span>
                </button>
                <button
                    onClick={() => {
                        setActiveTab("dummy_quotations");
                        setCurrentPage(1);
                        setSearchQuery("");
                        setStatusFilter("all");
                        sessionStorage.setItem("admin_quotations_active_tab", "dummy_quotations");
                        setSearchParams({ tab: "dummy_quotations" });
                    }}
                    className={`flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-bold transition-all ${activeTab === "dummy_quotations"
                        ? "bg-primary text-white shadow-md shadow-primary/20"
                        : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                        }`}
                >
                    <Layers className="w-4 h-4" />
                    Draft Quotation
                    <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-md ${activeTab === "dummy_quotations" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"}`}>{dummyQuotations.length}</span>
                </button>
            </div>

            {/* Quick Stats Section */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <StatCard
                    title="Total Pipeline Value"
                    value={fmt(totalValue)}
                    sub={`${quotations.length} Active Quotations`}
                    accent="text-primary"
                />
                <StatCard
                    title="Win / Approval Rate"
                    value={`${approvalRate}%`}
                    sub="Based on all time"
                    accent="text-emerald-500"
                />
                <StatCard
                    title="Pending Drafts"
                    value={pendingDrafts.toString()}
                    sub="Requires admin review"
                    accent="text-amber-500"
                />
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="p-4 border-b border-slate-50 flex flex-col md:flex-row md:items-center gap-4">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search by ID, Client or Project..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-100 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20 transition-all"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="px-4 py-2 bg-slate-50 border border-slate-100 rounded-xl text-xs font-black uppercase tracking-widest text-slate-600 outline-none cursor-pointer hover:bg-slate-100 transition-colors"
                        >
                            <option value="all">All Status</option>
                            <option value="draft">Draft</option>
                            <option value="approved">Approved</option>
                            <option value="declined">Declined</option>
                            <option value="converted">Converted</option>
                        </select>
                        <SortDropdown value={sortOrder} onChange={setSortOrder as any} />
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead>
                            <tr className="bg-slate-50/50 text-slate-400 text-[10px] font-black uppercase tracking-widest border-b border-slate-50">
                                <th className="px-6 py-4">Quotation ID</th>
                                <th className="px-6 py-4">Client / Project</th>
                                <th className="px-6 py-4">Date</th>
                                <th className="px-6 py-4">Amount</th>
                                <th className="px-6 py-4">Status</th>
                                <th className="px-6 py-4 text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-10 text-center">
                                        <div className="flex flex-col items-center gap-2">
                                            <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                                            <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Loading Quotations...</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : filteredQuotations.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-10 text-center text-slate-400 text-sm font-bold uppercase tracking-widest">
                                        No quotations found
                                    </td>
                                </tr>
                            ) : (
                                pagedQuotations.map((q) => (
                                    <tr key={q.id} className="hover:bg-slate-50/50 transition-colors group">
                                        <td className="px-6 py-4">
                                            <span className="text-sm font-bold text-slate-800">{q.quotation_no || `QTN-${q.id}`}</span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="space-y-0.5">
                                                <p className="text-sm font-bold text-slate-700">{q.client_name}</p>
                                                <p className="text-xs text-slate-400">{q.project_name}</p>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="text-xs font-semibold text-slate-500">
                                                {q.created_at ? new Date(q.created_at).toLocaleDateString() : 'N/A'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="text-sm font-black text-slate-700">{fmt(q.grand_total || 0)}</span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-tight ${getStatusColor(q.status || "draft")}`}>
                                                {getStatusIcon(q.status || "draft")}
                                                {q.status || "draft"}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center justify-center gap-2">
                                                    {activeTab !== 'dummy_quotations' && (() => {
                                                        const isRejected = q.status?.toLowerCase() === 'rejected' || q.status?.toLowerCase() === 'declined' || q.status?.toLowerCase() === 'cancelled';
                                                        const isApproved = q.status?.toLowerCase() === 'approved';
                                                        const isConverted = q.status?.toLowerCase() === 'converted';

                                                        if (isApproved || isConverted) return null;

                                                        return (
                                                            <>
                                                                <button
                                                                    onClick={() => {
                                                                        if (isRejected) {
                                                                            toast.error("Cannot approve a rejected quotation. Please edit and update first.");
                                                                            return;
                                                                        }
                                                                        if (q.id) handleApprove(q.id);
                                                                    }}
                                                                    disabled={isRejected}
                                                                    title={isRejected ? "Cannot approve a rejected quotation. Please edit and update first." : "Approve Quotation"}
                                                                    className={`p-2 transition-colors ${
                                                                        isRejected
                                                                            ? "text-slate-300 opacity-40 cursor-not-allowed hover:text-slate-300"
                                                                            : "text-slate-400 hover:text-emerald-500"
                                                                    }`}
                                                                >
                                                                    <CheckCircle className="w-4 h-4" />
                                                                </button>
                                                                {!isRejected && (
                                                                    <button
                                                                        onClick={() => q.id && setRejectTarget(q.id)}
                                                                        title="Reject Quotation"
                                                                        className="p-2 text-slate-400 hover:text-rose-500 transition-colors"
                                                                    >
                                                                        <XCircle className="w-4 h-4" />
                                                                    </button>
                                                                )}
                                                            </>
                                                        );
                                                    })()}
                                                {q.status?.toLowerCase() === 'approved' && (
                                                    <button
                                                        onClick={() => q.id && handleConvertQuotation(q.id)}
                                                        className="p-2 text-slate-400 hover:text-emerald-500 transition-colors"
                                                        title="Convert to Invoice"
                                                    >
                                                        <Zap className="w-4 h-4 text-emerald-500" />
                                                    </button>
                                                )}
                                                {activeTab !== 'dummy_quotations' && (() => {
                                                    const isRejected = q.status?.toLowerCase() === 'rejected' || q.status?.toLowerCase() === 'declined' || q.status?.toLowerCase() === 'cancelled';
                                                    const isConverted = q.status?.toLowerCase() === 'converted';

                                                    if (isConverted) return null;

                                                    return (
                                                        <button
                                                            onClick={() => {
                                                                if (isRejected) {
                                                                    toast.error("Cannot send a rejected quotation. Please edit and update first.");
                                                                    return;
                                                                }
                                                                if (q.id) handleSendQuotation(q.id);
                                                            }}
                                                            disabled={isRejected}
                                                            className={`p-2 transition-colors ${
                                                                isRejected
                                                                    ? "text-slate-300 opacity-40 cursor-not-allowed hover:text-slate-300"
                                                                    : "text-slate-400 hover:text-blue-500"
                                                                }`}
                                                            title={isRejected ? "Cannot send a rejected quotation. Please edit and update first." : "Send Quotation"}
                                                        >
                                                            <Send className="w-4 h-4" />
                                                        </button>
                                                    );
                                                })()}
                                                <button
                                                    onClick={() => navigate(activeTab === 'dummy_quotations' ? `/accountant/quotations/draft/${q.id}` : `/accountant/quotations/view/${q.id}`)}
                                                    className="p-2 text-slate-400 hover:text-primary transition-colors"
                                                    title="View / Edit Quotation"
                                                >
                                                    <Eye className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={() => q.id && handlePreviewPDF(q.id)}
                                                    disabled={isFetchingPreview}
                                                    className="p-2 text-slate-400 hover:text-emerald-500 transition-colors hidden md:block disabled:opacity-50"
                                                    title="Download PDF"
                                                >
                                                    <Download className="w-4 h-4" />
                                                </button>
                                                {(() => {
                                                    const isApproved = q.status?.toLowerCase() === 'approved';
                                                    const isConverted = q.status?.toLowerCase() === 'converted';
                                                    const isProtected = isApproved || isConverted;
                                                    const deleteTitle = isApproved
                                                        ? "Approved quotations cannot be deleted"
                                                        : isConverted
                                                        ? "Converted quotations cannot be deleted"
                                                        : "Delete Quotation";

                                                    return (
                                                        <button
                                                            onClick={() => {
                                                                if (isApproved) {
                                                                    toast.error("Approved quotations cannot be deleted.");
                                                                    return;
                                                                }
                                                                if (isConverted) {
                                                                    toast.error("Converted quotations cannot be deleted.");
                                                                    return;
                                                                }
                                                                if (q.id) setDeleteTarget(q.id);
                                                            }}
                                                            title={deleteTitle}
                                                            className={`p-2 transition-colors ${
                                                                isProtected
                                                                    ? "text-slate-300 opacity-40 cursor-not-allowed hover:text-slate-300"
                                                                    : "text-slate-400 hover:text-rose-500"
                                                            }`}
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    );
                                                })()}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="p-4 border-t border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4 bg-slate-50/50">
                    <div className="flex items-center gap-3">
                        <span className="text-xs text-slate-500 font-semibold">Records per page:</span>
                        <select
                            value={recordsPerPage}
                            onChange={(e) => { setRecordsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                            className="text-sm border-slate-200 rounded-lg focus:ring-primary focus:border-primary font-medium"
                        >
                            <option value={10}>10</option>
                            <option value={20}>20</option>
                            <option value={50}>50</option>
                            <option value={100}>100</option>
                        </select>
                    </div>

                    <div className="flex items-center gap-4">
                        <span className="text-sm text-slate-600 font-medium">
                            Showing {displayData.length === 0 ? 0 : (currentPage - 1) * recordsPerPage + 1} - {Math.min(currentPage * recordsPerPage, displayData.length)} of {displayData.length} records
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
                            </button>
                            <div className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-xs font-bold text-slate-700">
                                {currentPage}
                            </div>
                            <button
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages || totalPages === 0}
                                className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Modals */}
            <ConfirmModal
                isOpen={deleteTarget !== null}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleDelete}
                isLoading={isDeleting}
                title="Delete Quotation"
                message="Are you sure you want to permanently delete this quotation? This action cannot be undone."
                confirmText="Delete"
                type="danger"
            />
            
            <RejectReasonModal
                isOpen={rejectTarget !== null}
                onClose={() => setRejectTarget(null)}
                onConfirm={handleReject}
                isLoading={isRejecting}
                title="Reject Quotation"
            />
        </div>
    );
};

// 2.5 Client Invoices Section
const ClientInvoicesSection = ({ initialSubTab }: { initialSubTab?: string; }) => {
  const [activeSubTab, setActiveSubTab] = useState<"create_labour" | "labour_list" | "create_material" | "material_list" | "create_measurement">(
    (initialSubTab as any) || "labour_list"
  );
  const [search, setSearch] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("All");

  const [projects, setProjects] = useState<any[]>([]);
  const [labourInvoices, setLabourInvoices] = useState<any[]>([]);
  const [materialInvoices, setMaterialInvoices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedProjectFilter, setSelectedProjectFilter] = useState<string>("All");
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>("ALL INVOICE");

  const [viewInvoiceId, setViewInvoiceId] = useState<number | null>(null);
  const [editInvoiceId, setEditInvoiceId] = useState<number | null>(null);
  const [deleteInvoiceId, setDeleteInvoiceId] = useState<number | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [recordsPerPage, setRecordsPerPage] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, selectedProjectFilter, selectedStatus, selectedTypeFilter, activeSubTab]);

  useEffect(() => {
    if (activeSubTab === "labour_list") setSelectedTypeFilter("LABOUR");
    else if (activeSubTab === "material_list") setSelectedTypeFilter("MATERIAL");
  }, [activeSubTab]);

  // Fetch logic for list endpoints
  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const projPromise = projectService.getProjects();
        let pRes: any = [];
        try { pRes = await projPromise; } catch (e) { console.error(e); }

        const projList = Array.isArray(pRes) ? pRes : (pRes.data || pRes.items || []);
        setProjects(projList);

        let invRes: any = { data: [] };
        try { invRes = await api.get('/invoices'); } catch (e) { console.error(e); }

        const allInvoices = Array.isArray(invRes.data) ? invRes.data : (invRes.data?.items || []);
        const sortedInvoices = [...allInvoices].sort((a: any, b: any) => b.id - a.id);
        setLabourInvoices(sortedInvoices);
        setMaterialInvoices(sortedInvoices);
      } catch (err: any) {
        console.error("Failed to fetch invoices data:", err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [activeSubTab]);

  const refreshInvoices = async () => {
    try {
      const invRes = await api.get('/invoices');
      const allInvoices = Array.isArray(invRes.data) ? invRes.data : (invRes.data?.items || []);
      const sortedInvoices = [...allInvoices].sort((a: any, b: any) => b.id - a.id);
      setLabourInvoices(sortedInvoices);
      setMaterialInvoices(sortedInvoices);
    } catch (e) { console.error(e); }
  };

  const handleDeleteInvoice = async () => {
    if (!deleteInvoiceId) return;
    try {
      await api.delete(`/invoices/${deleteInvoiceId}`);
      toast.success("Invoice deleted successfully!");
      setDeleteInvoiceId(null);
      refreshInvoices();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Failed to delete invoice");
    }
  };

  const handleDownloadPdf = async (id: number) => {
    try {
      toast.loading("Generating PDF...", { id: "pdf-toast" });
      const response = await api.get(`/invoices/${id}/pdf`, { responseType: 'blob' });

      // Create a URL for the blob
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));

      // Create a temporary link element to trigger the download
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Invoice_${id}.pdf`);
      document.body.appendChild(link);
      link.click();

      // Clean up
      link.parentNode?.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success("PDF downloaded successfully!", { id: "pdf-toast" });
    } catch (error) {
      console.error(error);
      toast.error("Failed to download PDF", { id: "pdf-toast" });
    }
  };

  const subTabs = [
    { key: "create_labour", label: "Create Labour Invoice" },
    { key: "labour_list", label: "Labour Invoice List" },
    { key: "create_material", label: "Create Material Invoice" },
    { key: "material_list", label: "Material Invoice List" },
    { key: "create_measurement", label: "Create from Measurement" }
  ];

  const activeInvoices = activeSubTab.includes("labour") ? labourInvoices : materialInvoices;

  const filtered = activeInvoices.filter(inv => {
    const pName = projects.find(p => p.id === inv.project_id)?.project_name || "";
    const cName = projects.find(p => p.id === inv.project_id)?.client_name || "";

    const matchType = selectedTypeFilter === "ALL INVOICE" ||
      inv.type?.toUpperCase() === selectedTypeFilter ||
      (selectedTypeFilter === "INVOICE" && (inv.type?.toUpperCase() === "INVOICE" || inv.type?.toUpperCase() === "OWNER"));
    const matchProject = selectedProjectFilter === "All" || String(inv.project_id) === selectedProjectFilter;
    const matchSearch = `INV-${inv.id}`.toLowerCase().includes(search.toLowerCase()) ||
      pName.toLowerCase().includes(search.toLowerCase()) ||
      cName.toLowerCase().includes(search.toLowerCase());
    const matchStatus = selectedStatus === "All" || inv.status?.toLowerCase() === selectedStatus.toLowerCase();
    return matchType && matchProject && matchSearch && matchStatus;
  });

  const totalPages = Math.ceil(filtered.length / recordsPerPage);
  const paginatedInvoices = filtered.slice((currentPage - 1) * recordsPerPage, currentPage * recordsPerPage);

  const portfolioValue = filtered.reduce((s, i) => s + (Number(i.total_amount) || 0), 0);
  const pendingValue = filtered.reduce((s, i) => s + (Number(i.pending_amount) || 0), 0);
  const paidValue = filtered.reduce((s, i) => s + (Number(i.paid_amount) || 0), 0);

  // Form states
  const [formData, setFormData] = useState({
    project_id: "",
    start_date: "",
    end_date: "",
    measurement_id: ""
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [measurements, setMeasurements] = useState<any[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const inputClasses = (error?: string) =>
    `w-full text-sm border rounded-xl px-4 py-3 outline-none transition-all ${error
      ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50 focus:bg-white'
      : 'border-slate-200 bg-white focus:ring-2 focus:ring-primary/20'
    }`;

  useEffect(() => {
    if (formData.project_id && activeSubTab === "create_measurement") {
      measurementService.getMeasurementsByProject(Number(formData.project_id))
        .then(data => setMeasurements(data || []))
        .catch(err => {
          console.error("Failed to load measurements:", err);
          setMeasurements([]);
        });
    }
  }, [formData.project_id, activeSubTab]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: Record<string, string> = {};
    if (!formData.project_id) newErrors.project_id = "Project is required";
    if (activeSubTab === "create_labour") {
      if (!formData.start_date) newErrors.start_date = "Start Date is required";
      if (!formData.end_date) newErrors.end_date = "End Date is required";
    }
    if (activeSubTab === "create_measurement") {
      if (!formData.measurement_id) newErrors.measurement_id = "Measurement is required";
    }

    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) {
      toast.error("Please fill in all mandatory fields");
      return;
    }

    setIsSubmitting(true);
    try {
      if (activeSubTab === "create_labour") {
        await api.post('/invoices/labour', {
          project_id: Number(formData.project_id),
          start_date: formData.start_date,
          end_date: formData.end_date
        });
        toast.success("Labour Invoice created successfully!");
        setActiveSubTab("labour_list");
      } else if (activeSubTab === "create_measurement") {
        if (!formData.measurement_id) {
          toast.error("Please enter a measurement ID.");
          setIsSubmitting(false);
          return;
        }
        await financeService.createInvoiceFromMeasurement(Number(formData.measurement_id));
        toast.success("Measurement Invoice created successfully!");
        setActiveSubTab("labour_list"); // fallback list
      } else {
        await api.post(`/invoices/material?project_id=${Number(formData.project_id)}`);
        toast.success("Material Invoice created successfully!");
        setActiveSubTab("material_list");
      }
      setFormData({ project_id: "", start_date: "", end_date: "", measurement_id: "" });
    } catch (err: any) {
      let errorMsg = "Failed to create invoice";
      if (err.response?.data?.detail) {
        if (typeof err.response.data.detail === 'string') {
          errorMsg = err.response.data.detail;
        } else if (Array.isArray(err.response.data.detail)) {
          errorMsg = err.response.data.detail.map((d: any) => `${d.loc?.[1] || d.loc?.[0] || 'Field'}: ${d.msg}`).join(", ");
        }
      }
      toast.error(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {(activeSubTab === "labour_list" || activeSubTab === "material_list") && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 flex flex-col justify-between">
            <p className="text-[10px] font-bold text-slate-800 uppercase tracking-widest mb-1">Portfolio Value</p>
            <p className="text-2xl font-bold text-blue-600">{fmt(portfolioValue)}</p>
            <p className="text-xs text-slate-400 mt-2">{filtered.length} records</p>
          </div>
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 flex flex-col justify-between">
            <p className="text-[10px] font-bold text-slate-800 uppercase tracking-widest mb-1">Pending</p>
            <p className="text-2xl font-bold text-orange-500">{fmt(pendingValue)}</p>
            <p className="text-xs text-slate-400 mt-2">Requires action</p>
          </div>
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 flex flex-col justify-between">
            <p className="text-[10px] font-bold text-slate-800 uppercase tracking-widest mb-1">Paid</p>
            <p className="text-2xl font-bold text-emerald-500">{fmt(paidValue)}</p>
            <p className="text-xs text-slate-400 mt-2">Completed</p>
          </div>
        </div>
      )}

      <div className="flex flex-col xl:flex-row justify-between gap-4">
        <div className="flex bg-white border border-slate-200 rounded-xl p-1 gap-1 flex-wrap h-fit">
          {subTabs.map(t => (
            <button key={t.key} onClick={() => { setActiveSubTab(t.key as any); }}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${activeSubTab === t.key ? "bg-primary text-white shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
              {t.label}
            </button>
          ))}
        </div>
        {(activeSubTab === "labour_list" || activeSubTab === "material_list") && (
          <div className="flex flex-wrap items-center gap-3 w-full xl:w-auto">
            <select value={selectedTypeFilter} onChange={e => setSelectedTypeFilter(e.target.value)}
              className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none bg-white font-semibold text-slate-600 cursor-pointer w-full sm:w-auto flex-1 sm:flex-none">
              <option value="ALL INVOICE">ALL INVOICE</option>
              <option value="INVOICE">INVOICE</option>
              <option value="LABOUR">LABOUR</option>
              <option value="MATERIAL">MATERIAL</option>
            </select>
            <select value={selectedProjectFilter} onChange={e => setSelectedProjectFilter(e.target.value)}
              className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none bg-white font-semibold text-slate-600 cursor-pointer w-full sm:w-auto flex-1 sm:flex-none max-w-full sm:max-w-[200px]">
              <option value="All">All Projects</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>{p.project_name}</option>
              ))}
            </select>
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search…"
              className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary/20 w-full sm:w-44 bg-white flex-1 sm:flex-none" />
            <select value={selectedStatus} onChange={e => setSelectedStatus(e.target.value)}
              className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none bg-white font-semibold text-slate-600 cursor-pointer w-full sm:w-auto flex-1 sm:flex-none">
              <option value="All">ALL STATUS</option>
              <option value="Pending">PENDING</option>
              <option value="Paid">PAID</option>
              <option value="Partial">PARTIAL</option>
            </select>
          </div>
        )}
      </div>

      {(activeSubTab === "labour_list" || activeSubTab === "material_list") && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="overflow-x-auto pb-3 scrollbar-thin">
            <table className="w-full text-left min-w-max">
              <thead className="bg-slate-50/60 border-b border-slate-100">
                <tr>
                  {["project_name", "type", "amount", "gst_percent", "gst_amount", "tax_percent", "tax_amount", "total_amount", "paid_amount", "pending_amount", "status", "description", "created_at", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3 text-[10px] font-black text-slate-800 uppercase tracking-widest whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {isLoading ? (
                  <tr>
                    <td colSpan={14} className="px-4 py-8 text-center text-slate-400 text-sm">Loading invoices...</td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={14} className="px-4 py-8 text-center text-slate-400 text-sm">No invoices found.</td>
                  </tr>
                ) : paginatedInvoices.map(inv => {
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors whitespace-nowrap">
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <ProjectNameCell projectId={inv.project_id} projects={projects} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{inv.type}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{inv.amount}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{inv.gst_percent}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{inv.gst_amount}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{inv.tax_percent}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{inv.tax_amount}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{inv.total_amount}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{inv.paid_amount}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{inv.pending_amount}</td>
                      <td className="px-4 py-3"><span className={`px-2 py-0.5 text-[10px] font-black rounded-full uppercase tracking-widest ${statusBadge(inv.status)}`}>{inv.status || "PENDING"}</span></td>
                      <td className="px-4 py-3 text-xs text-slate-600">{inv.description}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{inv.created_at || ''}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-row gap-3 items-center justify-start">
                          <button onClick={() => setViewInvoiceId(inv.id)} title="View" className="text-slate-400 hover:text-primary transition-colors"><Eye className="w-4 h-4" /></button>
                          <button onClick={() => handleDownloadPdf(inv.id)} title="Download PDF" className="text-slate-400 hover:text-emerald-500 transition-colors"><Download className="w-4 h-4" /></button>
                          <button onClick={() => setEditInvoiceId(inv.id)} title="Edit" className="text-slate-400 hover:text-blue-500 transition-colors"><Pencil className="w-4 h-4" /></button>
                          <button onClick={() => setDeleteInvoiceId(inv.id)} title="Delete" className="text-slate-400 hover:text-red-500 transition-colors"><Trash className="w-4 h-4" /></button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/50">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 font-semibold">Records per page:</span>
              <select
                value={recordsPerPage}
                onChange={(e) => { setRecordsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                className="text-xs border border-slate-200 rounded-lg px-2 py-1 outline-none font-semibold text-slate-600 bg-white"
              >
                {[10, 20, 50].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <span className="text-xs text-slate-500 font-semibold">
              Showing {filtered.length === 0 ? 0 : (currentPage - 1) * recordsPerPage + 1} - {Math.min(currentPage * recordsPerPage, filtered.length)} of {filtered.length} records
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:bg-white hover:text-slate-600 disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="w-7 h-7 flex items-center justify-center rounded-lg bg-primary text-white text-xs font-bold shadow-sm">
                {currentPage}
              </span>
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages || totalPages === 0}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:bg-white hover:text-slate-600 disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {(activeSubTab === "create_labour" || activeSubTab === "create_material" || activeSubTab === "create_measurement") && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-8 max-w-2xl mx-auto">
          <h2 className="text-lg font-bold text-slate-800 mb-6 border-b border-slate-100 pb-4">
            {activeSubTab === "create_labour" ? "Create Labour Invoice" : activeSubTab === "create_measurement" ? "Create Measurement Invoice" : "Create Material Invoice"}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-widest mb-2">Select Project <span className="text-rose-500">*</span></label>
              <select
                value={formData.project_id}
                onChange={e => {
                  setFormData({ ...formData, project_id: e.target.value });
                  if (errors.project_id) setErrors({ ...errors, project_id: "" });
                }}
                className={inputClasses(errors.project_id)}
              >
                <option value="">-- Choose Project --</option>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.project_name} {p.client_name ? `(${p.client_name})` : ''}</option>
                ))}
              </select>
              {errors.project_id && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.project_id}</p>}
            </div>

            {activeSubTab === "create_labour" && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-widest mb-2">Start Date <span className="text-rose-500">*</span></label>
                  <input
                    type="date"
                    value={formData.start_date}
                    onChange={e => {
                      setFormData({ ...formData, start_date: e.target.value });
                      if (errors.start_date) setErrors({ ...errors, start_date: "" });
                    }}
                    className={inputClasses(errors.start_date)}
                  />
                  {errors.start_date && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.start_date}</p>}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-widest mb-2">End Date <span className="text-rose-500">*</span></label>
                  <input
                    type="date"
                    value={formData.end_date}
                    onChange={e => {
                      setFormData({ ...formData, end_date: e.target.value });
                      if (errors.end_date) setErrors({ ...errors, end_date: "" });
                    }}
                    className={inputClasses(errors.end_date)}
                  />
                  {errors.end_date && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.end_date}</p>}
                </div>
              </div>
            )}

            {activeSubTab === "create_measurement" && (
              <div className="mb-6 bg-blue-50/50 p-4 rounded-xl border border-blue-100">
                <label className="block text-[10px] font-bold text-slate-800 uppercase tracking-widest mb-1.5 ml-1">Select Measurement <span className="text-rose-500">*</span></label>
                <select
                  className={`w-full px-4 py-2.5 border rounded-xl text-sm outline-none transition-all ${errors.measurement_id
                      ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50 focus:bg-white'
                      : 'border-slate-200 bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary'
                    } disabled:opacity-50`}
                  value={formData.measurement_id}
                  onChange={e => {
                    setFormData({ ...formData, measurement_id: e.target.value });
                    if (errors.measurement_id) setErrors({ ...errors, measurement_id: "" });
                  }}
                  disabled={!formData.project_id}
                >
                  <option value="">-- Choose Measurement --</option>
                  {measurements.map(m => (
                    <option key={m.id} value={m.id}>{m.name || m.title || m.description || m.item_name || 'Measurement'} - {m.status}</option>
                  ))}
                </select>
                {errors.measurement_id && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.measurement_id}</p>}
                {!formData.project_id && (
                  <p className="text-xs text-amber-600 mt-2 font-medium">
                    Please select a project first to view its measurements.
                  </p>
                )}
                {formData.project_id && measurements.length === 0 && (
                  <p className="text-xs text-amber-600 mt-2 font-medium">
                    No measurements found for this project.
                  </p>
                )}
                <p className="text-xs text-blue-600 mt-2">
                  Invoice will be generated using the approved quantities and rates from this measurement record.
                </p>
              </div>
            )}

            <div className="pt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setActiveSubTab(activeSubTab === "create_labour" ? "labour_list" : "material_list")}
                className="px-6 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-bold hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-50"
              >
                {isSubmitting ? "Saving..." : activeSubTab === "create_labour" ? "Save Labour" : activeSubTab === "create_measurement" ? "Save Measurement" : "Save Material"}
              </button>
            </div>
          </form>
        </div>
      )}

      {viewInvoiceId && (
        <InvoiceViewModal invoiceId={viewInvoiceId} projects={projects} onClose={() => setViewInvoiceId(null)} onSuccess={() => { setViewInvoiceId(null); refreshInvoices(); }} />
      )}

      {editInvoiceId && (
        <InvoiceEditModal invoiceId={editInvoiceId} onClose={() => setEditInvoiceId(null)} onSuccess={() => { setEditInvoiceId(null); refreshInvoices(); }} />
      )}

      <ConfirmModal
        isOpen={!!deleteInvoiceId}
        onClose={() => setDeleteInvoiceId(null)}
        onConfirm={handleDeleteInvoice}
        title="Delete Invoice"
        message="Are you sure you want to delete this invoice? This action cannot be undone."
      />
    </div>
  );
};
const RABillsSection = ({ initialSubTab }: { initialSubTab?: string; }) => {
  const [, setSearchParams] = useSearchParams();
  const [activeSubTab, setActiveSubTab] = useState<"list" | "create" | "approval" | "payments">(
    (initialSubTab as any) || "list"
  );

  // ── dropdown data ──
  const [projects, setProjects] = useState<any[]>([]);
  const [contractors, setContractors] = useState<any[]>([]);
  const [measurements, setMeasurements] = useState<any[]>([]);
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [dropdownLoading, setDropdownLoading] = useState(false);

  const defaultForm = {
    project_id: "" as any,
    contractor_id: "" as any,
    measurement_id: "" as any,
    work_order_id: "" as any,
    bill_number: "",
    work_description: "",
    gross_amount: "" as any,
    gst_percent: 18 as any,
    deductions: "" as any,
    material_deduction: "" as any,
    other_deduction: "" as any,
    auto_deduct_materials: false,
    tds_amount: "" as any,
    retention_amount: "" as any,
    security_deposit_recovery: "" as any,
    bill_date: new Date().toISOString().split("T")[0],
  };
  const [formData, setFormData] = useState<any>(defaultForm);
  const [woRecoverySummary, setWoRecoverySummary] = useState<any>(null);
  const [isWoRecoveryModalOpen, setIsWoRecoveryModalOpen] = useState(false);
  const [selectedRecoveryWoId, setSelectedRecoveryWoId] = useState<string>("");
  const [woRecoveryModalData, setWoRecoveryModalData] = useState<any>(null);
  const [woRecoveryModalLoading, setWoRecoveryModalLoading] = useState(false);

  const [isGenWoBillModalOpen, setIsGenWoBillModalOpen] = useState(false);
  const [genWoId, setGenWoId] = useState<string>("");
  const [genWoAutoDeduct, setGenWoAutoDeduct] = useState<boolean>(true);
  const [genWoMatDed, setGenWoMatDed] = useState<string>("");
  const [genWoOtherDed, setGenWoOtherDed] = useState<string>("");
  const [genWoGstPct, setGenWoGstPct] = useState<string>("18");
  const [genWoBillDate, setGenWoBillDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [genWoRecoveryData, setGenWoRecoveryData] = useState<any>(null);
  const [isGeneratingFromWoModal, setIsGeneratingFromWoModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleTabChange = (key: "list" | "create" | "approval" | "payments") => {
    setActiveSubTab(key);
    setSearchParams({ sub: key }, { replace: true });
    if (key !== "create") {
      setEditingRABill(null);
      setFormData(defaultForm);
      setErrors({});
    }
  };
  const [raBills, setRaBills] = useState<any[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filterProject, setFilterProject] = useState("All");
  const [filterContractor, setFilterContractor] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const [viewingRABill, setViewingRABill] = useState<any>(null);
  const [editingRABill, setEditingRABill] = useState<any>(null);
  const [rejectingRABill, setRejectingRABill] = useState<any>(null);
  const [rejectRemarks, setRejectRemarks] = useState("");
  const [payingRABill, setPayingRABill] = useState<any>(null);
  const [payForm, setPayForm] = useState({ date: new Date().toISOString().split("T")[0], mode: "Bank Transfer", reference: "", remarks: "" });
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [raCurrentPage, setRaCurrentPage] = useState(1);
  const [raRecordsPerPage, setRaRecordsPerPage] = useState(10);

  useEffect(() => {
    setRaCurrentPage(1);
  }, [search, filterStatus, filterProject, filterContractor, filterDateFrom, filterDateTo, activeSubTab]);

  // ── fetch ALL dropdown data when "create" tab opens ──
  useEffect(() => {
    if (activeSubTab !== "create") return;
    const fetchAll = async () => {
      setDropdownLoading(true);
      try {
        // 1. Projects
        const projRes = await projectService.getProjects(100, 0).catch(() => []);
        const projList: any[] = Array.isArray(projRes) ? projRes : (projRes as any).items || [];
        setProjects(projList);

        // 2. Contractors — GET /api/v1/contractors (requires auth, returns ContractorOut[])
        const contrRes = await api.get("/contractors", { params: { limit: 200 } }).catch(() => ({ data: [] }));
        const contrRaw = Array.isArray(contrRes.data) ? contrRes.data : (contrRes.data?.items || []);
        setContractors(contrRaw.map((c: any) => ({
          id: c.id,
          name: c.name || "Unknown Contractor",
          code: c.contractor_id || "",
          work_type: c.work_type || "",
        })));

        // 3. Measurements — no global GET exists, fetch for all projects concurrently
        if (projList.length > 0) {
          const measResults = await Promise.allSettled(
            projList.slice(0, 10).map((p: any) =>   // limit to first 10 projects
              measurementService.getMeasurementsByProject(Number(p.id)).catch(() => [])
            )
          );
          const allMeas: any[] = [];
          measResults.forEach(r => {
            if (r.status === "fulfilled") allMeas.push(...(r.value || []));
          });
          setMeasurements(allMeas);
        }

        // 4. Work Orders — GET /api/v1/work-orders (auth required, no project filter needed)
        const woRes = await api.get("/work-orders").catch(() => ({ data: [] }));
        const woList = Array.isArray(woRes.data) ? woRes.data : (woRes.data?.items || []);
        setWorkOrders(woList);

      } catch (_) { }
      setDropdownLoading(false);
    };
    fetchAll();
  }, [activeSubTab]);

  // ── when project changes, re-filter measurements & work-orders by project ──
  useEffect(() => {
    if (!formData.project_id) return; // keep the full list when no project

    // re-fetch measurements for the selected project
    measurementService.getMeasurementsByProject(Number(formData.project_id))
      .then(d => { setMeasurements(Array.isArray(d) ? d : []); })
      .catch(() => { setMeasurements([]); });

    // re-fetch work orders for the selected project
    api.get("/work-orders", { params: { project_id: formData.project_id, limit: 200 } })
      .then(res => {
        const d = res.data;
        const list = Array.isArray(d) ? d : (d?.items || []);
        setWorkOrders(list);
      })
      .catch(() => { setWorkOrders([]); });
  }, [formData.project_id]);

  // Fetch Material Recovery Summary when a Work Order is selected in Create RA Bill
  useEffect(() => {
    if (!formData.work_order_id) {
      setWoRecoverySummary(null);
      return;
    }
    api.get(`/billing/work-orders/${formData.work_order_id}/material-recovery-summary`)
      .then(res => setWoRecoverySummary(res.data))
      .catch(() => setWoRecoverySummary(null));
  }, [formData.work_order_id]);

  useEffect(() => {
    if (!isWoRecoveryModalOpen || !selectedRecoveryWoId) {
      if (!selectedRecoveryWoId) setWoRecoveryModalData(null);
      return;
    }
    setWoRecoveryModalLoading(true);
    api.get(`/billing/work-orders/${selectedRecoveryWoId}/material-recovery-summary`)
      .then(res => setWoRecoveryModalData(res.data))
      .catch(() => setWoRecoveryModalData(null))
      .finally(() => setWoRecoveryModalLoading(false));
  }, [isWoRecoveryModalOpen, selectedRecoveryWoId]);

  useEffect(() => {
    if (!isGenWoBillModalOpen || !genWoId) {
      setGenWoRecoveryData(null);
      return;
    }
    api.get(`/billing/work-orders/${genWoId}/material-recovery-summary`)
      .then(res => setGenWoRecoveryData(res.data))
      .catch(() => setGenWoRecoveryData(null));
  }, [isGenWoBillModalOpen, genWoId]);

  // ── fetch RA bills list when "list" tab is active ──
  useEffect(() => {
    if (activeSubTab === "create") return;
    const fetchList = async () => {
      setListLoading(true);
      try {
        const projRes = await projectService.getProjects(100, 0).catch(() => []);
        const loadedProjects = Array.isArray(projRes) ? projRes : (projRes as any).items || [];
        setProjects(loadedProjects);

        const [billsRes, contrRes, woRes, quotRes, measResults] = await Promise.allSettled([
          api.get("/billing", { params: { limit: 200 } }).catch(() => ({ data: [] })),
          api.get("/contractors", { params: { limit: 200 } }).catch(() => ({ data: [] })),
          api.get("/work-orders", { params: { limit: 200 } }).catch(() => ({ data: [] })),
          api.get("/quotations/", { params: { limit: 200 } }).catch(() => ({ data: [] })),
          loadedProjects.length > 0 ? Promise.allSettled(
            loadedProjects.slice(0, 10).map((p: any) =>
              measurementService.getMeasurementsByProject(Number(p.id)).catch(() => [])
            )
          ) : Promise.resolve([])
        ]);

        if (contrRes.status === "fulfilled") {
          const raw = contrRes.value?.data;
          const contrList = Array.isArray(raw) ? raw : (raw?.items || []);
          setContractors(contrList.map((c: any) => ({
            id: c.id,
            name: c.name || "Unknown Contractor",
            code: c.contractor_id || "",
            work_type: c.work_type || "",
          })));
        }

        if (measResults.status === "fulfilled") {
          const allMeas: any[] = [];
          (measResults.value as any[]).forEach((r: any) => {
            if (r.status === "fulfilled") allMeas.push(...(r.value || []));
          });
          setMeasurements(allMeas);
        }

        if (woRes.status === "fulfilled") {
          const raw = woRes.value?.data;
          setWorkOrders(Array.isArray(raw) ? raw : (raw?.items || []));
        }
        if (quotRes.status === "fulfilled") {
          const raw = quotRes.value?.data;
          setQuotations(Array.isArray(raw) ? raw : (raw?.items || []));
        }

        if (billsRes.status === "fulfilled") {
          const raw = billsRes.value.data;
          const billsList = Array.isArray(raw) ? raw : (raw?.items || []);
          setRaBills(billsList);
        }
      } catch (e) {
        console.error("Failed to load RA bills", e);
      } finally {
        setListLoading(false);
      }
    };
    fetchList();
  }, [activeSubTab, refreshTrigger]);

  const handleView = async (id: number) => {
    try {
      const res = await api.get(`/billing/${id}`);
      setViewingRABill(res.data);
    } catch (e) {
      toast.error("Failed to load RA Bill details");
    }
  };
  const handleSubmitRABill = async (id: number) => {
    setRaBills(prev => prev.map(rb => rb.id === id ? { ...rb, status: "Pending Approval" } : rb));
    try {
      await api.put(`/billing/${id}/submit`);
      toast.success("RA Bill submitted for approval!");
      setRefreshTrigger(prev => prev + 1);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.message || "Failed to submit RA Bill");
      setRefreshTrigger(prev => prev + 1); // Revert on failure
    }
  };

  const handlePayRABill = (id: number) => {
    const b = raBills.find(x => x.id === id);
    if (b) {
      setPayingRABill(b);
      setPayForm({ date: new Date().toISOString().split("T")[0], mode: "Bank Transfer", reference: "", remarks: "" });
    }
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingRABill) return;
    const id = payingRABill.id;
    setRaBills(prev => prev.map(rb => rb.id === id ? { ...rb, status: "Paid" } : rb));
    try {
      // Pass payment details if the API supports it
      await api.put(`/billing/${id}/pay`, payForm);
      toast.success("RA Bill marked as paid!");
      setRefreshTrigger(prev => prev + 1);
      setPayingRABill(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.message || "Failed to mark RA Bill as paid");
      setRefreshTrigger(prev => prev + 1);
    }
  };


  const handleApprove = async (id: number) => {
    setRaBills(prev => prev.map(rb => rb.id === id ? { ...rb, status: "Certified" } : rb));
    try {
      await api.put(`/billing/${id}/approve`);
      toast.success("RA Bill approved!");
      setRefreshTrigger(prev => prev + 1);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.message || "Failed to approve RA Bill");
      setRefreshTrigger(prev => prev + 1); // Revert on failure
    }
  };

  const handleReject = (id: number) => {
    const b = raBills.find(x => x.id === id);
    if (b) {
      setRejectingRABill(b);
      setRejectRemarks("");
    }
  };

  const handleRejectSubmit = async () => {
    if (!rejectRemarks.trim()) {
      toast.error("Remarks are mandatory for rejection.");
      return;
    }
    const id = rejectingRABill.id;
    setRaBills(prev => prev.map(rb => rb.id === id ? { ...rb, status: "Rejected" } : rb));
    try {
      await api.put(`/billing/${id}/reject`, { remarks: rejectRemarks });
      toast.success("RA Bill rejected.");
      setRefreshTrigger(prev => prev + 1);
      setRejectingRABill(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.message || "Failed to reject RA Bill");
      setRefreshTrigger(prev => prev + 1);
    }
  };

  const [deleteRABillId, setDeleteRABillId] = useState<number | null>(null);
  const [isDeletingRABill, setIsDeletingRABill] = useState(false);

  const handleDeleteConfirm = async () => {
    if (!deleteRABillId) return;
    try {
      setIsDeletingRABill(true);
      await api.delete(`/billing/${deleteRABillId}`);
      toast.success("RA Bill deleted successfully!");
      setRefreshTrigger(prev => prev + 1);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.message || "Failed to delete RA Bill");
    } finally {
      setIsDeletingRABill(false);
      setDeleteRABillId(null);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: Record<string, string> = {};
    if (!formData.project_id) newErrors.project_id = "Project is required";
    if (!formData.contractor_id) newErrors.contractor_id = "Contractor is required";
    if (!formData.bill_date) newErrors.bill_date = "Bill Date is required";
    if (!formData.work_description) newErrors.work_description = "Work Description is required";
    if (formData.quantity === undefined || formData.quantity === null || formData.quantity.toString() === "") newErrors.quantity = "Quantity is required";
    if (formData.rate === undefined || formData.rate === null || formData.rate.toString() === "") newErrors.rate = "Rate is required";

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      toast.error("Please fill in all mandatory fields");
      return;
    }

    setIsSubmitting(true);
    try {
      const hasSplitDeductions = formData.material_deduction !== "" || formData.other_deduction !== "";
      const matDed = formData.material_deduction !== "" ? Number(formData.material_deduction) : null;
      const othDed = formData.other_deduction !== "" ? Number(formData.other_deduction) : null;
      const computedDeductions = hasSplitDeductions
        ? Number(matDed || 0) + Number(othDed || 0)
        : (formData.deductions ? Number(formData.deductions) : 0);

      const payload: any = {
        project_id: Number(formData.project_id),
        contractor_id: formData.contractor_id ? Number(formData.contractor_id) : undefined,
        measurement_id: formData.measurement_id ? Number(formData.measurement_id) : undefined,
        work_order_id: formData.work_order_id ? Number(formData.work_order_id) : undefined,
        bill_number: formData.bill_number,
        work_description: formData.work_description,
        quantity: formData.quantity ? Number(formData.quantity) : 0,
        rate: formData.rate ? Number(formData.rate) : 0,
        deductions: computedDeductions,
        material_deduction: matDed,
        other_deduction: othDed,
        auto_deduct_materials: Boolean(formData.auto_deduct_materials),
        gst_percent: formData.gst_percent ? Number(formData.gst_percent) : 0,
        bill_date: formData.bill_date,
      };
      if (editingRABill) {
        await api.put(`/billing/${editingRABill.id}`, payload);
      } else {
        await api.post("/billing", payload);
      }
      toast.success(editingRABill ? "RA Bill updated!" : "RA Bill created successfully!");
      setFormData(defaultForm);
      setRefreshTrigger(prev => prev + 1);
      handleTabChange("list");
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || "Failed to create RA Bill";
      toast.error(typeof msg === "string" ? msg : JSON.stringify(msg));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Sync when sidebar item changes
  useEffect(() => {
    if (initialSubTab) setActiveSubTab(initialSubTab as "list" | "create" | "approval" | "payments");
  }, [initialSubTab]);

  const labelClasses = "block text-[10px] font-bold text-slate-800 uppercase tracking-widest mb-1.5 ml-1";
  const rabillInputClasses = (error?: string) =>
    `w-full px-4 py-2.5 border rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${error
      ? 'border-rose-500 ring-1 ring-rose-500 bg-rose-50 focus:bg-white text-slate-700'
      : 'border-slate-200 bg-white text-slate-700 focus:ring-2 focus:ring-primary/20 focus:border-primary'
    }`;
  const readOnlyClasses = "w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm outline-none bg-slate-50 text-slate-400 cursor-not-allowed";

  const subTabs = [
    { key: "create", label: "Create RA Bill" },
    { key: "list", label: "RA Bills" },
    { key: "approval", label: "Approval Queue" },
    { key: "payments", label: "Payment Queue" },
  ] as const;

  const filtered = raBills.filter(rb => {
    let tabMatch = true;
    if (activeSubTab === "approval") tabMatch = rb.status === "Submitted" || rb.status === "Pending Approval";
    else if (activeSubTab === "payments") tabMatch = rb.status === "Approved" || rb.status === "Certified";

    // Check Date Range
    let dateMatch = true;
    if (filterDateFrom && rb.bill_date < filterDateFrom) dateMatch = false;
    if (filterDateTo && rb.bill_date > filterDateTo) dateMatch = false;

    return tabMatch && dateMatch &&
      (filterStatus === "All" || rb.status === filterStatus) &&
      (filterProject === "All" || rb.project_id?.toString() === filterProject) &&
      (filterContractor === "All" || rb.contractor_id?.toString() === filterContractor) &&
      ((rb.bill_number?.toLowerCase() || "").includes(search.toLowerCase()) ||
        (rb.work_description?.toLowerCase() || "").includes(search.toLowerCase()));
  });

  const raTotalPages = Math.ceil(filtered.length / raRecordsPerPage);
  const paginatedRABills = filtered.slice((raCurrentPage - 1) * raRecordsPerPage, raCurrentPage * raRecordsPerPage);



  // ── live bill summary calculations ──
  const qty = Number(formData.quantity) || 0;
  const rate = Number(formData.rate) || 0;
  const grossAmount = qty * rate;
  const gstPct = Number(formData.gst_percent) || 0;
  const gstAmount = grossAmount * (gstPct / 100);
  const totalAmount = grossAmount + gstAmount;

  const totalDeductions = (formData.material_deduction !== "" || formData.other_deduction !== "")
    ? (Number(formData.material_deduction || 0) + Number(formData.other_deduction || 0))
    : (Number(formData.deductions) || 0);
  const netPayable = totalAmount - totalDeductions;

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex bg-white border border-slate-200 rounded-xl p-1 gap-1">
          {subTabs.map(t => (
            <button key={t.key} onClick={() => handleTabChange(t.key)}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition-all ${activeSubTab === t.key ? "bg-primary text-white shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto mt-3 sm:mt-0">
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search RA Bills…"
            className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none focus:ring-2 focus:ring-primary/20 w-44 bg-white" />
          <select value={filterProject} onChange={e => setFilterProject(e.target.value)}
            className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none bg-white font-semibold text-slate-600 cursor-pointer max-w-[120px]">
            <option value="All">All Projects</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.project_name}</option>)}
          </select>
          <select value={filterContractor} onChange={e => setFilterContractor(e.target.value)}
            className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none bg-white font-semibold text-slate-600 cursor-pointer max-w-[120px]">
            <option value="All">All Contractors</option>
            {contractors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
            className="text-xs border border-slate-200 rounded-xl px-3 py-2 outline-none bg-white font-semibold text-slate-600 cursor-pointer max-w-[100px]">
            <option value="All">All Status</option>
            {["Draft", "Submitted", "Approved", "Paid", "Rejected"].map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <div className="flex items-center gap-1">
            <input type="date" value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)} className="text-xs border border-slate-200 rounded-xl px-2 py-2 outline-none bg-white text-slate-600" />
            <span className="text-slate-300">-</span>
            <input type="date" value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)} className="text-xs border border-slate-200 rounded-xl px-2 py-2 outline-none bg-white text-slate-600" />
          </div>
        </div>
      </div>

      {(activeSubTab === "list" || activeSubTab === "approval" || activeSubTab === "payments") && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-wrap justify-between items-center gap-3">
            <div>
              <h3 className="font-bold text-slate-800">
                {activeSubTab === "approval" ? "Approval Queue" :
                  activeSubTab === "payments" ? "Payment Queue" :
                    "Running Account Bills"}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {activeSubTab === "approval" ? "Review bills pending your approval" :
                  activeSubTab === "payments" ? "Record payments for approved bills" :
                    "Progress billing based on site measurements & Work Order recovery"}
              </p>
            </div>
            {activeSubTab === "list" && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedRecoveryWoId && workOrders.length > 0) {
                      setSelectedRecoveryWoId(String(workOrders[0].id));
                    }
                    setIsWoRecoveryModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  title="GET /api/v1/billing/work-orders/{work_order_id}/material-recovery-summary"
                >
                  <Layers className="w-3.5 h-3.5" /> WO Material Recovery
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!genWoId && workOrders.length > 0) {
                      setGenWoId(String(workOrders[0].id));
                    }
                    setGenWoAutoDeduct(true);
                    setGenWoMatDed("");
                    setGenWoOtherDed("");
                    setGenWoGstPct("18");
                    setGenWoBillDate(new Date().toISOString().split("T")[0]);
                    setIsGenWoBillModalOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                  title="POST /api/v1/billing/work-orders/{work_order_id}/generate-ra-bill"
                >
                  <Zap className="w-3.5 h-3.5" /> Generate RA Bill from WO
                </button>
              </div>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50/60 border-b border-slate-100">
                <tr>
                  {["Bill No", "Contractor", "Project", "Bill Date", "Gross Amount", "Net Amount", "Status", "Actions"].map(h => (
                    <th key={h} className={`px-4 py-3 text-[10px] font-black text-slate-800 uppercase tracking-widest whitespace-nowrap ${["Gross Amount", "Net Amount", "Actions"].includes(h) ? 'text-right' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {listLoading ? (
                  <tr>
                    <td colSpan={21} className="text-center py-8 text-slate-400">Loading bills...</td>
                  </tr>
                ) : paginatedRABills.length === 0 ? (
                  <tr>
                    <td colSpan={21} className="text-center py-8 text-slate-400">No RA bills found.</td>
                  </tr>
                ) : paginatedRABills.map(rb => (
                  <tr key={rb.id} className="hover:bg-slate-50/50 transition-colors whitespace-nowrap">
                    <td className="px-4 py-3 text-xs font-bold text-primary">{rb.bill_number}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {contractors.find(c => c.id === rb.contractor_id)?.name || rb.contractor_id || "-"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {projects.find(p => p.id === rb.project_id)?.project_name || rb.project_id || "-"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{rb.bill_date}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700 text-right">{fmt(rb.gross_amount)}</td>
                    <td className="px-4 py-3 text-xs font-bold text-slate-800 text-right">{fmt(rb.net_amount)}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 text-[10px] font-black rounded-full uppercase tracking-widest ${statusBadge(rb.status)}`}>{rb.status}</span></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3 justify-end">
                        <button onClick={() => handleView(rb.id)} className="text-slate-400 hover:text-primary transition-colors" title="View"><Eye className="w-4 h-4" /></button>

                        {activeSubTab === "approval" && (
                          <>
                            <button onClick={() => handleApprove(rb.id)} className="text-emerald-500 hover:text-emerald-600 transition-colors" title="Approve"><Check className="w-4 h-4" /></button>
                            <button onClick={() => handleReject(rb.id)} className="text-rose-500 hover:text-rose-600 transition-colors" title="Reject"><X className="w-4 h-4" /></button>
                          </>
                        )}

                        {activeSubTab === "payments" && (
                          <button onClick={() => handlePayRABill(rb.id)} className="text-blue-500 hover:text-blue-600 transition-colors" title="Record Payment"><Banknote className="w-4 h-4" /></button>
                        )}

                        {activeSubTab === "list" && rb.status === "Draft" && (
                          <button onClick={() => handleSubmitRABill(rb.id)} className="text-slate-400 hover:text-blue-500 transition-colors" title="Submit for Approval"><Send className="w-4 h-4" /></button>
                        )}

                        {activeSubTab === "list" && (
                          <>
                            <button onClick={() => setEditingRABill(rb)} className="text-slate-400 hover:text-amber-500 transition-colors" title="Edit"><Pencil className="w-4 h-4" /></button>
                            <button onClick={() => setDeleteRABillId(rb.id)} className="text-slate-400 hover:text-rose-600 transition-colors" title="Delete"><Trash className="w-4 h-4" /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 font-semibold">Records per page:</span>
              <select
                value={raRecordsPerPage}
                onChange={(e) => { setRaRecordsPerPage(Number(e.target.value)); setRaCurrentPage(1); }}
                className="text-xs border border-slate-200 rounded-lg px-2 py-1 outline-none font-semibold text-slate-600 bg-white"
              >
                {[10, 20, 50].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <span className="text-xs text-slate-500 font-semibold">
              Showing {filtered.length === 0 ? 0 : (raCurrentPage - 1) * raRecordsPerPage + 1} - {Math.min(raCurrentPage * raRecordsPerPage, filtered.length)} of {filtered.length} records
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setRaCurrentPage(p => Math.max(1, p - 1))}
                disabled={raCurrentPage === 1}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:bg-white hover:text-slate-600 disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="w-7 h-7 flex items-center justify-center rounded-lg bg-primary text-white text-xs font-bold shadow-sm">
                {raCurrentPage}
              </span>
              <button
                onClick={() => setRaCurrentPage(p => Math.min(raTotalPages, p + 1))}
                disabled={raCurrentPage === raTotalPages || raTotalPages === 0}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:bg-white hover:text-slate-600 disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === "create" && (
        <form onSubmit={handleFormSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Workflow Indicator */}
          <div className="lg:col-span-3 bg-white rounded-2xl shadow-sm border border-slate-100 p-6 flex items-center mb-[-10px]">
            {["Draft", "Submitted", "Approved", "Paid"].map((step, idx, arr) => (
              <div key={step} className="flex-1 flex items-center">
                <div className={`flex flex-col items-center flex-1 ${idx === 0 ? "text-primary" : "text-slate-400"}`}>
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold mb-2 ${idx === 0 ? "bg-primary text-white shadow-md shadow-primary/20" : "bg-slate-100 text-slate-400"}`}>
                    {idx + 1}
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-widest">{step}</span>
                </div>
                {idx < arr.length - 1 && <div className="h-1 flex-1 bg-slate-100 mx-2 rounded-full" />}
              </div>
            ))}
          </div>

          {/* Left: Form panels */}
          <div className="lg:col-span-2 space-y-5">

            {/* ── Section 1: Project Details ── */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
              <h3 className="text-sm font-bold text-slate-800 mb-5 flex items-center gap-2">
                <span className="w-6 h-6 bg-primary text-white text-xs font-black rounded-lg flex items-center justify-center">1</span>
                Project Details
              </h3>
              {dropdownLoading && (
                <p className="text-xs text-slate-400 mb-4">Loading dropdown options…</p>
              )}
              <div className="grid grid-cols-2 gap-4">

                {/* RA Bill Number - auto */}
                <div>
                  <label className={labelClasses}>RA Bill Number <span className="text-rose-500">*</span></label>
                  <input
                    type="text"
                    className={readOnlyClasses}
                    value={formData.bill_number || `Auto: RA/PRJ/${String(Math.floor(Math.random() * 900) + 100)}`}
                    readOnly
                    placeholder="Auto: RA/PRJ/005"
                  />
                </div>

                {/* Project dropdown */}
                <div>
                  <label className={labelClasses}>Project Name <span className="text-rose-500">*</span></label>
                  <select
                    className={rabillInputClasses(errors.project_id)}
                    value={formData.project_id}
                    onChange={e => {
                      setFormData({ ...formData, project_id: e.target.value, measurement_id: "", work_order_id: "" });
                      if (errors.project_id) setErrors({ ...errors, project_id: "" });
                    }}
                  >
                    <option value="">-- Select Project --</option>
                    {projects.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.project_name || p.name}{p.client_name ? ` (${p.client_name})` : ""}
                      </option>
                    ))}
                  </select>
                  {errors.project_id && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.project_id}</p>}
                </div>

                {/* Contractor dropdown */}
                <div>
                  <label className={labelClasses}>Contractor <span className="text-rose-500">*</span></label>
                  <select
                    className={rabillInputClasses(errors.contractor_id)}
                    value={formData.contractor_id}
                    onChange={e => {
                      setFormData({ ...formData, contractor_id: e.target.value });
                      if (errors.contractor_id) setErrors({ ...errors, contractor_id: "" });
                    }}
                  >
                    <option value="">-- Select Contractor --</option>
                    {contractors.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.code ? ` (${c.code})` : ""}
                      </option>
                    ))}
                  </select>
                  {errors.contractor_id && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.contractor_id}</p>}
                </div>

                {/* Measurement dropdown */}
                <div>
                  <label className={labelClasses}>Measurement <span className="text-rose-500">*</span></label>
                  <select
                    className={rabillInputClasses(errors.measurement_id)}
                    value={formData.measurement_id}
                    onChange={e => {
                      setFormData({ ...formData, measurement_id: e.target.value });
                      if (errors.measurement_id) setErrors({ ...errors, measurement_id: "" });
                    }}
                  >
                    <option value="">-- Select Measurement --</option>
                    {measurements.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.measurement_no || m.title || `Measurement #${m.id}  (Qty: ${m.measured_qty ?? m.certified_qty ?? ""})`.trim()}
                      </option>
                    ))}
                  </select>
                  {errors.measurement_id && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.measurement_id}</p>}
                </div>

                {/* Work Order dropdown */}
                <div>
                  <label className={labelClasses}>Work Order <span className="text-rose-500">*</span></label>
                  <select
                    className={rabillInputClasses(errors.work_order_id)}
                    value={formData.work_order_id}
                    onChange={e => {
                      setFormData({ ...formData, work_order_id: e.target.value });
                      if (errors.work_order_id) setErrors({ ...errors, work_order_id: "" });
                    }}
                  >
                    <option value="">-- Select Work Order --</option>
                    {workOrders.map(w => (
                      <option key={w.id} value={w.id}>
                        {w.title || w.work_order_no || w.order_no || `Work Order #${w.id}`}
                      </option>
                    ))}
                  </select>
                  {errors.work_order_id && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.work_order_id}</p>}
                </div>

                {/* Bill Date */}
                <div>
                  <label className={labelClasses}>Bill Date <span className="text-rose-500">*</span></label>
                  <input
                    type="date"
                    className={rabillInputClasses(errors.bill_date)}
                    value={formData.bill_date}
                    onChange={e => {
                      setFormData({ ...formData, bill_date: e.target.value });
                      if (errors.bill_date) setErrors({ ...errors, bill_date: "" });
                    }}
                  />
                  {errors.bill_date && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.bill_date}</p>}
                </div>

              </div>
            </div>

            {/* ── Section 2: Work Details ── */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
              <h3 className="text-sm font-bold text-slate-800 mb-5 flex items-center gap-2">
                <span className="w-6 h-6 bg-primary text-white text-xs font-black rounded-lg flex items-center justify-center">2</span>
                Work Details
              </h3>
              <div className="grid grid-cols-2 gap-4">

                {/* Work Description */}
                <div className="col-span-2">
                  <label className={labelClasses}>Work Description <span className="text-rose-500">*</span></label>
                  <input
                    type="text"
                    className={rabillInputClasses(errors.work_description)}
                    placeholder="e.g. Earthwork Excavation – Phase 2"
                    value={formData.work_description}
                    onChange={e => {
                      setFormData({ ...formData, work_description: e.target.value });
                      if (errors.work_description) setErrors({ ...errors, work_description: "" });
                    }}
                  />
                  {errors.work_description && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.work_description}</p>}
                </div>

                {/* Quantity */}
                <div>
                  <label className={labelClasses}>Quantity <span className="text-rose-500">*</span></label>
                  <input
                    type="number"
                    min="0"
                    className={rabillInputClasses(errors.quantity)}
                    placeholder="e.g. 100"
                    value={formData.quantity || ''}
                    onChange={e => {
                      setFormData({ ...formData, quantity: e.target.value });
                      if (errors.quantity) setErrors({ ...errors, quantity: "" });
                    }}
                  />
                  {errors.quantity && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.quantity}</p>}
                </div>

                {/* Rate */}
                <div>
                  <label className={labelClasses}>Rate (₹) <span className="text-rose-500">*</span></label>
                  <input
                    type="number"
                    min="0"
                    className={rabillInputClasses(errors.rate)}
                    placeholder="e.g. 1500"
                    value={formData.rate || ''}
                    onChange={e => {
                      setFormData({ ...formData, rate: e.target.value });
                      if (errors.rate) setErrors({ ...errors, rate: "" });
                    }}
                  />
                  {errors.rate && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.rate}</p>}
                </div>

                {/* GST Percent */}
                <div>
                  <label className={labelClasses}>GST (%) <span className="text-rose-500">*</span></label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    className={rabillInputClasses(errors.gst_percent)}
                    placeholder="18"
                    value={formData.gst_percent || ''}
                    onChange={e => {
                      setFormData({ ...formData, gst_percent: e.target.value });
                      if (errors.gst_percent) setErrors({ ...errors, gst_percent: "" });
                    }}
                  />
                  {errors.gst_percent && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.gst_percent}</p>}
                </div>

                {/* Deductions */}
                <div>
                  <label className={labelClasses}>Total Deductions (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className={rabillInputClasses(errors.deductions)}
                    placeholder="e.g. 5000"
                    value={
                      formData.material_deduction !== "" || formData.other_deduction !== ""
                        ? Number(formData.material_deduction || 0) + Number(formData.other_deduction || 0)
                        : (formData.deductions || '')
                    }
                    onChange={e => {
                      setFormData({ ...formData, deductions: e.target.value, material_deduction: "", other_deduction: "" });
                      if (errors.deductions) setErrors({ ...errors, deductions: "" });
                    }}
                  />
                  {errors.deductions && <p className="text-rose-500 text-[10px] font-bold mt-1">{errors.deductions}</p>}
                </div>

                {/* Split Material & Other Deductions (Phase 2) */}
                <div>
                  <label className={labelClasses}>Material Deduction (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={rabillInputClasses()}
                    placeholder="Optional material recovery"
                    value={formData.material_deduction ?? ''}
                    onChange={e => setFormData({ ...formData, material_deduction: e.target.value })}
                  />
                </div>
                <div>
                  <label className={labelClasses}>Other Deduction (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={rabillInputClasses()}
                    placeholder="Retention / Penalty / Other"
                    value={formData.other_deduction ?? ''}
                    onChange={e => setFormData({ ...formData, other_deduction: e.target.value })}
                  />
                </div>

                {/* Auto Deduct Materials & Work Order Recovery Summary */}
                <div className="col-span-2 space-y-2 pt-1">
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(formData.auto_deduct_materials)}
                      onChange={e => setFormData({ ...formData, auto_deduct_materials: e.target.checked })}
                      className="rounded border-amber-400 text-primary"
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-800">Auto-Deduct Work Order Materials</p>
                      <p className="text-[11px] text-slate-500">Backend will automatically deduct pending material recovery on this Work Order into deductions.</p>
                    </div>
                  </label>

                  {woRecoverySummary && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-black text-slate-800 uppercase tracking-wider text-[11px]">
                            WO Material Recovery Summary {woRecoverySummary.work_order_number ? `• ${woRecoverySummary.work_order_number}` : ""}
                          </span>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {projects.find(p => p.id === (woRecoverySummary.project_id ?? Number(formData.project_id)))?.project_name || "Project"} •{" "}
                            {contractors.find(c => c.id === (woRecoverySummary.contractor_id ?? Number(formData.contractor_id)))?.name || "Contractor"}
                          </p>
                        </div>
                        {formData.work_order_id && !editingRABill && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                setIsSubmitting(true);
                                await api.post(`/billing/work-orders/${formData.work_order_id}/generate-ra-bill`, {
                                  auto_deduct_materials: Boolean(formData.auto_deduct_materials),
                                  material_deduction: formData.material_deduction !== "" ? Number(formData.material_deduction) : null,
                                  other_deduction: formData.other_deduction !== "" ? Number(formData.other_deduction) : null,
                                  gst_percent: formData.gst_percent !== "" ? Number(formData.gst_percent) : 18,
                                  bill_date: formData.bill_date || undefined,
                                });
                                toast.success("RA Bill generated from Work Order!");
                                setRefreshTrigger(prev => prev + 1);
                                handleTabChange("list");
                              } catch (err: any) {
                                toast.error(err?.response?.data?.detail || "Failed to generate RA Bill");
                              } finally {
                                setIsSubmitting(false);
                              }
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                          >
                            Auto-Generate from WO
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        <div className="bg-white p-2 rounded-lg border border-slate-100">
                          <span className="text-[10px] text-slate-400 font-bold uppercase block">Gross Issued</span>
                          <strong className="text-slate-900">₹{Number(woRecoverySummary.gross_material_issued_cost ?? 0).toLocaleString("en-IN")}</strong>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-100">
                          <span className="text-[10px] text-slate-400 font-bold uppercase block">Returned ({woRecoverySummary.total_returns_count ?? 0})</span>
                          <strong className="text-emerald-600">₹{Number(woRecoverySummary.total_material_returned_cost ?? 0).toLocaleString("en-IN")}</strong>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-100">
                          <span className="text-[10px] text-slate-400 font-bold uppercase block">Net Issued</span>
                          <strong className="text-slate-900">₹{Number(woRecoverySummary.total_material_issued_cost ?? woRecoverySummary.total_material_cost ?? 0).toLocaleString("en-IN")}</strong>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-100">
                          <span className="text-[10px] text-slate-400 font-bold uppercase block">Already Deducted</span>
                          <strong className="text-blue-600">₹{Number(woRecoverySummary.already_deducted_cost ?? woRecoverySummary.already_deducted ?? woRecoverySummary.already_recovered ?? 0).toLocaleString("en-IN")}</strong>
                        </div>
                        <div className="bg-white p-2 rounded-lg border border-slate-100">
                          <span className="text-[10px] text-slate-400 font-bold uppercase block">Pending Recovery</span>
                          <strong className="text-rose-600">₹{Number(woRecoverySummary.remaining_recovery ?? 0).toLocaleString("en-IN")}</strong>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

              </div>
            </div>

          </div>

          {/* ── Bill Summary Sidebar ── */}
          <div className="space-y-5">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
              <h3 className="text-sm font-bold text-slate-800 mb-5 flex items-center gap-2">
                <span className="w-6 h-6 bg-primary text-white text-xs font-black rounded-lg flex items-center justify-center">4</span>
                Bill Summary
              </h3>
              <div className="space-y-3">
                {[
                  { label: "Quantity × Rate", value: `${fmt(qty)} × ${fmt(rate)}` },
                  { label: "Gross Amount", value: fmt(grossAmount), bold: true },
                  { label: `GST (${gstPct}%)`, value: `+ ${fmt(gstAmount)}` },
                  { label: "Total Amount", value: fmt(totalAmount), bold: true },
                  { label: "Total Deductions", value: `– ${fmt(totalDeductions)}`, bold: true, border: true },
                  { label: "Net Payable", value: fmt(netPayable), bold: true, accent: true },
                ].map((row, i) => (
                  <div key={i} className={`flex justify-between items-center py-2 ${row.border ? "border-t border-slate-100 mt-2 pt-2" : ""}`}>
                    <span className={`text-xs ${row.accent ? "font-black text-primary" : "text-slate-500"}`}>{row.label}</span>
                    <span className={`text-sm ${row.accent ? "font-black text-primary text-base" : row.bold ? "font-bold text-slate-800" : "text-slate-700"}`}>{row.value}</span>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full mt-6 bg-primary text-white py-2.5 rounded-xl text-sm font-bold hover:bg-blue-600 transition-all active:scale-95 shadow-md shadow-primary/20 disabled:opacity-60 disabled:cursor-not-allowed">
                {isSubmitting ? "Saving…" : editingRABill ? "Update RA Bill" : "Create RA Bill"}
              </button>
              <button
                type="button"
                onClick={() => handleTabChange("list")}
                className="w-full mt-2 bg-slate-50 text-slate-500 py-2.5 rounded-xl text-sm font-bold border border-slate-200 hover:bg-slate-100 transition-all">
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}



      {viewingRABill && (
        <ViewRABillModal
          bill={viewingRABill}
          projects={projects}
          contractors={contractors}
          measurements={measurements}
          workOrders={workOrders}
          quotations={quotations}
          onClose={() => setViewingRABill(null)}
        />
      )}

      {editingRABill && activeSubTab === "list" && (
        <EditRABillModal
          bill={editingRABill}
          workOrders={workOrders}
          onClose={() => setEditingRABill(null)}
          onSuccess={() => { setEditingRABill(null); setRefreshTrigger(prev => prev + 1); }}
        />
      )}

      {/* Reject Modal */}
      {rejectingRABill && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="font-bold text-slate-800">Reject RA Bill</h3>
              <button onClick={() => setRejectingRABill(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-600">Please provide a reason for rejecting Bill <strong>{rejectingRABill.bill_number}</strong>.</p>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5 ml-1">Remarks <span className="text-rose-500">*</span></label>
                <textarea
                  value={rejectRemarks}
                  onChange={e => setRejectRemarks(e.target.value)}
                  rows={3}
                  placeholder="Mandatory rejection reason..."
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm outline-none transition-all bg-white text-slate-700 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 resize-none"
                />
              </div>
            </div>
            <div className="p-5 border-t border-slate-100 flex justify-end gap-3 bg-slate-50">
              <button onClick={() => setRejectingRABill(null)} className="px-5 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-200 rounded-xl transition-all">Cancel</button>
              <button onClick={handleRejectSubmit} className="px-5 py-2.5 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm transition-all">Confirm Reject</button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {payingRABill && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
          <form onSubmit={handlePaySubmit} className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-800">Record Payment</h3>
                <p className="text-xs text-slate-500 mt-0.5">Bill: {payingRABill.bill_number}</p>
              </div>
              <button type="button" onClick={() => setPayingRABill(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5 ml-1">Payment Date</label>
                <input type="date" value={payForm.date} onChange={e => setPayForm({ ...payForm, date: e.target.value })} required className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm outline-none transition-all focus:ring-2 focus:ring-primary/20 focus:border-primary" />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5 ml-1">Payment Mode</label>
                <select value={payForm.mode} onChange={e => setPayForm({ ...payForm, mode: e.target.value })} className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm outline-none transition-all focus:ring-2 focus:ring-primary/20 focus:border-primary cursor-pointer">
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5 ml-1">Reference Number / UTR</label>
                <input type="text" value={payForm.reference} onChange={e => setPayForm({ ...payForm, reference: e.target.value })} placeholder="e.g. UTR123456789" className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm outline-none transition-all focus:ring-2 focus:ring-primary/20 focus:border-primary" />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5 ml-1">Remarks</label>
                <textarea value={payForm.remarks} onChange={e => setPayForm({ ...payForm, remarks: e.target.value })} rows={2} placeholder="Optional notes..." className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm outline-none transition-all focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none" />
              </div>
            </div>
            <div className="p-5 border-t border-slate-100 flex justify-end gap-3 bg-slate-50">
              <button type="button" onClick={() => setPayingRABill(null)} className="px-5 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-200 rounded-xl transition-all">Cancel</button>
              <button type="submit" className="px-5 py-2.5 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition-all">Submit Payment</button>
            </div>
          </form>
        </div>
      )}

      {/* Work Order Material Recovery Summary Modal (GET /api/v1/billing/work-orders/{work_order_id}/material-recovery-summary) */}
      {isWoRecoveryModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900">Work Order Material Recovery Summary</h3>
                <p className="text-xs text-slate-500 mt-0.5">Review material issued, returned, deducted &amp; pending recovery before R.A. billing</p>
              </div>
              <button onClick={() => setIsWoRecoveryModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">✕</button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
              <div>
                <label className={labelClasses}>Work Order</label>
                <select
                  value={selectedRecoveryWoId}
                  onChange={e => setSelectedRecoveryWoId(e.target.value)}
                  className={rabillInputClasses()}
                >
                  <option value="">-- Select Work Order --</option>
                  {workOrders.map((w: any) => (
                    <option key={w.id} value={w.id}>
                      {w.work_order_number || w.work_order_no || w.title || `WO #${w.id}`} — {w.work_description || "Work Order"}
                    </option>
                  ))}
                </select>
              </div>

              {woRecoveryModalLoading ? (
                <div className="py-10 text-center text-slate-400 font-bold">Loading recovery summary...</div>
              ) : woRecoveryModalData ? (
                <div className="space-y-4">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap justify-between gap-2">
                    <span className="font-bold text-slate-800">{woRecoveryModalData.work_order_number || `WO #${selectedRecoveryWoId}`}</span>
                    <span className="text-slate-600">
                      {projects.find(p => p.id === woRecoveryModalData.project_id)?.project_name || "Project"} •{" "}
                      {contractors.find(c => c.id === woRecoveryModalData.contractor_id)?.name || "Contractor"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">Gross Issued</span>
                      <strong className="text-sm text-slate-900">₹{Number(woRecoveryModalData.gross_material_issued_cost ?? 0).toLocaleString("en-IN")}</strong>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                      <span className="text-[10px] font-bold text-emerald-700 uppercase block">Returned ({woRecoveryModalData.total_returns_count ?? 0})</span>
                      <strong className="text-sm text-emerald-800">₹{Number(woRecoveryModalData.total_material_returned_cost ?? 0).toLocaleString("en-IN")}</strong>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">Net Issued</span>
                      <strong className="text-sm text-slate-900">₹{Number(woRecoveryModalData.total_material_issued_cost ?? woRecoveryModalData.total_material_cost ?? 0).toLocaleString("en-IN")}</strong>
                    </div>
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                      <span className="text-[10px] font-bold text-blue-700 uppercase block">Already Deducted</span>
                      <strong className="text-sm text-blue-800">₹{Number(woRecoveryModalData.already_deducted_cost ?? woRecoveryModalData.already_deducted ?? woRecoveryModalData.already_recovered ?? 0).toLocaleString("en-IN")}</strong>
                    </div>
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                      <span className="text-[10px] font-bold text-rose-700 uppercase block">Pending Recovery</span>
                      <strong className="text-sm text-rose-800">₹{Number(woRecoveryModalData.remaining_recovery ?? 0).toLocaleString("en-IN")}</strong>
                    </div>
                  </div>
                  {Array.isArray(woRecoveryModalData.issued_materials) && woRecoveryModalData.issued_materials.length > 0 && (
                    <div className="border border-slate-200 rounded-xl overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100 text-slate-700 font-bold uppercase border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-2">Material</th>
                            <th className="px-3 py-2 text-right">Qty</th>
                            <th className="px-3 py-2">Status</th>
                            <th className="px-3 py-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {woRecoveryModalData.issued_materials.map((m: any, i: number) => (
                            <tr key={i}>
                              <td className="px-3 py-2 font-bold text-slate-800">{m.material_name || "Material"}</td>
                              <td className="px-3 py-2 text-right">{m.quantity} {m.unit || ""}</td>
                              <td className="px-3 py-2">{m.status || "ISSUED"}</td>
                              <td className="px-3 py-2 text-right font-bold">₹{Number(m.total_amount ?? 0).toLocaleString("en-IN")}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-10 text-center text-slate-400 font-bold">Select a Work Order to view material recovery summary.</div>
              )}
            </div>
            <div className="p-5 border-t border-slate-100 flex justify-between items-center bg-slate-50">
              <button
                type="button"
                disabled={!selectedRecoveryWoId}
                onClick={() => {
                  setGenWoId(selectedRecoveryWoId);
                  setGenWoAutoDeduct(true);
                  setIsWoRecoveryModalOpen(false);
                  setIsGenWoBillModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5" /> Generate R.A. Bill for this WO
              </button>
              <button onClick={() => setIsWoRecoveryModalOpen(false)} className="px-5 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-xl">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Generate RA Bill from Work Order Modal (POST /api/v1/billing/work-orders/{work_order_id}/generate-ra-bill) */}
      {isGenWoBillModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!genWoId) {
                toast.error("Please select a Work Order.");
                return;
              }
              setIsGeneratingFromWoModal(true);
              try {
                const res = await api.post(`/billing/work-orders/${genWoId}/generate-ra-bill`, {
                  auto_deduct_materials: genWoAutoDeduct,
                  material_deduction: genWoMatDed !== "" ? Number(genWoMatDed) : null,
                  other_deduction: genWoOtherDed !== "" ? Number(genWoOtherDed) : null,
                  gst_percent: genWoGstPct !== "" ? Number(genWoGstPct) : 18,
                  bill_date: genWoBillDate || undefined,
                });
                toast.success(`R.A. Bill generated${res?.data?.bill_number ? ` (${res.data.bill_number})` : ""} from Work Order!`);
                setIsGenWoBillModalOpen(false);
                setRefreshTrigger(prev => prev + 1);
              } catch (err: any) {
                const detail = err?.response?.data?.detail;
                toast.error(typeof detail === "string" ? detail : "Failed to generate R.A. Bill from Work Order.");
              } finally {
                setIsGeneratingFromWoModal(false);
              }
            }}
            className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95"
          >
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900">Generate R.A. Bill from Work Order</h3>
                <p className="text-xs text-slate-500 mt-0.5">Creates an R.A. Bill from completed Work Order progress with material recovery</p>
              </div>
              <button type="button" onClick={() => setIsGenWoBillModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">✕</button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div>
                <label className={labelClasses}>Work Order <span className="text-rose-500">*</span></label>
                <select
                  required
                  value={genWoId}
                  onChange={e => setGenWoId(e.target.value)}
                  className={rabillInputClasses()}
                >
                  <option value="">-- Select Work Order --</option>
                  {workOrders.map((w: any) => (
                    <option key={w.id} value={w.id}>
                      {w.work_order_number || w.work_order_no || w.title || `WO #${w.id}`} — {w.work_description || "Work Order"}
                    </option>
                  ))}
                </select>
              </div>

              {genWoRecoveryData && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Net Issued</span>
                    <strong className="text-slate-900">₹{Number(genWoRecoveryData.total_material_issued_cost ?? genWoRecoveryData.total_material_cost ?? 0).toLocaleString("en-IN")}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Deducted</span>
                    <strong className="text-blue-600">₹{Number(genWoRecoveryData.already_deducted_cost ?? genWoRecoveryData.already_deducted ?? genWoRecoveryData.already_recovered ?? 0).toLocaleString("en-IN")}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Pending Recovery</span>
                    <strong className="text-rose-600">₹{Number(genWoRecoveryData.remaining_recovery ?? 0).toLocaleString("en-IN")}</strong>
                  </div>
                </div>
              )}

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={genWoAutoDeduct}
                  onChange={e => setGenWoAutoDeduct(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400 text-primary"
                />
                <div>
                  <p className="font-bold text-slate-800">Auto-Deduct Materials</p>
                  <p className="text-[11px] text-slate-600 mt-0.5">Automatically deducts pending material recovery cost into R.A. bill deductions.</p>
                </div>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClasses}>Material Deduction (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="Auto if blank"
                    value={genWoMatDed}
                    onChange={e => setGenWoMatDed(e.target.value)}
                    className={rabillInputClasses()}
                  />
                </div>
                <div>
                  <label className={labelClasses}>Other Deduction (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="Optional"
                    value={genWoOtherDed}
                    onChange={e => setGenWoOtherDed(e.target.value)}
                    className={rabillInputClasses()}
                  />
                </div>
                <div>
                  <label className={labelClasses}>GST (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={genWoGstPct}
                    onChange={e => setGenWoGstPct(e.target.value)}
                    className={rabillInputClasses()}
                  />
                </div>
                <div>
                  <label className={labelClasses}>Bill Date</label>
                  <input
                    type="date"
                    value={genWoBillDate}
                    onChange={e => setGenWoBillDate(e.target.value)}
                    className={rabillInputClasses()}
                  />
                </div>
              </div>
            </div>
            <div className="p-5 border-t border-slate-100 flex justify-end gap-3 bg-slate-50">
              <button type="button" onClick={() => setIsGenWoBillModalOpen(false)} className="px-4 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-xl">
                Cancel
              </button>
              <button
                type="submit"
                disabled={isGeneratingFromWoModal}
                className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-sm disabled:opacity-50"
              >
                {isGeneratingFromWoModal ? "Generating..." : "Generate R.A. Bill"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        isOpen={!!deleteRABillId}
        onClose={() => setDeleteRABillId(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete RA Bill"
        message="Are you sure you want to delete this RA Bill? This action cannot be undone."
        confirmText="Confirm Deletion"
        type="danger"
        isLoading={isDeletingRABill}
      />
    </div>
  );
};



// 5. Collections
const CollectionsSection = () => {
  const [summary, setSummary] = useState<any>(null);
  const [collections, setCollections] = useState<any[]>([]);
  const [aging, setAging] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [recordsPerPage, setRecordsPerPage] = useState(10);

  const fetchCollectionsData = async () => {
    setIsLoading(true);
    try {
      const [sumRes, collRes, agingRes] = await Promise.all([
        financeService.getReceivablesSummary(),
        financeService.getReceivablesCollections(),
        financeService.getReceivablesAging()
      ]);
      setSummary(sumRes);
      setCollections(collRes);
      setAging(agingRes);
    } catch (error) {
      toast.error("Failed to fetch collections data");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCollectionsData();
  }, []);

  const handleExportCollections = async () => {
    try {
      toast.loading("Exporting collections...", { id: "export-col" });
      const blob = await financeService.exportReceivablesCollections();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Collections_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Collections Exported!", { id: "export-col" });
    } catch (err: any) {
      toast.error(err.message || "Failed to export collections", { id: "export-col" });
    }
  };

  const stats = [
    { label: "Portfolio Value", value: fmtExact(summary?.portfolio_value || 0), icon: "📊", color: "bg-blue-50 text-blue-600" },
    { label: "Total Billed", value: fmtExact(summary?.total_billed || 0), icon: "🧾", color: "bg-indigo-50 text-indigo-600" },
    { label: "Total Received", value: fmtExact(summary?.total_received || 0), icon: "💰", color: "bg-emerald-50 text-emerald-600" },
    { label: "Pending Amount", value: fmtExact(summary?.pending_amount || 0), icon: "⏳", color: "bg-amber-50 text-amber-600" },
    { label: "Overdue Amount", value: fmtExact(summary?.overdue_amount || 0), icon: "🚨", color: "bg-rose-50 text-rose-600" },
  ];

  const totalPages = Math.ceil(collections.length / recordsPerPage);
  const paginatedCollections = collections.slice((currentPage - 1) * recordsPerPage, currentPage * recordsPerPage);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        {stats.map((k, i) => (
          <div key={i} className="bg-white rounded-2xl p-4 lg:p-5 shadow-sm border border-slate-100 flex items-center gap-3 lg:gap-4 overflow-hidden">
            <div className={`w-10 h-10 lg:w-12 lg:h-12 min-w-[40px] lg:min-w-[48px] rounded-xl ${k.color} flex items-center justify-center text-xl lg:text-2xl`}>{k.icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-[9px] lg:text-[10px] font-bold text-slate-800 uppercase tracking-widest truncate" title={k.label}>{k.label}</p>
              <p className="text-sm lg:text-base xl:text-lg font-bold text-slate-800 mt-0.5 truncate" title={k.value}>{k.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Receivable Aging Summary */}
      {aging && (
        <div className="bg-white rounded-2xl p-5 lg:p-6 shadow-sm border border-slate-100 mb-6">
          <div className="mb-4">
            <h3 className="font-bold text-slate-800">Receivable Aging Summary</h3>
            <p className="text-xs text-slate-400 mt-0.5">Aging analysis of overdue receivables</p>
          </div>
          <div className="flex flex-wrap gap-4">
            {Array.isArray(aging) ? aging.map((item, i) => (
              <div key={i} className="flex-1 min-w-[120px] p-4 rounded-xl bg-slate-50 border border-slate-100 flex flex-col items-center text-center">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{item.bucket || item.range || `Bucket ${i + 1}`}</span>
                <span className="text-lg font-black text-rose-600 mt-1">{fmt(item.amount || item.value || 0)}</span>
              </div>
            )) : Object.entries(aging).map(([key, value]) => (
              <div key={key} className="flex-1 min-w-[120px] p-4 rounded-xl bg-slate-50 border border-slate-100 flex flex-col items-center text-center">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{key.replace(/_/g, ' ')}</span>
                <span className="text-lg font-black text-rose-600 mt-1">{fmt(value as any || 0)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex justify-between items-center">
          <div>
            <h3 className="font-bold text-slate-800">Collection Records</h3>
            <p className="text-xs text-slate-400 mt-0.5">Payment received & pending follow-ups</p>
          </div>
          <div className="flex gap-2">
            <button onClick={handleExportCollections} className="flex items-center gap-2 bg-white border border-slate-200 text-slate-600 text-xs font-bold px-4 py-2 rounded-xl hover:border-primary/30 hover:text-primary transition-all active:scale-95">
              📤 Export Collections
            </button>
            <button onClick={() => setIsManualModalOpen(true)} className="flex items-center gap-2 bg-primary text-white text-xs font-bold px-4 py-2 rounded-xl hover:bg-blue-600 transition-all active:scale-95">
              Add Manual Entry
            </button>
            <button onClick={() => toast.success("Payment recorded!")} className="flex items-center gap-2 bg-slate-800 text-white text-xs font-bold px-4 py-2 rounded-xl hover:bg-slate-700 transition-all active:scale-95">
              Record Payment
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50/60 border-b border-slate-100">
              <tr>
                {["Invoice", "Client", "Amount Received", "Received On", "Mode", "Reference", "Status", "Action"].map(h => (
                  <th key={h} className="px-4 py-3 text-[10px] font-black text-slate-800 uppercase tracking-widest whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400 text-sm font-semibold">Loading collections...</td>
                </tr>
              ) : collections.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400 text-sm font-semibold">No collection records found.</td>
                </tr>
              ) : (
                paginatedCollections.map((c: any, idx: number) => (
                  <tr key={c.id || idx} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3 text-xs font-bold text-primary">{c.invoice || c.invoice_no || "—"}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">{c.client || c.client_name || "—"}</td>
                    <td className="px-4 py-3 text-xs font-bold text-emerald-700 text-right">{c.amount || c.amount_received ? fmt(c.amount || c.amount_received) : "—"}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{c.received_on || c.date || "—"}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{c.mode || c.payment_mode || "—"}</td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-400">{c.ref || c.reference || "—"}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 text-[10px] font-black rounded-full uppercase tracking-widest ${statusBadge(c.status || c.payment_status || "PENDING")}`}>{c.status || c.payment_status || "PENDING"}</span></td>
                    <td className="px-4 py-3">
                      {(c.status || c.payment_status || "").toLowerCase() !== "received" ? (
                        <button onClick={() => toast.success("Follow-up sent!")} className="text-[10px] font-bold px-2.5 py-1 bg-blue-50 text-primary rounded-lg border border-blue-100 hover:bg-blue-100 transition-all">Follow Up</button>
                      ) : (
                        <button onClick={() => toast.success("Receipt downloaded!")} className="text-[10px] font-bold px-2.5 py-1 bg-slate-50 text-slate-600 rounded-lg border border-slate-200 hover:bg-slate-100 transition-all mx-auto">Download</button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50">
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 font-semibold">Records per page:</span>
            <select
              value={recordsPerPage}
              onChange={(e) => { setRecordsPerPage(Number(e.target.value)); setCurrentPage(1); }}
              className="text-xs border border-slate-200 rounded-lg px-2 py-1 outline-none font-semibold text-slate-600 bg-white"
            >
              {[10, 20, 50].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <span className="text-xs text-slate-500 font-semibold">
            Showing {collections.length === 0 ? 0 : (currentPage - 1) * recordsPerPage + 1} - {Math.min(currentPage * recordsPerPage, collections.length)} of {collections.length} records
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:bg-white hover:text-slate-600 disabled:opacity-50 disabled:hover:bg-transparent"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="w-7 h-7 flex items-center justify-center rounded-lg bg-primary text-white text-xs font-bold shadow-sm">
              {currentPage}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages || totalPages === 0}
              className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:bg-white hover:text-slate-600 disabled:opacity-50 disabled:hover:bg-transparent"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
      {isManualModalOpen && (
        <CreateManualReceivableModal
          onClose={() => setIsManualModalOpen(false)}
          onSuccess={() => {
            setIsManualModalOpen(false);
            fetchCollectionsData();
          }}
        />
      )}
    </div>
  );
};

// 6. Client Ledger
const ClientLedgerSection = () => {
  const [clients, setClients] = useState<any[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [isLoadingClients, setIsLoadingClients] = useState(true);
  const [isLoadingLedger, setIsLoadingLedger] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [recordsPerPage, setRecordsPerPage] = useState(10);

  useEffect(() => {
    const fetchClients = async () => {
      try {
        const response = await ownerService.getOwners();
        const clientsList = ((response as any)?.items || response || []).map((owner: any) => ({
          id: String(owner.id),
          name: owner.name || owner.company_name || `Client ${owner.id}`
        }));

        setClients(clientsList);
        if (clientsList.length > 0) {
          setSelectedClientId(clientsList[0].id);
        }
      } catch (error) {
        toast.error("Failed to load clients");
      } finally {
        setIsLoadingClients(false);
      }
    };
    fetchClients();
  }, []);

  useEffect(() => {
    if (!selectedClientId) return;
    const fetchLedger = async () => {
      setIsLoadingLedger(true);
      try {
        const data = await financeService.getClientLedger(selectedClientId);
        setLedgerData(data);
      } catch (error) {
        toast.error("Failed to fetch client ledger");
        setLedgerData(null);
      } finally {
        setIsLoadingLedger(false);
      }
    };
    fetchLedger();
  }, [selectedClientId]);

  const selectedClientName = clients.find(c => c.id === selectedClientId)?.name || "—";

  const totalBilled = ledgerData?.total_billed || ledgerData?.transactions?.reduce((sum: number, t: any) => sum + (Number(t.debit) || 0), 0) || 0;
  const totalReceived = ledgerData?.total_received || ledgerData?.transactions?.reduce((sum: number, t: any) => sum + (Number(t.credit) || 0), 0) || 0;
  const outstanding = ledgerData?.outstanding || (totalBilled - totalReceived);
  const transactions = ledgerData?.transactions || (Array.isArray(ledgerData) ? ledgerData : []);

  const handleExportLedger = async () => {
    if (!selectedClientId) return toast.error("Please select a client first");
    try {
      toast.loading("Exporting client ledger...", { id: "export-ledger" });
      const blob = await financeService.exportClientLedger(selectedClientId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ClientLedger_${selectedClientId}_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Client Ledger Exported!", { id: "export-ledger" });
    } catch (err: any) {
      toast.error(err.message || "Failed to export client ledger", { id: "export-ledger" });
    }
  };

  return (
    <div className="space-y-5">
      {/* Client Selector */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="space-y-1.5 flex-1">
            <label className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Select Client</label>
            <select
              value={selectedClientId}
              onChange={e => setSelectedClientId(e.target.value)}
              disabled={isLoadingClients}
              className="w-full max-w-sm px-4 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold text-slate-700 bg-slate-50 outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer disabled:opacity-50">
              {isLoadingClients ? <option>Loading clients...</option> : clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              {!isLoadingClients && clients.length === 0 && <option value="">No clients found</option>}
            </select>
          </div>
          <div className="flex gap-2 mt-4 sm:mt-5">
            <button onClick={handleExportLedger} className="flex items-center gap-2 bg-white border border-slate-200 text-slate-600 text-xs font-bold px-4 py-2.5 rounded-xl hover:border-primary/30 hover:text-primary transition-all active:scale-95">📤 Export Ledger</button>
            <button onClick={() => toast.success("Client statement downloaded!")} className="flex items-center gap-2 bg-white border border-slate-200 text-slate-600 text-xs font-bold px-4 py-2.5 rounded-xl hover:border-primary/30 hover:text-primary transition-all active:scale-95">📥 Client Statement</button>
            <button onClick={() => toast.success("Outstanding summary downloaded!")} className="flex items-center gap-2 bg-white border border-slate-200 text-slate-600 text-xs font-bold px-4 py-2.5 rounded-xl hover:border-primary/30 hover:text-primary transition-all active:scale-95">📊 Outstanding Summary</button>
          </div>
        </div>
      </div>

      {/* Outstanding Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: "Total Billed", value: fmtExact(totalBilled) },
          { label: "Total Received", value: fmtExact(totalReceived), green: true },
          { label: "Outstanding", value: fmtExact(outstanding), red: true },
        ].map((s, i) => (
          <div key={i} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
            <p className="text-[10px] font-bold text-slate-800 uppercase tracking-widest mb-1">{s.label}</p>
            <p className={`text-xl font-bold ${s.green ? "text-emerald-600" : s.red ? "text-rose-600" : "text-slate-800"}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Transaction History */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h3 className="font-bold text-slate-800">Transaction History — {selectedClientName}</h3>
          <p className="text-xs text-slate-400 mt-0.5">All debits and credits in chronological order</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50/60 border-b border-slate-100">
              <tr>
                {["Date", "Particulars", "Debit (₹)", "Credit (₹)", "Balance (₹)"].map(h => (
                  <th key={h} className="px-5 py-3 text-[10px] font-black text-slate-800 uppercase tracking-widest whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {isLoadingLedger ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-400 text-sm font-semibold">Loading ledger...</td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-400 text-sm font-semibold">No transactions found.</td>
                </tr>
              ) : (
                (() => {
                  const paginatedTransactions = transactions.slice((currentPage - 1) * recordsPerPage, currentPage * recordsPerPage);
                  return paginatedTransactions.map((row: any, i: number) => {
                    const debit = Number(row.debit) || 0;
                    const credit = Number(row.credit) || 0;
                    const balance = Number(row.balance) || 0;
                    return (
                      <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">{row.date || "—"}</td>
                        <td className="px-5 py-3 text-xs font-semibold text-slate-700">{row.particulars || row.description || "—"}</td>
                        <td className="px-5 py-3 text-xs font-semibold text-indigo-700 text-right">{debit > 0 ? fmtExact(debit) : "—"}</td>
                        <td className="px-5 py-3 text-xs font-semibold text-emerald-700 text-right">{credit > 0 ? fmtExact(credit) : "—"}</td>
                        <td className={`px-5 py-3 text-xs font-bold text-right ${balance < 0 ? "text-emerald-700" : "text-rose-700"}`}>{fmtExact(Math.abs(balance))}</td>
                      </tr>
                    )
                  })
                })()
              )}
            </tbody>
          </table>
        </div>
        {transactions.length > 0 && (
          <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50">
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 font-semibold">Records per page:</span>
              <select
                value={recordsPerPage}
                onChange={(e) => { setRecordsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                className="text-xs border border-slate-200 rounded-lg px-2 py-1 outline-none font-semibold text-slate-600 bg-white"
              >
                {[10, 20, 50].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <span className="text-xs text-slate-500 font-semibold">
              Showing {transactions.length === 0 ? 0 : (currentPage - 1) * recordsPerPage + 1} - {Math.min(currentPage * recordsPerPage, transactions.length)} of {transactions.length} records
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:bg-white hover:text-slate-600 disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="w-7 h-7 flex items-center justify-center rounded-lg bg-primary text-white text-xs font-bold shadow-sm">
                {currentPage}
              </span>
              <button
                onClick={() => setCurrentPage(p => Math.min(Math.ceil(transactions.length / recordsPerPage), p + 1))}
                disabled={currentPage === Math.ceil(transactions.length / recordsPerPage) || Math.ceil(transactions.length / recordsPerPage) === 0}
                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:bg-white hover:text-slate-600 disabled:opacity-50 disabled:hover:bg-transparent"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};



// ─────────────────────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────────────────────

type TabKey = "quotations" | "invoices" | "ra-bills" | "collections" | "client-ledger";

const TABS: { key: TabKey; label: string }[] = [
  { key: "quotations", label: "Quotations" },
  { key: "invoices", label: "Invoices" },
  { key: "ra-bills", label: "RA Bills" },
  { key: "collections", label: "Collections" },
  { key: "client-ledger", label: "Client Ledger" },
];

const ReceivablesPage = () => {
  const { subpage } = useParams<{ subpage?: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const resolveTab = (): TabKey => {
    // Fallback to parsing the URL path if subpage is masked by exact legacy routes
    const pathParts = location.pathname.split("/").filter(Boolean);
    const lastPart = pathParts[pathParts.length - 1];
    const currentSub = subpage || lastPart;

    const map: Record<string, TabKey> = {
      invoices: "invoices",
      quotations: "quotations",
      "ra-bills": "ra-bills",
      collections: "collections",
      "client-ledger": "client-ledger",
    };
    return map[currentSub || ""] || "quotations";
  };

  const [activeTab, setActiveTab] = useState<TabKey>(resolveTab);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [searchParams] = useSearchParams();
  const subTab = searchParams.get("sub") || undefined;

  // Sync tab when URL changes (including ?sub= param from sidebar)
  useEffect(() => {
    setActiveTab(resolveTab());
  }, [subpage, location.pathname]);

  const handleTabChange = (key: TabKey) => {
    setActiveTab(key);
    navigate(`/accountant/receivables/${key}`, { replace: true });
  };

  return (
    <>
      <Navbar title="Receivables (Client Billing)" breadcrumb={["Accountant", "Receivables"]} />

      <PageTransition className="p-4 md:p-6 bg-slate-50 h-[calc(100vh-64px)] overflow-y-auto font-inter pb-8">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6 md:mb-8 w-full">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Receivables</h1>
            <p className="text-slate-500 text-sm mt-1">Manage invoices, running bills, collections, client ledger &amp; reports.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
          </div>
        </div>

        {/* Tab Navigation — matches sidebar hierarchy exactly */}
        <div className="flex gap-2 bg-slate-100/70 rounded-xl p-1.5 mb-6 overflow-x-auto w-fit border border-slate-200">
          {TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => handleTabChange(tab.key)}
              className={`px-5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-all ${activeTab === tab.key
                ? "bg-white text-blue-600 shadow-sm border border-slate-200 font-bold"
                : "text-slate-500 hover:text-slate-700"
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Active Section Label */}
        <div className="mb-4 flex items-center gap-2">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">
            Receivables
          </span>
          <span className="text-slate-300">/</span>
          <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">
            {TABS.find(t => t.key === activeTab)?.label}
          </span>
        </div>

        {/* Tab Content — key={subTab} forces remount when sidebar sub-item changes */}
        {activeTab === "quotations" && <QuotationsSection />}
        {activeTab === "invoices" && <ClientInvoicesSection key={subTab || "list"} initialSubTab={subTab} />}
        {activeTab === "ra-bills" && <RABillsSection key={subTab || "list"} initialSubTab={subTab} />}
        {activeTab === "collections" && <CollectionsSection />}
        {activeTab === "client-ledger" && <ClientLedgerSection />}
      </PageTransition>

      <ConfirmModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={() => { toast.success("Deleted."); setIsDeleteOpen(false); }}
        title="Delete Record"
        message="Are you sure? This action cannot be undone."
        confirmText="Delete"
        type="danger"
      />
    </>
  );
};

const ViewRABillModal = ({ bill, projects, contractors, workOrders, onClose }: any) => {
  if (!bill) return null;

  const projName = projects?.find((p: any) => p.id === bill.project_id)?.project_name || bill.project_id || "N/A";
  const contrName = contractors?.find((c: any) => c.id === bill.contractor_id)?.name || bill.contractor_id || "N/A";
  const woName = workOrders?.find((w: any) => w.id === bill.work_order_id)?.work_order_number || bill.work_order_id || "—";

  const fmt = (v: any) => v != null ? `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—";

  const statuses = ["Draft", "Submitted", "Approved", "Paid"];
  let currentStep = statuses.indexOf(bill.status);
  if (currentStep === -1) currentStep = bill.status === "Certified" ? 2 : bill.status === "Pending Approval" ? 1 : 0;
  if (bill.status === "Rejected") currentStep = -1; // special case

  const grossAmount = bill.gross_amount || 0;
  const gstAmount = grossAmount * ((bill.gst_percent || 0) / 100);
  const totalAmount = grossAmount + gstAmount;

  const tds = bill.tds_amount || 0;
  const retention = bill.retention_amount || 0;
  const sec = bill.security_deposit_recovery || 0;
  const totalDeductions = tds + retention + sec || bill.deductions || 0;
  const netPayable = bill.net_amount ?? (totalAmount - totalDeductions);

  return (
    <Modal isOpen={!!bill} onClose={onClose} title="RA Bill Profile" maxWidth="max-w-4xl">
      <div className="p-6 font-inter h-full overflow-y-auto space-y-6">

        {/* Header card */}
        <div className="bg-primary rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
          <div className="flex items-center gap-5">
            <div className="w-20 h-20 bg-blue-400/30 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/20 relative flex-shrink-0">
              <FileText className="w-10 h-10 text-white" />
              <div className={`absolute -bottom-1 -right-1 w-5 h-5 ${bill.status === 'Paid' || bill.status === 'Approved' ? 'bg-emerald-500' : bill.status === 'Rejected' ? 'bg-rose-500' : 'bg-amber-500'} border-4 border-primary rounded-full`} />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-xl font-bold tracking-tight">RA Bill {bill.bill_number}</h3>
                <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-widest ${bill.status === 'Paid' ? 'bg-emerald-500/30 text-emerald-100' :
                  bill.status === 'Approved' ? 'bg-emerald-500/30 text-emerald-100' :
                    bill.status === 'Rejected' ? 'bg-rose-500/30 text-rose-100' :
                      'bg-amber-500/30 text-amber-100'
                  }`}>{bill.status}</span>
              </div>
              <p className="text-white/70 text-xs font-bold mb-2">Generated on {bill.bill_date || "—"}</p>
              <div className="flex flex-wrap gap-2">
                <span className="px-2.5 py-1 bg-white/15 rounded-full text-[10px] font-bold uppercase tracking-widest">{projName}</span>
                <span className="px-2.5 py-1 bg-white/15 rounded-full text-[10px] font-bold uppercase tracking-widest">Total Amount: {fmt(totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Workflow Indicator */}
        {bill.status !== "Rejected" && (
          <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm flex items-center">
            {statuses.map((step, idx, arr) => {
              const isPast = idx <= currentStep;
              const isCurrent = idx === currentStep;
              return (
                <div key={step} className="flex-1 flex items-center">
                  <div className={`flex flex-col items-center flex-1 ${isPast ? "text-primary" : "text-slate-300"}`}>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold mb-2 transition-all ${isCurrent ? "bg-primary text-white shadow-md shadow-primary/30 ring-4 ring-primary/10" :
                      isPast ? "bg-primary text-white" : "bg-slate-100 text-slate-400"
                      }`}>
                      {isPast && !isCurrent ? <Check size={16} /> : idx + 1}
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-widest">{step}</span>
                  </div>
                  {idx < arr.length - 1 && <div className={`h-1 flex-1 mx-2 rounded-full ${idx < currentStep ? "bg-primary/50" : "bg-slate-100"}`} />}
                </div>
              );
            })}
          </div>
        )}

        {/* Details Grid */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
            <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest mb-3 flex items-center gap-2"><User size={14} /> Contractor Details</p>
            <p className="text-sm font-bold text-slate-800">{contrName}</p>
            <p className="text-xs text-slate-500 mt-1">Vendor ID: {bill.contractor_id || "—"}</p>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
            <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest mb-3 flex items-center gap-2"><Briefcase size={14} /> Project Details</p>
            <p className="text-sm font-bold text-slate-800">{projName}</p>
            <p className="text-xs text-slate-500 mt-1">Project ID: {bill.project_id || "—"}</p>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm col-span-2 flex justify-between items-center">
            <div>
              <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest mb-1 flex items-center gap-2"><FileText size={14} /> Work Order</p>
              <p className="text-sm font-bold text-slate-800">{woName}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest mb-1">Quantity</p>
              <p className="text-sm font-semibold text-slate-700">{bill.quantity || "—"}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest mb-1">Rate</p>
              <p className="text-sm font-semibold text-slate-700">{bill.rate != null ? fmt(bill.rate) : "—"}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest mb-1">Description</p>
              <p className="text-sm font-semibold text-slate-700">{bill.work_description || "—"}</p>
            </div>
          </div>
        </div>

        {/* Amount Summary */}
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
          <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest mb-4 flex items-center gap-2"><Banknote size={14} /> Amount Summary</p>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-500 font-semibold">Gross Amount</span>
              <span className="text-sm font-bold text-slate-800">{fmt(grossAmount)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-500 font-semibold">GST ({bill.gst_percent || 0}%)</span>
              <span className="text-sm font-bold text-slate-700">+ {fmt(gstAmount)}</span>
            </div>
            <div className="flex justify-between items-center border-t border-slate-100 pt-3">
              <span className="text-xs text-slate-500 font-semibold">Total Amount</span>
              <span className="text-sm font-black text-slate-800">{fmt(totalAmount)}</span>
            </div>
          </div>
        </div>

        {/* Deductions */}
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
          <p className="text-[10px] font-black text-rose-400 uppercase tracking-widest mb-4 flex items-center gap-2"><AlertCircle size={14} /> Deductions</p>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-500 font-semibold">TDS Amount</span>
              <span className="text-sm font-bold text-rose-600">– {fmt(tds)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-500 font-semibold">Retention Amount</span>
              <span className="text-sm font-bold text-rose-600">– {fmt(retention)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs text-slate-500 font-semibold">Security Deposit Recovery</span>
              <span className="text-sm font-bold text-rose-600">– {fmt(sec)}</span>
            </div>
            {bill.material_deduction != null && (
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-500 font-semibold">Material Deduction</span>
                <span className="text-sm font-bold text-rose-600">– {fmt(Number(bill.material_deduction))}</span>
              </div>
            )}
            {bill.other_deduction != null && (
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-500 font-semibold">Other Deduction</span>
                <span className="text-sm font-bold text-rose-600">– {fmt(Number(bill.other_deduction))}</span>
              </div>
            )}
            <div className="flex justify-between items-center border-t border-slate-100 pt-3">
              <span className="text-xs text-slate-500 font-semibold">Total Deductions</span>
              <span className="text-sm font-black text-rose-600">– {fmt(totalDeductions)}</span>
            </div>
          </div>
        </div>

        {/* Final Net Payable */}
        <div className="bg-primary rounded-2xl p-6 shadow-md shadow-primary/20 text-white flex justify-between items-center">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-primary-200 mb-1">Net Payable Amount</p>
            <p className="text-3xl font-black tracking-tight">{fmt(netPayable)}</p>
          </div>
          {bill.status === "Paid" && <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center"><Check className="w-6 h-6 text-white" /></div>}
        </div>



      </div>
    </Modal>
  );
};

const EditRABillModal = ({ bill, workOrders, onClose, onSuccess }: { bill: any, workOrders: any[], onClose: () => void, onSuccess: () => void }) => {
  const [formData, setFormData] = useState({
    work_order_id: bill.work_order_id || "",
    work_description: bill.work_description || "",
    quantity: bill.quantity || 0,
    rate: bill.rate || 0,
    deductions: bill.deductions || 0,
    material_deduction: bill.material_deduction ?? "",
    other_deduction: bill.other_deduction ?? "",
    gst_percent: bill.gst_percent || 0,
    status: bill.status || "Draft",
    bill_date: bill.bill_date || new Date().toISOString().split("T")[0]
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const hasSplit = formData.material_deduction !== "" || formData.other_deduction !== "";
      const matDed = formData.material_deduction !== "" ? Number(formData.material_deduction) : null;
      const othDed = formData.other_deduction !== "" ? Number(formData.other_deduction) : null;
      const payload: any = {
        work_order_id: formData.work_order_id ? Number(formData.work_order_id) : undefined,
        work_description: formData.work_description,
        quantity: Number(formData.quantity),
        rate: Number(formData.rate),
        deductions: hasSplit ? Number(matDed || 0) + Number(othDed || 0) : Number(formData.deductions),
        material_deduction: matDed,
        other_deduction: othDed,
        gst_percent: Number(formData.gst_percent),
        status: formData.status,
        bill_date: formData.bill_date
      };
      await api.put(`/billing/${bill.id}`, payload);
      toast.success("RA Bill updated successfully!");
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.message || "Failed to update RA Bill");
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClasses = "w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm outline-none transition-all bg-white text-slate-700 focus:ring-2 focus:ring-primary/20 focus:border-primary";
  const labelClasses = "block text-[10px] font-bold text-slate-800 uppercase tracking-widest mb-1.5 ml-1";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="p-5 border-b border-slate-100 flex justify-between items-center sticky top-0 bg-white">
          <h2 className="text-lg font-bold text-slate-800">Edit RA Bill</h2>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-full text-slate-500"><XCircle size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className={labelClasses}>Work Order <span className="text-rose-500">*</span></label>
              <select className={inputClasses} value={formData.work_order_id} onChange={e => setFormData({ ...formData, work_order_id: e.target.value })}>
                <option value="">-- Select Work Order --</option>
                {workOrders.map(w => (
                  <option key={w.id} value={w.id}>{w.title || w.work_order_no || w.order_no || `Work Order #${w.id}`}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className={labelClasses}>Work Description <span className="text-rose-500">*</span></label>
              <input type="text" className={inputClasses} value={formData.work_description} onChange={e => setFormData({ ...formData, work_description: e.target.value })} />
            </div>
            <div>
              <label className={labelClasses}>Quantity <span className="text-rose-500">*</span></label>
              <input type="number" step="any" className={inputClasses} value={formData.quantity} onChange={e => setFormData({ ...formData, quantity: e.target.value })} />
            </div>
            <div>
              <label className={labelClasses}>Rate <span className="text-rose-500">*</span></label>
              <input type="number" step="any" className={inputClasses} value={formData.rate} onChange={e => setFormData({ ...formData, rate: e.target.value })} />
            </div>
            <div>
              <label className={labelClasses}>Total Deductions <span className="text-rose-500">*</span></label>
              <input type="number" step="any" className={inputClasses} value={formData.material_deduction !== "" || formData.other_deduction !== "" ? Number(formData.material_deduction || 0) + Number(formData.other_deduction || 0) : formData.deductions} onChange={e => setFormData({ ...formData, deductions: e.target.value, material_deduction: "", other_deduction: "" })} />
            </div>
            <div>
              <label className={labelClasses}>Material Deduction (₹)</label>
              <input type="number" step="any" className={inputClasses} value={formData.material_deduction} onChange={e => setFormData({ ...formData, material_deduction: e.target.value })} />
            </div>
            <div>
              <label className={labelClasses}>Other Deduction (₹)</label>
              <input type="number" step="any" className={inputClasses} value={formData.other_deduction} onChange={e => setFormData({ ...formData, other_deduction: e.target.value })} />
            </div>
            <div>
              <label className={labelClasses}>GST Percent</label>
              <input type="number" step="any" className={inputClasses} value={formData.gst_percent} onChange={e => setFormData({ ...formData, gst_percent: e.target.value })} />
            </div>
            <div>
              <label className={labelClasses}>Status</label>
              <select className={inputClasses} value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value })}>
                <option value="Draft">Draft</option>
                <option value="Submitted">Submitted</option>
                <option value="Certified">Certified</option>
                <option value="Pending Approval">Pending Approval</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
            <div>
              <label className={labelClasses}>Bill Date <span className="text-rose-500">*</span></label>
              <input type="date" className={inputClasses} value={formData.bill_date} onChange={e => setFormData({ ...formData, bill_date: e.target.value })} />
            </div>
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t border-slate-100 mt-6">
            <button type="button" onClick={onClose} className="px-6 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:bg-slate-50 transition-colors">Cancel</button>
            <button type="submit" disabled={isSubmitting} className="px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-bold hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-50">
              {isSubmitting ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ReceivablesPage;

