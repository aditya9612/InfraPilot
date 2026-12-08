import React, { useEffect, useState } from "react";
import { Eye, ClipboardCheck, RefreshCw, X, CheckCircle2, AlertTriangle, Loader2, ShieldAlert, KeyRound } from "lucide-react";
import toast from "react-hot-toast";
import type { DailyStockRecord } from "../../../types/material";
import { sanitizeStringNumberChange } from "../../../utils/numberInput";
import { materialService } from "../../../services/materialService";
import { userService } from "../../../services/userService";
import { formatValuationCurrency } from "../../../utils/stockValuationUtils";

interface DailyStockTableProps {
  records: DailyStockRecord[];
  projectMap: Record<number, string>;
  materialMap?: Record<number, string>;
  maskPrices?: boolean;
  onViewDetails?: (dsrId: number) => Promise<DailyStockRecord>;
  onReview?: (dsrId: number, payload: { review_outcome: string; review_notes?: string | null }) => Promise<void>;
  onRecount?: (dsrId: number, payload: { new_physical_count: number; recount_notes?: string | null }) => Promise<void>;
  onCancelWithOTP?: (rec: DailyStockRecord) => void;
  onVerifyOTP?: (rec: DailyStockRecord) => void;
}

const REVIEW_OUTCOMES = [
  { value: "ACCEPTED_WITHOUT_ADJUSTMENT", label: "ACCEPTED_WITHOUT_ADJUSTMENT" },
  { value: "UNDER_AUDIT", label: "UNDER_AUDIT" },
  { value: "ADJUST_INVENTORY", label: "ADJUST_INVENTORY" },
];

