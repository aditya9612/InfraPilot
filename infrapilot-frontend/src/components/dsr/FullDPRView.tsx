import React, { useState } from "react";
import {
  Building2,
  Briefcase,
  Activity,
  Package,
  Users,
  Wrench,
  IndianRupee,
  AlertTriangle,
  ShieldCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Image as ImageIcon,
  Calendar,
  MapPin,
  Clock,
  Sun,
  UserCheck,
  XCircle,
} from "lucide-react";
import { sitePhotoService } from "../../services/sitePhotoService";
import type { DprFullReport, DsrItem } from "../../types/dsr";

interface FullDPRViewProps {
  report: DprFullReport | null;
  fallbackDsr?: DsrItem | null;
  tasksMap?: Record<number, string>;
  onPhotoClick?: (photo: { id: number; url: string }) => void;
}

const asArray = (val: any, ...candidateKeys: string[]): any[] => {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === "object") {
    for (const k of candidateKeys) {
      if (Array.isArray(val[k])) return val[k];
    }
    for (const defaultKey of [
      "items",
      "records",
      "rows",
      "list",
      "data",
      "activities",
      "issues",
      "plans",
      "checks",
      "entries",
    ]) {
      if (Array.isArray(val[defaultKey])) return val[defaultKey];
    }
  }
  return [];
};

const asText = (val: any): string | null => {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (typeof val === "object") {
    if (Array.isArray(val)) return val.length ? `${val.length} item(s)` : null;
    const candidate =
      val.name ?? val.full_name ?? val.label ?? val.title ?? val.role;
    return candidate !== undefined && candidate !== null
      ? String(candidate)
      : JSON.stringify(val);
  }
  return String(val);
};

const asPersonName = (value: any): string | null => {
  if (value && typeof value === "object") {
    return asText(value.full_name ?? value.name ?? value.label);
  }
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) return value;
  return null;
};

const formatValue = (val: any): string => {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (typeof val === "number")
    return Number.isInteger(val)
      ? val.toLocaleString("en-IN")
      : Number(val).toFixed(2);
  if (typeof val === "object") {
    if (Array.isArray(val)) return val.length ? `${val.length} item(s)` : "—";
    return asText(val) || "—";
  }
  return String(val);
};

const formatDateTime = (val?: string | null): string => {
  if (!val) return "—";
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(val);
  }
};

const getStatusBadgeClass = (status?: string | null): string => {
  const s = (status || "").toLowerCase();
  if (
    [
      "approved",
      "verified",
      "completed",
      "pass",
      "passed",
      "done",
      "available",
      "resolved",
      "closed",
      "yes",
      "ok",
    ].includes(s)
  ) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (["checked"].includes(s)) {
    return "bg-indigo-50 text-indigo-700 border-indigo-200";
  }
  if (
    [
      "submitted",
      "in progress",
      "in_progress",
      "on track",
      "on_track",
      "working",
    ].includes(s)
  ) {
    return "bg-blue-50 text-blue-700 border-blue-200";
  }
  if (["low stock", "low_stock", "pending", "warning", "partial"].includes(s)) {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  if (
    [
      "rejected",
      "fail",
      "failed",
      "out of stock",
      "out_of_stock",
      "breakdown",
      "delayed",
      "delay",
      "open",
      "critical",
      "high",
      "no",
    ].includes(s)
  ) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-slate-100 text-slate-600 border-slate-200";
};

const humanizeKey = (key: string): string =>
  key
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (c) => c.toUpperCase());

const isIdentifierKey = (key: string, value?: unknown): boolean => {
  const normalizedKey = key.toLowerCase();
  if (
    normalizedKey !== "business_id" &&
    (normalizedKey === "id" || normalizedKey.endsWith("_id"))
  ) {
    return true;
  }
  const idLikeNames = new Set([
    "site_engineer",
    "project_manager",
    "contractor",
    "created_by",
    "prepared_by",
    "checked_by",
    "approved_by",
    "rejected_by",
  ]);
  return (
    idLikeNames.has(normalizedKey) &&
    (typeof value === "number" ||
      (typeof value === "string" && /^\d+$/.test(value.trim())))
  );
};

const renderKeyValueCards = (
  obj: Record<string, any> | null | undefined,
  excludeKeys: string[] = [],
) => {
  if (!obj || typeof obj !== "object") return null;

  const entries = Object.entries(obj).filter(
    ([k, v]) =>
      !excludeKeys.includes(k) &&
      !isIdentifierKey(k, v) &&
      v !== undefined &&
      (typeof v !== "object" || v === null),
  );

  if (entries.length === 0) return null;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      {entries.map(([k, v]) => {
        const isWorkDoneNote = k === "work_done_note";

        return (
          <div
            key={k}
            className={`bg-slate-50/80 border border-slate-100 rounded-xl p-3 ${
              isWorkDoneNote ? "col-span-2 sm:col-span-3 lg:col-span-4" : ""
            }`}
          >
            <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-2">
              {humanizeKey(k)}
            </p>

            <p
              className={`text-xs text-slate-700 leading-6 break-words whitespace-pre-line ${
                isWorkDoneNote ? "text-justify font-medium" : "font-bold"
              }`}
            >
              {formatValue(v)}
            </p>
          </div>
        );
      })}
    </div>
  );
};

