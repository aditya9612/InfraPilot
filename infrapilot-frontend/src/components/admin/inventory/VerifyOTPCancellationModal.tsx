import React, { useState, useEffect } from "react";
import { KeyRound, X, AlertTriangle, ShieldCheck } from "lucide-react";
import { materialService } from "../../../services/materialService";
import type { OTPCancellationRequest } from "../../../types/material";

export interface VerifyOTPTargetContext {
  entityType: "PO" | "INWARD" | "OUTWARD" | "DAILY_STOCK";
  entityId: number;
  entityRef: string;
  companyId?: number;
  requestId?: number;
}

interface VerifyOTPCancellationModalProps {
  isOpen: boolean;
  onClose: () => void;
  pendingRequests?: OTPCancellationRequest[];
  targetContext?: VerifyOTPTargetContext | null;
  onVerified: (updated: OTPCancellationRequest) => Promise<void> | void;
}

const VerifyOTPCancellationModal: React.FC<VerifyOTPCancellationModalProps> = ({
  isOpen,
  onClose,
  pendingRequests = [],
  targetContext = null,
  onVerified,
}) => {
  const [companyId, setCompanyId] = useState<number>(0);
  const [companyOptions, setCompanyOptions] = useState<Array<{ id: number; name: string }>>([]);
  const [requestId, setRequestId] = useState<string>("");
  const [otp, setOtp] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg("");
    setOtp("");
    const matchedPending = targetContext
      ? pendingRequests.find(
          (r) =>
            r.status === "PENDING_OTP" &&
            r.entity_type === targetContext.entityType &&
            Number(r.entity_id) === Number(targetContext.entityId)
        )
      : undefined;
    const prefillReqId = targetContext?.requestId || matchedPending?.id;
    setRequestId(prefillReqId ? String(prefillReqId) : "");

    let active = true;
    materialService.getCompanyOptions().then((opts) => {
      if (!active) return;
      setCompanyOptions(opts);
      const targetCid = Number(targetContext?.companyId || matchedPending?.company_id || 0);
      if (targetCid > 0 && (opts.length === 0 || opts.some((o) => o.id === targetCid))) {
        setCompanyId(targetCid);
      } else if (opts.length > 0) {
        setCompanyId(opts[0].id);
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, targetContext, pendingRequests]);

  if (!isOpen) return null;

  const pendingOnly = pendingRequests.filter((r) => r.status === "PENDING_OTP");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!companyId || Number(companyId) <= 0) {
      setErrorMsg("Please select a Company.");
      return;
    }
    if (!requestId.trim() || Number(requestId) <= 0) {
      setErrorMsg("Please enter a valid Request ID.");
      return;
    }
    if (!otp.trim()) {
      setErrorMsg("Please enter the OTP.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await materialService.verifyOTPCancellation(
        Number(requestId),
        otp.trim(),
        "",
        undefined,
        "Admin",
        companyId
      );
      await onVerified(updated);
      onClose();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      const rawMsg =
        typeof detail === "string"
          ? detail
          : detail?.message
          ? detail.message
          : Array.isArray(detail)
          ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(", ")
          : err?.message || "Failed to verify OTP cancellation.";

      if (rawMsg.toLowerCase().includes("cross-company")) {
        const selectedName = companyOptions.find((c) => c.id === companyId)?.name || `Company #${companyId}`;
        setErrorMsg(
          `${rawMsg} (Request ID #${Number(requestId)} does not belong to ${selectedName}. Please enter the Request ID generated under your company.)`
        );
      } else {
        setErrorMsg(rawMsg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-5 border-b border-slate-100 bg-rose-50/70 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">Verify Cancellation OTP</h2>
              <p className="text-xs text-slate-500">Checker verification &amp; atomic stock reversal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200/50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {targetContext && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
              <span className="font-bold text-slate-600 uppercase tracking-wider">Document</span>
              <span className="font-black text-slate-900">
                {targetContext.entityType === "INWARD" ? "GRN" : targetContext.entityType === "OUTWARD" ? "MIN" : targetContext.entityType} • {targetContext.entityRef}
              </span>
            </div>
          )}

          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
            Strict 2-person rule enforced: Checker verifying this OTP cannot be the Maker who generated it.
          </div>

          {/* 1. company_id */}
          <div>
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
              Company <span className="text-rose-500">*</span>
            </label>
            <select
              required
              value={companyId || ""}
              onChange={(e) => setCompanyId(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
            >
              <option value="">Select Company</option>
              {companyOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* 2. request_id */}
          <div>
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
              Request ID <span className="text-rose-500">*</span>
            </label>
            <input
              type="number"
              min={1}
              required
              value={requestId}
              onChange={(e) => setRequestId(e.target.value)}
              placeholder="Enter cancellation request ID"
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
            />
            {pendingOnly.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {pendingOnly.map((req) => (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => {
                      setRequestId(String(req.id));
                      if (req.company_id) setCompanyId(Number(req.company_id));
                    }}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      Number(requestId) === req.id
                        ? "bg-primary text-white border-primary"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    #{req.id} ({req.entity_type} {req.entity_ref})
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3. otp */}
          <div>
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
              OTP <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Enter verification OTP"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-black tracking-widest text-slate-900 outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-md shadow-rose-600/20 disabled:opacity-50"
            >
              {submitting ? "Verifying..." : "Verify OTP"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default VerifyOTPCancellationModal;