const DailyStockTable: React.FC<DailyStockTableProps> = ({
  records,
  projectMap,
  materialMap = {},
  maskPrices = false,
  onViewDetails,
  onReview,
  onRecount,
  onCancelWithOTP,
  onVerifyOTP,
}) => {
  const [detailRecord, setDetailRecord] = useState<DailyStockRecord | null>(null);
  const [loadingDetailId, setLoadingDetailId] = useState<number | null>(null);
  const [userNameById, setUserNameById] = useState<Record<number, string>>({});

  const [reviewTarget, setReviewTarget] = useState<DailyStockRecord | null>(null);
  const [reviewOutcome, setReviewOutcome] = useState<string>("ACCEPTED_WITHOUT_ADJUSTMENT");
  const [reviewNotes, setReviewNotes] = useState<string>("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const [recountTarget, setRecountTarget] = useState<DailyStockRecord | null>(null);
  const [newPhysicalCount, setNewPhysicalCount] = useState<string>("0");
  const [recountNotes, setRecountNotes] = useState<string>("");
  const [recountSubmitting, setRecountSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    userService
      .getAllUsers(100, 0)
      .then((response: unknown) => {
        const asRecord = (value: unknown): Record<string, unknown> | null =>
          value !== null && typeof value === "object" && !Array.isArray(value)
            ? (value as Record<string, unknown>)
            : null;
        const responseRecord = asRecord(response);
        const nestedData = asRecord(responseRecord?.data);
        const usersValue: unknown = Array.isArray(response)
          ? response
          : responseRecord?.items ??
            responseRecord?.users ??
            responseRecord?.results ??
            nestedData?.items ??
            nestedData?.users ??
            nestedData ??
            [];
        if (!Array.isArray(usersValue)) return;
        const users: unknown[] = usersValue;
        const names: Record<number, string> = {};
        users.forEach((userValue) => {
          const user = asRecord(userValue);
          if (!user) return;
          const id = Number(user.user_id ?? user.id);
          const name = String(user.full_name || user.name || "").trim();
          if (Number.isFinite(id) && id > 0 && name) names[id] = name;
        });
        if (active) setUserNameById(names);
      })
      .catch((error) => {
        console.error("Failed to load daily stock user names:", error);
      });
    return () => {
      active = false;
    };
  }, []);

  const getSourceBadge = (source: DailyStockRecord["entry_source"]) => {
    switch (source) {
      case "AUTO_TX":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "MANUAL":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "BULK_UPLOAD":
        return "bg-indigo-50 text-indigo-700 border-indigo-200";
      case "ADJUSTMENT":
        return "bg-amber-50 text-amber-700 border-amber-200";
      default:
        return "bg-slate-50 text-slate-600 border-slate-200";
    }
  };

  const getStatusBadge = (status?: string) => {
    const s = String(status || "").toUpperCase();
    if (
      s === "APPROVED" ||
      s === "REVIEWED" ||
      s === "RECONCILED" ||
      s === "MATCHED" ||
      s === "ADJUSTED" ||
      s === "ADJUST_INVENTORY" ||
      s === "ACCEPTED_WITHOUT_ADJUSTMENT"
    ) {
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    }
    if (s === "REJECTED" || s === "CANCELLED") {
      return "bg-rose-50 text-rose-700 border-rose-200";
    }
    if (s.includes("VARIANCE") || s.includes("PENDING") || s.includes("RECOUNT") || s === "UNDER_AUDIT") {
      return "bg-amber-50 text-amber-700 border-amber-200";
    }
    return "bg-slate-100 text-slate-700 border-slate-200";
  };

  const handleOpenDetails = async (rec: DailyStockRecord) => {
    setLoadingDetailId(rec.id);
    try {
      const detailed = onViewDetails
        ? await onViewDetails(rec.id)
        : await materialService.getDailyStockById(rec.id);
      setDetailRecord({
        ...rec,
        ...detailed,
        material_name:
          detailed.material_name && !detailed.material_name.startsWith("Material #")
            ? detailed.material_name
            : materialMap[Number(detailed.material_id || detailed.material_master_id || rec.material_id)] || rec.material_name,
        recorded_by_name:
          detailed.recorded_by_name ||
          userNameById[Number(detailed.recorded_by_id)] ||
          rec.recorded_by_name ||
          null,
        reviewed_by_name:
          detailed.reviewed_by_name ||
          userNameById[Number(detailed.reviewed_by_id)] ||
          rec.reviewed_by_name ||
          null,
        unit: detailed.unit || rec.unit,
      });
    } catch (err: any) {
      toast.error(err?.message || "Failed to load daily stock record details.");
    } finally {
      setLoadingDetailId(null);
    }
  };

  const handleOpenReview = (rec: DailyStockRecord) => {
    const validValues = REVIEW_OUTCOMES.map((o) => o.value);
    setReviewTarget(rec);
    setReviewOutcome(
      rec.review_outcome && validValues.includes(rec.review_outcome)
        ? rec.review_outcome
        : "ACCEPTED_WITHOUT_ADJUSTMENT"
    );
    setReviewNotes("");
  };

  const handleOpenRecount = (rec: DailyStockRecord) => {
    setRecountTarget(rec);
    setNewPhysicalCount(String(rec.physical_count ?? rec.closing_stock ?? 0));
    setRecountNotes("");
  };

  const handleSubmitRecount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recountTarget) return;
    const countNum = Number(newPhysicalCount);
    if (isNaN(countNum) || countNum < 0) {
      toast.error("Please enter a valid non-negative physical count.");
      return;
    }
    setRecountSubmitting(true);
    try {
      if (onRecount) {
        await onRecount(recountTarget.id, {
          new_physical_count: countNum,
          recount_notes: recountNotes.trim() || null,
        });
      } else {
        await materialService.recountDailyStock(recountTarget.id, {
          new_physical_count: countNum,
          recount_notes: recountNotes.trim() || null,
        });
      }
      toast.success(`Recount submitted for ${recountTarget.reconciliation_number || `DSR #${recountTarget.id}`}.`);
      setRecountTarget(null);
    } catch (err: any) {
      toast.error(err?.message || "Failed to submit recount.");
    } finally {
      setRecountSubmitting(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewSubmitting(true);
    try {
      if (onReview) {
        await onReview(reviewTarget.id, {
          review_outcome: reviewOutcome,
          review_notes: reviewNotes.trim() || null,
        });
      } else {
        await materialService.reviewDailyStock(reviewTarget.id, {
          review_outcome: reviewOutcome,
          review_notes: reviewNotes.trim() || null,
        });
      }
      toast.success(`DSR ${reviewTarget.reconciliation_number || `#${reviewTarget.id}`} reviewed successfully.`);
      setReviewTarget(null);
    } catch (err: any) {
      toast.error(err?.message || "Failed to review daily stock record.");
    } finally {
      setReviewSubmitting(false);
    }
  };

  return (
    <>
      {/* Mobile & Tablet Responsive Cards */}
      <div className="lg:hidden divide-y divide-slate-100">
        {records.map((rec) => (
          <div key={rec.id} className="p-4 space-y-3 hover:bg-slate-50/60 transition-colors">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-900 text-xs">{rec.date || rec.reconciliation_date}</span>
                  {rec.reconciliation_number && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {rec.reconciliation_number}
                    </span>
                  )}
                </div>
                <p className="text-sm font-black text-slate-900 mt-1 truncate">{rec.material_name}</p>
                <p className="text-xs font-semibold text-slate-500 truncate">
                  {projectMap[rec.project_id] || rec.project_name || "Site"}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                {rec.status && (
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getStatusBadge(rec.status)}`}>
                    {rec.status.replace(/_/g, " ")}
                  </span>
                )}
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getSourceBadge(rec.entry_source)}`}>
                  {rec.entry_source.replace(/_/g, " ")}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Book Stock</span>
                <span className="font-bold text-slate-800">{rec.opening_stock}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">+In / -Out</span>
                <span className="font-bold text-emerald-600">+{rec.inward_qty}</span>
                <span className="text-slate-300 mx-1">/</span>
                <span className="font-bold text-rose-600">-{rec.outward_qty}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-100">
                <span className="text-[10px] font-bold text-amber-700 uppercase block">Variance</span>
                <span className="font-bold text-amber-800">{rec.variance ?? rec.adjustment_qty ?? 0}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100">
                <span className="text-[10px] font-bold text-blue-700 uppercase block">Physical / Value</span>
                <span className="font-black text-slate-900">
                  {rec.closing_stock} {rec.unit || ""}
                </span>
                <span className="text-[11px] font-bold text-primary block">
                  {formatValuationCurrency(rec.closing_value, maskPrices)}
                </span>
              </div>
            </div>

            {(rec.remarks || rec.notes) && (
              <p className="text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-100">
                {rec.remarks || rec.notes}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleOpenDetails(rec)}
                disabled={loadingDetailId === rec.id}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors"
                title="GET /api/v1/daily-stock/{dsr_id}"
              >
                {loadingDetailId === rec.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                Details
              </button>
              <button
                type="button"
                onClick={() => handleOpenRecount(rec)}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-bold transition-colors"
                title="POST /api/v1/daily-stock/{dsr_id}/recount"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Recount
              </button>
              <button
                type="button"
                onClick={() => handleOpenReview(rec)}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-xs font-bold transition-colors"
                title="POST /api/v1/daily-stock/{dsr_id}/review"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                Review
              </button>
              {onCancelWithOTP && String(rec.status || "").toUpperCase() !== "CANCELLED" && (
                <button
                  type="button"
                  onClick={() => onCancelWithOTP(rec)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 text-xs font-bold transition-colors"
                  title="Generate Cancellation OTP"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Cancel (OTP)
                </button>
              )}
              {onVerifyOTP && String(rec.status || "").toUpperCase() !== "CANCELLED" && (
                <button
                  type="button"
                  onClick={() => onVerifyOTP(rec)}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 text-xs font-bold transition-colors"
                  title="Verify Cancellation OTP"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Verify OTP
                </button>
              )}
            </div>
          </div>
        ))}
        {records.length === 0 && (
          <div className="py-12 px-4 text-center text-slate-400 font-bold text-sm">
            No daily stock entries recorded yet.
          </div>
        )}
      </div>

      {/* Desktop Responsive Table */}
      <div className="hidden lg:block overflow-x-auto min-h-[300px]">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-slate-100 text-slate-800 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200">
              <th className="px-3.5 py-3.5 font-bold text-slate-800 whitespace-nowrap">Date</th>
              <th className="px-3.5 py-3.5 font-bold text-slate-800">Site</th>
              <th className="px-3.5 py-3.5 font-bold text-slate-800">Material</th>
              <th className="px-3 py-3.5 text-right font-bold text-slate-800 whitespace-nowrap">Book</th>
              <th className="px-3 py-3.5 text-right font-bold text-slate-800 whitespace-nowrap">+In / -Out</th>
              <th className="px-3 py-3.5 text-right font-bold text-slate-800 whitespace-nowrap">Variance</th>
              <th className="px-3 py-3.5 text-right font-bold text-slate-800 whitespace-nowrap">Physical</th>
              <th className="px-3 py-3.5 text-right font-bold text-slate-800 whitespace-nowrap">Value</th>
              <th className="px-3.5 py-3.5 font-bold text-slate-800">Status & Source</th>
              <th className="px-3.5 py-3.5 text-right font-bold text-slate-800 whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {records.map((rec) => (
              <tr key={rec.id} className="hover:bg-slate-50/60 transition-colors">
                <td className="px-3.5 py-3 whitespace-nowrap">
                  <p className="font-bold text-slate-800 text-xs">{rec.date || rec.reconciliation_date}</p>
                  {rec.reconciliation_number && (
                    <p className="text-[10px] font-mono text-slate-400">{rec.reconciliation_number}</p>
                  )}
                </td>
                <td className="px-3.5 py-3 text-xs font-semibold text-slate-600 max-w-[150px]">
                  <span className="line-clamp-2">{projectMap[rec.project_id] || rec.project_name || "Site"}</span>
                </td>
                <td className="px-3.5 py-3 min-w-[140px] max-w-[200px]">
                  <p className="font-bold text-slate-900 text-xs sm:text-sm leading-snug">{rec.material_name}</p>
                </td>
                <td className="px-3.5 py-3 text-right font-semibold text-slate-700 whitespace-nowrap">{rec.opening_stock}</td>
                <td className="px-3.5 py-3 text-right whitespace-nowrap text-xs">
                  <span className="font-bold text-emerald-600 block">+{rec.inward_qty}</span>
                  <span className="font-bold text-rose-600 block">-{rec.outward_qty}</span>
                </td>
                <td className="px-3.5 py-3 text-right font-semibold text-amber-600 whitespace-nowrap">
                  {rec.variance ?? rec.adjustment_qty ?? 0}
                </td>
                <td className="px-3.5 py-3 text-right font-black text-slate-900 whitespace-nowrap">
                  {rec.closing_stock} <span className="text-[10px] font-normal text-slate-400">{rec.unit}</span>
                </td>
                <td className="px-3.5 py-3 text-right font-bold text-primary whitespace-nowrap">
                  {formatValuationCurrency(rec.closing_value, maskPrices)}
                </td>
                <td className="px-3.5 py-3">
                  <div className="flex flex-wrap items-center gap-1">
                    {rec.status && (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getStatusBadge(rec.status)}`}>
                        {rec.status.replace(/_/g, " ")}
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getSourceBadge(rec.entry_source)}`}>
                      {rec.entry_source.replace(/_/g, " ")}
                    </span>
                  </div>
                  {(rec.remarks || rec.notes) && (
                    <p className="text-[11px] text-slate-500 mt-0.5 max-w-[160px] truncate">{rec.remarks || rec.notes}</p>
                  )}
                </td>
                <td className="px-3.5 py-3 text-right whitespace-nowrap">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenDetails(rec)}
                      disabled={loadingDetailId === rec.id}
                      className="p-1.5 text-slate-500 hover:text-primary hover:bg-blue-50 rounded-lg transition-colors"
                      title="View DSR Details (GET /api/v1/daily-stock/{dsr_id})"
                    >
                      {loadingDetailId === rec.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenRecount(rec)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 text-[11px] font-bold transition-colors"
                      title="Submit Physical Recount (POST /api/v1/daily-stock/{dsr_id}/recount)"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Recount
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenReview(rec)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-bold transition-colors"
                      title="Review / Approve Reconciliation (POST /api/v1/daily-stock/{dsr_id}/review)"
                    >
                      <ClipboardCheck className="w-3 h-3" />
                      Review
                    </button>
                    {onCancelWithOTP && String(rec.status || "").toUpperCase() !== "CANCELLED" && (
                      <button
                        type="button"
                        onClick={() => onCancelWithOTP(rec)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                        title="Generate Cancellation OTP"
                      >
                        <ShieldAlert className="w-4 h-4" />
                      </button>
                    )}
                    {onVerifyOTP && String(rec.status || "").toUpperCase() !== "CANCELLED" && (
                      <button
                        type="button"
                        onClick={() => onVerifyOTP(rec)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-bold transition-colors"
                        title="Verify Cancellation OTP"
                      >
                        <KeyRound className="w-3 h-3" />
                        Verify OTP
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {records.length === 0 && (
              <tr>
                <td colSpan={10} className="py-12 text-center text-slate-400 font-bold">
                  No daily stock entries recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* DSR Detail Modal (GET /api/v1/daily-stock/{dsr_id}) */}
      {detailRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  Daily Stock Reconciliation {detailRecord.reconciliation_number || `#${detailRecord.id}`}
                </h3>
                <p className="text-xs text-slate-500">
                  {projectMap[detailRecord.project_id] || detailRecord.project_name || "Site"} • {detailRecord.reconciliation_date || detailRecord.date}
                </p>
              </div>
              <button onClick={() => setDetailRecord(null)} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">System Book</p>
                  <p className="text-base font-black text-slate-900 mt-0.5">
                    {detailRecord.system_book_stock ?? detailRecord.opening_stock}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <p className="text-[10px] font-bold text-blue-600 uppercase">Physical Count</p>
                  <p className="text-base font-black text-blue-900 mt-0.5">
                    {detailRecord.physical_count ?? detailRecord.closing_stock}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-[10px] font-bold text-amber-700 uppercase">Variance</p>
                  <p className="text-base font-black text-amber-900 mt-0.5">
                    {detailRecord.variance ?? detailRecord.adjustment_qty ?? 0}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[10px] font-bold text-emerald-700 uppercase">Status (v{detailRecord.version ?? 1})</p>
                  <p className="text-xs font-black text-emerald-900 mt-1 uppercase">
                    {detailRecord.status || "RECORDED"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div>
                  <span className="text-slate-400 font-bold uppercase block text-[10px]">Material</span>
                  <span className="font-bold text-slate-900">{detailRecord.material_name}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase block text-[10px]">Review Outcome</span>
                  <span className="font-bold text-slate-900">{detailRecord.review_outcome || "Pending Review"}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase block text-[10px]">Recorded By</span>
                  <span className="font-bold text-slate-900">
                    {detailRecord.recorded_by_name ||
                      userNameById[Number(detailRecord.recorded_by_id)] ||
                      (detailRecord.recorded_by_id ? "Unknown User" : "—")}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase block text-[10px]">Reviewed By</span>
                  <span className="font-bold text-slate-900">
                    {detailRecord.reviewed_by_name ||
                      userNameById[Number(detailRecord.reviewed_by_id)] ||
                      (detailRecord.reviewed_by_id ? "Unknown User" : "—")}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase block text-[10px]">Remarks</span>
                  <span className="font-medium text-slate-700">{detailRecord.remarks || detailRecord.notes || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold uppercase block text-[10px]">Reviewed At</span>
                  <span className="font-medium text-slate-700">
                    {detailRecord.reviewed_at ? new Date(detailRecord.reviewed_at).toLocaleString("en-IN") : "—"}
                  </span>
                </div>
              </div>

              {detailRecord.recounts && detailRecord.recounts.length > 0 && (
                <div>
                  <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-2">Recount History</h4>
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 font-bold uppercase">
                        <tr>
                          <th className="px-3 py-2">Ver</th>
                          <th className="px-3 py-2 text-right">Previous</th>
                          <th className="px-3 py-2 text-right">New Count</th>
                          <th className="px-3 py-2 text-right">Variance</th>
                          <th className="px-3 py-2">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detailRecord.recounts.map((rc) => (
                          <tr key={rc.id}>
                            <td className="px-3 py-2 font-mono font-bold">v{rc.version}</td>
                            <td className="px-3 py-2 text-right">{rc.previous_count}</td>
                            <td className="px-3 py-2 text-right font-bold">{rc.new_count}</td>
                            <td className="px-3 py-2 text-right font-bold text-amber-700">{rc.variance}</td>
                            <td className="px-3 py-2 text-slate-600">{rc.recount_notes || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex justify-end items-center">
              <button
                type="button"
                onClick={() => setDetailRecord(null)}
                className="px-5 py-2 rounded-xl bg-primary hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DSR Recount Modal (POST /api/v1/daily-stock/{dsr_id}/recount) */}
      {recountTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-amber-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <RefreshCw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Submit Physical Recount</h3>
                  <p className="text-xs text-slate-600">
                    {recountTarget.reconciliation_number || `DSR #${recountTarget.id}`} • {recountTarget.material_name}
                  </p>
                </div>
              </div>
              <button onClick={() => setRecountTarget(null)} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitRecount} className="p-6 space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs flex items-center justify-between">
                <span>Book: <strong>{recountTarget.system_book_stock ?? recountTarget.opening_stock}</strong></span>
                <span>Previous Count: <strong>{recountTarget.physical_count ?? recountTarget.closing_stock}</strong></span>
                <span>Ver: <strong>v{recountTarget.version ?? 1}</strong></span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block mb-1.5">
                  New Physical Count <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={newPhysicalCount}
                  onWheel={(e) => e.currentTarget.blur()}
                  onChange={(e) => setNewPhysicalCount(sanitizeStringNumberChange(e))}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-black text-slate-900 outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block mb-1.5">
                  Recount Notes
                </label>
                <textarea
                  rows={3}
                  value={recountNotes}
                  onChange={(e) => setRecountNotes(e.target.value)}
                  placeholder="Reason for physical recount..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRecountTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recountSubmitting}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md shadow-amber-600/20 disabled:opacity-50"
                >
                  {recountSubmitting ? "Submitting..." : "Submit Recount"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DSR Review Modal (POST /api/v1/daily-stock/{dsr_id}/review) */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-indigo-50/70 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Review Daily Stock</h3>
                  <p className="text-xs text-slate-600">
                    {reviewTarget.reconciliation_number || `DSR #${reviewTarget.id}`} • {reviewTarget.material_name}
                  </p>
                </div>
              </div>
              <button onClick={() => setReviewTarget(null)} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReview} className="p-6 space-y-4">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Book: <strong>{reviewTarget.system_book_stock ?? reviewTarget.opening_stock}</strong> • Physical:{" "}
                  <strong>{reviewTarget.physical_count ?? reviewTarget.closing_stock}</strong> • Variance:{" "}
                  <strong>{reviewTarget.variance ?? reviewTarget.adjustment_qty ?? 0}</strong>
                </span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block mb-1.5">
                  Review Outcome <span className="text-rose-500">*</span>
                </label>
                <select
                  value={reviewOutcome}
                  onChange={(e) => setReviewOutcome(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-indigo-500"
                >
                  {REVIEW_OUTCOMES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block mb-1.5">
                  Review Notes
                </label>
                <textarea
                  rows={3}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Enter checker remarks or variance justification..."
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reviewSubmitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 disabled:opacity-50"
                >
                  {reviewSubmitting ? "Submitting..." : "Submit Review"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default DailyStockTable;
