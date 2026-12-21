import { useState, useEffect } from "react";
import Modal from "../common/Modal";
import type { DsrItem, UpdateDsrRequest } from "../../types/dsr";
import { dsrService, normalizeSafetyChecklistStatus, sanitizeSafetyChecklist } from "../../services/dsrService";
import { contractorService } from "../../services/contractorService";
import { projectService } from "../../services/projectService";
import { formatApiDetail } from "../../utils/apiError";
import toast from "react-hot-toast";
import { Lock, RotateCcw } from "lucide-react";
import DSRExtendedSections, {
  type DSRExtendedFormValues,
  MIN_DSR_WORK_DONE_CHARS,
  getDsrWorkDoneError,
  getTomorrowPlanValidationError,
  validateDsrExtendedSections,
} from "../dsr/DSRExtendedSections";

interface EditDSRModalProps {
  isOpen: boolean;
  onClose: () => void;
  dsr: DsrItem | null;
  onSuccess: () => void;
}

const EditDSRModal = ({ isOpen, onClose, dsr, onSuccess }: EditDSRModalProps) => {
  const [formData, setFormData] = useState<UpdateDsrRequest>({
    labour_plans: [],
    safety_checklist: [],
    tomorrow_plans: [],
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [contractors, setContractors] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<
    "idle" | "capturing" | "captured" | "error"
  >("idle");
  const [changedScalars, setChangedScalars] = useState<Set<string>>(new Set());
  const [labourPlansDirty, setLabourPlansDirty] = useState(false);
  const [safetyChecklistDirty, setSafetyChecklistDirty] = useState(false);
  const [tomorrowPlansDirty, setTomorrowPlansDirty] = useState(false);

  const isLocked = ["approved", "verified"].includes((dsr?.status || "").toLowerCase());

  useEffect(() => {
    if (isOpen && dsr?.project_id) {
      contractorService.getContractorsByProject(dsr.project_id)
        .then(cList => setContractors(Array.isArray(cList) ? cList : []))
        .catch(() => {});
      projectService.getTasks(dsr.project_id)
        .then(tData => setTasks(Array.isArray(tData) ? tData : (tData?.items || [])))
        .catch(() => setTasks([]));
    }
  }, [isOpen, dsr?.project_id]);

  useEffect(() => {
    if (dsr) {
      setFormData({
        report_date: dsr.report_date,
        project_id: dsr.project_id,
        task_id: dsr.task_id ?? null,
        site_location: dsr.site_location,
        contractor_id: dsr.contractor_id,
        weather: dsr.weather,
        work_done: dsr.work_done,
        work_planned: dsr.work_planned,
        machinery_used: dsr.machinery_used,
        material_received: dsr.material_received,
        material_used: dsr.material_used,
        issues: dsr.issues,
        safety_observations: dsr.safety_observations,
        remarks: dsr.remarks,
        latitude: dsr.latitude,
        longitude: dsr.longitude,
        resolved_address: dsr.resolved_address,
        site_engineer_id: dsr.site_engineer_id ?? null,
        project_manager_id: dsr.project_manager_id ?? null,
        working_hours: dsr.working_hours || "",
        shift: dsr.shift || "",
        labour_plans: Array.isArray(dsr.labour_plans) ? dsr.labour_plans : [],
        safety_checklist: Array.isArray(dsr.safety_checklist)
          ? dsr.safety_checklist.map((item) => ({
              ...item,
              status: normalizeSafetyChecklistStatus(item.status),
            }))
          : [],
        tomorrow_plans: Array.isArray(dsr.tomorrow_plans) ? dsr.tomorrow_plans : [],
        today_work_summary: dsr.today_work_summary || "",
        pending_work_details: dsr.pending_work_details || "",
        reasons_for_delay: dsr.reasons_for_delay || "",
        additional_material_required: dsr.additional_material_required || "",
        additional_labour_required: dsr.additional_labour_required || "",
        tomorrow_priority_work: dsr.tomorrow_priority_work || "",
        client_pm_remarks: dsr.client_pm_remarks || "",
      });
      setChangedScalars(new Set());
      setLabourPlansDirty(false);
      setSafetyChecklistDirty(false);
      setTomorrowPlansDirty(false);
      setErrors({});
      setHasAttemptedSubmit(false);
      if (dsr.latitude && dsr.longitude) {
        setGpsStatus("captured");
      } else {
        setGpsStatus("idle");
      }
    }
  }, [dsr, isOpen]);

  useEffect(() => {
    if (isOpen) {
      // Intentionally empty or add any initialization logic needed
    }
  }, [isOpen]);

  const captureGPS = () => {
    setGpsStatus("capturing");
    setFormData((prev) => ({ ...prev, resolved_address: undefined }));
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`
            );
            const data = await res.json();
            const address = data.display_name || "";

            setFormData((prev) => ({
              ...prev,
              latitude,
              longitude,
              resolved_address: address,
              site_location: address,
            }));
            setChangedScalars((prev) => {
              const next = new Set(prev);
              next.add("latitude");
              next.add("longitude");
              next.add("resolved_address");
              next.add("site_location");
              return next;
            });
            setGpsStatus("captured");
          } catch (err) {
            setFormData((prev) => ({ ...prev, latitude, longitude }));
            setChangedScalars((prev) => {
              const next = new Set(prev);
              next.add("latitude");
              next.add("longitude");
              return next;
            });
            setGpsStatus("captured");
            toast.error("Location captured, but address resolution failed.");
          }
        },
        () => {
          setGpsStatus("error");
          toast.error("GPS access denied or unavailable.");
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
      );
    } else {
      setGpsStatus("error");
      toast.error("Geolocation is not supported by your browser.");
    }
  };

  const markScalarDirty = (field: string) => {
    setChangedScalars((prev) => {
      if (prev.has(field)) return prev;
      const next = new Set(prev);
      next.add(field);
      return next;
    });
  };

  const handleExtendedScalarChange = (field: keyof DSRExtendedFormValues, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    markScalarDirty(String(field));
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: (name === "contractor_id" || name === "task_id") ? (value ? Number(value) : null) : value,
    }));
    markScalarDirty(name);
    if (errors[name]) {
      setErrors((prev) => {
        const { [name]: _, ...rest } = prev;
        return rest;
      });
    }
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!formData.report_date) errs.report_date = "Report Date is required";
    const workDoneErr = getDsrWorkDoneError(formData.work_done);
    if (workDoneErr) errs.work_done = workDoneErr;
    const planErr = getTomorrowPlanValidationError(formData.tomorrow_plans);
    if (planErr) errs.tomorrow_plans = planErr;
    const extendedErrs = validateDsrExtendedSections(formData as DSRExtendedFormValues);
    if (extendedErrs.messages.length > 0) {
      errs.extended_sections = extendedErrs.messages[0];
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) {
      toast.error("Approved DPR records are locked and cannot be edited.");
      return;
    }
    setHasAttemptedSubmit(true);
    if (!validate()) {
      const planErr = getTomorrowPlanValidationError(formData.tomorrow_plans);
      const workDoneErr = getDsrWorkDoneError(formData.work_done);
      const extendedErrs = validateDsrExtendedSections(formData as DSRExtendedFormValues);
      toast.error(workDoneErr || planErr || extendedErrs.messages[0] || "Please fill in all required fields correctly.");
      return;
    }
    if (!dsr) return;

    // Build safe partial update payload so untouched server fields / arrays are NEVER overwritten
    const payload: UpdateDsrRequest = {};
    changedScalars.forEach((key) => {
      (payload as any)[key] = (formData as any)[key];
    });
    if (labourPlansDirty) {
      payload.labour_plans = (formData.labour_plans || [])
        .filter((r) => r.labour_category?.trim())
        .map((r) => ({
          labour_type_id: r.labour_type_id || undefined,
          labour_category: r.labour_category.trim(),
          required_count: Number(r.required_count) || 0,
          present_count: r.present_count !== undefined && r.present_count !== null ? Number(r.present_count) : undefined,
          remarks: r.remarks || undefined,
        }));
    }
    if (safetyChecklistDirty) {
      payload.safety_checklist = sanitizeSafetyChecklist(formData.safety_checklist);
    }
    if (tomorrowPlansDirty) {
      payload.tomorrow_plans = (formData.tomorrow_plans || [])
        .filter((r) => r.activity_name?.trim())
        .map((r) => ({
          activity_name: r.activity_name.trim(),
          location: r.location || undefined,
          target_quantity:
            r.target_quantity !== undefined && r.target_quantity !== null && r.target_quantity !== ""
              ? Number(r.target_quantity)
              : undefined,
          unit: r.unit || undefined,
          responsible_person_id: r.responsible_person_id || undefined,
          responsible_person_name: r.responsible_person_name || undefined,
        }));
    }

    if (Object.keys(payload).length === 0) {
      toast("No changes detected.");
      onClose();
      return;
    }

    setIsLoading(true);
    const tid = toast.loading("Updating DSR...");
    try {
      await dsrService.updateDsr(dsr.id, payload);
      toast.success("DSR entry updated successfully!", { id: tid });
      onSuccess();
    } catch (error: any) {
      console.error("DSR update error:", error);
      toast.error(formatApiDetail(error?.response?.data?.detail, error?.message || "Failed to update DSR"), { id: tid });
    } finally {
      setIsLoading(false);
    }
  };

  const labelClasses = "block text-sm font-bold text-slate-900 mb-1.5 ml-1";
  const inputClasses = (error?: string) => `
    w-full px-4 py-2.5 bg-white border 
    ${error ? 'border-rose-300 focus:ring-rose-200' : 'border-slate-200 focus:ring-primary/20 focus:border-primary'} 
    rounded-xl text-sm outline-none transition-all placeholder:text-slate-300
  `;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Edit DSR Entry"
      maxWidth="max-w-5xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="h-10 px-6 bg-white text-slate-700 border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap inline-flex items-center justify-center disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            form="edit-dsr-form"
            type="submit"
            disabled={isLoading || isLocked}
            className={`h-10 px-8 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all font-inter whitespace-nowrap inline-flex items-center justify-center gap-2 ${(isLoading || isLocked) ? 'opacity-60 cursor-not-allowed' : 'active:scale-95'}`}
          >
            {isLocked ? "Locked (Approved)" : isLoading ? "Saving..." : "Save Changes"}
          </button>
        </>
      }
    >
      <form id="edit-dsr-form" onSubmit={handleSubmit} noValidate className="space-y-6">
        {isLocked && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-emerald-800 text-xs font-bold">
            <Lock className="w-4 h-4 shrink-0" />
            <span>This Daily Progress Report is Approved and locked. Approved records cannot be edited or deleted.</span>
          </div>
        )}
        <fieldset disabled={isLocked} className="space-y-6 disabled:opacity-80">
        {/* Basic Info */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="mb-4 bg-slate-50/90 border-b border-slate-200 -mx-5 -mt-5 px-5 py-3.5 rounded-t-2xl">
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight border-l-4 border-primary pl-2.5">Basic Information</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={labelClasses}>Task</label>
              <select
                name="task_id"
                value={formData.task_id ?? ""}
                onChange={handleChange}
                className={inputClasses(errors.task_id)}
              >
                <option value="">-- Optional --</option>
                {tasks.map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.task_name || t.title || `Task #${t.id}`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClasses}>Report Date <span className="text-rose-500 font-extrabold">*</span></label>
              <input required type="date" name="report_date" max={new Date().toISOString().split("T")[0]} value={formData.report_date || ""} onChange={handleChange} className={inputClasses(errors.report_date)} />
              {errors.report_date && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.report_date}</p>}
            </div>
            <div>
              <label className={labelClasses}>Site Location</label>
              <input type="text" name="site_location" value={formData.site_location || ""} onChange={handleChange} placeholder="e.g. Tower A - Basement" className={inputClasses(errors.site_location)} />
              {errors.site_location && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.site_location}</p>}
            </div>
            <div>
              <label className={labelClasses}>Contractor</label>
              {contractors.length > 0 ? (
                <select
                  name="contractor_id"
                  value={formData.contractor_id || ""}
                  onChange={handleChange}
                  className={inputClasses(errors.contractor_id)}
                >
                  <option value="">-- Optional --</option>
                  {contractors.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name || `Contractor #${c.id}`}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  readOnly
                  value={formData.contractor_id ? `Contractor #${formData.contractor_id}` : "Default Contractor"}
                  className={`${inputClasses()} bg-slate-50 cursor-not-allowed text-slate-600 font-medium`}
                />
              )}
              {errors.contractor_id && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.contractor_id}</p>}
            </div>
            <div>
              <label className={labelClasses}>Weather</label>
              <select name="weather" value={formData.weather || ""} onChange={handleChange} className={inputClasses(errors.weather)}>
                <option value="">--</option>
                <option value="Sunny">Sunny</option>
                <option value="Rainy">Rainy</option>
                <option value="Cloudy">Cloudy</option>
                <option value="Windy">Windy</option>
              </select>
            </div>
          </div>

          {/* GPS Capture & Coordinates (Right below Basic Info, directly above Work Progress) */}
          <div className="mt-4 flex flex-col gap-3 px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${gpsStatus === "captured" ? "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]" : gpsStatus === "capturing" ? "bg-amber-500 animate-pulse" : "bg-rose-500"}`}></span>
                <span className="text-[10px] font-black text-slate-800 uppercase tracking-[0.1em]">GPS: {gpsStatus.toUpperCase()}</span>
              </div>
              <button type="button" onClick={captureGPS} className="text-primary hover:text-blue-700 transition-colors font-black text-[10px] uppercase tracking-widest bg-white px-3 py-1 rounded-lg border border-slate-200 shadow-sm flex items-center gap-1.5 active:scale-95">
                <RotateCcw className="w-2.5 h-2.5" /> RECAPTURE
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide mb-1">Latitude</label>
                <input
                  type="number"
                  step="any"
                  name="latitude"
                  value={formData.latitude ?? ""}
                  onChange={(e) => handleExtendedScalarChange("latitude" as any, e.target.value === "" ? undefined : Number(e.target.value))}
                  className={inputClasses()}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide mb-1">Longitude</label>
                <input
                  type="number"
                  step="any"
                  name="longitude"
                  value={formData.longitude ?? ""}
                  onChange={(e) => handleExtendedScalarChange("longitude" as any, e.target.value === "" ? undefined : Number(e.target.value))}
                  className={inputClasses()}
                />
              </div>
            </div>
            {(formData.resolved_address || gpsStatus === "capturing" || gpsStatus === "captured") && (
              <div className="bg-emerald-50/50 px-3 py-2 rounded-xl border border-emerald-100/50">
                <p className="text-[9px] font-black text-emerald-600 uppercase tracking-widest mb-0.5">LIVE CAPTURED ADDRESS</p>
                <p className="text-[11px] font-bold text-slate-700 leading-relaxed min-h-[1.2em]">
                  {gpsStatus === "capturing" && !formData.resolved_address
                    ? "Resolving location address..."
                    : formData.resolved_address || (gpsStatus === "captured" ? "Site location identified" : "Awaiting GPS signal...")}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Work Progress */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="mb-4 bg-slate-50/90 border-b border-slate-200 -mx-5 -mt-5 px-5 py-3.5 rounded-t-2xl">
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight border-l-4 border-primary pl-2.5">Work Progress</h3>
          </div>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5 ml-1">
                <label className="block text-sm font-bold text-slate-900">
                  Work Done <span className="text-rose-500 font-extrabold">*</span>
                </label>
                <span
                  className={`text-xs font-bold tabular-nums ${
                    (formData.work_done || "").trim().length >= MIN_DSR_WORK_DONE_CHARS
                      ? "text-emerald-600"
                      : "text-rose-600"
                  }`}
                >
                  {(formData.work_done || "").trim().length}/{MIN_DSR_WORK_DONE_CHARS}
                </span>
              </div>
              <textarea
                name="work_done"
                value={formData.work_done || ""}
                onChange={handleChange}
                minLength={MIN_DSR_WORK_DONE_CHARS}
                placeholder="Describe work completed today (minimum 10 characters)..."
                rows={3}
                className={`${inputClasses(
                  errors.work_done ||
                    ((formData.work_done || "").trim().length > 0 &&
                    (formData.work_done || "").trim().length < MIN_DSR_WORK_DONE_CHARS
                      ? "min-length"
                      : undefined)
                )} resize-none`}
              />
              {(errors.work_done ||
                ((formData.work_done || "").trim().length > 0 &&
                  (formData.work_done || "").trim().length < MIN_DSR_WORK_DONE_CHARS)) && (
                <p className="mt-1 text-[11px] text-rose-600 font-bold ml-1">
                  {errors.work_done || `Work Done must be at least ${MIN_DSR_WORK_DONE_CHARS} characters.`}
                </p>
              )}
            </div>
            <div>
              <label className={labelClasses}>Work Planned</label>
              <textarea name="work_planned" value={formData.work_planned || ""} onChange={handleChange} rows={2} className={`${inputClasses(errors.work_planned)} resize-none`} />
            </div>
          </div>
        </div>

        {/* Resource Tracking */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="mb-4 bg-slate-50/90 border-b border-slate-200 -mx-5 -mt-5 px-5 py-3.5 rounded-t-2xl">
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight border-l-4 border-primary pl-2.5">Resource Tracking</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className={labelClasses}>Machinery Used</label>
              <input type="text" name="machinery_used" value={formData.machinery_used || ""} onChange={handleChange} placeholder="e.g. 2 Excavators, 1 Crane" className={inputClasses(errors.machinery_used)} />
              {errors.machinery_used && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.machinery_used}</p>}
            </div>
            <div>
              <label className={labelClasses}>Material Received</label>
              <textarea name="material_received" value={formData.material_received || ""} onChange={handleChange} placeholder="Details of materials received today" rows={2} className={`${inputClasses(errors.material_received)} resize-none`} />
              {errors.material_received && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.material_received}</p>}
            </div>
            <div>
              <label className={labelClasses}>Material Used</label>
              <textarea name="material_used" value={formData.material_used || ""} onChange={handleChange} placeholder="Details of materials consumed today" rows={2} className={`${inputClasses(errors.material_used)} resize-none`} />
              {errors.material_used && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.material_used}</p>}
            </div>
          </div>
        </div>

        {/* Issues & Observations */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="mb-4 bg-slate-50/90 border-b border-slate-200 -mx-5 -mt-5 px-5 py-3.5 rounded-t-2xl">
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight border-l-4 border-primary pl-2.5">Issues &amp; Observations</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelClasses}>Issues</label>
              <textarea name="issues" value={formData.issues || ""} onChange={handleChange} placeholder="Report any issues or delays..." rows={2} className={`${inputClasses(errors.issues)} resize-none`} />
              {errors.issues && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.issues}</p>}
            </div>
            <div>
              <label className={labelClasses}>Safety Observations</label>
              <textarea name="safety_observations" value={formData.safety_observations || ""} onChange={handleChange} placeholder="Any safety concerns or observations..." rows={2} className={`${inputClasses(errors.safety_observations)} resize-none`} />
              {errors.safety_observations && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.safety_observations}</p>}
            </div>
            <div className="md:col-span-2">
              <label className={labelClasses}>Remarks</label>
              <textarea name="remarks" value={formData.remarks || ""} onChange={handleChange} placeholder="Additional notes..." rows={2} className={`${inputClasses(errors.remarks)} resize-none`} />
              {errors.remarks && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.remarks}</p>}
            </div>
          </div>
        </div>

        {/* Extended DPR Sections: Site Leadership & Shift, Labour Planning, Safety Checklist, Tomorrow Planning, Final H Remarks */}
        <DSRExtendedSections
          projectId={formData.project_id || dsr?.project_id || 0}
          values={formData as DSRExtendedFormValues}
          showValidationErrors={hasAttemptedSubmit}
          onScalarChange={handleExtendedScalarChange}
          onLabourPlansChange={(plans) => {
            setFormData((prev) => ({ ...prev, labour_plans: plans }));
            setLabourPlansDirty(true);
          }}
          onSafetyChecklistChange={(items) => {
            setFormData((prev) => ({ ...prev, safety_checklist: items }));
            setSafetyChecklistDirty(true);
          }}
          onTomorrowPlansChange={(plans) => {
            setFormData((prev) => ({ ...prev, tomorrow_plans: plans }));
            setTomorrowPlansDirty(true);
          }}
          readOnly={isLocked}
        />
        </fieldset>
      </form>
    </Modal>
  );
};

export default EditDSRModal;
