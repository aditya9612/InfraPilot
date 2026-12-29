/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, type ReactNode } from "react";
import toast from "react-hot-toast";

import { reportService } from "../../../services/reportService";
import ProfitLossCard from "../../../components/projects/ProfitLossCard";
import ProjectExpensesTable from "../../../components/projects/ProjectExpensesTable";
import PLPeriodModal from "../../../components/dashboard/PLPeriodModal";
import type { PLPeriodSelection } from "../../../components/dashboard/PLPeriodModal";

import { formatDateBySettings } from "../../../utils/dateUtils";

const CARD = "bg-white rounded-2xl p-6 shadow-sm border border-slate-100";
const LABEL = "text-[10px] font-bold text-slate-400 uppercase mb-1";

interface Props {
  view: "Overview" | "Profit & Loss";
  project: any;
  schedule: any;
  progress: any;
  milestones: any[];
  tasks: any[];
  profitLoss: any;
  expenses: any[];
  teamList: ReactNode;
  onSchedule: () => void;
}

const ProjectStatsCards = ({ view, project, schedule, progress, milestones, tasks, profitLoss, expenses, teamList, onSchedule }: Props) => {
  const [format, setFormat] = useState<"PDF" | "Excel">("PDF");
  const [modalOpen, setModalOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const is = (item: any, status: string) => item.status?.toLowerCase() === status;
  const completedMilestones = milestones.filter((m) => is(m, "completed")).length;
  const phase = !milestones.length
    ? "Planning"
    : milestones.find((m) => is(m, "in progress"))?.title ||
      (completedMilestones === milestones.length ? "Handover" : milestones[completedMilestones]?.title || "Executing");
  const percent =
    progress?.completion_percentage ??
    project.completion_percentage ??
    (tasks.length ? Math.round((tasks.filter((t) => is(t, "completed")).length / tasks.length) * 100) : 0);

  const exportProfitLoss = async (s: PLPeriodSelection) => {
    if (exporting) return;
    setExporting(true);
    const toastId = toast.loading(`Generating ${format} report...`);
    try {
      const filters = {
        year: s.year ?? null,
        quarter: s.type === "quarterly" ? s.quarter ?? null : null,
        start_date: s.start_date ?? null,
        end_date: s.end_date ?? null,
      };
      const blob = format === "PDF"
        ? await reportService.exportProfitLossPdf(project.id, filters)
        : await reportService.exportProfitLossExcel(project.id, filters);
      if (!blob || blob.type?.includes("json")) throw new Error("Invalid response");
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ProfitLoss_${project.project_name.replace(/\s+/g, "_")}_${s.type}_${s.year}.${format === "PDF" ? "pdf" : "xlsx"}`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success("Report exported successfully", { id: toastId });
    } catch {
      toast.error("Export failed", { id: toastId });
    } finally {
      setExporting(false);
    }
  };

  if (view === "Overview") {
    const dates = [
      ["Start Date", formatDateBySettings(schedule?.start_date || project.start_date)],
      ["End Date", formatDateBySettings(schedule?.end_date || project.end_date)],
      ["Site Progress", `${Number(percent).toFixed(2)}% Calculated`],
    ];
    const details = [
      ["Project Type", project.type],
      ["Location Category", project.location_type],
      ["Site Address", project.site_address && `${project.site_address}, ${project.city}, ${project.pincode}`],
      ["Region", `${project.state}, ${project.country}`],
      ["Latitude", project.latitude],
      ["Longitude", project.longitude],
    ];

    return (
      <div className="space-y-6">
        <div className={CARD}>
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-slate-800">Site Schedule & Monitoring</h3>
            <div className="flex items-center gap-3">
              <button onClick={onSchedule} className="px-3 py-1 text-[10px] font-bold text-primary bg-primary/5 rounded-lg border border-primary/10">Update Schedule</button>
              <span className="px-3 py-1 bg-violet-50 text-[10px] font-black text-violet-600 uppercase rounded-lg">Active Phase: {phase}</span>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {dates.map(([label, value]) => (
              <div key={label} className="p-4 bg-slate-50 rounded-xl">
                <p className={LABEL}>{label}</p>
                <p className="text-sm font-bold text-slate-700">{value}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 space-y-6">
            <div className={CARD}>
              <h3 className="font-bold text-slate-800 mb-5">Project Identity & Location</h3>
              <div className="grid grid-cols-2 gap-4">
                {details.map(([label, value]) => (
                  <div key={label}>
                    <p className={LABEL}>{label}</p>
                    <p className="text-sm font-semibold text-slate-700">{value || "N/A"}</p>
                  </div>
                ))}
              </div>
            </div>
            <ProfitLossCard data={profitLoss} />
          </div>
          <div>{teamList}</div>
        </div>
      </div>
    );
  }

  const totals = [
    ["Total BOQ Value", profitLoss.total_boq_value],
    ["Total Invoiced", profitLoss.total_invoice],
    ["Total Expenses", profitLoss.total_expense || expenses.reduce((sum, e) => sum + e.amount, 0)],
    [`Net ${profitLoss.status}`, profitLoss.profit],
  ];

  return (
    <div className="space-y-8">
      <div className="bg-primary rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row justify-between gap-6">
        <div>
          <p className="text-[10px] font-black uppercase text-white/60 mb-1">Site-wise Expense Tracking</p>
          <h4 className="text-2xl font-black">Financial Ledger: {project.project_name}</h4>
          <div className="flex gap-2 mt-3">
            {(["Excel", "PDF"] as const).map((type) => (
              <button key={type} onClick={() => { setFormat(type); setModalOpen(true); }} className={`px-3 py-1.5 text-xs font-bold rounded-lg ${type === "Excel" ? "bg-emerald-500" : "bg-white/20"}`}>
                {type}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-4">
          {totals.map(([label, value], i) => (
            <div key={label} className={`px-4 py-3 rounded-xl border ${i < 3 ? "bg-white/10 border-white/20" : profitLoss.status === "profit" ? "bg-emerald-500/20 border-emerald-400/30" : "bg-red-500/20 border-red-400/30"}`}>
              <p className="text-[9px] font-bold uppercase text-white/50 mb-1">{label}</p>
              <p className="text-xl font-black">₹{Number(value || 0).toLocaleString()}</p>
            </div>
          ))}
        </div>
      </div>
      <ProjectExpensesTable expenses={expenses} />
      <PLPeriodModal isOpen={modalOpen} onClose={() => setModalOpen(false)} reportName="Profit & Loss Statement" format={format} onConfirm={exportProfitLoss} />
    </div>
  );
};

export default ProjectStatsCards;