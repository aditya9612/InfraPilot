import React, { useState, useEffect } from "react";
import Modal from "../common/Modal";
import FullDPRView from "./FullDPRView";
import type { DprFullReport, DsrItem } from "../../types/dsr";
import { CheckCircle2, FileDown, ShieldCheck, XCircle, Send } from "lucide-react";

interface DPRDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: DprFullReport | null;
  fallbackDsr?: DsrItem | null;
  isLoading?: boolean;
  tasksMap?: Record<number, string>;
  onSubmitDsr?: (id: number) => Promise<void>;
  onCheckDsr?: (id: number, remarks?: string) => Promise<void>;
  onApproveDsr?: (id: number, remarks?: string) => Promise<void>;
  onRejectDsr?: (id: number, remarks?: string) => Promise<void>;
  onDownloadPdf?: (projectId: number, reportDate: string) => Promise<void>;
  onPhotoClick?: (photo: { id: number; url: string }) => void;
}

export const DPRDetailModal: React.FC<DPRDetailModalProps> = ({
  isOpen,
  onClose,
  report,
  fallbackDsr,
  isLoading = false,
  tasksMap = {},
  onSubmitDsr,
  onCheckDsr,
  onApproveDsr,
  onRejectDsr,
  onDownloadPdf,
  onPhotoClick,
}) => {
  const [actionRemarks, setActionRemarks] = useState("");
  const [isActing, setIsActing] = useState(false);

  const dsr = report?.dsr || fallbackDsr || null;
  const statusLower = (dsr?.status || "draft").toLowerCase();

  useEffect(() => {
    if (isOpen) {
      setActionRemarks("");
    }
  }, [isOpen, dsr?.id]);

  const runAction = async (fn: () => Promise<void>) => {
    setIsActing(true);
    try {
      await fn();
      setActionRemarks("");
    } finally {
      setIsActing(false);
    }
  };

  const showTierActions =
    dsr &&
    ((onSubmitDsr && statusLower === "draft") ||
      (onCheckDsr && statusLower === "submitted") ||
      (onApproveDsr && (statusLower === "submitted" || statusLower === "checked")) ||
      (onRejectDsr && (statusLower === "submitted" || statusLower === "checked")));

  const footer = (
    <div className="flex flex-col gap-3 w-full">
      {showTierActions && (onCheckDsr || onApproveDsr || onRejectDsr) && (statusLower === "submitted" || statusLower === "checked") && (
        <input
          type="text"
          value={actionRemarks}
          onChange={(e) => setActionRemarks(e.target.value)}
          placeholder="Optional verification / approval / rejection remarks..."
          className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 w-full">
        <div className="flex items-center gap-2">
          {dsr?.project_id && dsr?.report_date && onDownloadPdf && (
            <button
              type="button"
              disabled={isActing}
              onClick={() => runAction(() => onDownloadPdf(dsr.project_id, dsr.report_date))}
              className="h-10 inline-flex items-center justify-center gap-1.5 px-4 bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 rounded-xl text-sm font-bold transition-all font-inter whitespace-nowrap disabled:opacity-50"
            >
              <FileDown className="w-4 h-4" />
              Export Full DPR PDF
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 ml-auto">
          {dsr && onSubmitDsr && statusLower === "draft" && (
            <button
              type="button"
              disabled={isActing}
              onClick={() => runAction(() => onSubmitDsr(dsr.id))}
              className="h-10 inline-flex items-center justify-center gap-1.5 px-5 bg-blue-600 text-white hover:bg-blue-700 rounded-xl text-sm font-bold transition-all font-inter whitespace-nowrap shadow-sm disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              Submit DSR
            </button>
          )}

          {dsr && onRejectDsr && (statusLower === "submitted" || statusLower === "checked") && (
            <button
              type="button"
              disabled={isActing}
              onClick={() => runAction(() => onRejectDsr(dsr.id, actionRemarks))}
              className="h-10 inline-flex items-center justify-center gap-1.5 px-5 bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100 rounded-xl text-sm font-bold transition-all font-inter whitespace-nowrap disabled:opacity-50"
            >
              <XCircle className="w-4 h-4" />
              Reject to Draft
            </button>
          )}

          {dsr && onCheckDsr && statusLower === "submitted" && (
            <button
              type="button"
              disabled={isActing}
              onClick={() => runAction(() => onCheckDsr(dsr.id, actionRemarks))}
              className="h-10 inline-flex items-center justify-center gap-1.5 px-5 bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl text-sm font-bold transition-all font-inter whitespace-nowrap shadow-sm disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              Check (PM)
            </button>
          )}

          {dsr && onApproveDsr && (statusLower === "submitted" || statusLower === "checked") && (
            <button
              type="button"
              disabled={isActing}
              onClick={() => runAction(() => onApproveDsr(dsr.id, actionRemarks))}
              className="h-10 inline-flex items-center justify-center gap-1.5 px-5 bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl text-sm font-bold transition-all font-inter whitespace-nowrap shadow-sm disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              Approve DSR
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="h-10 px-6 bg-blue-600 text-white border border-blue-600 rounded-xl text-sm font-bold hover:bg-blue-700 shadow-md shadow-blue-600/20 transition-all font-inter whitespace-nowrap inline-flex items-center justify-center"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Full Daily Progress Report (Sections 1-11)"
      maxWidth="max-w-5xl"
      footer={footer}
    >
      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
            Calculating Full DPR Sections 1–11...
          </p>
        </div>
      ) : (
        <FullDPRView
          report={report}
          fallbackDsr={fallbackDsr}
          tasksMap={tasksMap}
          onPhotoClick={onPhotoClick}
        />
      )}
    </Modal>
  );
};

export default DPRDetailModal;
