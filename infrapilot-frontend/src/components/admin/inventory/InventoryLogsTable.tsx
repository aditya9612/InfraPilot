import React from "react";
import { RotateCcw } from "lucide-react";
import type { InventoryLog } from "../../../types/material";

interface InventoryLogsTableProps {
  logs: InventoryLog[];
  projectMap: Record<number, string>;
  materialMap?: Record<number, string>;
  onReverseUsage?: (log: InventoryLog) => void;
}

const InventoryLogsTable: React.FC<InventoryLogsTableProps> = ({
  logs,
  projectMap,
  materialMap = {},
  onReverseUsage,
}) => {
  const getTypeStyle = (type: string) => {
    switch (type) {
      case "PURCHASE": return "text-emerald-600 bg-emerald-50";
      case "USAGE": return "text-primary bg-blue-50";
      case "TRANSFER_IN": return "text-amber-600 bg-amber-50";
      case "TRANSFER_OUT": return "text-rose-600 bg-rose-50";
      case "ADJUSTMENT": return "text-purple-600 bg-purple-50";
      case "ISSUE": return "text-orange-600 bg-orange-50";
      default: return "text-slate-600 bg-slate-50";
    }
  };

  return (
    <div className="overflow-x-auto min-h-[300px]">
      <table className="w-full text-left">
        <thead>
          <tr className="bg-slate-100 text-slate-800 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
            <th className="px-6 py-4">Date</th>
            <th className="px-6 py-4">Action Type</th>
            <th className="px-6 py-4">Project Site</th>
            <th className="px-6 py-4">Material</th>
            <th className="px-6 py-4">Quantity</th>
            <th className="px-6 py-4">Rate (₹)</th>
            <th className="px-6 py-4">Total Amount</th>
            <th className="px-6 py-4">Amount Paid</th>
            <th className="px-6 py-4">Payment Pending</th>
            <th className="px-6 py-4">Issue Type</th>
            {onReverseUsage && <th className="px-6 py-4 text-right">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {logs.map((log, idx) => {
            const rawDate = log.created_at ? new Date(log.created_at) : null;
            const validDate = rawDate && !isNaN(rawDate.getTime()) ? rawDate : null;
            const logType = log.type || (log as any).action || "LOG";
            const rateNum = Number(log.rate ?? 0);
            const totalNum = Number(log.total_amount ?? 0);
            const paidNum = Number(log.amount_paid ?? 0);
            const pendingNum = Number(log.payment_pending ?? 0);
            const qtyNum = Number(log.quantity ?? 0);
            return (
            <tr key={log.id ?? idx} className="hover:bg-slate-50/50 transition-colors">
              <td className="px-6 py-4">
                <p className="font-bold text-slate-800">
                  {validDate ? validDate.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—"}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {validDate ? validDate.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "—"}
                </p>
              </td>
              <td className="px-6 py-4">
                <span className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest ${getTypeStyle(logType)}`}>
                  {logType}
                </span>
              </td>
              <td className="px-6 py-4">
                <p className="text-sm font-bold text-slate-700">
                  {log.project_id ? (projectMap[log.project_id] || "Unknown Site") : "All Sites"}
                </p>
              </td>
              <td className="px-6 py-4">
                <p className="text-sm font-bold text-slate-800 whitespace-nowrap">
                  {(log as any).material_name ||
                    (log as any).material?.material_name ||
                    (log as any).material?.name ||
                    (log.material_id ? materialMap[Number(log.material_id)] : "") ||
                    "—"}
                </p>
              </td>
              <td className="px-6 py-4 text-sm font-semibold text-slate-600">
                {qtyNum} units
              </td>
              <td className="px-6 py-4 text-sm font-semibold text-slate-600">
                ₹{(isNaN(rateNum) ? 0 : rateNum).toLocaleString()}
              </td>
              <td className="px-6 py-4 text-sm font-bold text-slate-800">
                ₹{(isNaN(totalNum) ? 0 : totalNum).toLocaleString()}
              </td>
              <td className="px-6 py-4">
                <p className="text-sm font-bold text-emerald-600">
                  ₹{(isNaN(paidNum) ? 0 : paidNum).toLocaleString()}
                </p>
              </td>
              <td className="px-6 py-4">
                <p className={`text-sm font-bold ${pendingNum > 0 ? "text-amber-500" : "text-emerald-500"}`}>
                  ₹{(isNaN(pendingNum) ? 0 : pendingNum).toLocaleString()}
                </p>
              </td>
              <td className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-tight">
                {log.issue_type || (log as any).entity_type || "—"}
              </td>
              {onReverseUsage && (
                <td className="px-6 py-4 text-right">
                  {log.type === "USAGE" ? (
                    <button
                      onClick={() => onReverseUsage(log)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 text-[11px] font-bold transition-colors"
                      title="Reverse Usage Transaction"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reverse
                    </button>
                  ) : (
                    <span className="text-xs text-slate-300">—</span>
                  )}
                </td>
              )}
            </tr>
            );
          })}
          {logs.length === 0 && (
            <tr>
              <td colSpan={onReverseUsage ? 11 : 10} className="py-12 text-center text-slate-400">
                No activity logs found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default InventoryLogsTable;
