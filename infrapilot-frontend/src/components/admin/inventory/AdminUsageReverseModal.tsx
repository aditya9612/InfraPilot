import React, { useEffect, useState } from "react";
import { RotateCcw, X, AlertTriangle } from "lucide-react";
import type { InventoryLog } from "../../../types/material";
import { sanitizeStringNumberChange } from "../../../utils/numberInput";

interface AdminUsageReverseModalProps {
  isOpen: boolean;
  onClose: () => void;
  log: InventoryLog | null;
  onConfirm: (transactionId: number, payload: { quantity: number; reason: string }, idempotencyKey?: string) => Promise<void>;
}

const AdminUsageReverseModal: React.FC<AdminUsageReverseModalProps> = ({
  isOpen,
  onClose,
  log,
  onConfirm,
}) => {
  const maxQty = log ? Math.abs(Number(log.quantity) || 0) : 0;
  const [quantity, setQuantity] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && log) {
      setQuantity(String(Math.abs(Number(log.quantity) || 0)));
      setReason("");
      setIdempotencyKey(`usage-rev-${log.id}-${Date.now()}`);
      setError(null);
    }
  }, [isOpen, log]);

  if (!isOpen || !log) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericQty = Number(quantity);
    if (!Number.isFinite(numericQty) || numericQty <= 0) {
      setError("Reversal quantity must be greater than 0.");
      return;
    }
    if (maxQty > 0 && numericQty > maxQty) {
      setError(`Reversal quantity cannot exceed recorded usage (${maxQty}).`);
      return;
    }
    const trimmedReason = reason.trim();
    if (!trimmedReason || trimmedReason.length > 255) {
      setError("Please enter a reason between 1 and 255 characters.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onConfirm(log.id, { quantity: numericQty, reason: trimmedReason }, idempotencyKey.trim() || undefined);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || "Failed to reverse usage transaction.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-rose-50/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-rose-100 text-rose-700">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">Reverse Material Usage</h3>
              <p className="text-xs text-slate-500 font-medium">
                Transaction #{log.id} {log.material_name ? `• ${log.material_name}` : ""}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Reversing this usage restores stock back into inventory.</p>
              <p className="text-amber-800/80 mt-0.5">Recorded usage quantity: {maxQty} units</p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Quantity to Reverse <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              step="0.001"
              min="0.001"
              max={maxQty > 0 ? maxQty : undefined}
              value={quantity}
              onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => setQuantity(sanitizeStringNumberChange(e))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Reason (1–255 chars) <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={3}
              maxLength={255}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Wrong BOQ / duplicate usage entry returned to store"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1.5">
              Idempotency-Key (Optional)
            </label>
            <input
              type="text"
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono text-slate-600 bg-slate-50 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {isSubmitting ? "Reversing..." : "Confirm Usage Reversal"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AdminUsageReverseModal;
