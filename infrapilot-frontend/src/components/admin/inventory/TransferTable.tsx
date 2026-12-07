import React from "react";
import { ArrowRight, Eye } from "lucide-react";
import type { Transfer } from "../../../types/material";

interface TransferTableProps {
  transfers: Transfer[];
  onUpdateStatus?: (transfer: Transfer) => void;
  onView?: (transfer: Transfer) => void;
}

const TransferTable: React.FC<TransferTableProps> = ({
  transfers,
  onUpdateStatus,
  onView,
}) => {
  const getStatusStyle = (status: string) => {
    switch (status) {
      case "COMPLETED": return "bg-emerald-50 text-emerald-600";
      case "PENDING": return "bg-amber-50 text-amber-600";
      case "CANCELLED": return "bg-rose-50 text-rose-600";
      default: return "bg-slate-50 text-slate-500";
    }
  };

  return (
    <div className="overflow-x-auto min-h-[300px]">
      <table className="w-full text-left">
        <thead>
          <tr className="bg-slate-100 text-slate-800 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
            <th className="px-6 py-4 font-bold text-slate-800">Material</th>
            <th className="px-6 py-4 font-bold text-slate-800">From Site → To Site</th>
            <th className="px-6 py-4 font-bold text-slate-800">Quantity</th>
            <th className="px-6 py-4 font-bold text-slate-800">Status</th>
            <th className="px-6 py-4 font-bold text-slate-800">Transfer Date</th>
            <th className="px-6 py-4 text-right font-bold text-slate-800">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {transfers.map((tr) => (
            <tr key={tr.id} className="hover:bg-slate-50/50 transition-colors">
              <td className="px-6 py-4 text-sm font-semibold text-slate-700">
                {tr.material.name}
              </td>
              <td className="px-6 py-4">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="text-slate-500">{tr.from_project.name}</span>
                  <ArrowRight size={14} className="text-primary" />
                  <span className="text-primary">{tr.to_project.name}</span>
                </div>
              </td>
              <td className="px-6 py-4 text-sm font-bold text-slate-800">
                {tr.quantity}
              </td>
              <td className="px-6 py-4">
                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${getStatusStyle(tr.status)}`}>
                  {tr.status}
                </span>
              </td>
              <td className="px-6 py-4 text-sm font-semibold text-slate-800">
                {tr.created_at ? new Date(tr.created_at).toLocaleDateString("en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                }) : "N/A"}
              </td>
              <td className="px-6 py-4 text-right">
                <div className="flex items-center justify-end gap-3">
                  <button
                    onClick={() => onView?.(tr)}
                    className="p-1.5 text-slate-400 hover:text-primary transition-all duration-200"
                    title="View Details"
                  >
                    <Eye className="w-5 h-5" strokeWidth={1.5} />
                  </button>
                  {onUpdateStatus && (
                    <button
                      onClick={() => onUpdateStatus(tr)}
                      className="px-4 py-2 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-xl text-sm font-bold transition-all"
                    >
                      Update Status
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
          {transfers.length === 0 && (
            <tr>
              <td colSpan={6} className="py-12 text-center text-slate-400">
                No transfer history found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default TransferTable;
