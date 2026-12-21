import React, { useEffect, useState } from "react";
import {
  Plus,
  Trash2,
  ShieldCheck,
  Users,
  CalendarClock,
  FileText,
  Sparkles,
} from "lucide-react";
import type {
  SafetyChecklistEntry,
  TomorrowPlanEntry,
  LabourPlanEntry,
} from "../../types/dsr";
import { normalizeSafetyChecklistStatus } from "../../services/dsrService";
import { masterService, type MasterEntity } from "../../services/masterService";
import { workProgressService } from "../../services/workProgressService";
import { checklistService } from "../../services/checklistService";
import { userService } from "../../services/userService";
import toast from "react-hot-toast";

export const MIN_DSR_WORK_DONE_CHARS = 10;

export function getDsrWorkDoneError(value?: string | null): string | null {
  const trimmed = (value || "").trim();
  if (!trimmed) return `Work Done is required (minimum ${MIN_DSR_WORK_DONE_CHARS} characters).`;
  if (trimmed.length < MIN_DSR_WORK_DONE_CHARS) {
    return `Work Done must be at least ${MIN_DSR_WORK_DONE_CHARS} characters.`;
  }
  return null;
}

export interface DSRExtendedValidationErrors {
  safety_checklist: Record<number, { item?: string; status?: string }>;
  tomorrow_plans: Record<number, { activity_name?: string; target_quantity?: string }>;
  labour_plans: Record<number, { labour_category?: string; required_count?: string }>;
  messages: string[];
}

export function validateDsrExtendedSections(values?: Partial<DSRExtendedFormValues> | null): DSRExtendedValidationErrors {
  const result: DSRExtendedValidationErrors = {
    safety_checklist: {},
    tomorrow_plans: {},
    labour_plans: {},
    messages: [],
  };
  if (!values) return result;

  if (Array.isArray(values.safety_checklist)) {
    values.safety_checklist.forEach((row, idx) => {
      const rowErr: { item?: string; status?: string } = {};
      if (!row?.item || !String(row.item).trim()) {
        rowErr.item = "Item is required.";
        result.messages.push(`Section 8 (Row ${idx + 1}): Item is required`);
      }
      const rawStatus = (row as any)?.status;
      if (rawStatus === undefined || rawStatus === null || rawStatus === "") {
        rowErr.status = "Status is required.";
        result.messages.push(`Section 8 (Row ${idx + 1}): Status is required`);
      }
      if (Object.keys(rowErr).length > 0) {
        result.safety_checklist[idx] = rowErr;
      }
    });
  }

  if (Array.isArray(values.tomorrow_plans)) {
    values.tomorrow_plans.forEach((row, idx) => {
      const rowErr: { activity_name?: string; target_quantity?: string } = {};
      if (!row?.activity_name || !String(row.activity_name).trim()) {
        rowErr.activity_name = "Activity Name is required.";
        result.messages.push(`Section 9 (Row ${idx + 1}): Activity Name is required`);
      }
      if (row?.target_quantity !== "" && row?.target_quantity !== undefined && row?.target_quantity !== null) {
        const qty = Number(row.target_quantity);
        if (!Number.isFinite(qty) || qty < 0) {
          rowErr.target_quantity = "Target quantity cannot be negative.";
          result.messages.push(`Section 9 (Row ${idx + 1}): Target quantity cannot be negative`);
        }
      }
      if (Object.keys(rowErr).length > 0) {
        result.tomorrow_plans[idx] = rowErr;
      }
    });
  }

  if (Array.isArray(values.labour_plans)) {
    values.labour_plans.forEach((row, idx) => {
      const rowErr: { labour_category?: string; required_count?: string } = {};
      if (!row?.labour_category || !String(row.labour_category).trim()) {
        rowErr.labour_category = "Labour Category is required.";
        result.messages.push(`Section 4 (Row ${idx + 1}): Labour Category is required`);
      }
      const rawReq = row?.required_count;
      if (rawReq === "" || rawReq === undefined || rawReq === null) {
        rowErr.required_count = "Required Count is required.";
        result.messages.push(`Section 4 (Row ${idx + 1}): Required Count is required`);
      } else {
        const reqNum = Number(rawReq);
        if (!Number.isFinite(reqNum) || reqNum <= 0) {
          rowErr.required_count = "Required Count must be at least 1.";
          result.messages.push(`Section 4 (Row ${idx + 1}): Required Count must be at least 1`);
        }
      }
      if (Object.keys(rowErr).length > 0) {
        result.labour_plans[idx] = rowErr;
      }
    });
  }

  return result;
}

