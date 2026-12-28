import { useState, useEffect, useCallback, useMemo } from "react";
import Navbar from "../../components/common/Navbar";
import PageTransition from "../../components/common/PageTransition";
import Pagination from "../../components/common/Pagination";
import DPRDetailModal from "../../components/dsr/DPRDetailModal";
import Modal from "../../components/common/Modal";
import { dsrService } from "../../services/dsrService";
import { projectService } from "../../services/projectService";
import { reportService } from "../../services/reportService";
import { sitePhotoService } from "../../services/sitePhotoService";
import { useAuth } from "../../context/AuthContext";
import { formatApiDetail } from "../../utils/apiError";
import type { DsrItem, DprFullReport } from "../../types/dsr";
import {
  CheckCircle,
  XCircle,
  Eye,
  Search,
  Calendar,
  MapPin,
  ShieldCheck,
  FileDown,
  RotateCcw,
  Users,
  Lock,
  Image as ImageIcon,
  ExternalLink,
} from "lucide-react";
import toast from "react-hot-toast";

type ApprovalActionType = "check" | "approve" | "reject";

const STATUS_BADGE: Record<string, string> = {
  Draft: "bg-slate-100 text-slate-600 border-slate-200",
  Submitted: "bg-blue-50 text-blue-700 border-blue-200",
  Checked: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Verified: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Rejected: "bg-rose-50 text-rose-700 border-rose-200",
};