const renderDynamicTable = (
  rows: any[],
  preferredCols?: { key: string; label: string }[],
) => {
  if (!rows || rows.length === 0) {
    return (
      <p className="text-xs text-slate-400 italic py-3">
        No records for this section.
      </p>
    );
  }
  const cols =
    preferredCols && preferredCols.length > 0
      ? preferredCols.filter(
          (c) =>
            !isIdentifierKey(c.key, rows[0]?.[c.key]) &&
            rows.some((r) => r && c.key in r),
        )
      : Object.keys(rows[0] || {})
          .filter((k) => !isIdentifierKey(k, rows[0]?.[k]))
          .slice(0, 8)
          .map((k) => ({ key: k, label: humanizeKey(k) }));

  const effectiveCols =
    cols.length > 0
      ? cols
      : Object.keys(rows[0] || {})
          .filter((k) => !isIdentifierKey(k, rows[0]?.[k]))
          .map((k) => ({ key: k, label: humanizeKey(k) }));

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-100">
      <table className="w-full text-left text-xs border-collapse">
        <thead>
          <tr className="bg-slate-50 text-slate-900 uppercase tracking-wider text-[10px] font-bold border-b border-slate-100">
            {effectiveCols.map((col) => (
              <th key={col.key} className="px-3.5 py-2.5 whitespace-nowrap">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, idx) => (
            <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
              {effectiveCols.map((col) => {
                const rawVal = row?.[col.key];
                const isStatusCol = col.key.toLowerCase().includes("status");
                if (
                  isStatusCol &&
                  rawVal !== null &&
                  rawVal !== undefined &&
                  rawVal !== ""
                ) {
                  const displayStatus =
                    typeof rawVal === "boolean"
                      ? rawVal
                        ? "Pass"
                        : "Fail"
                      : String(rawVal);
                  return (
                    <td
                      key={col.key}
                      className="px-3.5 py-2.5 text-slate-700 font-medium"
                    >
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${getStatusBadgeClass(displayStatus)}`}
                      >
                        {displayStatus}
                      </span>
                    </td>
                  );
                }
                return (
                  <td
                    key={col.key}
                    className="px-3.5 py-2.5 text-slate-700 font-medium"
                  >
                    {formatValue(rawVal)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const SectionCard = ({
  number,
  title,
  icon,
  children,
}: {
  number?: string;
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 space-y-4">
    <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
      <div className="w-8 h-8 rounded-xl bg-blue-50 text-primary flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="flex items-center gap-2 min-w-0">
        {number && (
          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-black uppercase tracking-wider shrink-0">
            {number}
          </span>
        )}
        <h4 className="text-sm font-bold text-slate-800 truncate">{title}</h4>
      </div>
    </div>
    {children}
  </div>
);

export const FullDPRView: React.FC<FullDPRViewProps> = ({
  report,
  fallbackDsr,
  tasksMap = {},
  onPhotoClick,
}) => {
  const [activeTab, setActiveTab] = useState<
    "all" | "progress" | "resources" | "safety_audit"
  >("all");

  const dsr: any = report?.dsr || fallbackDsr || null;
  const company = report?.company || null;
  const projectInfo = report?.project_info || null;
  const workProgress = report?.work_progress || null;
  const materialConsumption = report?.material_consumption || null;
  const labourAttendance = report?.labour_attendance || null;
  const machineryEquipment = report?.machinery_equipment || null;
  const dailyExpenses = report?.daily_expenses || null;
  const siteIssues = report?.site_issues || null;
  const safetyChecklistSection =
    report?.safety_checklist ?? dsr?.safety_checklist ?? null;
  const tomorrowPlanningSection =
    report?.tomorrow_planning ?? dsr?.tomorrow_plans ?? null;
  const approvalVerification = report?.approval_verification || null;
  const finalSummary = report?.final_summary || null;

  const finalRemarksObj = finalSummary?.site_engineer_final_remarks || {};
  const sectionHFields = [
    {
      label: "Today Work Summary",
      value: asText(
        dsr?.today_work_summary ?? finalRemarksObj?.today_work_summary,
      ),
    },
    {
      label: "Pending Work Details",
      value: asText(
        dsr?.pending_work_details ?? finalRemarksObj?.pending_work_details,
      ),
    },
    {
      label: "Reasons for Delay",
      value: asText(
        dsr?.reasons_for_delay ?? finalRemarksObj?.reasons_for_delay,
      ),
    },
    {
      label: "Additional Material Required",
      value: asText(
        dsr?.additional_material_required ??
          finalRemarksObj?.additional_material_required,
      ),
    },
    {
      label: "Additional Labour Required",
      value: asText(
        dsr?.additional_labour_required ??
          finalRemarksObj?.additional_labour_required,
      ),
    },
    {
      label: "Tomorrow Priority Work",
      value: asText(
        dsr?.tomorrow_priority_work ?? finalRemarksObj?.tomorrow_priority_work,
      ),
    },
    {
      label: "Client / PM Remarks",
      value: asText(
        dsr?.client_pm_remarks ?? finalRemarksObj?.client_pm_remarks,
      ),
    },
  ];
  const hasAnySectionH = sectionHFields.some((f) => Boolean(f.value));

  const workRows = asArray(
    workProgress?.items ||
      workProgress?.activities ||
      finalSummary?.activity_wise_progress ||
      workProgress,
  );
  const materialRows = asArray(
    materialConsumption?.items ||
      materialConsumption?.materials ||
      finalSummary?.material_stock_summary?.items ||
      materialConsumption,
  );
  const labourRows = asArray(
    labourAttendance?.items ||
      labourAttendance?.labour_plans ||
      labourAttendance?.records ||
      dsr?.labour_plans ||
      labourAttendance,
  );
  const machineryRows = asArray(
    machineryEquipment?.items ||
      machineryEquipment?.equipment ||
      finalSummary?.machinery_summary?.items ||
      machineryEquipment,
  );
  const expenseRows = asArray(
    dailyExpenses?.items || dailyExpenses?.expenses || dailyExpenses,
  );
  const issueRows = asArray(
    siteIssues?.items || siteIssues?.issues || siteIssues,
  );
  const safetyRows = asArray(
    safetyChecklistSection,
    "items",
    "checks",
    "safety_checklist",
  );
  const tomorrowRows = asArray(
    tomorrowPlanningSection,
    "items",
    "plans",
    "tomorrow_plans",
  );

  const photos: { id: number; url: string }[] = (() => {
    if (dsr?.photos && Array.isArray(dsr.photos) && dsr.photos.length > 0) {
      return dsr.photos
        .map((p: any, idx: number) => ({
          id: p.id ?? idx,
          url: p.url || p.file_url || p.photo_url || "",
        }))
        .filter((p: any) => p.url);
    }
    if (dsr?.dsr_image) return [{ id: 0, url: dsr.dsr_image }];
    return [];
  })();

  const statusText =
    asText(dsr?.status ?? approvalVerification?.status) ||
    (dsr ? "Draft" : "Auto-Generated");
  const reportDate =
    asText(
      dsr?.report_date ?? projectInfo?.report_date ?? report?.report_date,
    ) || "—";
  const siteLocation =
    asText(
      dsr?.site_location ?? projectInfo?.location ?? projectInfo?.site_location,
    ) || "—";
  const weather = asText(dsr?.weather ?? projectInfo?.weather) || "—";
  const shift = asText(dsr?.shift ?? projectInfo?.shift ?? dsr?.shift_name);
  const workingHours = asText(dsr?.working_hours ?? projectInfo?.working_hours);

  const preparedObj =
    typeof approvalVerification?.prepared_by === "object"
      ? approvalVerification.prepared_by
      : null;
  const checkedObj =
    typeof approvalVerification?.checked_by === "object"
      ? approvalVerification.checked_by
      : null;
  const approvedObj =
    typeof approvalVerification?.approved_by === "object"
      ? approvalVerification.approved_by
      : null;
  const rejectedObj =
    typeof approvalVerification?.rejected_by === "object"
      ? approvalVerification.rejected_by
      : null;

  const auditInfo = {
    submittedBy:
      asText(dsr?.created_by_name ?? approvalVerification?.created_by_name) ||
      asPersonName(preparedObj?.name ?? approvalVerification?.prepared_by) ||
      "—",
    submittedAt: asText(dsr?.created_at ?? preparedObj?.date),
    submittedRemarks: asText(preparedObj?.remarks),
    checkedBy:
      asText(dsr?.checked_by_name ?? approvalVerification?.checked_by_name) ||
      asPersonName(checkedObj?.name ?? approvalVerification?.checked_by),
    checkedAt: asText(
      dsr?.checked_at ?? approvalVerification?.checked_at ?? checkedObj?.date,
    ),
    checkedRemarks: asText(
      dsr?.checked_remarks ??
        approvalVerification?.checked_remarks ??
        checkedObj?.remarks,
    ),
    approvedBy:
      asText(dsr?.approved_by_name ?? approvalVerification?.approved_by_name) ||
      asPersonName(approvedObj?.name ?? approvalVerification?.approved_by),
    approvedAt: asText(
      dsr?.approved_at ??
        approvalVerification?.approved_at ??
        approvedObj?.date,
    ),
    approvedRemarks: asText(
      dsr?.approved_remarks ??
        approvalVerification?.approved_remarks ??
        approvedObj?.remarks,
    ),
    rejectedBy:
      asText(dsr?.rejected_by_name ?? approvalVerification?.rejected_by_name) ||
      asPersonName(rejectedObj?.name ?? approvalVerification?.rejected_by),
    rejectedAt: asText(
      dsr?.rejected_at ??
        approvalVerification?.rejected_at ??
        rejectedObj?.date,
    ),
    rejectionRemarks: asText(
      dsr?.rejection_remarks ??
        approvalVerification?.rejection_remarks ??
        rejectedObj?.remarks,
    ),
  };

  const financialCalc =
    finalSummary?.financial_calculation ||
    dailyExpenses?.summary ||
    dailyExpenses ||
    null;
  const workDash =
    finalSummary?.work_status_dashboard || workProgress?.summary || null;

  const companyLogoUrl = company?.company_logo || company?.logo;
  const companyPhone = company?.mobile_number || company?.phone;
  const companyGst = company?.gst_number || company?.gstin;
  const companySigUrl = company?.signature_image;

  return (
    <div className="space-y-5 font-inter">
      {/* Company Letterhead (if returned) */}
      {company &&
        (company.company_name ||
          company.name ||
          company.address ||
          companyGst ||
          companyLogoUrl) && (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {companyLogoUrl && (
                <img
                  src={sitePhotoService.resolveUrl(companyLogoUrl) || ""}
                  alt="Company Logo"
                  className="w-11 h-11 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
                />
              )}
              <div>
                <p className="text-sm font-black text-slate-800">
                  {asText(company.company_name || company.name)}
                </p>
                {company.address && (
                  <p className="text-xs text-slate-500">
                    {asText(company.address)}
                  </p>
                )}
                {company.website && (
                  <p className="text-[11px] text-primary font-medium">
                    {asText(company.website)}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-[11px] text-slate-500 font-medium sm:text-right space-y-0.5">
                {(company.email || companyPhone) && (
                  <p>
                    {[asText(companyPhone), asText(company.email)]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                )}
                {companyGst && (
                  <p className="font-bold text-slate-600">
                    GST: {asText(companyGst)}
                  </p>
                )}
              </div>
              {companySigUrl && (
                <img
                  src={sitePhotoService.resolveUrl(companySigUrl) || ""}
                  alt="Signature"
                  className="h-9 max-w-[90px] object-contain bg-white border border-slate-200 rounded-lg px-1.5 py-0.5 shrink-0"
                />
              )}
            </div>
          </div>
        )}

      {/* Hero Header */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-100">
                Daily Progress Report (DPR)
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-white/20 text-white border border-white/20">
                {statusText}
              </span>
            </div>
            <h3 className="text-xl sm:text-2xl font-black tracking-tight">
              {projectInfo?.project_name ||
                dsr?.project_name ||
                dsr?.business_id ||
                siteLocation ||
                `Daily Site Report — ${reportDate}`}
            </h3>
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-blue-100">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                {reportDate}
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                {siteLocation}
              </span>
              <span className="flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5" />
                Weather: {weather}
              </span>
              {(shift || workingHours) && (
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {[
                    shift ? `Shift: ${shift}` : null,
                    workingHours ? `Hours: ${workingHours}` : null,
                  ]
                    .filter(Boolean)
                    .join(" • ")}
                </span>
              )}
            </div>
          </div>

          {dsr?.business_id && (
            <div className="bg-white/10 backdrop-blur-sm border border-white/15 rounded-xl px-4 py-2.5 shrink-0">
              <p className="text-[10px] font-bold uppercase tracking-widest text-blue-100">
                Record ID
              </p>
              <p className="text-sm font-black">{dsr.business_id}</p>
            </div>
          )}
        </div>
      </div>

      {/* Section Group Tabs */}
      <div className="flex flex-wrap gap-2 bg-slate-100/80 p-1.5 rounded-xl w-fit border border-slate-200/70">
        {[
          { id: "all", label: "All Sections (1-11)" },
          { id: "progress", label: "Work & Tomorrow Plan" },
          { id: "resources", label: "Material, Labour, Machinery & Cost" },
          {
            id: "safety_audit",
            label: "Issues, Safety, Section H & 3-Tier Audit",
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === tab.id
                ? "bg-white text-primary shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Section 1: Project & Supervision Details */}
      {(activeTab === "all" || activeTab === "progress") && (
        <SectionCard
          number="Section 1"
          title="Project Info, Shift & Supervision"
          icon={<Building2 className="w-4 h-4" />}
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            <div className="bg-slate-50/80 border border-slate-100 rounded-xl p-3">
              <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                Site Engineer
              </p>
              <p className="text-xs font-bold text-slate-900">
                {asText(
                  dsr?.site_engineer_name ?? projectInfo?.site_engineer_name,
                ) ||
                  asPersonName(projectInfo?.site_engineer) ||
                  asText(dsr?.created_by_name) ||
                  "—"}
              </p>
            </div>
            <div className="bg-slate-50/80 border border-slate-100 rounded-xl p-3">
              <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                Project Manager
              </p>
              <p className="text-xs font-bold text-slate-800">
                {asText(
                  dsr?.project_manager_name ??
                    projectInfo?.project_manager_name,
                ) ||
                  asPersonName(projectInfo?.project_manager) ||
                  "—"}
              </p>
            </div>
            <div className="bg-slate-50/80 border border-slate-100 rounded-xl p-3">
              <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                Working Hours &amp; Shift
              </p>
              <p className="text-xs font-bold text-slate-800">
                {workingHours || shift
                  ? `${workingHours || "Standard"} (${shift || "Day"})`
                  : "—"}
              </p>
            </div>
            <div className="bg-slate-50/80 border border-slate-100 rounded-xl p-3">
              <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                Contractor / Task
              </p>
              <p className="text-xs font-bold text-slate-800">
                {asText(dsr?.contractor_name ?? projectInfo?.contractor_name) ||
                  "—"}
                {dsr?.task_id
                  ? ` • ${tasksMap[Number(dsr.task_id)] || "—"}`
                  : ""}
              </p>
            </div>
          </div>
          {projectInfo &&
            renderKeyValueCards(projectInfo, [
              "project_pk",
              "project_id",
              "id",
              "pk",
              "site_engineer_name",
              "site_engineer",
              "project_manager_name",
              "project_manager",
              "contractor_name",
              "working_hours",
              "shift",
              "weather",
              "report_date",
              "location",
              "site_location",
            ])}
        </SectionCard>
      )}

      {/* Section 2: Work Progress */}
      {(activeTab === "all" || activeTab === "progress") && (
        <SectionCard
          number="Section 2"
          title="Work Progress & Activities"
          icon={<Activity className="w-4 h-4" />}
        >
          {dsr && (dsr.work_done || dsr.work_planned) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-xl border border-slate-100 p-3.5">
                <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                  Work Completed Today (DSR)
                </p>
                <p className="text-xs text-slate-700 font-medium whitespace-pre-wrap">
                  {dsr.work_done || "—"}
                </p>
              </div>
              <div className="bg-slate-50 rounded-xl border border-slate-100 p-3.5">
                <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                  Work Planned (DSR)
                </p>
                <p className="text-xs text-slate-700 font-medium whitespace-pre-wrap">
                  {dsr.work_planned || "—"}
                </p>
              </div>
            </div>
          )}
          {workProgress &&
            !Array.isArray(workProgress) &&
            renderKeyValueCards(workProgress, [
              "summary",
              "items",
              "activities",
            ])}
          {workDash && renderKeyValueCards(workDash)}
          {workRows.length > 0 && renderDynamicTable(workRows)}
        </SectionCard>
      )}

      {/* Section 3: Material Consumption & Closing Stock */}
      {(activeTab === "all" || activeTab === "resources") && (
        <SectionCard
          number="Section 3"
          title="Material Consumption & Stock Summary"
          icon={<Package className="w-4 h-4" />}
        >
          {dsr && (dsr.material_received || dsr.material_used) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-slate-50 rounded-xl border border-slate-100 p-3">
                <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                  Material Received Note
                </p>
                <p className="text-xs text-slate-700 font-medium">
                  {dsr.material_received || "—"}
                </p>
              </div>
              <div className="bg-slate-50 rounded-xl border border-slate-100 p-3">
                <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                  Material Used Note
                </p>
                <p className="text-xs text-slate-700 font-medium">
                  {dsr.material_used || "—"}
                </p>
              </div>
            </div>
          )}
          {materialConsumption &&
            !Array.isArray(materialConsumption) &&
            renderKeyValueCards(materialConsumption)}
          {finalSummary?.material_stock_summary &&
            !Array.isArray(finalSummary.material_stock_summary) &&
            renderKeyValueCards(finalSummary.material_stock_summary)}
          {materialRows.length > 0 && renderDynamicTable(materialRows)}
        </SectionCard>
      )}

      {/* Section 4: Labour Attendance & Manpower Plan */}
      {(activeTab === "all" || activeTab === "resources") && (
        <SectionCard
          number="Section 4"
          title="Labour Attendance & Deployment Plans"
          icon={<Users className="w-4 h-4" />}
        >
          {labourAttendance &&
            !Array.isArray(labourAttendance) &&
            renderKeyValueCards(labourAttendance)}
          {finalSummary?.labour_summary &&
            !Array.isArray(finalSummary.labour_summary) &&
            renderKeyValueCards(finalSummary.labour_summary)}
          {labourRows.length > 0 ? (
            renderDynamicTable(labourRows)
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <p className="text-[10px] font-bold text-slate-900 uppercase">
                  Total Labour
                </p>
                <p className="text-sm font-black text-slate-800">
                  {dsr?.total_labour ?? 0}
                </p>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <p className="text-[10px] font-bold text-slate-400 uppercase">
                  Skilled
                </p>
                <p className="text-sm font-black text-slate-800">
                  {dsr?.skilled_labour ?? 0}
                </p>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                <p className="text-[10px] font-bold text-slate-400 uppercase">
                  Unskilled
                </p>
                <p className="text-sm font-black text-slate-800">
                  {dsr?.unskilled_labour ?? 0}
                </p>
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {/* Section 5: Machinery & Equipment */}
      {(activeTab === "all" || activeTab === "resources") && (
        <SectionCard
          number="Section 5"
          title="Machinery & Equipment Status"
          icon={<Wrench className="w-4 h-4" />}
        >
          {dsr?.machinery_used && (
            <div className="bg-slate-50 rounded-xl border border-slate-100 p-3">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Machinery Log (DSR)
              </p>
              <p className="text-xs text-slate-700 font-medium">
                {dsr.machinery_used}
              </p>
            </div>
          )}
          {machineryEquipment &&
            !Array.isArray(machineryEquipment) &&
            renderKeyValueCards(machineryEquipment)}
          {finalSummary?.machinery_summary &&
            !Array.isArray(finalSummary.machinery_summary) &&
            renderKeyValueCards(finalSummary.machinery_summary)}
          {machineryRows.length > 0 && renderDynamicTable(machineryRows)}
        </SectionCard>
      )}

      {/* Section 6: Daily Expenses & Financial Calculation */}
      {(activeTab === "all" || activeTab === "resources") && (
        <SectionCard
          number="Section 6"
          title="Daily Expenses & Financial Summary"
          icon={<IndianRupee className="w-4 h-4" />}
        >
          {financialCalc &&
            !Array.isArray(financialCalc) &&
            renderKeyValueCards(financialCalc)}
          {expenseRows.length > 0 && renderDynamicTable(expenseRows)}
          {!financialCalc && expenseRows.length === 0 && (
            <p className="text-xs text-slate-400 italic">
              No daily financial figures recorded for this date.
            </p>
          )}
        </SectionCard>
      )}

      {/* Section 7: Site Issues */}
      {(activeTab === "all" || activeTab === "safety_audit") && (
        <SectionCard
          number="Section 7"
          title="Site Issues & Constraints"
          icon={<AlertTriangle className="w-4 h-4" />}
        >
          {dsr?.issues && (
            <div className="bg-rose-50/70 border border-rose-100 rounded-xl p-3">
              <p className="text-[10px] font-bold text-rose-500 uppercase tracking-wider mb-1">
                Reported Issues / Delays
              </p>
              <p className="text-xs text-rose-700 font-medium">{dsr.issues}</p>
            </div>
          )}
          {siteIssues &&
            !Array.isArray(siteIssues) &&
            renderKeyValueCards(siteIssues)}
          {issueRows.length > 0 && renderDynamicTable(issueRows)}
        </SectionCard>
      )}

      {/* Section 8: Safety Checklist */}
      {(activeTab === "all" || activeTab === "safety_audit") && (
        <SectionCard
          number="Section 8"
          title="Safety Compliance Checklist"
          icon={<ShieldCheck className="w-4 h-4" />}
        >
          {dsr?.safety_observations && (
            <div className="bg-amber-50/70 border border-amber-100 rounded-xl p-3">
              <p className="text-[10px] font-bold text-amber-600 uppercase tracking-wider mb-1">
                Safety Observations
              </p>
              <p className="text-xs text-amber-700 font-medium">
                {dsr.safety_observations}
              </p>
            </div>
          )}
          {safetyRows.length > 0 ? (
            renderDynamicTable(safetyRows, [
              { key: "item", label: "Check Point" },
              { key: "status", label: "Status" },
              { key: "remarks", label: "Remarks" },
              { key: "source", label: "Source" },
            ])
          ) : (
            <p className="text-xs text-slate-400 italic">
              No checklist items attached.
            </p>
          )}
        </SectionCard>
      )}

      {/* Section 9: Tomorrow's Planning */}
      {(activeTab === "all" || activeTab === "progress") && (
        <SectionCard
          number="Section 9"
          title="Tomorrow's Work Planning"
          icon={<CalendarClock className="w-4 h-4" />}
        >
          {tomorrowRows.length > 0 ? (
            renderDynamicTable(tomorrowRows, [
              { key: "activity_name", label: "Activity" },
              { key: "location", label: "Location" },
              { key: "target_quantity", label: "Target Qty" },
              { key: "unit", label: "Unit" },
              { key: "responsible_person_name", label: "Responsible Person" },
            ])
          ) : (
            <p className="text-xs text-slate-900 italic">
              No structured tomorrow plans recorded.
            </p>
          )}
        </SectionCard>
      )}

      {/* Section 10: 3-Tier Approval & Verification Audit Trail */}
      {(activeTab === "all" || activeTab === "safety_audit") && (
        <SectionCard
          number="Section 10"
          title="3-Tier Approval & Verification Trail"
          icon={<ClipboardCheck className="w-4 h-4" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Tier 1: Engineer Submit */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                  Tier 1 · Prepared / Submitted
                </span>
                <UserCheck className="w-4 h-4 text-blue-600" />
              </div>
              <p className="text-xs font-bold text-slate-800">
                {auditInfo.submittedBy}
              </p>
              {auditInfo.submittedAt && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {formatDateTime(auditInfo.submittedAt)}
                </p>
              )}
              <p className="text-[11px] text-slate-500 mt-0.5">
                Status: {statusText}
              </p>
              {auditInfo.submittedRemarks && (
                <p className="text-[11px] text-slate-600 font-medium mt-1.5 bg-white/80 rounded-lg px-2.5 py-1 border border-slate-200">
                  &quot;{auditInfo.submittedRemarks}&quot;
                </p>
              )}
            </div>

            {/* Tier 2: PM Check */}
            <div
              className={`p-3.5 rounded-xl border ${auditInfo.checkedBy ? "border-indigo-200 bg-indigo-50/60" : "border-slate-200 bg-white"}`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600">
                  Tier 2 · PM Checked
                </span>
                <CheckCircle2
                  className={`w-4 h-4 ${auditInfo.checkedBy ? "text-indigo-600" : "text-slate-300"}`}
                />
              </div>
              <p className="text-xs font-bold text-slate-800">
                {auditInfo.checkedBy || "Pending PM Check"}
              </p>
              {auditInfo.checkedAt && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {formatDateTime(auditInfo.checkedAt)}
                </p>
              )}
              {auditInfo.checkedRemarks && (
                <p className="text-[11px] text-indigo-700 font-medium mt-1.5 bg-white/80 rounded-lg px-2.5 py-1 border border-indigo-100">
                  "{auditInfo.checkedRemarks}"
                </p>
              )}
            </div>

            {/* Tier 3: Client/Admin Approve or Reject */}
            <div
              className={`p-3.5 rounded-xl border ${
                auditInfo.rejectedBy
                  ? "border-rose-200 bg-rose-50/70"
                  : auditInfo.approvedBy
                    ? "border-emerald-200 bg-emerald-50/70"
                    : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span
                  className={`text-[10px] font-black uppercase tracking-wider ${auditInfo.rejectedBy ? "text-rose-600" : "text-emerald-600"}`}
                >
                  {auditInfo.rejectedBy
                    ? "Rejected / Sent Back"
                    : "Tier 3 · Final Approved"}
                </span>
                {auditInfo.rejectedBy ? (
                  <XCircle className="w-4 h-4 text-rose-500" />
                ) : (
                  <CheckCircle2
                    className={`w-4 h-4 ${auditInfo.approvedBy ? "text-emerald-600" : "text-slate-300"}`}
                  />
                )}
              </div>
              {auditInfo.rejectedBy ? (
                <>
                  <p className="text-xs font-bold text-rose-800">
                    {auditInfo.rejectedBy}
                  </p>
                  {auditInfo.rejectedAt && (
                    <p className="text-[11px] text-rose-600 mt-0.5">
                      {formatDateTime(auditInfo.rejectedAt)}
                    </p>
                  )}
                  {auditInfo.rejectionRemarks && (
                    <p className="text-[11px] text-rose-700 font-medium mt-1.5 bg-white/80 rounded-lg px-2.5 py-1 border border-rose-100">
                      "{auditInfo.rejectionRemarks}"
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-xs font-bold text-slate-800">
                    {auditInfo.approvedBy || "Pending Approval"}
                  </p>
                  {auditInfo.approvedAt && (
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {formatDateTime(auditInfo.approvedAt)}
                    </p>
                  )}
                  {auditInfo.approvedRemarks && (
                    <p className="text-[11px] text-emerald-700 font-medium mt-1.5 bg-white/80 rounded-lg px-2.5 py-1 border border-emerald-100">
                      "{auditInfo.approvedRemarks}"
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
          {approvalVerification &&
            renderKeyValueCards(approvalVerification, [
              "status",
              "created_by_name",
              "prepared_by",
              "checked_by_name",
              "checked_by",
              "checked_at",
              "checked_remarks",
              "approved_by_name",
              "approved_by",
              "approved_at",
              "approved_remarks",
              "rejected_by_name",
              "rejected_by",
              "rejected_at",
              "rejection_remarks",
            ])}
        </SectionCard>
      )}

      {/* Section 11 & Section H: Final Summary, Formulas & Final Remarks */}
      {(activeTab === "all" || activeTab === "safety_audit") && (
        <SectionCard
          number="Section 11 & H"
          title="Executive Final Summary & Section H Remarks"
          icon={<FileText className="w-4 h-4" />}
        >
          {finalSummary?.work_completed_pending &&
            renderKeyValueCards(finalSummary.work_completed_pending)}
          {finalSummary?.final_site_status && (
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-3.5 space-y-3">
              <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider">
                Final Site Status
              </p>
              {typeof finalSummary.final_site_status === "object" ? (
                (() => {
                  const statusObj = finalSummary.final_site_status as Record<
                    string,
                    any
                  >;
                  const metricKeys = [
                    "overall_site_status",
                    "total_activities",
                    "completed_activities",
                    "in_progress",
                    "not_started",
                  ];
                  const metricEntries = metricKeys
                    .filter(
                      (k) =>
                        statusObj[k] !== undefined &&
                        statusObj[k] !== null &&
                        statusObj[k] !== "",
                    )
                    .map((k) => [k, statusObj[k]] as const);
                  const detailEntries = Object.entries(statusObj).filter(
                    ([k, v]) =>
                      !metricKeys.includes(k) &&
                      !isIdentifierKey(k, v) &&
                      v !== undefined &&
                      (typeof v !== "object" || v === null),
                  );

                  return (
                    <div className="space-y-3">
                      {metricEntries.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                          {metricEntries.map(([k, v]) => (
                            <div
                              key={k}
                              className="bg-white border border-slate-100 rounded-xl p-3"
                            >
                              <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                                {humanizeKey(k)}
                              </p>
                              <p className="text-xs font-bold text-slate-900 break-words">
                                {formatValue(v)}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                      {detailEntries.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {detailEntries.map(([k, v]) => (
                            <div
                              key={k}
                              className="bg-white border border-slate-100 rounded-xl p-3"
                            >
                              <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                                {humanizeKey(k)}
                              </p>
                              <p className="text-xs text-slate-900 font-medium break-words whitespace-pre-wrap">
                                {formatValue(v)}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : (
                <p className="text-xs text-slate-900 font-medium">
                  {String(finalSummary.final_site_status)}
                </p>
              )}
            </div>
          )}
          {finalSummary?.formulas &&
            typeof finalSummary.formulas === "object" && (
              <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5 space-y-2">
                <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider">
                  Auto-Calculation Formulas Audit
                </p>
                {renderKeyValueCards(finalSummary.formulas)}
              </div>
            )}
          {hasAnySectionH || dsr?.remarks ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sectionHFields
                .filter((f) => Boolean(f.value))
                .map((f) => (
                  <div
                    key={f.label}
                    className="bg-slate-50 border border-slate-100 rounded-xl p-3"
                  >
                    <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                      {f.label}
                    </p>
                    <p className="text-xs text-slate-700 font-medium whitespace-pre-wrap">
                      {f.value}
                    </p>
                  </div>
                ))}
              {dsr?.remarks && (
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
                  <p className="text-[10px] font-bold text-slate-900 uppercase tracking-wider mb-1">
                    General Engineer Remarks
                  </p>
                  <p className="text-xs text-slate-700 font-medium whitespace-pre-wrap">
                    {dsr.remarks}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">
              No final Section H remarks added.
            </p>
          )}
        </SectionCard>
      )}


      {/* Site Photos */}
      {photos.length > 0 && (
        <SectionCard
          title={`Site Documentation (${photos.length})`}
          icon={<ImageIcon className="w-4 h-4" />}
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {photos.map((photo) => {
              const resolved =
                sitePhotoService.resolveUrl(photo.url) || photo.url;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() =>
                    onPhotoClick?.({ id: photo.id, url: resolved })
                  }
                  className="aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-50 hover:ring-2 hover:ring-primary/40 transition-all"
                >
                  <img
                    src={resolved}
                    alt="Site record"
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* Non-breaking Briefcase import usage for legacy metadata if needed */}
      {!report && !fallbackDsr && (
        <div className="py-12 text-center text-slate-400">
          <Briefcase className="w-8 h-8 mx-auto mb-2 opacity-40" />
          <p className="text-xs font-bold uppercase tracking-widest">
            No DPR Data Available
          </p>
        </div>
      )}
    </div>
  );
};

export default FullDPRView;
