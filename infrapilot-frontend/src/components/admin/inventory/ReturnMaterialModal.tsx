import React, { useState, useEffect, useMemo } from "react";
import { RotateCcw, X, AlertTriangle } from "lucide-react";
import api from "../../../services/api";
import { boqService } from "../../../services/boqService";
import { contractorService } from "../../../services/contractorService";
import { workOrderService, type WorkOrder } from "../../../services/workOrderService";
import type { Material, OutwardIssue, OutwardReturnPayload } from "../../../types/material";

interface ReturnMaterialModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialOutward?: OutwardIssue | null;
  outwards: OutwardIssue[];
  projects: Array<{ id: number; name?: string; project_name?: string }>;
  inventory: Material[];
  onSubmit: (payload: OutwardReturnPayload) => Promise<void>;
}

const generateReturnIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `mrn-${crypto.randomUUID()}`;
  }
  return `mrn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const ReturnMaterialModal: React.FC<ReturnMaterialModalProps> = ({
  isOpen,
  onClose,
  initialOutward = null,
  outwards,
  projects,
  inventory,
  onSubmit,
}) => {
  const [companyId, setCompanyId] = useState<number>(0);
  const [companyName, setCompanyName] = useState<string>("");
  const [projectId, setProjectId] = useState<number>(0);
  const [materialId, setMaterialId] = useState<number>(0);
  const [parentIssueId, setParentIssueId] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [workOrderId, setWorkOrderId] = useState<number>(0);
  const [contractorId, setContractorId] = useState<number>(0);
  const [boqItemId, setBoqItemId] = useState<number>(0);
  const [returnedBy, setReturnedBy] = useState<string>("");
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [remarks, setRemarks] = useState<string>("");

  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [contractors, setContractors] = useState<any[]>([]);
  const [boqItems, setBoqItems] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg("");
    setIdempotencyKey(generateReturnIdempotencyKey());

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

    if (initialOutward) {
      setProjectId(initialOutward.project_id || projects[0]?.id || 0);
      setParentIssueId(initialOutward.id);
      setMaterialId(initialOutward.items?.[0]?.material_id || 0);
      setQuantity(Number(initialOutward.items?.[0]?.issue_qty || 1));
      setWorkOrderId(Number(initialOutward.work_order_id || 0));
      setContractorId(Number((initialOutward as any).contractor_id || 0));
      setBoqItemId(Number((initialOutward as any).boq_item_id || 0));
      setReturnedBy(initialOutward.issued_to || "");
      setRemarks("");
    } else {
      setProjectId(projects[0]?.id || 0);
      setParentIssueId(0);
      setMaterialId(0);
      setQuantity(1);
      setWorkOrderId(0);
      setContractorId(0);
      setBoqItemId(0);
      setReturnedBy("");
      setRemarks("");
    }
  }, [isOpen, initialOutward, projects]);

  useEffect(() => {
    if (!isOpen || !projectId) {
      setWorkOrders([]);
      setContractors([]);
      setBoqItems([]);
      return;
    }
    let active = true;
    workOrderService
      .getWorkOrders({ project_id: projectId })
      .then((res) => active && setWorkOrders(Array.isArray(res) ? res : []))
      .catch(() => active && setWorkOrders([]));

    contractorService
      .getContractorsByProject(projectId)
      .then((res) => active && setContractors(Array.isArray(res) ? res : []))
      .catch(() => active && setContractors([]));

    boqService
      .getBoqsByProject(projectId)
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : res?.items || res?.boq_items || res?.data || [];
        setBoqItems(list);
      })
      .catch(() => active && setBoqItems([]));

    return () => {
      active = false;
    };
  }, [isOpen, projectId]);

  const siteMaterials = useMemo(
    () => inventory.filter((m) => !projectId || m.project_id === projectId),
    [inventory, projectId]
  );

  const eligibleParentIssues = useMemo(
    () =>
      outwards.filter(
        (o) =>
          (!projectId || o.project_id === projectId) &&
          !o.parent_issue_id &&
          String(o.status || "").toUpperCase() !== "CANCELLED"
      ),
    [outwards, projectId]
  );

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!projectId) {
      setErrorMsg("Please select Project.");
      return;
    }
    if (!materialId) {
      setErrorMsg("Please select Material.");
      return;
    }
    if (!quantity || Number(quantity) <= 0) {
      setErrorMsg("Quantity must be greater than 0.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        company_id: companyId || undefined,
        project_id: projectId,
        material_id: materialId,
        parent_issue_id: parentIssueId || null,
        quantity: Number(quantity),
        work_order_id: workOrderId || null,
        contractor_id: contractorId || null,
        boq_item_id: boqItemId || null,
        returned_by: returnedBy.trim() || null,
        idempotency_key: idempotencyKey.trim() || undefined,
        remarks: remarks.trim() || null,
      });
      onClose();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setErrorMsg(
        typeof detail === "string"
          ? detail
          : Array.isArray(detail)
          ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(", ")
          : err?.message || "Failed to submit material return (MRN)."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col">
        <div className="px-6 py-5 border-b border-slate-100 bg-teal-50/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">Return Material (MRN)</h2>
              <p className="text-xs text-slate-500">Returns contractor/site material back into inventory and updates stock &amp; BOQ actuals</p>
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

          {/* Request Body Fields in Exact Sequence of POST /outward/return */}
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
                  setParentIssueId(0);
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
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Material <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={materialId || ""}
                onChange={(e) => setMaterialId(Number(e.target.value))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              >
                <option value="">Select Material</option>
                {siteMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.material_name} ({m.unit_name || m.unit})
                  </option>
                ))}
              </select>
            </div>

            {/* 4. parent_issue_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Parent Issue (MIN)</label>
              <select
                value={parentIssueId || ""}
                onChange={(e) => {
                  const oid = Number(e.target.value);
                  setParentIssueId(oid);
                  const found = eligibleParentIssues.find((o) => o.id === oid);
                  if (found) {
                    if (found.items?.[0]?.material_id) setMaterialId(found.items[0].material_id);
                    if (found.work_order_id) setWorkOrderId(found.work_order_id);
                    if (!returnedBy.trim() && found.issued_to) setReturnedBy(found.issued_to);
                  }
                }}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              >
                <option value="">Select Outward MIN Slip (Optional)</option>
                {eligibleParentIssues.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.issue_slip_no} — {o.issued_to} ({o.items?.map((x) => `${x.material_name}: ${x.issue_qty}`).join(", ")})
                  </option>
                ))}
              </select>
            </div>

            {/* 5. quantity */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Quantity <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={0.01}
                step="any"
                required
                value={quantity}
                onChange={(e) => setQuantity(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              />
            </div>

            {/* 6. work_order_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Work Order</label>
              <select
                value={workOrderId || ""}
                onChange={(e) => setWorkOrderId(Number(e.target.value))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              >
                <option value="">Select Work Order (Optional)</option>
                {workOrders.map((wo) => (
                  <option key={wo.id} value={wo.id}>
                    {wo.work_order_number || `WO #${wo.id}`} — {wo.work_description}
                  </option>
                ))}
              </select>
            </div>

            {/* 7. contractor_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Contractor</label>
              <select
                value={contractorId || ""}
                onChange={(e) => setContractorId(Number(e.target.value))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              >
                <option value="">Select Contractor (Optional)</option>
                {contractors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}{c.specialization ? ` (${c.specialization})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* 8. boq_item_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">BOQ Item</label>
              <select
                value={boqItemId || ""}
                onChange={(e) => setBoqItemId(Number(e.target.value))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              >
                <option value="">Select BOQ Item (Optional)</option>
                {boqItems.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.item_name || b.description || b.name}{b.unit ? ` (${b.unit})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* 9. returned_by */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Returned By <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Contractor / Site Engineer"
                value={returnedBy}
                onChange={(e) => setReturnedBy(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
              />
            </div>

            {/* 10. idempotency_key */}
            <div>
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
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">Remarks</label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Reason for material return to store..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-bold shadow-lg shadow-teal-600/20 hover:bg-teal-700 disabled:opacity-50"
            >
              {submitting ? "Submitting MRN..." : "Submit Material Return"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ReturnMaterialModal;
