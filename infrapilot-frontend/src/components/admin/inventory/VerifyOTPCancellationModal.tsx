import React, { useState, useEffect } from "react";
import { KeyRound, X, AlertTriangle, ShieldCheck, Lock, Clock } from "lucide-react";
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
  const [liveQueue, setLiveQueue] = useState<OTPCancellationRequest[]>([]);
  const [isLoadingQueue, setIsLoadingQueue] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg("");
    setOtp("");

    let active = true;
    setIsLoadingQueue(true);

    Promise.all([
      materialService.getCompanyOptions().catch(() => []),
      materialService.listCancellationRequests({ pending_only: true }).catch(() => []),
    ]).then(([opts, fetchedQueue]) => {
      if (!active) return;
      setCompanyOptions(opts);
      const effectiveQueue = fetchedQueue.length > 0
        ? fetchedQueue
        : pendingRequests.filter((r) => r.status === "PENDING_OTP" && !r.is_expired);
      setLiveQueue(effectiveQueue);

      const matchedPending = targetContext
        ? effectiveQueue.find(
            (r) =>
              r.status === "PENDING_OTP" &&
              r.entity_type === targetContext.entityType &&
              Number(r.entity_id) === Number(targetContext.entityId)
          )
        : effectiveQueue.find((r) => r.can_approve === true) || effectiveQueue[0];

      const prefillReqId = targetContext?.requestId || matchedPending?.request_id || matchedPending?.id;
      setRequestId(prefillReqId ? String(prefillReqId) : "");

      const targetCid = Number(targetContext?.companyId || matchedPending?.company_id || 0);
      if (targetCid > 0 && (opts.length === 0 || opts.some((o) => o.id === targetCid))) {
        setCompanyId(targetCid);
      } else if (opts.length > 0) {
        setCompanyId(opts[0].id);
      }
      setIsLoadingQueue(false);
    });

    return () => {
      active = false;
    };
  }, [isOpen, targetContext, pendingRequests]);

  if (!isOpen) return null;

  const pendingOnly = liveQueue.length > 0
    ? liveQueue
    : pendingRequests.filter((r) => r.status === "PENDING_OTP" && !r.is_expired);

  const selectedQueueItem = pendingOnly.find(
    (r) => Number(r.request_id ?? r.id) === Number(requestId)
  );
  const selectedCannotApprove = selectedQueueItem ? selectedQueueItem.can_approve === false : false;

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
    if (selectedCannotApprove) {
      setErrorMsg("Waiting for checker approval — you cannot verify a cancellation request you created or one that has expired.");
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
            {isLoadingQueue ? (
              <p className="mt-2 text-[11px] text-slate-400 font-semibold">Loading active pending requests...</p>
            ) : pendingOnly.length > 0 && (
              <div className="mt-2 space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {pendingOnly.map((req) => {
                  const rid = Number(req.request_id ?? req.id);
                  const isSelected = Number(requestId) === rid;
                  const canApprove = req.can_approve !== false;
                  return (
                    <div
                      key={rid}
                      className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? "bg-primary/5 border-primary/40"
                          : "bg-slate-50 border-slate-200"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 truncate">
                          #{rid} • {req.document_type || req.entity_type} {req.document_number || req.entity_ref}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">
                          By {req.requested_by_name || req.requested_by} • {req.reason}
                        </p>
                      </div>
                      {canApprove ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRequestId(String(rid));
                            if (req.company_id) setCompanyId(Number(req.company_id));
                          }}
                          className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                            isSelected
                              ? "bg-primary text-white"
                              : "bg-emerald-600 text-white hover:bg-emerald-700"
                          }`}
                        >
                          {isSelected ? "Selected" : "Enter OTP & Approve"}
                        </button>
                      ) : (
                        <span className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                          <Clock className="w-3 h-3" />
                          {req.is_expired ? "Expired" : "Waiting for checker approval"}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {selectedCannotApprove && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0 text-amber-700" />
              <span>Waiting for checker approval — only another authorized Checker can enter OTP &amp; approve this request.</span>
            </div>
          )}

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
              disabled={submitting || selectedCannotApprove}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-md shadow-rose-600/20 disabled:opacity-50"
            >
              {submitting ? "Verifying..." : "Enter OTP & Approve Cancellation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default VerifyOTPCancellationModal;
