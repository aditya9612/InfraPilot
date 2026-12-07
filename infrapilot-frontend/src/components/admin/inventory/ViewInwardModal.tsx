import React, { useState, useEffect } from "react";
import { Truck, FileText, ShieldAlert, X, CheckCircle2, ClipboardCheck } from "lucide-react";
import toast from "react-hot-toast";
import type { InwardReceipt, Material } from "../../../types/material";
import { parseNonNegativeInput } from "../../../utils/numberInput";

interface ViewInwardModalProps {
  isOpen: boolean;
  onClose: () => void;
  receipt: InwardReceipt | null;
  projectMap: Record<number, string>;
  supplierMap: Record<number, string>;
  inventory?: Material[];
  masterMaterials?: any[];
  initialQcMode?: boolean;
  onQcPost?: (
    grnId: number,
    qcItems: Array<{ item_id: number; accepted_quantity: number; rejected_quantity: number; qc_remarks?: string | null }>
  ) => Promise<void>;
  onCancelWithOTP?: (receipt: InwardReceipt) => void;
}

const ViewInwardModal: React.FC<ViewInwardModalProps> = ({
  isOpen,
  onClose,
  receipt,
  projectMap,
  supplierMap,
  inventory = [],
  masterMaterials = [],
  initialQcMode = false,
  onQcPost,
  onCancelWithOTP,
}) => {
  const [qcMode, setQcMode] = useState(false);
  const [qcInputs, setQcInputs] = useState<
    Array<{ item_id: number; material_name: string; unit: string; received_qty: number; accepted_quantity: number | ""; rejected_quantity: number | ""; qc_remarks: string }>
  >([]);
  const [qcSubmitting, setQcSubmitting] = useState(false);

  const resolveMaterialName = (it: any) => {
    if (it.material_name && !String(it.material_name).startsWith("Material #")) {
      return it.material_name;
    }
    const inv = inventory.find((m) => m.id === it.material_id || m.material_id === it.material_id);
    if (inv?.material_name) return inv.material_name;
    const mm = masterMaterials.find((m: any) => m.id === it.material_master_id || m.id === it.material_id);
    if (mm) return mm.title || mm.name || mm.material_name;
    return it.material_name || "Material";
  };

  useEffect(() => {
    if (!isOpen || !receipt) return;
    setQcMode(initialQcMode);
    setQcInputs(
      receipt.items.map((it, idx) => ({
        item_id: Number(it.id ?? idx + 1),
        material_name: resolveMaterialName(it),
        unit: it.unit || "Units",
        received_qty: Number(it.received_qty || 0),
        accepted_quantity: Number(it.accepted_quantity ?? it.received_qty ?? 0),
        rejected_quantity: Number(it.rejected_quantity ?? 0),
        qc_remarks: it.qc_remarks || "",
      }))
    );
  }, [isOpen, receipt, initialQcMode, inventory, masterMaterials]);

  if (!isOpen || !receipt) return null;

  const canQcPost =
    Boolean(onQcPost) &&
    ["DRAFT", "PENDING", "PENDING_QC"].includes(String(receipt.status || "").toUpperCase());

  const canCancelOtp =
    Boolean(onCancelWithOTP) &&
    String(receipt.status || "").toUpperCase() !== "CANCELLED";

  const handleSubmitQc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQcPost) return;
    for (const q of qcInputs) {
      const acc = q.accepted_quantity === "" ? 0 : Number(q.accepted_quantity);
      const rej = q.rejected_quantity === "" ? 0 : Number(q.rejected_quantity);
      if (acc < 0 || rej < 0) {
        toast.error("Accepted and rejected quantities cannot be negative.");
        return;
      }
      if (acc + rej > q.received_qty) {
        toast.error(`Accepted + Rejected cannot exceed Received Qty for ${q.material_name}.`);
        return;
      }
    }

    setQcSubmitting(true);
    try {
      await onQcPost(
        receipt.id,
        qcInputs.map((q) => ({
          item_id: q.item_id,
          accepted_quantity: Number(q.accepted_quantity || 0),
          rejected_quantity: Number(q.rejected_quantity || 0),
          qc_remarks: q.qc_remarks.trim() || null,
        }))
      );
      setQcMode(false);
      onClose();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast.error(typeof detail === "string" ? detail : err?.message || "Failed to post QC inspection.");
    } finally {
      setQcSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col">
        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">{receipt.receipt_no}</h2>
              <p className="text-xs text-slate-500">Challan / Invoice: {receipt.challan_no} • Delivery: {receipt.delivery_date || "—"}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200/50">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmitQc} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-6 space-y-5 overflow-y-auto max-h-[70vh]">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Receiving Site</p>
                <p className="font-bold text-slate-900 mt-0.5">{projectMap[receipt.receiving_project_id] || "Site"}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Supplier</p>
                <p className="font-bold text-slate-900 mt-0.5">{supplierMap[receipt.supplier_id] || "Supplier"}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Inspection</p>
                <p className="font-bold text-emerald-700 mt-0.5 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {receipt.inspection_status}
                </p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Status</p>
                <p className={`font-black mt-0.5 ${receipt.status === "CANCELLED" ? "text-rose-600" : receipt.status === "DRAFT" ? "text-amber-600" : "text-emerald-700"}`}>
                  {receipt.status}
                </p>
              </div>
            </div>

            {(receipt.vehicle_no || receipt.transporter || receipt.justification) && (
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 text-xs flex flex-wrap gap-4 items-center">
                <Truck className="w-4 h-4 text-slate-400" />
                {receipt.vehicle_no && <span>Vehicle: <strong>{receipt.vehicle_no}</strong></span>}
                {receipt.transporter && <span>Transporter: <strong>{receipt.transporter}</strong></span>}
                {receipt.justification && <span className="text-amber-700">Remarks: <strong>{receipt.justification}</strong></span>}
              </div>
            )}

            {/* QC Items / Receipt Items Table matching POST /inward/grn/{grn_id}/qc-post sequence */}
            <div className="space-y-2">
              {qcMode && (
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">QC Items</h3>
                  <span className="text-[11px] font-bold text-slate-500">GRN: {receipt.receipt_no}</span>
                </div>
              )}

              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
                    {qcMode ? (
                      <tr>
                        <th className="px-4 py-3">Item</th>
                        <th className="px-4 py-3 text-right w-36">Accepted Quantity *</th>
                        <th className="px-4 py-3 text-right w-36">Rejected Quantity *</th>
                        <th className="px-4 py-3">QC Remarks</th>
                      </tr>
                    ) : (
                      <tr>
                        <th className="px-4 py-3">Material</th>
                        <th className="px-4 py-3">Batch Number</th>
                        <th className="px-4 py-3 text-right">Received Qty</th>
                        <th className="px-4 py-3 text-right">Accepted / Rej</th>
                        <th className="px-4 py-3">QC Remarks</th>
                        <th className="px-4 py-3 text-right">Rate</th>
                        <th className="px-4 py-3 text-right">Total</th>
                      </tr>
                    )}
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {qcMode
                      ? qcInputs.map((q, idx) => (
                          <tr key={q.item_id}>
                            {/* 1. item_id (shown by Item Name + received qty) */}
                            <td className="px-4 py-3">
                              <select
                                value={q.item_id}
                                onChange={(e) => {
                                  const pickedId = Number(e.target.value);
                                  const foundItem = receipt.items.find((it, i) => Number(it.id ?? i + 1) === pickedId);
                                  if (!foundItem) return;
                                  setQcInputs((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            item_id: pickedId,
                                            material_name: resolveMaterialName(foundItem),
                                            unit: foundItem.unit || "Units",
                                            received_qty: Number(foundItem.received_qty || 0),
                                          }
                                        : row
                                    )
                                  );
                                }}
                                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-900"
                              >
                                {receipt.items.map((it, i) => {
                                  const iid = Number(it.id ?? i + 1);
                                  return (
                                    <option key={iid} value={iid}>
                                      {resolveMaterialName(it)} (Received: {it.received_qty} {it.unit || "Units"})
                                    </option>
                                  );
                                })}
                              </select>
                            </td>

                            {/* 2. accepted_quantity */}
                            <td className="px-4 py-2">
                              <input
                                type="number"
                                min={0}
                                max={q.received_qty}
                                step="any"
                                required
                                value={q.accepted_quantity}
                                onWheel={(e) => e.currentTarget.blur()}
                                onChange={(e) => {
                                  const accVal = parseNonNegativeInput(e);
                                  const accNum = accVal === "" ? 0 : accVal;
                                  setQcInputs((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            accepted_quantity: accVal,
                                            rejected_quantity: Math.max(0, row.received_qty - accNum),
                                          }
                                        : row
                                    )
                                  );
                                }}
                                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-right font-bold text-emerald-700"
                              />
                            </td>

                            {/* 3. rejected_quantity */}
                            <td className="px-4 py-2">
                              <input
                                type="number"
                                min={0}
                                max={q.received_qty}
                                step="any"
                                required
                                value={q.rejected_quantity}
                                onWheel={(e) => e.currentTarget.blur()}
                                onChange={(e) => {
                                  const rejVal = parseNonNegativeInput(e);
                                  const rejNum = rejVal === "" ? 0 : rejVal;
                                  setQcInputs((prev) =>
                                    prev.map((row, i) =>
                                      i === idx
                                        ? {
                                            ...row,
                                            rejected_quantity: rejVal,
                                            accepted_quantity: Math.max(0, row.received_qty - rejNum),
                                          }
                                        : row
                                    )
                                  );
                                }}
                                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-right font-bold text-rose-600"
                              />
                            </td>

                            {/* 4. qc_remarks */}
                            <td className="px-4 py-2">
                              <input
                                type="text"
                                value={q.qc_remarks}
                                onChange={(e) =>
                                  setQcInputs((prev) =>
                                    prev.map((row, i) => (i === idx ? { ...row, qc_remarks: e.target.value } : row))
                                  )
                                }
                                placeholder="QC remarks..."
                                className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                              />
                            </td>
                          </tr>
                        ))
                      : receipt.items.map((it, idx) => (
                          <tr key={idx}>
                            <td className="px-4 py-3 font-bold text-slate-900">
                              {resolveMaterialName(it)} ({it.unit || "Units"})
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-600">{it.batch_number || "—"}</td>
                            <td className="px-4 py-3 text-right font-black text-emerald-700">{it.received_qty}</td>
                            <td className="px-4 py-3 text-right font-semibold text-slate-700">
                              {it.accepted_quantity ?? it.received_qty} / {it.rejected_quantity ?? 0}
                            </td>
                            <td className="px-4 py-3 text-slate-600">{it.qc_remarks || "—"}</td>
                            <td className="px-4 py-3 text-right">₹{Number(it.rate).toLocaleString("en-IN")}</td>
                            <td className="px-4 py-3 text-right font-bold">₹{Number(it.total).toLocaleString("en-IN")}</td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex flex-wrap justify-between items-center gap-3">
            <div className="flex items-center gap-2">
              {canQcPost && !qcMode && (
                <button
                  type="button"
                  onClick={() => setQcMode(true)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 flex items-center gap-1.5 shadow-md shadow-emerald-600/20"
                >
                  <ClipboardCheck className="w-4 h-4" /> QC Inspection &amp; Post
                </button>
              )}
              {canCancelOtp && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCancelWithOTP?.(receipt);
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 flex items-center gap-1.5"
                >
                  <ShieldAlert className="w-4 h-4" /> Cancel Receipt (OTP Required)
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {qcMode && (
                <button
                  type="submit"
                  disabled={qcSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 disabled:opacity-50"
                >
                  {qcSubmitting ? "Posting QC..." : "Post QC & Update Stock"}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-bold shadow-md shadow-primary/20"
              >
                Close
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ViewInwardModal;