const DSRApprovalPage = () => {
  const { user } = useAuth();
  const roleLower = (user?.role || "").toLowerCase();
  const isAdmin = roleLower === "admin" || roleLower === "superadmin" || roleLower === "super_admin";

  const [dsrs, setDsrs] = useState<DsrItem[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Full DPR Detail Modal state
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedFullReport, setSelectedFullReport] = useState<DprFullReport | null>(null);
  const [selectedDsr, setSelectedDsr] = useState<DsrItem | null>(null);

  // Action Confirmation + Optional Remarks Modal
  const [actionModal, setActionModal] = useState<{ type: ApprovalActionType; dsr: DsrItem } | null>(null);
  const [actionRemarks, setActionRemarks] = useState("");
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  // Site Media Preview Modal state
  const [mediaPreview, setMediaPreview] = useState<{
    reportDate: string;
    projectName: string;
    photos: { url: string; caption?: string }[];
  } | null>(null);

  const loadDsrs = useCallback(async (projList: any[], projId: string) => {
    setLoading(true);
    try {
      if (projId === "all") {
        if (projList.length === 0) {
          setDsrs([]);
          return;
        }
        const results = await Promise.all(
          projList.map((p) =>
            dsrService.getDsrByProject(Number(p.id), { limit: 100, offset: 0 }).catch(() => ({ items: [] }))
          )
        );
        const merged = results.flatMap((r: any) => (Array.isArray(r) ? r : r?.items || []));
        merged.sort((a: DsrItem, b: DsrItem) => {
          const dateDiff = (b.report_date || "").localeCompare(a.report_date || "");
          return dateDiff !== 0 ? dateDiff : Number(b.id) - Number(a.id);
        });
        setDsrs(merged);
      } else {
        const res = await dsrService.getDsrByProject(Number(projId), { limit: 100, offset: 0 });
        const list = Array.isArray(res) ? res : res?.items || [];
        list.sort((a: DsrItem, b: DsrItem) => {
          const dateDiff = (b.report_date || "").localeCompare(a.report_date || "");
          return dateDiff !== 0 ? dateDiff : Number(b.id) - Number(a.id);
        });
        setDsrs(list);
      }
    } catch (err) {
      console.error("Failed to load DSR approvals:", err);
      toast.error("Failed to load DSR records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        const pData = await projectService.getProjects(100, 0);
        const projectList = Array.isArray(pData) ? pData : pData?.items || pData?.data || [];
        setProjects(projectList);
        await loadDsrs(projectList, "all");
      } catch (err) {
        console.error("DSR Approval Hub init error:", err);
        setLoading(false);
      }
    };
    init();
  }, [loadDsrs]);

  const handleProjectChange = async (pid: string) => {
    setSelectedProjectId(pid);
    await loadDsrs(projects, pid);
  };

  const handleRefresh = async () => {
    await loadDsrs(projects, selectedProjectId);
  };

  const handleViewFull = async (dsr: DsrItem) => {
    setSelectedDsr(dsr);
    setSelectedFullReport(null);
    setIsDetailOpen(true);
    setDetailLoading(true);
    try {
      const full = await dsrService.getDsrFull(dsr.id);
      setSelectedFullReport(full);
      if (full?.dsr) setSelectedDsr(full.dsr);
    } catch {
      try {
        const single = await dsrService.getDsrById(dsr.id);
        setSelectedDsr(single);
      } catch {
        // Fallback to list row item
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const executeAction = async (type: ApprovalActionType, dsrId: number, remarks?: string) => {
    const labelMap: Record<ApprovalActionType, string> = {
      check: "Marking report as Checked...",
      approve: "Approving report...",
      reject: "Returning report to Draft...",
    };
    const tid = toast.loading(labelMap[type]);
    setIsSubmittingAction(true);
    try {
      let updated: any = null;
      if (type === "check") {
        updated = await dsrService.checkDsr(dsrId, remarks);
        toast.success("DSR checked & verified (PM Check complete)", { id: tid });
      } else if (type === "approve") {
        updated = await dsrService.approveDsr(dsrId, remarks);
        toast.success("DSR approved & locked!", { id: tid });
      } else {
        updated = await dsrService.rejectDsr(dsrId, remarks);
        toast.success("DSR rejected and returned to Draft for revision", { id: tid });
      }

      const freshRecord = await dsrService.getDsrById(dsrId).catch(() => null);
      const fallbackStatus = type === "check" ? "Checked" : type === "approve" ? "Approved" : "Draft";
      setDsrs((prev) =>
        prev.map((d) => {
          if (d.id !== dsrId) return d;
          if (freshRecord && typeof freshRecord === "object" && "status" in freshRecord) {
            return { ...d, ...freshRecord };
          }
          if (updated && typeof updated === "object" && "status" in updated) {
            return { ...d, ...updated };
          }
          if (type === "check") {
            return {
              ...d,
              status: "Checked",
              checked_by_name: user?.name || d.checked_by_name,
              checked_at: new Date().toISOString(),
              checked_remarks: remarks?.trim() || d.checked_remarks,
            };
          }
          if (type === "approve") {
            return {
              ...d,
              status: "Approved",
              approved_by_name: user?.name || d.approved_by_name,
              approved_at: new Date().toISOString(),
              approved_remarks: remarks?.trim() || d.approved_remarks,
            };
          }
          return {
            ...d,
            status: fallbackStatus,
            checked_by_id: null,
            checked_by_name: null,
            checked_at: null,
            checked_remarks: null,
            approved_by_id: null,
            approved_by_name: null,
            approved_at: null,
            approved_remarks: null,
            rejected_by_name: user?.name || d.rejected_by_name,
            rejected_at: new Date().toISOString(),
            rejection_remarks: remarks?.trim() || d.rejection_remarks,
          };
        })
      );

      setActionModal(null);
      setActionRemarks("");

      // Refresh full DPR if currently open
      if (isDetailOpen && selectedDsr?.id === dsrId) {
        try {
          const full = await dsrService.getDsrFull(dsrId);
          setSelectedFullReport(full);
          if (full?.dsr) setSelectedDsr(full.dsr);
        } catch {
          // ignore
        }
      }
    } catch (err: any) {
      toast.error(formatApiDetail(err?.response?.data?.detail, err?.message || "Action failed."), { id: tid });
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleDownloadPdf = async (pid: number, reportDate: string) => {
    const tid = toast.loading("Generating Full DPR PDF...");
    try {
      const blob = await reportService.exportDailyPDF(pid, reportDate);
      const url = window.URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `DPR_Report_${pid}_${reportDate}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Full DPR PDF downloaded!", { id: tid });
    } catch {
      toast.error("Failed to download Full DPR PDF", { id: tid });
    }
  };

  const getProjectName = useCallback(
    (pid?: number) => {
      const found = projects.find((p) => Number(p.id) === Number(pid));
      return found?.project_name || found?.name || (pid ? `Project #${pid}` : "Unknown Site");
    },
    [projects]
  );

  const stats = useMemo(() => {
    const total = dsrs.length;
    const submitted = dsrs.filter((d) => d.status === "Submitted").length;
    const checked = dsrs.filter((d) => d.status === "Checked").length;
    const approved = dsrs.filter((d) => d.status === "Approved" || d.status === "Verified").length;
    const draft = dsrs.filter((d) => d.status === "Draft" || !d.status).length;
    return { total, submitted, checked, approved, draft };
  }, [dsrs]);

  const filteredDsrs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return dsrs.filter((d) => {
      if (statusFilter !== "All") {
        if (statusFilter === "Approved") {
          if (d.status !== "Approved" && d.status !== "Verified") return false;
        } else if (d.status !== statusFilter) {
          return false;
        }
      }
      if (dateFilter && !(d.report_date || "").startsWith(dateFilter)) {
        return false;
      }
      if (q) {
        const projName = getProjectName(d.project_id).toLowerCase();
        const matches =
          (d.work_done || "").toLowerCase().includes(q) ||
          (d.site_location || "").toLowerCase().includes(q) ||
          (d.created_by_name || "").toLowerCase().includes(q) ||
          (d.contractor_name || "").toLowerCase().includes(q) ||
          projName.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [dsrs, statusFilter, dateFilter, searchTerm, getProjectName]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedProjectId, statusFilter, dateFilter, searchTerm]);

  const paginatedDsrs = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredDsrs.slice(start, start + pageSize);
  }, [filteredDsrs, currentPage]);

  const openActionDialog = (type: ApprovalActionType, dsr: DsrItem) => {
    setActionRemarks("");
    setActionModal({ type, dsr });
  };

  return (
    <>
      <Navbar
        title="DSR / DPR Approval Hub"
        breadcrumb={[isAdmin ? "Admin" : "Manager", "Approvals & Workflow", "DSR / DPR Approvals"]}
      />

      <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                {isAdmin ? "Daily Progress Report (DPR) Verification & Approvals" : "Daily Progress Report (DPR) Verification"}
              </h1>
              <p className="text-slate-500 text-sm">
                {isAdmin
                  ? "3-tier sign-off workflow: Site Engineer Submit → PM Check → Admin / Client Approve."
                  : "Verify and check daily site reports submitted by Site Engineers."}
              </p>
            </div>
            <button
              onClick={handleRefresh}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:text-primary hover:border-primary/30 transition-all shadow-sm active:scale-95 w-fit"
            >
              <RotateCcw className={`w-4 h-4 ${loading ? "animate-spin text-primary" : ""}`} />
              Refresh
            </button>
          </div>

          {/* Interactive 3-Tier StatCards (Standard StatCard style) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 md:gap-5">
            {[
              { label: "Total Reports", value: stats.total, sub: "All Projects", accent: "text-slate-800", key: "All" },
              { label: "Awaiting PM Check", value: stats.submitted, sub: "Submitted by Engineer", accent: "text-blue-600", key: "Submitted" },
              { label: "PM Checked", value: stats.checked, sub: "Ready for Final Approval", accent: "text-indigo-600", key: "Checked" },
              { label: "Approved & Locked", value: stats.approved, sub: "Signed Off", accent: "text-emerald-600", key: "Approved" },
              { label: "Draft / Returned", value: stats.draft, sub: "With Site Engineer", accent: "text-slate-500", key: "Draft" },
            ].map((card) => (
              <div
                key={card.key}
                onClick={() => setStatusFilter(card.key)}
                className={`bg-white rounded-xl p-4 shadow-sm border cursor-pointer transition-all hover:shadow-md min-w-0 ${
                  statusFilter === card.key ? "border-primary ring-2 ring-primary/15" : "border-slate-100"
                }`}
              >
                <p className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 truncate">{card.label}</p>
                <p className={`text-xl sm:text-2xl font-bold truncate ${card.accent}`}>{card.value}</p>
                <p className="text-[10px] text-slate-400 mt-1.5 font-medium truncate">{card.sub}</p>
              </div>
            ))}
          </div>

          {/* List Table */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col min-h-[400px]">
            <div className="px-6 py-3.5 bg-slate-50/70 border-b border-slate-200/80 flex items-center gap-2.5">
              <span className="w-1.5 h-4 rounded-full bg-primary" />
              <h2 className="text-xs font-extrabold text-slate-800 uppercase tracking-[0.15em]">
                {isAdmin ? "DPR Approvals Ledger" : "DPR Verification Ledger"}
              </h2>
            </div>

            {/* Integrated Filter Bar */}
            <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white">
              <div className="relative flex-1 max-w-md w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by work summary, project, site, engineer..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-primary transition-all"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Project:</span>
                  <select
                    value={selectedProjectId}
                    onChange={(e) => handleProjectChange(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-primary min-w-[170px]"
                  >
                    <option value="all">All Projects</option>
                    {projects.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.project_name || p.name || `Project #${p.id}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Status:</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-primary min-w-[155px]"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Submitted">Submitted (Needs Check)</option>
                    <option value="Checked">Checked (Needs Approval)</option>
                    <option value="Approved">Approved</option>
                    <option value="Draft">Draft / Returned</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Date:</span>
                  <input
                    type="date"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-primary"
                    title="Filter by report date"
                  />
                </div>

                {(statusFilter !== "All" || dateFilter || searchTerm || selectedProjectId !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("All");
                      setDateFilter("");
                      setSearchTerm("");
                      if (selectedProjectId !== "all") {
                        handleProjectChange("all");
                      }
                    }}
                    className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-colors"
                    title="Reset Filters"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto flex-1">
              {loading ? (
                <div className="p-16 text-center">
                  <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin mx-auto mb-3" />
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                    Loading DSR Approvals...
                  </p>
                </div>
              ) : (
                <table className="w-full text-left font-inter min-w-[1320px]">
                  <thead>
                    <tr className="bg-slate-100/90 text-slate-800 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200 font-inter">
                      <th className="px-6 py-4 whitespace-nowrap">Report Date</th>
                      <th className="px-6 py-4 whitespace-nowrap">Project Name</th>
                      <th className="px-6 py-4 whitespace-nowrap">Work Summary</th>
                      <th className="px-6 py-4 whitespace-nowrap">Location</th>
                      <th className="px-6 py-4 whitespace-nowrap">Personnel</th>
                      <th className="px-6 py-4 whitespace-nowrap">Status</th>
                      <th className="px-6 py-4 whitespace-nowrap">Checked</th>
                      <th className="px-6 py-4 whitespace-nowrap">Approved</th>
                      <th className="px-6 py-4 whitespace-nowrap">Site Media</th>
                      <th className="px-6 py-4 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedDsrs.length > 0 ? (
                      paginatedDsrs.map((dsr) => {
                        const status = dsr.status || "Draft";
                        const statusLower = status.toLowerCase();
                        const isSubmitted = statusLower === "submitted";
                        const isChecked = statusLower === "checked";
                        const isApproved = statusLower === "approved" || statusLower === "verified";
                        const projName = getProjectName(dsr.project_id);
                        const rawPhotos: any[] = Array.isArray((dsr as any).photos) ? (dsr as any).photos : [];
                        const resolvedMedia: { url: string; caption?: string }[] = rawPhotos
                          .map((p) => {
                            const rawUrl = typeof p === "string" ? p : (p?.file_url || p?.url || p?.photo_url || "");
                            const resolved = sitePhotoService.resolveUrl(rawUrl);
                            return resolved ? { url: resolved, caption: typeof p === "object" ? p?.caption : undefined } : null;
                          })
                          .filter(Boolean) as { url: string; caption?: string }[];
                        if (dsr.dsr_image) {
                          const mainUrl = sitePhotoService.resolveUrl(dsr.dsr_image);
                          if (mainUrl && !resolvedMedia.some((m) => m.url === mainUrl)) {
                            resolvedMedia.unshift({ url: mainUrl, caption: "DSR Site Photo" });
                          }
                        }

                        return (
                          <tr key={dsr.id} className="hover:bg-slate-50/60 transition-colors group">
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className="text-sm font-bold text-slate-800">{dsr.report_date}</span>
                            </td>
                            <td className="px-6 py-4">
                              <span className="text-xs font-bold text-slate-700 truncate block max-w-[180px]" title={projName}>
                                {projName}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              <p
                                className="text-xs font-bold text-slate-700 line-clamp-2 max-w-[230px]"
                                title={dsr.work_done || ""}
                              >
                                {dsr.work_done || "Progress Report Entry"}
                              </p>
                            </td>
                            <td className="px-6 py-4">
                              <div
                                className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 max-w-[180px]"
                                title={dsr.site_location || ""}
                              >
                                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate">{dsr.site_location || "—"}</span>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex flex-col gap-0.5">
                                <span className="text-xs font-bold text-slate-700 truncate max-w-[160px]">
                                  {dsr.created_by_name || "Site Engineer"}
                                </span>
                                {dsr.total_labour !== undefined && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400">
                                    <Users className="w-3 h-3" />
                                    {dsr.total_labour} Labour
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest border ${
                                    STATUS_BADGE[status] || STATUS_BADGE.Draft
                                  }`}
                                >
                                  {status}
                                </span>
                                {dsr.rejection_remarks && statusLower === "draft" && (
                                  <span
                                    className="text-[10px] font-semibold text-rose-600 truncate max-w-[160px]"
                                    title={`Returned (${dsr.rejected_by_name || "Reviewer"}): ${dsr.rejection_remarks}`}
                                  >
                                    Returned: {dsr.rejection_remarks}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {dsr.checked_by_name ? (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold border border-indigo-100 whitespace-nowrap"
                                  title={dsr.checked_remarks || undefined}
                                >
                                  <ShieldCheck className="w-3 h-3 shrink-0" />
                                  {dsr.checked_by_name}
                                </span>
                              ) : (
                                <span className="text-xs font-medium text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {dsr.approved_by_name ? (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-100 whitespace-nowrap"
                                  title={dsr.approved_remarks || undefined}
                                >
                                  <CheckCircle className="w-3 h-3 shrink-0" />
                                  {dsr.approved_by_name}
                                </span>
                              ) : (
                                <span className="text-xs font-medium text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {resolvedMedia.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMediaPreview({
                                      reportDate: dsr.report_date,
                                      projectName: projName,
                                      photos: resolvedMedia,
                                    })
                                  }
                                  className="inline-flex items-center gap-2 px-2 py-1 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 transition-all group/media"
                                  title={`View ${resolvedMedia.length} Site Media Photo${resolvedMedia.length > 1 ? "s" : ""}`}
                                >
                                  <img
                                    src={resolvedMedia[0].url}
                                    alt="Site Media"
                                    className="w-7 h-7 rounded object-cover border border-slate-200 shrink-0 bg-white"
                                  />
                                  <span className="text-[11px] font-bold text-slate-700 group-hover/media:text-primary">
                                    {resolvedMedia.length} {resolvedMedia.length === 1 ? "Photo" : "Photos"}
                                  </span>
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                                  <ImageIcon className="w-3.5 h-3.5 text-slate-300" />
                                  None
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4 text-right">
                              <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => handleViewFull(dsr)}
                                  className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all"
                                  title="View Full DPR (Sections 1–11)"
                                  aria-label={`View Full DPR ${dsr.id}`}
                                >
                                  <Eye className="w-4 h-4" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDownloadPdf(dsr.project_id, dsr.report_date)}
                                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                                  title="Download Full DPR PDF"
                                  aria-label={`Download PDF for DSR ${dsr.id}`}
                                >
                                  <FileDown className="w-4 h-4" />
                                </button>

                                {isSubmitted && (
                                  <button
                                    type="button"
                                    onClick={() => openActionDialog("check", dsr)}
                                    className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                                    title="Check (PM) — Verify Submitted DPR"
                                    aria-label={`Check DSR ${dsr.id}`}
                                  >
                                    <ShieldCheck className="w-4 h-4" />
                                  </button>
                                )}

                                {(isSubmitted || isChecked) && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openActionDialog("approve", dsr)}
                                      className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all"
                                      title="Approve & Lock DPR"
                                      aria-label={`Approve DSR ${dsr.id}`}
                                    >
                                      <CheckCircle className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openActionDialog("reject", dsr)}
                                      className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                                      title="Reject & Return to Draft"
                                      aria-label={`Reject DSR ${dsr.id}`}
                                    >
                                      <XCircle className="w-4 h-4" />
                                    </button>
                                  </>
                                )}

                                {isApproved && (
                                  <span
                                    className="p-2 text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-xl inline-flex items-center justify-center"
                                    title="Approved & Locked"
                                  >
                                    <Lock className="w-4 h-4" />
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={10} className="px-6 py-16 text-center">
                          <Calendar className="w-10 h-10 text-slate-200 mx-auto mb-2" />
                          <h3 className="text-slate-700 font-bold text-sm">No Daily Site Reports Match</h3>
                          <p className="text-slate-400 text-xs mt-1">
                            Try changing the project, date, or status filter.
                          </p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </div>

            {!loading && (
              <Pagination
                currentPage={Math.max(0, currentPage - 1)}
                totalItems={filteredDsrs.length}
                pageSize={pageSize}
                onPageChange={(page) => setCurrentPage(page + 1)}
                label="DPRs"
              />
            )}
          </div>
        </div>
      </PageTransition>

      {/* Full 11-Section DPR Viewer Modal with 3-Tier Actions */}
      <DPRDetailModal
        isOpen={isDetailOpen}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedFullReport(null);
        }}
        report={selectedFullReport}
        fallbackDsr={selectedDsr}
        isLoading={detailLoading}
        onCheckDsr={async (id, remarks) => {
          await executeAction("check", id, remarks);
        }}
        onApproveDsr={async (id, remarks) => {
          await executeAction("approve", id, remarks);
        }}
        onRejectDsr={async (id, remarks) => {
          await executeAction("reject", id, remarks);
        }}
        onDownloadPdf={handleDownloadPdf}
        onPhotoClick={(photo) => {
          const url = sitePhotoService.resolveUrl(photo.url);
          if (url) window.open(url, "_blank");
        }}
      />

      {/* Optional Remarks Dialog for Card Quick Actions */}
      <Modal
        isOpen={actionModal !== null}
        onClose={() => !isSubmittingAction && setActionModal(null)}
        title={
          actionModal?.type === "check"
            ? "Mark DPR Checked (PM Verification)"
            : actionModal?.type === "approve"
            ? "Approve & Lock Daily Progress Report"
            : "Reject & Return DPR to Draft"
        }
        maxWidth="max-w-md"
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={isSubmittingAction}
              onClick={() => setActionModal(null)}
              className="h-10 px-6 bg-white text-slate-700 border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap inline-flex items-center justify-center disabled:opacity-50"
            >
              Cancel
            </button>
            {actionModal && (
              <button
                type="button"
                disabled={isSubmittingAction}
                onClick={() => executeAction(actionModal.type, actionModal.dsr.id, actionRemarks)}
                className={`h-10 px-6 text-sm font-bold text-white rounded-xl shadow-sm transition-all font-inter whitespace-nowrap inline-flex items-center justify-center ${
                  actionModal.type === "check"
                    ? "bg-indigo-600 hover:bg-indigo-700"
                    : actionModal.type === "approve"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : "bg-rose-600 hover:bg-rose-700"
                }`}
              >
                {isSubmittingAction
                  ? "Processing..."
                  : actionModal.type === "check"
                  ? "Confirm PM Check"
                  : actionModal.type === "approve"
                  ? "Confirm Approval"
                  : "Reject & Reset to Draft"}
              </button>
            )}
          </div>
        }
      >
        <div className="p-6 space-y-4">
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs">
            <p className="font-bold text-slate-800">
              {actionModal ? getProjectName(actionModal.dsr.project_id) : "Project"} — {actionModal?.dsr.report_date}
            </p>
            <p className="text-slate-500 mt-1 line-clamp-2">{actionModal?.dsr.work_done}</p>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {actionModal?.type === "reject" ? "Rejection / Revision Reason (Recommended)" : "Verification / Approval Remarks (Optional)"}
            </label>
            <textarea
              rows={3}
              value={actionRemarks}
              onChange={(e) => setActionRemarks(e.target.value)}
              placeholder={
                actionModal?.type === "reject"
                  ? "Specify corrections needed before re-submission..."
                  : "Add optional review remarks..."
              }
              className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:border-primary resize-none"
            />
          </div>
        </div>
      </Modal>
      {/* Site Media Preview Modal */}
      <Modal
        isOpen={mediaPreview !== null}
        onClose={() => setMediaPreview(null)}
        title={`Site Media — ${mediaPreview?.projectName || "Project"} (${mediaPreview?.reportDate || ""})`}
        maxWidth="max-w-2xl"
        footer={
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setMediaPreview(null)}
              className="h-10 px-6 bg-blue-600 text-white border border-blue-600 rounded-xl text-sm font-bold hover:bg-blue-700 shadow-md shadow-blue-600/20 transition-all"
            >
              Close
            </button>
          </div>
        }
      >
        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[65vh] overflow-y-auto">
          {mediaPreview?.photos.map((photo, idx) => (
            <div
              key={`${photo.url}-${idx}`}
              className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50 flex flex-col"
            >
              <a
                href={photo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block relative group/img bg-slate-100"
              >
                <img
                  src={photo.url}
                  alt={photo.caption || `Site photo ${idx + 1}`}
                  className="w-full h-48 object-cover"
                />
                <span className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/70 text-white opacity-0 group-hover/img:opacity-100 transition-opacity">
                  <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </a>
              <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700 truncate">
                  {photo.caption || `Site Photo ${idx + 1}`}
                </span>
                <a
                  href={photo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary font-bold hover:underline shrink-0"
                >
                  Open
                </a>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
};

export default DSRApprovalPage;
