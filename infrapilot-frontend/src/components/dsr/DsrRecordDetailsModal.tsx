import {
  AlertCircle,
  Activity,
  Briefcase,
  CalendarDays,
  ClipboardList,
  MapPin,
  Package,
  Users,
  type LucideIcon,
} from "lucide-react";
import Modal from "../common/Modal";
import type { DsrItem } from "../../types/dsr";

interface DsrRecordDetailsModalProps {
  record: DsrItem | null;
  tasksMap?: Record<number, string>;
  onClose: () => void;
}

const displayValue = (value: unknown, fallback = "N/A") => {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value);
};

const displayName = (value: unknown) => {
  if (typeof value !== "string" && typeof value !== "number") return "N/A";
  const name = String(value).trim();
  return name && !/^\d+$/.test(name) ? name : "N/A";
};

const SectionHeading = ({
  icon: Icon,
  title,
  tone = "blue",
}: {
  icon: LucideIcon;
  title: string;
  tone?: "blue" | "red";
}) => (
  <div className="mb-4 flex items-center gap-2.5">
    <div className={`rounded-xl p-2 ${tone === "red" ? "bg-rose-50 text-rose-500" : "bg-blue-50 text-blue-600"}`}>
      <Icon className="h-4 w-4" />
    </div>
    <p className={`text-[10px] font-black uppercase tracking-widest ${tone === "red" ? "text-rose-500" : "text-slate-400"}`}>
      {title}
    </p>
  </div>
);

const Field = ({ label, value }: { label: string; value: unknown }) => (
  <div className="min-w-0">
    <p className="mb-1 text-[9px] font-black uppercase tracking-widest text-slate-400">{label}</p>
    <p className="break-words text-xs font-bold text-slate-800">{displayValue(value)}</p>
  </div>
);

const NarrativeField = ({
  label,
  value,
  tone = "slate",
}: {
  label: string;
  value: unknown;
  tone?: "slate" | "rose" | "amber" | "blue";
}) => {
  const toneClasses = {
    slate: "border-slate-100 bg-slate-50/70 text-slate-700",
    rose: "border-rose-100 bg-rose-50/70 text-rose-600",
    amber: "border-amber-100 bg-amber-50/70 text-amber-700",
    blue: "border-blue-100 bg-blue-50/70 text-blue-700",
  };

  return (
    <div>
      <p className="mb-2 text-[9px] font-black uppercase tracking-widest text-slate-400">{label}</p>
      <div className={`break-words rounded-2xl border p-3 text-xs font-medium leading-relaxed ${toneClasses[tone]}`}>
        {displayValue(value, "No details provided")}
      </div>
    </div>
  );
};

const DsrRecordDetailsModal = ({ record, tasksMap = {}, onClose }: DsrRecordDetailsModalProps) => {
  const taskName = record?.task_name || (record?.task_id ? tasksMap[Number(record.task_id)] : undefined);
  const totalPersonnel = record?.total_labour ??
    (Number(record?.skilled_labour || 0) + Number(record?.unskilled_labour || 0));
  const status = record?.status || "Draft";
  const statusTone = status.toLowerCase() === "approved" || status.toLowerCase() === "checked"
    ? "bg-emerald-400"
    : status.toLowerCase() === "rejected"
      ? "bg-rose-400"
      : "bg-amber-400";

  return (
    <Modal
      isOpen={record !== null}
      onClose={onClose}
      title="DSR Intelligence Insight"
      maxWidth="max-w-xl"
      bodyPadding="p-5 sm:p-7"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl bg-primary py-3.5 text-xs font-black uppercase tracking-widest text-white shadow-lg shadow-blue-600/20 transition-colors hover:bg-blue-700"
        >
          Dismiss Report
        </button>
      }
    >
      {record && (
        <div className="space-y-6 font-inter">
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 to-blue-500 p-5 text-white shadow-xl sm:p-7">
            <div className="relative z-10 flex items-center gap-4">
              <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/30 bg-white/20 shadow-md backdrop-blur-md">
                <ClipboardList className="h-7 w-7 text-white" />
                <span className={`absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-[3px] border-blue-500 ${statusTone}`} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h3 className="truncate text-xl font-black tracking-tight sm:text-2xl">
                    {record.business_id || "Daily Site Report"}
                  </h3>
                  <span className="rounded-lg bg-white/20 px-2.5 py-1 text-[9px] font-black uppercase tracking-widest">
                    {status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-semibold text-white/85">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3 w-3" />
                    {displayValue(record.report_date, "Date not provided")}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {displayValue(record.site_location || record.resolved_address, "Location not provided")}
                  </span>
                </div>
                <span className="mt-3 inline-flex rounded-full bg-white/20 px-3 py-1 text-[9px] font-black uppercase tracking-widest">
                  Weather: {displayValue(record.weather, "N/A")}
                </span>
              </div>
            </div>
          </div>

          <section>
            <SectionHeading icon={Briefcase} title="Operational Intelligence" />
            <div className="grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-3 sm:gap-x-7">
              <Field label="Weather Condition" value={record.weather} />
              <Field label="Project" value={record.project_name} />
              <Field label="Contractor" value={displayName(record.contractor_name)} />
              <Field label="Created By" value={displayName(record.created_by_name)} />
              <Field label="Marked Task" value={displayName(taskName)} />
              <div className="min-w-0">
                <p className="mb-1 text-[9px] font-black uppercase tracking-widest text-slate-400">Total Personnel</p>
                <p className="text-xs font-bold text-slate-800">{displayValue(totalPersonnel, "0")}</p>
                <p className="mt-1 text-[9px] font-semibold text-slate-500">
                  {displayValue(record.skilled_labour, "0")} Skilled + {displayValue(record.unskilled_labour, "0")} Unskilled
                </p>
              </div>
            </div>
          </section>

          <section>
            <SectionHeading icon={Activity} title="Work Narrative" />
            <div className="space-y-4">
              <NarrativeField label="Work Completed Today" value={record.today_work_summary || record.work_done} />
              <NarrativeField label="Work Planned" value={record.tomorrow_priority_work || record.work_planned} />
            </div>
          </section>

          <section>
            <SectionHeading icon={Package} title="Resource Logistics" />
            <div className="grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-3 sm:gap-x-7">
              <Field label="Material Received" value={record.material_received} />
              <Field label="Material Used" value={record.material_used} />
              <Field label="Machinery Used" value={record.machinery_used} />
            </div>
          </section>

          <section>
            <SectionHeading icon={AlertCircle} title="Constraints & Observations" tone="red" />
            <div className="space-y-4">
              <NarrativeField label="Issues" value={record.issues} tone="rose" />
              <NarrativeField label="Safety Observations" value={record.safety_observations} tone="amber" />
              <NarrativeField label="Remarks" value={record.remarks} tone="blue" />
            </div>
          </section>

          {(record.site_engineer_name || record.project_manager_name) && (
            <section>
              <SectionHeading icon={Users} title="Site Personnel" />
              <div className="grid grid-cols-2 gap-x-5 gap-y-5">
                <Field label="Site Engineer" value={displayName(record.site_engineer_name)} />
                <Field label="Project Manager" value={displayName(record.project_manager_name)} />
              </div>
            </section>
          )}
        </div>
      )}
    </Modal>
  );
};

export default DsrRecordDetailsModal;
