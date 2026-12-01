import React, { useState, useMemo, useEffect } from "react";
import { Calendar, AlertTriangle, X } from "lucide-react";
import api from "../../../services/api";
import type { Material, DailyStockRecord, InwardReceipt, OutwardIssue } from "../../../types/material";

interface CreateDailyStockModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Array<{ id: number; name?: string; project_name?: string }>;
  inventory: Material[];
  existingRecords?: DailyStockRecord[];
  inwards?: InwardReceipt[];
  outwards?: OutwardIssue[];
  onSubmit: (record: any) => Promise<void>;
}

const generateDailyIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `dsr-${crypto.randomUUID()}`;
  }
  return `dsr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const CreateDailyStockModal: React.FC<CreateDailyStockModalProps> = ({
  isOpen,
  onClose,
  projects,
  inventory,
  onSubmit,
}) => {
  const [companyId, setCompanyId] = useState<number>(0);
  const [companyName, setCompanyName] = useState<string>("");
  const [projectId, setProjectId] = useState<number>(projects[0]?.id || 0);
  const [materialId, setMaterialId] = useState<number>(0);
  const [physicalCount, setPhysicalCount] = useState<number>(0);
  const [reconciliationDate, setReconciliationDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [remarks, setRemarks] = useState<string>("");
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg("");
    setProjectId(projects[0]?.id || 0);
    setMaterialId(0);
    setPhysicalCount(0);
    setReconciliationDate(new Date().toISOString().split("T")[0]);
    setRemarks("");
    setIdempotencyKey(generateDailyIdempotencyKey());

    let cid = 0;
    let cname = "";
    try {
      const raw = localStorage.getItem("infrapilot_user");
      if (raw) {
        const u = JSON.parse(raw);
        cid = Number(u?.company_id ?? u?.tenant_id ?? u?.data?.company_id ?? 0);
        cname = u?.company_name || u?.company?.name || u?.tenant_name || u?.data?.company_name || "";
      }
    } catch {
      // ignore storage errors
    }
    if (cid > 0) setCompanyId(cid);
    if (cname) setCompanyName(cname);
    if (!cid || !cname) {
      api
        .get<any>("/users/me")
        .then((res) => {
          const d = res?.data;
          const fetchedCid = Number(d?.company_id ?? d?.tenant_id ?? d?.company?.id ?? 0);
          const fetchedCname = d?.company_name || d?.company?.name || d?.tenant_name || "";
          if (fetchedCid > 0) setCompanyId(fetchedCid);
          if (fetchedCname) setCompanyName(fetchedCname);
        })
        .catch(() => {});
    }
  }, [isOpen, projects]);

  const siteMaterials = useMemo(
    () => inventory.filter((m) => !projectId || m.project_id === projectId),
    [inventory, projectId]
  );

  const selectedMaterial = useMemo(
    () => siteMaterials.find((m) => m.id === materialId) || null,
    [siteMaterials, materialId]
  );

  useEffect(() => {
    if (selectedMaterial) {
      setPhysicalCount(Number(selectedMaterial.remaining_stock || 0));
    }
  }, [selectedMaterial]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!projectId) {
      setErrorMsg("Please select Project.");
      return;
    }
    if (!selectedMaterial) {
      setErrorMsg("Please select Material.");
      return;
    }
    if (Number(physicalCount) < 0) {
      setErrorMsg("Physical Count cannot be negative.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        company_id: companyId || undefined,
        project_id: projectId,
        material_id: selectedMaterial.id,
        material_name: selectedMaterial.material_name,
        material_code: selectedMaterial.material_code,
        unit: selectedMaterial.unit_name || selectedMaterial.unit,
        physical_count: Number(physicalCount),
        reconciliation_date: reconciliationDate,
        date: reconciliationDate,
        remarks: remarks.trim() || undefined,
        notes: remarks.trim() || undefined,
        idempotency_key: idempotencyKey.trim() || undefined,
        opening_stock: Number(selectedMaterial.remaining_stock || 0),
        inward_qty: 0,
        outward_qty: 0,
        adjustment_qty: 0,
        rate: Number(selectedMaterial.purchase_rate || 0),
        entry_source: "MANUAL",
      });
      onClose();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setErrorMsg(
        typeof detail === "string"
          ? detail
          : Array.isArray(detail)
          ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(", ")
          : err?.message || "Failed to record daily stock entry."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-xl overflow-hidden flex flex-col">
        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">Record Daily Stock</h2>
              <p className="text-xs text-slate-500">Records daily physical stock count and runs reconciliation</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200/50">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto max-h-[82vh]">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Request Body Fields in Exact Sequence of POST /daily-stock/record */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 1. company_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Company</label>
              <input
                type="text"
                readOnly
                value={companyName || (companyId ? `Active Company (${companyId})` : "Auto-detected Company")}
                className="w-full px-3 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 cursor-not-allowed outline-none"
              />
            </div>

            {/* 2. project_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Project <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={projectId || ""}
                onChange={(e) => {
                  setProjectId(Number(e.target.value));
                  setMaterialId(0);
                }}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              >
                <option value="">Select Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name || p.project_name}</option>
                ))}
              </select>
            </div>

            {/* 3. material_id */}
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Material <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={materialId || ""}
                onChange={(e) => setMaterialId(Number(e.target.value))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              >
                <option value="">Select Material...</option>
                {siteMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.material_name} (Book Stock: {m.remaining_stock} {m.unit_name || m.unit})
                  </option>
                ))}
              </select>
            </div>

            {/* 4. physical_count */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Physical Count <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={physicalCount}
                onChange={(e) => setPhysicalCount(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              />
            </div>

            {/* 5. reconciliation_date */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Reconciliation Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={reconciliationDate}
                onChange={(e) => setReconciliationDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              />
            </div>

            {/* 6. remarks */}
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Remarks</label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Physical stock verification remarks..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800"
              />
            </div>

            {/* 7. idempotency_key */}
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Idempotency Key</label>
              <input
                type="text"
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                placeholder="Auto-generated unique key"
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-700"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-bold shadow-md shadow-primary/20 disabled:opacity-50">
              {submitting ? "Saving..." : "Record Stock"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateDailyStockModal;