export function getTomorrowPlanValidationError(plans?: TomorrowPlanEntry[]): string | null {
  if (!Array.isArray(plans)) return null;
  for (const row of plans) {
    if (row?.target_quantity !== "" && row?.target_quantity !== undefined && row?.target_quantity !== null) {
      const qty = Number(row.target_quantity);
      if (!Number.isFinite(qty) || qty < 0) {
        return "Target quantity cannot be negative.";
      }
    }
  }
  return null;
}

export const STANDARD_SAFETY_CHECKS: SafetyChecklistEntry[] = [
  {
    item: "PPE Compliance (Helmet, Vest, Safety Shoes, Gloves)",
    status: true,
    remarks: "",
    source: "Standard Safety",
  },
  {
    item: "Scaffolding, Ladders & Fall Protection Guardrails",
    status: true,
    remarks: "",
    source: "Standard Safety",
  },
  {
    item: "Electrical Wiring, Earthing & DB Box Protection",
    status: true,
    remarks: "",
    source: "Standard Safety",
  },
  {
    item: "Machinery & Power Tool Safety Guards Intact",
    status: true,
    remarks: "",
    source: "Standard Safety",
  },
  {
    item: "Excavation / Trench Shoring & Barricading",
    status: true,
    remarks: "",
    source: "Standard Safety",
  },
  {
    item: "Fire Extinguishers & Emergency Access Unobstructed",
    status: true,
    remarks: "",
    source: "Standard Safety",
  },
  {
    item: "First Aid Kit Available & Fully Stocked at Site",
    status: true,
    remarks: "",
    source: "Standard Safety",
  },
  {
    item: "Housekeeping, Debris Removal & Safe Material Stacking",
    status: true,
    remarks: "",
    source: "Standard Safety",
  },
];

export interface DSRExtendedFormValues {
  // Section 1
  site_engineer_id?: number | null;
  project_manager_id?: number | null;
  working_hours?: number | string | null;
  shift?: string | null;
  // Section 4
  labour_plans: LabourPlanEntry[];
  // Section 8
  safety_checklist: SafetyChecklistEntry[];
  // Section 9
  tomorrow_plans: TomorrowPlanEntry[];
  // Section H
  today_work_summary?: string | null;
  pending_work_details?: string | null;
  reasons_for_delay?: string | null;
  additional_material_required?: string | null;
  additional_labour_required?: string | null;
  tomorrow_priority_work?: string | null;
  client_pm_remarks?: string | null;
}

interface DSRExtendedSectionsProps {
  projectId?: number;
  values: DSRExtendedFormValues;
  onScalarChange: (field: keyof DSRExtendedFormValues, value: any) => void;
  onLabourPlansChange: (items: LabourPlanEntry[]) => void;
  onSafetyChecklistChange: (items: SafetyChecklistEntry[]) => void;
  onTomorrowPlansChange: (items: TomorrowPlanEntry[]) => void;
  readOnly?: boolean;
  showValidationErrors?: boolean;
}

