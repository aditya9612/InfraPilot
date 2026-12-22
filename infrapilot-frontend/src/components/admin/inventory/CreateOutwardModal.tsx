import React, { useState, useMemo, useEffect } from "react";
import { ArrowUpRight, X, AlertTriangle } from "lucide-react";
import { materialService } from "../../../services/materialService";
import { boqService } from "../../../services/boqService";
import { contractorService } from "../../../services/contractorService";
import { workOrderService, type WorkOrder } from "../../../services/workOrderService";
import type { Material, CreateOutwardPayload } from "../../../types/material";
import { parseNonNegativeInput } from "../../../utils/numberInput";

interface CreateOutwardModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Array<{ id: number; name?: string; project_name?: string }>;
  inventory: Material[];
  onSubmit: (payload: CreateOutwardPayload) => Promise<void>;
}

const generateIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `min-${crypto.randomUUID()}`;
  }
  return `min-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const ISSUE_TYPES = [
  "SITE_CONSUMPTION",
  "DAMAGE",
  "LOSS",
  "VENDOR",
  "TRANSFER",
  "ADJUSTMENT",
];

const CreateOutwardModal: React.FC<CreateOutwardModalProps> = ({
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
  const [quantity, setQuantity] = useState<number | "">("");
  const [issueType, setIssueType] = useState<string>("SITE_CONSUMPTION");
  const [issuedTo, setIssuedTo] = useState<string>("");
  const [contractorId, setContractorId] = useState<number>(0);
  const [workOrderId, setWorkOrderId] = useState<number>(0);
  const [boqItemId, setBoqItemId] = useState<number>(0);
  const [issueDate, setIssueDate] = useState<string>(() => new Date().toISOString().split("T")[0]);
  const [challanRef, setChallanRef] = useState<string>("");
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [remarks, setRemarks] = useState<string>("");

  const [contractors, setContractors] = useState<any[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [boqItems, setBoqItems] = useState<any[]>([]);
  const [bomRemarksRequired, setBomRemarksRequired] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg("");
    setProjectId(projects[0]?.id || 0);
    setMaterialId(0);
    setQuantity("");
    setIssueType("SITE_CONSUMPTION");
    setIssuedTo("");
    setContractorId(0);
    setWorkOrderId(0);
    setBoqItemId(0);
    setIssueDate(new Date().toISOString().split("T")[0]);
    setChallanRef("");
    setIdempotencyKey(generateIdempotencyKey());
    setRemarks("");
    setBomRemarksRequired(false);

    let active = true;
    materialService.getCompanyOptions().then((opts) => {
      if (!active) return;
      setCompanyOptions(opts);
      if (opts.length > 0) setCompanyId(opts[0].id);
    });
    return () => { active = false; };
  }, [isOpen, projects]);

  useEffect(() => {
    if (!isOpen || !projectId) {
      setContractors([]);
      setWorkOrders([]);
      setBoqItems([]);
      return;
    }
    let active = true;

    contractorService
      .getContractorsByProject(projectId)
      .then((res) => {
        if (active) setContractors(Array.isArray(res) ? res : []);
      })
      .catch(() => {
        if (active) setContractors([]);
      });

    workOrderService
      .getWorkOrders({ project_id: projectId })
      .then((res) => {
        if (active) setWorkOrders(Array.isArray(res) ? res : []);
      })
      .catch(() => {
        if (active) setWorkOrders([]);
      });

    boqService
      .getBoqsByProject(projectId)
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : res?.items || res?.boq_items || res?.data || [];
        setBoqItems(list);
      })
      .catch(() => {
        if (active) setBoqItems([]);
      });

    return () => {
      active = false;
    };
  }, [isOpen, projectId]);

  const siteMaterials = useMemo(
    () => inventory.filter((m) => !projectId || m.project_id === projectId),
    [inventory, projectId]
  );

  const selectedMaterial = useMemo(
    () => siteMaterials.find((m) => m.id === materialId) || null,
    [siteMaterials, materialId]
  );

  const availableStock = Number(selectedMaterial?.remaining_stock || 0);
  const isOverStock = selectedMaterial && quantity !== "" ? Number(quantity) > availableStock : false;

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
    if (!quantity || Number(quantity) <= 0) {
      setErrorMsg("Quantity must be greater than 0.");
      return;
    }
    if (isOverStock) {
      setErrorMsg(`Insufficient site stock! Available: ${availableStock} ${selectedMaterial.unit_name || selectedMaterial.unit}.`);
      return;
    }
    if (!issuedTo.trim()) {
      setErrorMsg("Issued To is required.");
      return;
    }
    if (bomRemarksRequired && !remarks.trim()) {
      setErrorMsg("BOQ BOM limit exceeded. Please fill Remarks explaining the reason before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        company_id: companyId || undefined,
        project_id: projectId,
        issue_type: issueType || "SITE_CONSUMPTION",
        issued_to: issuedTo.trim(),
        contractor_id: contractorId || null,
        work_order_id: workOrderId || null,
        boq_item_id: boqItemId || null,
        idempotency_key: idempotencyKey.trim() || undefined,
        remarks: [challanRef.trim() ? `Ref: ${challanRef.trim()}` : "", remarks.trim()].filter(Boolean).join(" | ") || undefined,
        issue_date: issueDate || new Date().toISOString().split("T")[0],
        purpose: remarks.trim() || issueType,
        items: [
          {
            material_id: selectedMaterial.id,
            material_name: selectedMaterial.material_name,
            material_code: selectedMaterial.material_code,
            unit: selectedMaterial.unit_name || selectedMaterial.unit,
            available_stock: availableStock,
            issue_qty: Number(quantity),
            rate: Number(selectedMaterial.purchase_rate || 0),
          },
        ],
      });
      onClose();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      const msg =
        typeof detail === "string"
          ? detail
          : detail?.message
          ? detail.message
          : Array.isArray(detail)
          ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(", ")
          : err?.message || "Failed to record outward issue.";
      if (/exceeds boq bom|bom limit|provide 'remarks'|remarks/i.test(msg)) {
        setBomRemarksRequired(true);
      }
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col">
        <div className="px-6 py-5 border-b border-slate-100 bg-amber-50/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <ArrowUpRight className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">Record Outward Material Issue</h2>
              <p className="text-xs text-slate-500">Creates an atomic outward Material Issue (MIN) with FIFO depletion</p>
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

          {/* Request Body Fields in Exact Sequence of POST /outward/issue/create */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* 1. company_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Company</label>
              <select
                value={companyId || ""}
                onChange={(e) => setCompanyId(Number(e.target.value))}
                className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary ${
                  companyId ? "font-bold text-slate-800" : "font-normal text-slate-400"
                }`}
              >
                <option value="" className="text-slate-400 font-normal">Select Company</option>
                {companyOptions.map((c) => (
                  <option key={c.id} value={c.id} className="text-slate-800 font-semibold">{c.name}</option>
                ))}
              </select>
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
                  setContractorId(0);
                  setWorkOrderId(0);
                  setBoqItemId(0);
                }}
                className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary ${
                  projectId ? "font-bold text-slate-800" : "font-normal text-slate-400"
                }`}
              >
                <option value="" className="text-slate-400 font-normal">Select Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id} className="text-slate-800 font-semibold">{p.name || p.project_name}</option>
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
                className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary ${
                  materialId ? "font-bold text-slate-800" : "font-normal text-slate-400"
                }`}
              >
                <option value="" className="text-slate-400 font-normal">Select Material...</option>
                {siteMaterials.map((m) => (
                  <option key={m.id} value={m.id} className="text-slate-800 font-semibold">
                    {m.material_name} (Avail: {m.remaining_stock} {m.unit_name || m.unit})
                  </option>
                ))}
              </select>
            </div>

            {/* 4. quantity */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Quantity <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={0.01}
                step="any"
                required
                placeholder="Enter quantity"
                value={quantity}
                onWheel={(e) => e.currentTarget.blur()}
                onChange={(e) => setQuantity(parseNonNegativeInput(e))}
                className={`w-full px-3 py-2.5 bg-slate-50 border rounded-xl text-sm font-bold outline-none ${isOverStock ? "border-rose-400 text-rose-700" : "border-slate-200 text-slate-800"}`}
              />
            </div>

            {/* 5. issue_type */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Issue Type</label>
              <select
                value={issueType}
                onChange={(e) => setIssueType(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              >
                {ISSUE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            {/* 6. issued_to */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Issued To <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Plaster Team / Contractor Name"
                value={issuedTo}
                onChange={(e) => setIssuedTo(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              />
            </div>

            {/* 7. contractor_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Contractor</label>
              <select
                value={contractorId || ""}
                onChange={(e) => {
                  const cid = Number(e.target.value);
                  setContractorId(cid);
                  const found = contractors.find((c) => Number(c.id) === cid);
                  if (found && !issuedTo.trim()) {
                    setIssuedTo(found.name || "");
                  }
                }}
                className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary ${
                  contractorId ? "font-bold text-slate-800" : "font-normal text-slate-400"
                }`}
              >
                <option value="" className="text-slate-400 font-normal">Select Contractor (Optional)</option>
                {contractors.map((c) => (
                  <option key={c.id} value={c.id} className="text-slate-800 font-semibold">
                    {c.name}{c.specialization ? ` (${c.specialization})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* 8. work_order_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Work Order</label>
              <select
                value={workOrderId || ""}
                onChange={(e) => {
                  const woId = Number(e.target.value);
                  setWorkOrderId(woId);
                  const wo = workOrders.find((w) => w.id === woId);
                  if (wo) {
                    if (wo.contractor_id && !contractorId) setContractorId(Number(wo.contractor_id));
                    if (wo.boq_id && !boqItemId) setBoqItemId(Number(wo.boq_id));
                    if (!issuedTo.trim()) {
                      const c = contractors.find((ct) => Number(ct.id) === Number(wo.contractor_id));
                      setIssuedTo(c?.name || wo.work_description || wo.work_order_number || "");
                    }
                  }
                }}
                className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary ${
                  workOrderId ? "font-bold text-slate-800" : "font-normal text-slate-400"
                }`}
              >
                <option value="" className="text-slate-400 font-normal">Select Work Order (Optional)</option>
                {workOrders.map((wo) => (
                  <option key={wo.id} value={wo.id} className="text-slate-800 font-semibold">
                    {wo.work_order_number || `WO #${wo.id}`} — {wo.work_description}
                  </option>
                ))}
              </select>
            </div>

            {/* 9. boq_item_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">BOQ Item</label>
              <select
                value={boqItemId || ""}
                onChange={(e) => setBoqItemId(Number(e.target.value))}
                className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary ${
                  boqItemId ? "font-bold text-slate-800" : "font-normal text-slate-400"
                }`}
              >
                <option value="" className="text-slate-400 font-normal">Select BOQ Item (Optional)</option>
                {boqItems.map((b: any) => (
                  <option key={b.id} value={b.id} className="text-slate-800 font-semibold">
                    {b.item_name || b.description || b.name}{b.unit ? ` (${b.unit})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Issue Date */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Issue Date</label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              />
            </div>

            {/* Challan / Reference No */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Challan / Reference No.</label>
              <input
                type="text"
                placeholder="e.g. SLIP-2026-001 (Optional)"
                value={challanRef}
                onChange={(e) => setChallanRef(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              />
            </div>

            {/* 10. idempotency_key */}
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

            {/* 11. remarks */}
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Remarks {bomRemarksRequired && <span className="text-rose-500">* (Mandatory for BOQ BOM Overrun)</span>}
              </label>
              <textarea
                rows={2}
                required={bomRemarksRequired}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder={bomRemarksRequired ? "Mandatory: Enter reason for exceeding BOQ BOM limit..." : "Issue notes / site purpose..."}
                className={`w-full px-3 py-2 border rounded-xl text-sm text-slate-800 ${bomRemarksRequired ? "bg-amber-50 border-amber-400 ring-2 ring-amber-200" : "bg-slate-50 border-slate-200"}`}
              />
            </div>
          </div>

          {selectedMaterial && (
            <div className={`p-3 rounded-xl border flex items-center justify-between text-xs font-bold ${isOverStock ? "bg-rose-50 border-rose-200 text-rose-700" : "bg-blue-50 border-blue-200 text-blue-800"}`}>
              <span>Available Stock: {availableStock} {selectedMaterial.unit_name || selectedMaterial.unit}</span>
              <span>Rate: ₹{Number(selectedMaterial.purchase_rate || 0).toLocaleString("en-IN")}</span>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || isOverStock}
              className="px-6 py-2.5 rounded-xl bg-amber-600 text-white text-sm font-bold shadow-lg shadow-amber-600/20 hover:bg-amber-700 disabled:opacity-50"
            >
              {submitting ? "Posting Issue..." : "Post Outward Issue"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateOutwardModal;
