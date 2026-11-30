import React, { useState, useEffect } from "react";
import { Truck, FileText, ShieldAlert, X, CheckCircle2, ClipboardCheck } from "lucide-react";
import toast from "react-hot-toast";
import type { InwardReceipt } from "../../../types/material";

interface ViewInwardModalProps {
  isOpen: boolean;
  onClose: () => void;
  receipt: InwardReceipt | null;
  projectMap: Record<number, string>;
  supplierMap: Record<number, string>;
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
  initialQcMode = false,
  onQcPost,
  onCancelWithOTP,
}) => {
  const [qcMode, setQcMode] = useState(false);
  const [qcInputs, setQcInputs] = useState<
    Array<{ item_id: number; material_name: string; received_qty: number; accepted_quantity: number; rejected_quantity: number; qc_remarks: string }>
  >([]);
  const [qcSubmitting, setQcSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || !receipt) return;
    setQcMode(initialQcMode);
    setQcInputs(
      receipt.items.map((it, idx) => ({
        item_id: Number(it.id ?? idx + 1),
        material_name: it.material_name,
        received_qty: Number(it.received_qty || 0),
        accepted_quantity: Number(it.accepted_quantity ?? it.received_qty ?? 0),
        rejected_quantity: Number(it.rejected_quantity ?? 0),
        qc_remarks: it.qc_remarks || "",
      }))
    );
  }, [isOpen, receipt, initialQcMode]);

  if (!isOpen || !receipt) return null;

  const canQcPost =
    Boolean(onQcPost) &&
    ["DRAFT", "PENDING", "PENDING_QC"].includes(String(receipt.status || "").toUpperCase());

  const canCancelOtp =
    Boolean(onCancelWithOTP) &&
    ["POSTED", "QC_POSTED"].includes(String(receipt.status || "").toUpperCase());

  const handleSubmitQc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQcPost) return;
    for (const q of qcInputs) {
      if (q.accepted_quantity < 0 || q.rejected_quantity < 0) {
        toast.error("Accepted and rejected quantities cannot be negative.");
        return;
      }
      if (q.accepted_quantity + q.rejected_quantity > q.received_qty) {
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
          accepted_quantity: Number(q.accepted_quantity),
          rejected_quantity: Number(q.rejected_quantity),
          qc_remarks: q.qc_remarks.trim() || null,
        }))
      );
      setQcMode(false);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to post QC inspection.");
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
                <p className="font-bold text-slate-900 mt-0.5">{projectMap[receipt.receiving_project_id] || `Site #${receipt.receiving_project_id}`}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Supplier</p>
                <p className="font-bold text-slate-900 mt-0.5">{supplierMap[receipt.supplier_id] || `Supplier #${receipt.supplier_id}`}</p>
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

            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Material</th>
                    <th className="px-4 py-3 text-right">Received Qty</th>
                    {qcMode ? (
                      <>
                        <th className="px-4 py-3 text-right w-28">Accepted *</th>
                        <th className="px-4 py-3 text-right w-28">Rejected *</th>
                        <th className="px-4 py-3">QC Remarks</th>
                      </>
                    ) : (
                      <>
                        <th className="px-4 py-3 text-right">Accepted / Rej</th>
                        <th className="px-4 py-3 text-right">Rate</th>
                        <th className="px-4 py-3 text-right">Total</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receipt.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {it.material_name} ({it.unit || "Units"})
                        {it.batch_number && <p className="text-[10px] font-mono text-slate-400">Batch: {it.batch_number}</p>}
                      </td>
                      <td className="px-4 py-3 text-right font-black text-emerald-700">{it.received_qty}</td>
                      {qcMode ? (
                        <>
                          <td className="px-4 py-2">
                            <input
                              type="number"
                              min={0}
                              max={it.received_qty}
                              step="any"
                              value={qcInputs[idx]?.accepted_quantity ?? it.received_qty}
                              onChange={(e) => {
                                const acc = Math.max(0, Number(e.target.value));
                                setQcInputs((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          accepted_quantity: acc,
                                          rejected_quantity: Math.max(0, row.received_qty - acc),
                                        }
                                      : row
                                  )
                                );
                              }}
                              className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-right font-bold text-emerald-700"
                            />
                          </td>
                          <td className="px-4 py-2">
                            <input
                              type="number"
                              min={0}
                              max={it.received_qty}
                              step="any"
                              value={qcInputs[idx]?.rejected_quantity ?? 0}
                              onChange={(e) => {
                                const rej = Math.max(0, Number(e.target.value));
                                setQcInputs((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? {
                                          ...row,
                                          rejected_quantity: rej,
                                          accepted_quantity: Math.max(0, row.received_qty - rej),
                                        }
                                      : row
                                  )
                                );
                              }}
                              className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-right font-bold text-rose-600"
                            />
                          </td>
                          <td className="px-4 py-2">
                            <input
                              type="text"
                              value={qcInputs[idx]?.qc_remarks ?? ""}
                              onChange={(e) =>
                                setQcInputs((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, qc_remarks: e.target.value } : row))
                                )
                              }
                              placeholder="QC note..."
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                            />
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-4 py-3 text-right font-semibold text-slate-700">
                            {it.accepted_quantity ?? it.received_qty} / {it.rejected_quantity ?? 0}
                          </td>
                          <td className="px-4 py-3 text-right">₹{Number(it.rate).toLocaleString("en-IN")}</td>
                          <td className="px-4 py-3 text-right font-bold">₹{Number(it.total).toLocaleString("en-IN")}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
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
                  <ClipboardCheck className="w-4 h-4" /> QC Inspection & Post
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