export const DSRExtendedSections: React.FC<DSRExtendedSectionsProps> = ({
  projectId,
  values,
  onScalarChange,
  onLabourPlansChange,
  onSafetyChecklistChange,
  onTomorrowPlansChange,
  readOnly = false,
  showValidationErrors = false,
}) => {
  const [users, setUsers] = useState<
    { id: number; name: string; role: string }[]
  >([]);
  const [labourTypes, setLabourTypes] = useState<MasterEntity[]>([]);
  const [units, setUnits] = useState<MasterEntity[]>([]);
  const [activityNames, setActivityNames] = useState<string[]>([]);
  const [loadingChecklistImport, setLoadingChecklistImport] = useState(false);

  const labourPlans = Array.isArray(values?.labour_plans)
    ? values.labour_plans
    : [];
  const safetyChecklist = Array.isArray(values?.safety_checklist)
    ? values.safety_checklist
    : [];
  const tomorrowPlans = Array.isArray(values?.tomorrow_plans)
    ? values.tomorrow_plans
    : [];

  useEffect(() => {
    let active = true;
    userService
      .getAllUsers(100, 0)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res)
          ? res
          : res?.items || res?.data || res?.users || [];
        setUsers(
          list
            .map((u: any) => ({
              id: Number(u.user_id ?? u.id),
              name:
                u.full_name ||
                u.name ||
                u.username ||
                u.email ||
                `User #${u.user_id ?? u.id}`,
              role: typeof u.role === "string" ? u.role : u.role?.name || "",
            }))
            .filter((u: any) => u.id > 0),
        );
      })
      .catch(() => {});

    masterService
      .getEntities("labour-types")
      .then((res) => {
        if (active) setLabourTypes(Array.isArray(res) ? res : []);
      })
      .catch(() => {});

    masterService
      .getEntities("units")
      .then((res) => {
        if (active) setUnits(Array.isArray(res) ? res : []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!projectId) return;
    workProgressService
      .listActivities(projectId, undefined, 100, 0)
      .then((acts) => {
        const names = Array.from(
          new Set((acts || []).map((a) => a.activity_name).filter(Boolean)),
        );
        setActivityNames(names);
      })
      .catch(() => {});
  }, [projectId]);

  const engineers = users.filter((u) => {
    const r = u.role.toLowerCase().replace(/\s+/g, "");
    return r === "siteengineer" || r === "engineer";
  });
  const managers = users.filter((u) => {
    const r = u.role.toLowerCase().replace(/\s+/g, "");
    return r === "projectmanager" || r === "manager" || r === "admin";
  });

  const sectionHeaderClasses =
    "flex flex-wrap items-center justify-between gap-2 mb-4 bg-slate-50/90 border-b border-slate-200 -mx-5 -mt-5 px-5 py-3.5 rounded-t-2xl";
  const sectionTitleClasses =
    "text-base font-extrabold text-slate-900 tracking-tight";
  const labelClasses =
    "block text-xs font-bold text-slate-800 tracking-wide mb-1.5 ml-0.5";
  const childLabelClasses =
    "block text-xs font-bold text-slate-800 uppercase tracking-wide mb-1";
  const inputClasses =
    "w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-300 disabled:bg-slate-50 disabled:cursor-not-allowed";
  const getRowInputClasses = (hasError?: boolean) =>
    `w-full px-3.5 py-2 bg-white border ${hasError ? "border-rose-400 focus:ring-rose-200 focus:border-rose-500" : "border-slate-200 focus:ring-primary/20 focus:border-primary"} rounded-xl text-xs font-medium text-slate-800 outline-none focus:ring-2 transition-all placeholder:text-slate-300 disabled:bg-slate-50 disabled:cursor-not-allowed`;
  const extendedValidation = showValidationErrors ? validateDsrExtendedSections(values) : null;

  const handleLoadProjectSafetyChecklists = async () => {
    if (!projectId) {
      onSafetyChecklistChange([...STANDARD_SAFETY_CHECKS]);
      return;
    }
    setLoadingChecklistImport(true);
    try {
      const cls = await checklistService.listChecklists(projectId);
      const list = Array.isArray(cls) ? cls : [];
      if (list.length === 0) {
        onSafetyChecklistChange([...STANDARD_SAFETY_CHECKS]);
        toast("Loaded 8 standard safety checks");
        return;
      }
      const loadedItems: SafetyChecklistEntry[] = [];
      for (const cl of list.slice(0, 5)) {
        try {
          const items = await checklistService.getItems(cl.id);
          (items || []).forEach((it: any) => {
            const label = it.item_name || it.item || it.name;
            if (label) {
              loadedItems.push({
                item: label,
                status: normalizeSafetyChecklistStatus(
                  it.default_status ?? it.status ?? true,
                ),
                remarks: "",
                source: cl.name || "Checklist",
              });
            }
          });
        } catch {
          // ignore individual checklist item error
        }
      }
      if (loadedItems.length > 0) {
        onSafetyChecklistChange(loadedItems);
        toast.success(`Loaded ${loadedItems.length} checklist points`);
      } else {
        onSafetyChecklistChange([...STANDARD_SAFETY_CHECKS]);
        toast("Loaded 8 standard safety checks");
      }
    } catch {
      onSafetyChecklistChange([...STANDARD_SAFETY_CHECKS]);
    } finally {
      setLoadingChecklistImport(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1 Extension: Supervision, Working Hours & Shift */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className={sectionHeaderClasses}>
          <div className="flex items-center gap-2 border-l-4 border-primary pl-2.5">
            <h3 className={sectionTitleClasses}>
              Section 1 · Supervision, Shift &amp; Working Hours
            </h3>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className={labelClasses}>Site Engineer</label>
            <select
              disabled={readOnly}
              value={values.site_engineer_id || ""}
              onChange={(e) =>
                onScalarChange(
                  "site_engineer_id",
                  e.target.value ? Number(e.target.value) : null,
                )
              }
              className={inputClasses}
            >
              <option value="">-- Optional --</option>
              {(engineers.length > 0 ? engineers : users).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClasses}>Project Manager</label>
            <select
              disabled={readOnly}
              value={values.project_manager_id || ""}
              onChange={(e) =>
                onScalarChange(
                  "project_manager_id",
                  e.target.value ? Number(e.target.value) : null,
                )
              }
              className={inputClasses}
            >
              <option value="">-- Optional --</option>
              {(managers.length > 0 ? managers : users).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClasses}>Working Hours (Number / Hrs)</label>
            <input
              type="text"
              disabled={readOnly}
              value={values.working_hours ?? ""}
              onKeyDown={(e) => {
                if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
              }}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "") {
                  onScalarChange("working_hours", "");
                } else if (/^\d+(\.\d+)?$/.test(v.trim())) {
                  onScalarChange("working_hours", Math.max(0, Number(v)));
                } else {
                  onScalarChange("working_hours", v.replace(/-/g, ""));
                }
              }}
              placeholder="e.g. 8 or 8.5"
              className={inputClasses}
            />
          </div>
          <div>
            <label className={labelClasses}>Shift</label>
            <select
              disabled={readOnly}
              value={values.shift || ""}
              onChange={(e) => onScalarChange("shift", e.target.value)}
              className={inputClasses}
            >
              <option value="">-- Optional --</option>
              <option value="FLEXIBLE">FLEXIBLE</option>
              <option value="Day">Day Shift</option>
              <option value="Morning">Morning Shift</option>
              <option value="Evening">Evening Shift</option>
              <option value="Night">Night Shift</option>
              <option value="General">General Shift</option>
              {values.shift &&
                ![
                  "FLEXIBLE",
                  "Day",
                  "Morning",
                  "Evening",
                  "Night",
                  "General",
                ].includes(values.shift) && (
                  <option value={values.shift}>{values.shift}</option>
                )}
            </select>
          </div>
        </div>
      </div>

      {/* Section 8: Safety Checklist (safety_checklist_json / safety_checklist) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className={sectionHeaderClasses}>
          <div className="flex items-center gap-2 border-l-4 border-emerald-500 pl-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h3 className={sectionTitleClasses}>
              Section 8 · Safety Checklist
            </h3>
          </div>
          {!readOnly && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  onSafetyChecklistChange([...STANDARD_SAFETY_CHECKS])
                }
                className="flex items-center gap-1 px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-xl text-xs font-bold transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" /> Load Standard 8 Checks
              </button>
              <button
                type="button"
                disabled={loadingChecklistImport}
                onClick={handleLoadProjectSafetyChecklists}
                className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold transition-all disabled:opacity-50"
              >
                {loadingChecklistImport
                  ? "Loading..."
                  : "Import Project Checklists"}
              </button>
              <button
                type="button"
                onClick={() =>
                  onSafetyChecklistChange([
                    ...safetyChecklist,
                    {
                      item: "",
                      status: true,
                      remarks: "",
                      source: "Site Engineer",
                    },
                  ])
                }
                className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-primary hover:bg-blue-100 rounded-xl text-xs font-bold transition-all"
              >
                <Plus className="w-3.5 h-3.5" /> Add Check
              </button>
            </div>
          )}
        </div>

        {safetyChecklist.length === 0 ? (
          <p className="text-xs text-slate-400 italic">
            No DSR safety check items attached yet. Load standard 8 checks or
            add custom safety checks.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {safetyChecklist.map((row, idx) => {
              const rowErr = extendedValidation?.safety_checklist[idx];
              return (
              <div
                key={idx}
                className={`grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start p-3 rounded-xl border ${rowErr ? "bg-rose-50/40 border-rose-200" : "bg-slate-50/70 border-slate-200/70"}`}
              >
                <div className="sm:col-span-5">
                  <label className={childLabelClasses}>
                    Item <span className="text-rose-500 font-extrabold">*</span>
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={row.item}
                    onChange={(e) => {
                      const next = [...safetyChecklist];
                      next[idx] = { ...row, item: e.target.value };
                      onSafetyChecklistChange(next);
                    }}
                    placeholder="Safety verification point..."
                    className={getRowInputClasses(!!rowErr?.item)}
                  />
                  {rowErr?.item && (
                    <p className="mt-1 text-[11px] font-bold text-rose-600">{rowErr.item}</p>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label className={childLabelClasses}>
                    Status{" "}
                    <span className="text-rose-500 font-extrabold">*</span>
                  </label>
                  <select
                    disabled={readOnly}
                    value={
                      row.status === "" || row.status === undefined || row.status === null
                        ? ""
                        : normalizeSafetyChecklistStatus(row.status)
                          ? "true"
                          : "false"
                    }
                    onChange={(e) => {
                      const next = [...safetyChecklist];
                      next[idx] = {
                        ...row,
                        status: e.target.value === "" ? "" : e.target.value === "true",
                      };
                      onSafetyChecklistChange(next);
                    }}
                    className={getRowInputClasses(!!rowErr?.status)}
                  >
                    <option value="">Select</option>
                    <option value="true">Pass (true)</option>
                    <option value="false">Fail (false)</option>
                  </select>
                  {rowErr?.status && (
                    <p className="mt-1 text-[11px] font-bold text-rose-600">{rowErr.status}</p>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label className={childLabelClasses}>Remarks</label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={row.remarks || ""}
                    onChange={(e) => {
                      const next = [...safetyChecklist];
                      next[idx] = { ...row, remarks: e.target.value };
                      onSafetyChecklistChange(next);
                    }}
                    placeholder="Notes..."
                    className={inputClasses}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={childLabelClasses}>Source</label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={row.source || ""}
                    onChange={(e) => {
                      const next = [...safetyChecklist];
                      next[idx] = { ...row, source: e.target.value };
                      onSafetyChecklistChange(next);
                    }}
                    placeholder="Site Engineer"
                    className={inputClasses}
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end pt-5">
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        onSafetyChecklistChange(
                          safetyChecklist.filter((_, i) => i !== idx),
                        )
                      }
                      className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                      title="Remove Row"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
            })}
          </div>
        )}
      </div>

      {/* Section 9: Tomorrow's Planning (tomorrow_plans_json / tomorrow_plans) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className={sectionHeaderClasses}>
          <div className="flex items-center gap-2 border-l-4 border-indigo-500 pl-2.5">
            <CalendarClock className="w-4 h-4 text-indigo-600" />
            <h3 className={sectionTitleClasses}>
              Section 9 · Tomorrow&apos;s Plans
            </h3>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={() =>
                onTomorrowPlansChange([
                  ...tomorrowPlans,
                  {
                    activity_name: "",
                    location: "",
                    target_quantity: "",
                    unit: "",
                    responsible_person_id: null,
                    responsible_person_name: "",
                  },
                ])
              }
              className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-xl text-xs font-bold transition-all"
            >
              <Plus className="w-3.5 h-3.5" /> Add Tomorrow Plan
            </button>
          )}
        </div>

        <datalist id="dsr-activity-names">
          {activityNames.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <datalist id="dsr-unit-names">
          {units.map((u) => (
            <option key={u.id} value={u.name} />
          ))}
        </datalist>

        {tomorrowPlans.length === 0 ? (
          <p className="text-xs text-slate-400 italic">
            No structured tomorrow plan entries added yet. Click &quot;Add
            Tomorrow Plan&quot; to schedule target quantities and assignees.
          </p>
        ) : (
          <div className="space-y-2.5">
            {tomorrowPlans.map((row, idx) => {
              const rowErr = extendedValidation?.tomorrow_plans[idx];
              return (
              <div
                key={idx}
                className={`grid grid-cols-1 sm:grid-cols-12 gap-3 items-start p-3.5 rounded-xl border ${rowErr ? "bg-rose-50/40 border-rose-200" : "bg-slate-50/70 border-slate-200/70"}`}
              >
                <div className="sm:col-span-6 lg:col-span-5">
                  <label className={childLabelClasses}>
                    Activity Name{" "}
                    <span className="text-rose-500 font-extrabold">*</span>
                  </label>
                  <input
                    type="text"
                    list="dsr-activity-names"
                    disabled={readOnly}
                    value={row.activity_name}
                    onChange={(e) => {
                      const next = [...tomorrowPlans];
                      next[idx] = { ...row, activity_name: e.target.value };
                      onTomorrowPlansChange(next);
                    }}
                    placeholder="e.g. Slab Casting"
                    className={getRowInputClasses(!!rowErr?.activity_name)}
                  />
                  {rowErr?.activity_name && (
                    <p className="mt-1 text-[11px] font-bold text-rose-600">{rowErr.activity_name}</p>
                  )}
                </div>
                <div className="sm:col-span-6 lg:col-span-4">
                  <label className={childLabelClasses}>Location</label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={row.location || ""}
                    onChange={(e) => {
                      const next = [...tomorrowPlans];
                      next[idx] = { ...row, location: e.target.value };
                      onTomorrowPlansChange(next);
                    }}
                    placeholder="Tower A - L3"
                    className={inputClasses}
                  />
                </div>
                <div className="sm:col-span-6 lg:col-span-3">
                  <label className={childLabelClasses}>Target Qty</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    disabled={readOnly}
                    value={row.target_quantity ?? ""}
                    onKeyDown={(e) => {
                      if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                    }}
                    onChange={(e) => {
                      const next = [...tomorrowPlans];
                      next[idx] = {
                        ...row,
                        target_quantity:
                          e.target.value === "" ? "" : Number(e.target.value),
                      };
                      onTomorrowPlansChange(next);
                    }}
                    placeholder="0"
                    className={getRowInputClasses(!!rowErr?.target_quantity)}
                  />
                  {rowErr?.target_quantity && (
                    <p className="mt-1 text-[11px] font-bold text-rose-600">{rowErr.target_quantity}</p>
                  )}
                </div>
                <div className="sm:col-span-6 lg:col-span-4">
                  <label className={childLabelClasses}>Unit</label>
                  <input
                    type="text"
                    list="dsr-unit-names"
                    disabled={readOnly}
                    value={row.unit || ""}
                    onChange={(e) => {
                      const next = [...tomorrowPlans];
                      next[idx] = { ...row, unit: e.target.value };
                      onTomorrowPlansChange(next);
                    }}
                    placeholder="e.g. Bag, m3, Nos"
                    className={inputClasses}
                  />
                </div>
                <div className="sm:col-span-11 lg:col-span-7">
                  <label className={childLabelClasses}>
                    Responsible Person
                  </label>
                  <select
                    disabled={readOnly}
                    value={row.responsible_person_id || ""}
                    onChange={(e) => {
                      const uid = e.target.value
                        ? Number(e.target.value)
                        : null;
                      const found = users.find((u) => u.id === uid);
                      const next = [...tomorrowPlans];
                      next[idx] = {
                        ...row,
                        responsible_person_id: uid,
                        responsible_person_name: found ? found.name : "",
                      };
                      onTomorrowPlansChange(next);
                    }}
                    className={inputClasses}
                  >
                    <option value="">-- Select Member --</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        onTomorrowPlansChange(
                          tomorrowPlans.filter((_, i) => i !== idx),
                        )
                      }
                      className="p-2 mt-5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                      title="Remove Row"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
            })}
          </div>
        )}
      </div>

      {/* Section 4: Labour Plans (labour_plans_json / labour_plans) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className={sectionHeaderClasses}>
          <div className="flex items-center gap-2 border-l-4 border-primary pl-2.5">
            <Users className="w-4 h-4 text-primary" />
            <h3 className={sectionTitleClasses}>Section 4 · Labour Plans</h3>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={() =>
                onLabourPlansChange([
                  ...labourPlans,
                  {
                    labour_type_id: null,
                    labour_category: "",
                    required_count: 1,
                    present_count: 0,
                    remarks: "",
                  },
                ])
              }
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-primary hover:bg-blue-100 rounded-xl text-xs font-bold transition-all"
            >
              <Plus className="w-3.5 h-3.5" /> Add Labour Plan
            </button>
          )}
        </div>

        {labourPlans.length === 0 ? (
          <p className="text-xs text-slate-400 italic">
            No manual labour plan rows added yet. Click &quot;Add Labour
            Plan&quot; to specify category-wise required &amp; present counts.
          </p>
        ) : (
          <div className="space-y-2.5">
            {labourPlans.map((row, idx) => {
              const rowErr = extendedValidation?.labour_plans[idx];
              return (
              <div
                key={idx}
                className={`grid grid-cols-1 sm:grid-cols-12 gap-3 items-start p-3.5 rounded-xl border ${rowErr ? "bg-rose-50/40 border-rose-200" : "bg-slate-50/70 border-slate-200/70"}`}
              >
                <div className="sm:col-span-6 lg:col-span-4">
                  <label className={childLabelClasses}>
                    Master Type (Optional)
                  </label>
                  <select
                    disabled={readOnly}
                    value={row.labour_type_id || ""}
                    onChange={(e) => {
                      const idVal = e.target.value
                        ? Number(e.target.value)
                        : null;
                      const match = labourTypes.find((lt) => lt.id === idVal);
                      const next = [...labourPlans];
                      next[idx] = {
                        ...row,
                        labour_type_id: idVal,
                        labour_category: match
                          ? match.name
                          : row.labour_category,
                      };
                      onLabourPlansChange(next);
                    }}
                    className={inputClasses}
                  >
                    <option value="">Custom Category</option>
                    {labourTypes.map((lt) => (
                      <option key={lt.id} value={lt.id}>
                        {lt.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-6 lg:col-span-5">
                  <label className={childLabelClasses}>
                    Labour Category{" "}
                    <span className="text-rose-500 font-extrabold">*</span>
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={row.labour_category}
                    onChange={(e) => {
                      const next = [...labourPlans];
                      next[idx] = { ...row, labour_category: e.target.value };
                      onLabourPlansChange(next);
                    }}
                    placeholder="e.g. Mason, Helper"
                    className={getRowInputClasses(!!rowErr?.labour_category)}
                  />
                  {rowErr?.labour_category && (
                    <p className="mt-1 text-[11px] font-bold text-rose-600">{rowErr.labour_category}</p>
                  )}
                </div>
                <div className="sm:col-span-4 lg:col-span-3">
                  <label className={childLabelClasses}>
                    Required Count{" "}
                    <span className="text-rose-500 font-extrabold">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    disabled={readOnly}
                    value={row.required_count ?? ""}
                    onKeyDown={(e) => {
                      if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                    }}
                    onChange={(e) => {
                      const next = [...labourPlans];
                      next[idx] = {
                        ...row,
                        required_count: e.target.value === "" ? "" : Math.max(0, Number(e.target.value)),
                      };
                      onLabourPlansChange(next);
                    }}
                    placeholder="1"
                    className={getRowInputClasses(!!rowErr?.required_count)}
                  />
                  {rowErr?.required_count && (
                    <p className="mt-1 text-[11px] font-bold text-rose-600">{rowErr.required_count}</p>
                  )}
                </div>
                <div className="sm:col-span-4 lg:col-span-3">
                  <label className={childLabelClasses}>Present</label>
                  <input
                    type="number"
                    min={0}
                    disabled={readOnly}
                    value={row.present_count ?? ""}
                    onKeyDown={(e) => {
                      if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                    }}
                    onChange={(e) => {
                      const next = [...labourPlans];
                      next[idx] = {
                        ...row,
                        present_count:
                          e.target.value === ""
                            ? undefined
                            : Number(e.target.value),
                      };
                      onLabourPlansChange(next);
                    }}
                    className={inputClasses}
                  />
                </div>
                <div className="sm:col-span-7 lg:col-span-8">
                  <label className={childLabelClasses}>Remarks</label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={row.remarks || ""}
                    onChange={(e) => {
                      const next = [...labourPlans];
                      next[idx] = { ...row, remarks: e.target.value };
                      onLabourPlansChange(next);
                    }}
                    placeholder="Notes..."
                    className={inputClasses}
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end pt-5">
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() =>
                        onLabourPlansChange(
                          labourPlans.filter((_, i) => i !== idx),
                        )
                      }
                      className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                      title="Remove Row"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
            })}
          </div>
        )}
      </div>

      {/* =========================================================
    SECTION H: FINAL DPR SUMMARY & REMARKS
    All 7 fields are optional.
    If a field contains a value, minimum 8 characters required.
========================================================= */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
        {/* Section Header */}
        <div className={sectionHeaderClasses}>
          <div className="flex items-center gap-2 border-l-4 border-primary pl-2.5">
            <FileText className="w-4 h-4 text-primary" />
            <h3 className={sectionTitleClasses}>
              Section H · Final DPR Summary &amp; Remarks
            </h3>
          </div>
        </div>

        {/* Section H Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 1. Today Work Summary */}
          <div>
            <label className={labelClasses}>Today Work Summary</label>
            <textarea
              rows={2}
              disabled={readOnly}
              value={values.today_work_summary || ""}
              onChange={(e) =>
                onScalarChange("today_work_summary", e.target.value)
              }
              placeholder="Consolidated summary of today's execution..."
              className={`${inputClasses} resize-none`}
            />

            {/* Minimum 8 Characters Validation */}
            {values.today_work_summary?.trim() &&
              values.today_work_summary.trim().length < 8 && (
                <p className="mt-1 text-xs font-medium text-rose-500">
                  Minimum 8 characters required.
                </p>
              )}
          </div>

          {/* 2. Pending Work Details */}
          <div>
            <label className={labelClasses}>Pending Work Details</label>
            <textarea
              rows={2}
              disabled={readOnly}
              value={values.pending_work_details || ""}
              onChange={(e) =>
                onScalarChange("pending_work_details", e.target.value)
              }
              placeholder="Any carryover or incomplete scope..."
              className={`${inputClasses} resize-none`}
            />

            {/* Minimum 8 Characters Validation */}
            {values.pending_work_details?.trim() &&
              values.pending_work_details.trim().length < 8 && (
                <p className="mt-1 text-xs font-medium text-rose-500">
                  Minimum 8 characters required.
                </p>
              )}
          </div>

          {/* 3. Reasons for Delay */}
          <div>
            <label className={labelClasses}>Reasons for Delay</label>
            <textarea
              rows={2}
              disabled={readOnly}
              value={values.reasons_for_delay || ""}
              onChange={(e) =>
                onScalarChange("reasons_for_delay", e.target.value)
              }
              placeholder="Weather, supply, drawing, or resource delays..."
              className={`${inputClasses} resize-none`}
            />

            {/* Minimum 8 Characters Validation */}
            {values.reasons_for_delay?.trim() &&
              values.reasons_for_delay.trim().length < 8 && (
                <p className="mt-1 text-xs font-medium text-rose-500">
                  Minimum 8 characters required.
                </p>
              )}
          </div>

          {/* 4. Additional Material Required */}
          <div>
            <label className={labelClasses}>Additional Material Required</label>
            <textarea
              rows={2}
              disabled={readOnly}
              value={values.additional_material_required || ""}
              onChange={(e) =>
                onScalarChange("additional_material_required", e.target.value)
              }
              placeholder="Urgent or upcoming material requirements..."
              className={`${inputClasses} resize-none`}
            />

            {/* Minimum 8 Characters Validation */}
            {values.additional_material_required?.trim() &&
              values.additional_material_required.trim().length < 8 && (
                <p className="mt-1 text-xs font-medium text-rose-500">
                  Minimum 8 characters required.
                </p>
              )}
          </div>

          {/* 5. Additional Labour Required */}
          <div>
            <label className={labelClasses}>Additional Labour Required</label>
            <textarea
              rows={2}
              disabled={readOnly}
              value={values.additional_labour_required || ""}
              onChange={(e) =>
                onScalarChange("additional_labour_required", e.target.value)
              }
              placeholder="Additional workforce requirements..."
              className={`${inputClasses} resize-none`}
            />

            {/* Minimum 8 Characters Validation */}
            {values.additional_labour_required?.trim() &&
              values.additional_labour_required.trim().length < 8 && (
                <p className="mt-1 text-xs font-medium text-rose-500">
                  Minimum 8 characters required.
                </p>
              )}
          </div>

          {/* 6. Tomorrow Priority Work */}
          <div>
            <label className={labelClasses}>Tomorrow Priority Work</label>
            <textarea
              rows={2}
              disabled={readOnly}
              value={values.tomorrow_priority_work || ""}
              onChange={(e) =>
                onScalarChange("tomorrow_priority_work", e.target.value)
              }
              placeholder="Key priorities for next shift/day..."
              className={`${inputClasses} resize-none`}
            />

            {/* Minimum 8 Characters Validation */}
            {values.tomorrow_priority_work?.trim() &&
              values.tomorrow_priority_work.trim().length < 8 && (
                <p className="mt-1 text-xs font-medium text-rose-500">
                  Minimum 8 characters required.
                </p>
              )}
          </div>

          {/* 7. Client / PM Remarks */}
          <div className="md:col-span-2">
            <label className={labelClasses}>Client / PM Remarks</label>
            <textarea
              rows={2}
              disabled={readOnly}
              value={values.client_pm_remarks || ""}
              onChange={(e) =>
                onScalarChange("client_pm_remarks", e.target.value)
              }
              placeholder="Notes or instructions from Client / Project Manager..."
              className={`${inputClasses} resize-none`}
            />

            {/* Minimum 8 Characters Validation */}
            {values.client_pm_remarks?.trim() &&
              values.client_pm_remarks.trim().length < 8 && (
                <p className="mt-1 text-xs font-medium text-rose-500">
                  Minimum 8 characters required.
                </p>
              )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DSRExtendedSections;
