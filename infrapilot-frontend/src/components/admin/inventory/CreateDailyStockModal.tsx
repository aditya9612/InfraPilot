import React, { useState, useMemo, useEffect } from "react";
import { Calendar, AlertTriangle, X } from "lucide-react";
import { materialService } from "../../../services/materialService";
import type { Material, DailyStockRecord, InwardReceipt, OutwardIssue } from "../../../types/material";
import { parseNonNegativeInput } from "../../../utils/numberInput";
import { CustomSelect } from "../../common/CustomDropdown";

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
  const [companyOptions, setCompanyOptions] = useState<Array<{ id: number; name: string }>>([]);
  const [projectId, setProjectId] = useState<number>(projects[0]?.id || 0);
  const [materialId, setMaterialId] = useState<number>(0);
  const [physicalCount, setPhysicalCount] = useState<number | "">("");
  const [reconciliationDate, setReconciliationDate] = useState<string>(new Date().toISOString().split("T")[0]);
  const [remarks, setRemarks] = useState<string>("");
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg("");
    setFieldErrors({});
    setProjectId(projects[0]?.id || 0);
    setMaterialId(0);
    setPhysicalCount("");
    setReconciliationDate(new Date().toISOString().split("T")[0]);
    setRemarks("");
    setIdempotencyKey(generateDailyIdempotencyKey());

    let active = true;
    materialService.getCompanyOptions().then((opts) => {
      if (!active) return;
      setCompanyOptions(opts);
      if (opts.length > 0) setCompanyId(opts[0].id);
    });
    return () => { active = false; };
  }, [isOpen, projects]);

  const siteMaterials = useMemo(
    () => inventory.filter((m) => !projectId || m.project_id === projectId),
    [inventory, projectId]
  );

  const selectedMaterial = useMemo(
    () => siteMaterials.find((m) => m.id === materialId) || null,
    [siteMaterials, materialId]
  );


  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const nextErrors: Record<string, string> = {};
    if (!projectId) {
      nextErrors.project_id = "Please select a project.";
    }
    if (!selectedMaterial) {
      nextErrors.material_id = "Please select a material from the list.";
    }
    if (physicalCount === "" || Number(physicalCount) < 0 || Number.isNaN(Number(physicalCount))) {
      nextErrors.physical_count = "Please enter a valid physical count (0 or greater).";
    }
    if (!reconciliationDate) {
      nextErrors.reconciliation_date = "Please select a reconciliation date.";
    }

    if (Object.keys(nextErrors).length > 0 || !selectedMaterial) {
      setFieldErrors(nextErrors);
      setErrorMsg("Please correct the highlighted fields below.");
      return;
    }
    setFieldErrors({});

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

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4 overflow-y-auto max-h-[82vh]">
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
              <select
                value={companyId || ""}
                onChange={(e) => setCompanyId(Number(e.target.value))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
              >
                <option value="">Select Company</option>
                {companyOptions.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            {/* 2. project_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Project <span className="text-rose-500">*</span>
              </label>
              <select
                value={projectId || ""}
                onChange={(e) => {
                  setProjectId(Number(e.target.value));
                  setMaterialId(0);
                  setErrorMsg("");
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.project_id;
                    delete next.material_id;
                    return next;
                  });
                }}
                className={`w-full px-3 py-2.5 rounded-xl text-sm font-bold text-slate-800 outline-none border ${
                  fieldErrors.project_id
                    ? "bg-rose-50/40 border-rose-400 focus:border-rose-500"
                    : "bg-slate-50 border-slate-200 focus:border-primary"
                }`}
              >
                <option value="">Select Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name || p.project_name}</option>
                ))}
              </select>
              {fieldErrors.project_id && (
                <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.project_id}</p>
              )}
            </div>

            {/* 3. material_id */}
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Material <span className="text-rose-500">*</span>
              </label>
              <CustomSelect
                value={materialId ? String(materialId) : ""}
                onChange={(val) => {
                  setMaterialId(val ? Number(val) : 0);
                  setErrorMsg("");
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.material_id;
                    return next;
                  });
                }}
                options={[
                  { id: "", label: "Select Material..." },
                  ...siteMaterials.map((m) => ({
                    id: String(m.id),
                    label: `${m.material_name} (Book Stock: ${m.remaining_stock} ${m.unit_name || m.unit})`,
                    searchKey: m.material_name,
                  })),
                ]}
                placeholder="Select Material..."
                searchable
                placement="bottom"
                maxHeight="max-h-48"
                error={Boolean(fieldErrors.material_id)}
              />
              {fieldErrors.material_id && (
                <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.material_id}</p>
              )}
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
                placeholder="Enter physical count"
                value={physicalCount}
                onWheel={(e) => e.currentTarget.blur()}
                onChange={(e) => {
                  setPhysicalCount(parseNonNegativeInput(e));
                  setErrorMsg("");
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.physical_count;
                    return next;
                  });
                }}
                className={`w-full px-3 py-2.5 rounded-xl text-sm font-bold text-slate-800 outline-none border ${
                  fieldErrors.physical_count
                    ? "bg-rose-50/40 border-rose-400 focus:border-rose-500"
                    : "bg-slate-50 border-slate-200 focus:border-primary"
                }`}
              />
              {fieldErrors.physical_count && (
                <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.physical_count}</p>
              )}
            </div>

            {/* 5. reconciliation_date */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Reconciliation Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={reconciliationDate}
                onChange={(e) => {
                  setReconciliationDate(e.target.value);
                  setErrorMsg("");
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.reconciliation_date;
                    return next;
                  });
                }}
                className={`w-full px-3 py-2.5 rounded-xl text-sm font-bold text-slate-800 outline-none border ${
                  fieldErrors.reconciliation_date
                    ? "bg-rose-50/40 border-rose-400 focus:border-rose-500"
                    : "bg-slate-50 border-slate-200 focus:border-primary"
                }`}
              />
              {fieldErrors.reconciliation_date && (
                <p className="mt-1 text-xs font-semibold text-rose-600">{fieldErrors.reconciliation_date}</p>
              )}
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
