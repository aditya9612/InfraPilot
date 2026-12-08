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

      const fallbackStatus = type === "check" ? "Checked" : type === "approve" ? "Approved" : "Draft";
      setDsrs((prev) =>
        prev.map((d) => {
          if (d.id !== dsrId) return d;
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
      toast.error(err?.response?.data?.detail || "Action failed.", { id: tid });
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
          (d.business_id || "").toLowerCase().includes(q) ||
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
        <div className="max-w-[1400px] mx-auto space-y-6">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                Daily Progress Report (DPR) Verification & Approvals
              </h1>
              <p className="text-slate-500 text-sm">
                3-tier sign-off workflow: Site Engineer Submit → PM Check → Admin / Client Approve.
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

          {/* Interactive 3-Tier StatCards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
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
                className={`bg-white p-5 rounded-2xl border cursor-pointer transition-all hover:shadow-md ${
                  statusFilter === card.key ? "border-primary ring-2 ring-primary/15" : "border-slate-100"
                }`}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{card.label}</p>
                <p className={`text-2xl font-bold mt-1 ${card.accent}`}>{card.value}</p>
                <p className="text-[10px] text-slate-400 mt-1">{card.sub}</p>
              </div>
            ))}
          </div>

          {/* Filter Bar */}
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by work summary, DPR ID, site, engineer..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:bg-white focus:border-primary"
              />
            </div>

            <select
              value={selectedProjectId}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-primary min-w-[200px]"
            >
              <option value="all">All Projects ({projects.length})</option>
              {projects.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.project_name || p.name || `Project #${p.id}`}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-primary min-w-[150px]"
            >
              <option value="All">All Statuses</option>
              <option value="Submitted">Submitted (Needs Check)</option>
              <option value="Checked">Checked (Needs Approval)</option>
              <option value="Approved">Approved</option>
              <option value="Draft">Draft / Returned</option>
            </select>

            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-primary"
              title="Filter by report date"
            />

            {(statusFilter !== "All" || dateFilter || searchTerm || selectedProjectId !== "all") && (
              <button
                onClick={() => {
                  setStatusFilter("All");
                  setDateFilter("");
                  setSearchTerm("");
                  if (selectedProjectId !== "all") {
                    handleProjectChange("all");
                  }
                }}
                className="px-3 py-2 text-xs font-bold text-rose-600 bg-rose-50 rounded-xl hover:bg-rose-100"
              >
                Reset
              </button>
            )}
          </div>

          {/* List */}
          {loading ? (
            <div className="bg-white rounded-2xl p-16 text-center border border-slate-100">
              <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Loading DSR Approvals...</p>
            </div>
          ) : paginatedDsrs.length === 0 ? (
            <div className="bg-white rounded-2xl p-14 text-center border border-dashed border-slate-200">
              <Calendar className="w-12 h-12 text-slate-200 mx-auto mb-3" />
              <h3 className="text-slate-700 font-bold">No Daily Site Reports Match</h3>
              <p className="text-slate-400 text-sm mt-1">Try changing the project, date, or status filter.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {paginatedDsrs.map((dsr) => {
                const status = dsr.status || "Draft";
                const isSubmitted = status === "Submitted";
                const isChecked = status === "Checked";
                const isApproved = status === "Approved" || status === "Verified";
                const projName = getProjectName(dsr.project_id);

                return (
                  <div
                    key={dsr.id}
                    className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 hover:shadow-md transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                  >
                    <div className="flex items-start gap-4 flex-1 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-slate-50 flex flex-col items-center justify-center border border-slate-200 shrink-0">
                        <span className="text-[10px] font-bold text-slate-400 uppercase">
                          {new Date(dsr.report_date).toLocaleDateString("en-US", { month: "short" })}
                        </span>
                        <span className="text-lg font-bold text-slate-800 leading-none">
                          {new Date(dsr.report_date).getDate()}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span
                            className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-widest border ${
                              STATUS_BADGE[status] || STATUS_BADGE.Draft
                            }`}
                          >
                            {status}
                          </span>
                          <span className="text-xs font-bold text-slate-700">
                            {dsr.business_id || `DSR #${dsr.id}`}
                          </span>
                          <span className="text-[11px] text-slate-400 font-medium">{dsr.report_date}</span>
                        </div>

                        <h3 className="text-sm font-bold text-slate-800 line-clamp-2">
                          {dsr.work_done || "Progress Report Entry"}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] text-slate-500">
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {projName}
                            {dsr.site_location ? ` · ${dsr.site_location}` : ""}
                          </span>
                          <span>
                            <strong>By:</strong> {dsr.created_by_name || "Site Engineer"}
                          </span>
                          {dsr.total_labour !== undefined && (
                            <span className="flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-slate-400" />
                              {dsr.total_labour} Labour
                            </span>
                          )}
                        </div>

                        {/* Section 10 3-Tier Audit Summary Strip */}
                        <div className="flex flex-wrap gap-2 mt-2.5">
                          {dsr.checked_by_name && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-semibold border border-indigo-100">
                              <ShieldCheck className="w-3 h-3" />
                              Checked by {dsr.checked_by_name}
                              {dsr.checked_remarks ? `: "${dsr.checked_remarks}"` : ""}
                            </span>
                          )}
                          {dsr.approved_by_name && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-100">
                              <CheckCircle className="w-3 h-3" />
                              Approved by {dsr.approved_by_name}
                              {dsr.approved_remarks ? `: "${dsr.approved_remarks}"` : ""}
                            </span>
                          )}
                          {dsr.rejection_remarks && status === "Draft" && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[10px] font-semibold border border-rose-100">
                              <XCircle className="w-3 h-3" />
                              Returned ({dsr.rejected_by_name || "Reviewer"}): {dsr.rejection_remarks}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleViewFull(dsr)}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-100 transition-all"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Full DPR
                      </button>

                      <button
                        onClick={() => handleDownloadPdf(dsr.project_id, dsr.report_date)}
                        className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-600 rounded-xl text-xs font-bold hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-all"
                        title="Download Auto-Calculated Full DPR PDF"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        PDF
                      </button>

                      {isSubmitted && (
                        <button
                          onClick={() => openActionDialog("check", dsr)}
                          className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-all shadow-sm"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Check (PM)
                        </button>
                      )}

                      {(isSubmitted || isChecked) && (
                        <>
                          <button
                            onClick={() => openActionDialog("approve", dsr)}
                            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition-all shadow-sm"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            onClick={() => openActionDialog("reject", dsr)}
                            className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold hover:bg-rose-100 transition-all"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Reject to Draft
                          </button>
                        </>
                      )}

                      {isApproved && (
                        <span className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200">
                          Locked
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              <div className="bg-white rounded-2xl border border-slate-100 overflow-hidden">
                <Pagination
                  currentPage={Math.max(0, currentPage - 1)}
                  totalItems={filteredDsrs.length}
                  pageSize={pageSize}
                  onPageChange={(page) => setCurrentPage(page + 1)}
                  label="DPRs"
                />
              </div>
            </div>
          )}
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
              className="px-4 py-2 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
            >
              Cancel
            </button>
            {actionModal && (
              <button
                type="button"
                disabled={isSubmittingAction}
                onClick={() => executeAction(actionModal.type, actionModal.dsr.id, actionRemarks)}
                className={`px-5 py-2 text-xs font-bold text-white rounded-xl shadow-sm transition-all ${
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
              {actionModal?.dsr.business_id || `DSR #${actionModal?.dsr.id}`} — {actionModal?.dsr.report_date}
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
    </>
  );
};

export default DSRApprovalPage;
