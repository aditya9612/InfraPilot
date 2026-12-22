import React, { useEffect, useState } from "react";
import { Sparkles, FileDown, X, AlertCircle, Truck, RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import { materialService } from "../../../services/materialService";
import { formatValuationCurrency } from "../../../utils/stockValuationUtils";
import Pagination from "../../common/Pagination";
import type { AIMaterialRecommendationResponse } from "../../../types/material";

interface ProjectOption {
  id: number;
  name: string;
}

interface AdminProcurementAIModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: ProjectOption[];
  defaultProjectId?: number | "all";
  maskPrices?: boolean;
}

const AdminProcurementAIModal: React.FC<AdminProcurementAIModalProps> = ({
  isOpen,
  onClose,
  projects,
  defaultProjectId = "all",
  maskPrices = false,
}) => {
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [targetDays, setTargetDays] = useState<number>(30);
  const [isLoadingAI, setIsLoadingAI] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [aiResult, setAiResult] = useState<AIMaterialRecommendationResponse | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const PAGE_SIZE = 10;

  useEffect(() => {
    if (!isOpen) return;
    if (defaultProjectId && defaultProjectId !== "all") {
      setSelectedProjectId(String(defaultProjectId));
    } else if (projects.length > 0 && !selectedProjectId) {
      setSelectedProjectId(String(projects[0].id));
    }
  }, [isOpen, defaultProjectId, projects]);

  const handleGenerateAI = async () => {
    const pid = Number(selectedProjectId);
    if (!pid) {
      toast.error("Please select a project first.");
      return;
    }
    setIsLoadingAI(true);
    setAiError(null);
    try {
      const res = await materialService.getAIMaterialRecommendations(pid, targetDays);
      setAiResult(res);
      setCurrentPage(0);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || "Failed to generate AI recommendations.";
      setAiError(msg);
      toast.error(msg);
    } finally {
      setIsLoadingAI(false);
    }
  };

  useEffect(() => {
    if (isOpen && selectedProjectId) {
      handleGenerateAI();
    }
  }, [isOpen, selectedProjectId]);

  if (!isOpen) return null;

  const handleDownloadWeeklyPdf = async () => {
    const pid = Number(selectedProjectId);
    if (!pid) {
      toast.error("Please select a project first.");
      return;
    }
    setIsDownloadingPdf(true);
    const toastId = toast.loading("Generating Weekly Procurement Report PDF...");
    try {
      await materialService.downloadProcurementReportPdf(pid);
      toast.success("Weekly Procurement Report PDF downloaded!", { id: toastId });
    } catch (err: any) {
      toast.error(err?.message || "Failed to download procurement report PDF.", { id: toastId });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const getPriorityBadge = (priority: string) => {
    const upper = String(priority || "").toUpperCase();
    if (upper.includes("CRITICAL") || upper.includes("HIGH")) {
      return "bg-rose-50 text-rose-700 border-rose-200";
    }
    if (upper.includes("WARN") || upper.includes("MED")) {
      return "bg-amber-50 text-amber-800 border-amber-200";
    }
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
      <div className="bg-white rounded-3xl w-full max-w-6xl max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-indigo-50/70 via-white to-violet-50/70">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-600/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">AI Procurement Insights & Weekly PDF Report</h2>
              <p className="text-xs text-slate-500 font-medium">
                Smart reorder forecasts, supplier scoring & weekly procurement PDF per project
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls Bar */}
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Project Site
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 min-w-[220px]"
              >
                <option value="">-- Select Project --</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Target Days Coverage
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={targetDays}
                onChange={(e) => setTargetDays(Math.max(1, Number(e.target.value) || 30))}
                className="w-28 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
              />
            </div>

            <button
              onClick={handleGenerateAI}
              disabled={isLoadingAI || !selectedProjectId}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAI ? "animate-spin" : ""}`} />
              {isLoadingAI ? "Analyzing..." : "Run AI Analysis"}
            </button>
          </div>

          <button
            onClick={handleDownloadWeeklyPdf}
            disabled={isDownloadingPdf || !selectedProjectId}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm disabled:opacity-50"
          >
            <FileDown className="w-4 h-4" />
            {isDownloadingPdf ? "Downloading PDF..." : "Download Weekly Procurement PDF"}
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {aiError && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{aiError}</span>
            </div>
          )}

          {aiResult?.summary && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-100">
                <p className="text-[10px] font-black uppercase tracking-wider text-rose-600">Critical Items</p>
                <p className="text-2xl font-black text-rose-700 mt-1">{aiResult.summary.critical_items}</p>
              </div>
              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-100">
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-700">Warning Items</p>
                <p className="text-2xl font-black text-amber-800 mt-1">{aiResult.summary.warning_items}</p>
              </div>
              <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100">
                <p className="text-[10px] font-black uppercase tracking-wider text-indigo-600">Estimated Procurement Budget</p>
                <p className="text-2xl font-black text-indigo-800 mt-1">
                  {formatValuationCurrency(aiResult.summary.estimated_budget, maskPrices)}
                </p>
              </div>
            </div>
          )}

          {isLoadingAI ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <div className="w-10 h-10 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin" />
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                Running AI demand & supplier analysis...
              </p>
            </div>
          ) : !aiResult || aiResult.recommendations.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm font-semibold border border-dashed border-slate-200 rounded-2xl">
              {selectedProjectId
                ? "No urgent material procurement recommendations for the selected horizon."
                : "Select a project to view AI recommendations."}
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Material</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3 text-right">Stock / Min</th>
                    <th className="px-4 py-3 text-right">Days Left</th>
                    <th className="px-4 py-3 text-right">Rec. Purchase</th>
                    <th className="px-4 py-3 text-right">Est. Cost</th>
                    <th className="px-4 py-3">Reason & Risk</th>
                    <th className="px-4 py-3">Recommended Supplier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {aiResult.recommendations.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map((rec) => (
                    <tr key={rec.material_id} className="hover:bg-slate-50/70 align-top">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{rec.material_name}</p>
                        <p className="text-[11px] text-slate-500">{rec.unit_name || "Units"}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${getPriorityBadge(rec.priority)}`}>
                          {rec.priority}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">
                        {rec.current_stock} / {rec.minimum_stock ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-black text-slate-900">
                        {rec.remaining_days}d
                      </td>
                      <td className="px-4 py-3 text-right font-black text-indigo-700">
                        +{rec.recommended_purchase} {rec.unit_name || ""}
                      </td>
                      <td className="px-4 py-3 text-right font-black text-slate-900">
                        {formatValuationCurrency(rec.estimated_cost, maskPrices)}
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="font-semibold text-slate-800">{rec.reason}</p>
                        <p className="text-[11px] text-rose-600 mt-0.5">{rec.risk}</p>
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        {rec.recommended_supplier ? (
                          <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/80 space-y-0.5">
                            <p className="font-bold text-slate-900 flex items-center gap-1">
                              <Truck className="w-3 h-3 text-indigo-600" />
                              {rec.recommended_supplier.supplier_name}
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Rate: {formatValuationCurrency(rec.recommended_supplier.last_purchase_rate, maskPrices)} • Delivery: {rec.recommended_supplier.average_delivery_days}d • Score: {rec.recommended_supplier.supplier_score}
                            </p>
                            <p className="text-[10px] text-slate-500">{rec.recommended_supplier.recommendation_reason}</p>
                          </div>
                        ) : (
                          <span className="text-slate-400">{rec.supplier_name || "No supplier matched"}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination
                currentPage={Math.min(currentPage, Math.max(0, Math.ceil(aiResult.recommendations.length / PAGE_SIZE) - 1))}
                totalItems={aiResult.recommendations.length}
                pageSize={PAGE_SIZE}
                onPageChange={setCurrentPage}
                label="Recommendations"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminProcurementAIModal;
