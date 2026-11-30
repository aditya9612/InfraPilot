import React from "react";
import { RotateCcw } from "lucide-react";
import type { InventoryLog } from "../../../types/material";

interface InventoryLogsTableProps {
  logs: InventoryLog[];
  projectMap: Record<number, string>;
  onReverseUsage?: (log: InventoryLog) => void;
}

const InventoryLogsTable: React.FC<InventoryLogsTableProps> = ({ logs, projectMap, onReverseUsage }) => {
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
          <tr className="bg-slate-50/50 text-slate-400 text-[10px] font-bold uppercase tracking-widest border-b border-slate-50">
            <th className="px-6 py-4">Date</th>
            <th className="px-6 py-4">Action Type</th>
            <th className="px-6 py-4">Project Site</th>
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
          {logs.map((log) => (
            <tr key={log.id} className="hover:bg-slate-50/50 transition-colors">
              <td className="px-6 py-4">
                <p className="font-bold text-slate-800">
                  {new Date(log.created_at).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" })}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {new Date(log.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </td>
              <td className="px-6 py-4">
                <span className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest ${getTypeStyle(log.type)}`}>
                  {log.type}
                </span>
              </td>
              <td className="px-6 py-4">
                <p className="text-sm font-bold text-slate-700">
                  {projectMap[log.project_id] || `ID: ${log.project_id}`}
                </p>
              </td>
              <td className="px-6 py-4 text-sm font-semibold text-slate-600">
                {log.quantity} units
              </td>
              <td className="px-6 py-4 text-sm font-semibold text-slate-600">
                ₹{log.rate.toLocaleString()}
              </td>
              <td className="px-6 py-4 text-sm font-bold text-slate-800">
                ₹{log.total_amount.toLocaleString()}
              </td>
              <td className="px-6 py-4">
                <p className="text-sm font-bold text-emerald-600">
                  ₹{(log.amount_paid || 0).toLocaleString()}
                </p>
              </td>
              <td className="px-6 py-4">
                <p className={`text-sm font-bold ${log.payment_pending && log.payment_pending > 0 ? "text-amber-500" : "text-emerald-500"}`}>
                  ₹{(log.payment_pending || 0).toLocaleString()}
                </p>
              </td>
              <td className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-tight">
                {log.issue_type}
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
          ))}
          {logs.length === 0 && (
            <tr>
              <td colSpan={onReverseUsage ? 10 : 9} className="py-12 text-center text-slate-400">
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
