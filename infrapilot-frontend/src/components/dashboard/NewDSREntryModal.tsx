import { useState, useEffect, useRef } from "react";
import Modal from "../common/Modal";
import type { CreateDsrRequest } from "../../types/dsr";
import { dsrService, sanitizeSafetyChecklist } from "../../services/dsrService";
import DSRExtendedSections, {
  type DSRExtendedFormValues,
  MIN_DSR_WORK_DONE_CHARS,
  getDsrWorkDoneError,
  validateDsrExtendedSections,
} from "../dsr/DSRExtendedSections";
import { projectService } from "../../services/projectService";
import { contractorService } from "../../services/contractorService";
import { formatApiDetail } from "../../utils/apiError";
import toast from "react-hot-toast";
import { X as XIcon, Upload, RotateCcw } from "lucide-react";

interface NewDSREntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  projectId: number;
}

const NewDSREntryModal = ({
  isOpen,
  onClose,
  onSuccess,
  projectId,
}: NewDSREntryModalProps) => {
  const [formData, setFormData] = useState<CreateDsrRequest>({
    project_id: projectId,
    task_id: null,
    report_date: new Date().toISOString().split("T")[0],
    site_location: "",
    contractor_id: 0,
    weather: "Sunny",
    work_done: "",
    work_planned: "",
    machinery_used: "",
    material_received: "",
    material_used: "",
    issues: "",
    safety_observations: "",
    remarks: "",
    latitude: 18.5204,
    longitude: 73.8567,
    resolved_address: "",
    site_engineer_id: null,
    project_manager_id: null,
    working_hours: "",
    shift: "",
    labour_plans: [],
    safety_checklist: [],
    tomorrow_plans: [],
    today_work_summary: "",
    pending_work_details: "",
    reasons_for_delay: "",
    additional_material_required: "",
    additional_labour_required: "",
    tomorrow_priority_work: "",
    client_pm_remarks: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [taskDropdownOpen, setTaskDropdownOpen] = useState(false);
  const [formNotification, setFormNotification] = useState<{ type: 'error' | 'success'; message: string; fields?: string[] } | null>(null);

  // Auto-hide form notification after 2 seconds
  useEffect(() => {
    if (formNotification) {
      const timer = setTimeout(() => {
        setFormNotification(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [formNotification]);
  const [gpsStatus, setGpsStatus] = useState<
    "idle" | "capturing" | "captured" | "error"
  >("idle");
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [projects, setProjects] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [contractors, setContractors] = useState<any[]>([]);

  useEffect(() => {
    setFormData((prev) => ({ ...prev, project_id: projectId }));
  }, [projectId]);

  useEffect(() => {
    if (isOpen && formData.project_id) {
      projectService.getTasks(formData.project_id)
        .then(tData => setTasks(Array.isArray(tData) ? tData : (tData?.items || [])))
        .catch(e => console.error("Failed to load tasks", e));

      contractorService.getContractorsByProject(formData.project_id)
        .then(cList => {
          const list = Array.isArray(cList) ? cList : [];
          setContractors(list);
          if (list.length > 0 && (!formData.contractor_id || !list.find((c: any) => c.id === formData.contractor_id))) {
            setFormData(prev => ({ ...prev, contractor_id: list[0].id }));
          }
        })
        .catch(e => console.error("Failed to load contractors for DSR", e));
    } else {
      setTasks([]);
      setContractors([]);
    }
  }, [isOpen, formData.project_id]);

  useEffect(() => {
    if (isOpen) {
      captureGPS();
      setPhotoFiles([]);
      setPhotoPreviews([]);
      setErrors({});
      setHasAttemptedSubmit(false);
      setFormNotification(null);
      setFormData(prev => ({
        ...prev,
        task_id: null,
        report_date: new Date().toISOString().split("T")[0],
        site_location: "",
        contractor_id: 0,
        weather: "",
        work_done: "",
        work_planned: "",
        machinery_used: "",
        material_received: "",
        material_used: "",
        issues: "",
        safety_observations: "",
        remarks: "",
        site_engineer_id: null,
        project_manager_id: null,
        working_hours: "",
        shift: "",
        labour_plans: [],
        safety_checklist: [],
        tomorrow_plans: [],
        today_work_summary: "",
        pending_work_details: "",
        reasons_for_delay: "",
        additional_material_required: "",
        additional_labour_required: "",
        tomorrow_priority_work: "",
        client_pm_remarks: "",
      }));

      const fetchDropdowns = async () => {
        try {
          const pData = await projectService.getProjects(100, 0);
          setProjects(Array.isArray(pData) ? pData : (pData?.items || []));
        } catch (e) {
          console.error("Failed to load projects/contractors", e);
        }
      };
      fetchDropdowns();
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
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`);
            const data = await res.json();
            const address = data.display_name || "";

            setFormData((prev) => ({
              ...prev,
              latitude,
              longitude,
              resolved_address: address,
              site_location: address,
            }));
            setGpsStatus("captured");
          } catch (err) {
            setFormData((prev) => ({ ...prev, latitude, longitude }));
            setGpsStatus("captured");
          }
        },
        () => {
          setGpsStatus("error");
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 }
      );
    } else {
      setGpsStatus("error");
    }
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: (name === "contractor_id" || name === "project_id" || name === "task_id") ? (value ? Number(value) : null) : value
    }));
    if (errors[name]) {
      setErrors((prev) => {
        const { [name]: _, ...rest } = prev;
        return rest;
      });
    }
  };

 const validate = () => {
  const errs: Record<string, string> = {};
  const missingFields: string[] = [];

  const todayDate = new Date().toISOString().split("T")[0];

  // Report Date Validation
  if (!formData.report_date) {
    errs.report_date = "Required";
    missingFields.push("Report Date");
  } else if (formData.report_date > todayDate) {
    errs.report_date = "Future dates not allowed";
    missingFields.push("Report Date (future dates not allowed)");
  }

  // Work Done Validation
  const workDoneErr = getDsrWorkDoneError(formData.work_done);
  if (workDoneErr) {
    errs.work_done = workDoneErr;
    missingFields.push("Work Done");
  }

  // Sections 4, 8, and 9 Validation
  const extendedErrs = validateDsrExtendedSections(formData as DSRExtendedFormValues);
  if (extendedErrs.messages.length > 0) {
    errs.extended_sections = extendedErrs.messages[0];
    missingFields.push(...extendedErrs.messages);
  }

  // Section H - Optional Fields (Minimum 8 Characters)
  const sectionHFields = [
    { key: "today_work_summary", label: "Today Work Summary" },
    { key: "pending_work_details", label: "Pending Work Details" },
    { key: "reasons_for_delay", label: "Reasons for Delay" },
    { key: "additional_material_required", label: "Additional Material Required" },
    { key: "additional_labour_required", label: "Additional Labour Required" },
    { key: "tomorrow_priority_work", label: "Tomorrow Priority Work" },
    { key: "client_pm_remarks", label: "Client / PM Remarks" },
  ] as const;

  sectionHFields.forEach(({ key, label }) => {
    const value = String(formData[key] || "").trim();

    if (value.length > 0 && value.length < 8) {
      errs[key] = "Minimum 8 characters required";
      missingFields.push(`${label} (minimum 8 characters)`);
    }
  });

  // Update Errors
  setErrors(errs);

  // Form Notification
  if (missingFields.length > 0) {
      setFormNotification({ type: 'error', message: `Mandatory fields required: ${missingFields.join(', ')}`, fields: missingFields });
    }
  return Object.keys(errs).length === 0;
};

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormNotification(null);
    setHasAttemptedSubmit(true);
    if (!validate()) {
      return;
    }
    setIsLoading(true);
    const tid = toast.loading(photoFiles.length > 0 ? "Creating DSR with photo(s)..." : "Creating DSR...");
    try {
      // Create DSR with photo(s) and optional structured Sections 1, 8, 9, 4 & H
      const cleanLabour = (formData.labour_plans || []).filter((r) => r.labour_category?.trim());
      const cleanSafety = sanitizeSafetyChecklist(formData.safety_checklist);
      const cleanTomorrow = (formData.tomorrow_plans || []).filter((r) => r.activity_name?.trim());
      const payload: any = {
        ...formData,
        contractor_id: formData.contractor_id && formData.contractor_id > 0 ? formData.contractor_id : undefined,
        labour_plans: cleanLabour.length > 0 ? cleanLabour : undefined,
        safety_checklist: cleanSafety.length > 0 ? cleanSafety : undefined,
        tomorrow_plans: cleanTomorrow.length > 0 ? cleanTomorrow : undefined,
      };
      if (photoFiles.length > 0) {
        payload.photos = photoFiles;
      }
      await dsrService.createDsr(payload);

      toast.success(
        photoFiles.length > 0 ? "DSR entry created with photo(s)!" : "DSR entry created successfully!",
        { id: tid }
      );
      onSuccess();
    } catch (error: any) {
      console.error("DSR creation error:", error);
      const detail = formatApiDetail(error?.response?.data?.detail, error?.message || "Unknown error");
      toast.error(`Failed to create DSR: ${detail}`, { id: tid });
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
      title="New DSR Entry"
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
            form="dsr-form"
            type="submit"
            disabled={isLoading}
            className={`h-10 px-8 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all font-inter whitespace-nowrap inline-flex items-center justify-center gap-2 ${isLoading ? 'opacity-70 cursor-not-allowed' : 'active:scale-95'}`}
          >
            {isLoading ? "Saving..." : "Save DSR Entry"}
          </button>
        </>
      }
    >
      {/* Top-right floating toast */}
      {formNotification && (
        <div
          style={{
            position: 'fixed',
            top: '18px',
            right: '18px',
            zIndex: 99999,
            minWidth: '260px',
            maxWidth: '380px',
            animation: 'slideDownIn 0.32s cubic-bezier(0.16,1,0.3,1)',
          }}
        >
          <style>{`
            @keyframes slideDownIn {
              from { opacity: 0; transform: translateY(-16px); }
              to   { opacity: 1; transform: translateY(0); }
            }
          `}</style>
          <div
            className="bg-white rounded-2xl flex items-start gap-3 px-4 py-3.5"
            style={{ boxShadow: '0 4px 24px rgba(0,0,0,0.13)', border: '1px solid #f1f5f9' }}
          >
            <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${formNotification.type === 'error' ? 'bg-red-500' : 'bg-emerald-500'
              }`}>
              <span className="text-white text-xs font-bold">{formNotification.type === 'error' ? '×' : '✓'}</span>
            </div>
            <p className="text-sm font-semibold text-slate-800 flex-1 leading-snug">
              {formNotification.type === 'error'
                ? `Mandatory fields required: ${(formNotification.fields || []).join(', ')}`
                : formNotification.message}
            </p>
            <button type="button" onClick={() => setFormNotification(null)} className="text-slate-300 hover:text-slate-500 text-base leading-none ml-1 mt-0.5">×</button>
          </div>
        </div>
      )}
      <form id="dsr-form" onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Inline Validation Error Banner */}
        {formNotification && formNotification.type === 'error' && (
          <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200">
            <svg className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-red-600">Validation Error</p>
              <p className="text-xs text-red-500 mt-0.5">Mandatory fields required: {(formNotification.fields || []).join(', ')}</p>
            </div>
            <button type="button" onClick={() => setFormNotification(null)} className="text-red-300 hover:text-red-500 text-base leading-none">×</button>
          </div>
        )}

        {/* Basic Info */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="mb-4 bg-slate-50/90 border-b border-slate-200 -mx-5 -mt-5 px-5 py-3.5 rounded-t-2xl">
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight border-l-4 border-primary pl-2.5">Basic Information</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={labelClasses}>Project <span className="text-rose-500 font-extrabold">*</span></label>
              <select name="project_id" value={formData.project_id} onChange={handleChange} className={inputClasses(errors.project_id)}>
                {projects.map(p => (
                  <option key={p.id} value={p.id}>{p.project_name || p.name}</option>
                ))}
              </select>
            </div>
            <div className="relative font-inter">
              <label className={labelClasses}>Task</label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setTaskDropdownOpen(o => !o)}
                  className={`w-full flex items-center justify-between px-4 py-2.5 bg-white rounded-xl text-sm font-inter transition-all ${taskDropdownOpen
                    ? 'border-2 border-primary ring-4 ring-primary/10'
                    : 'border border-slate-200 hover:border-slate-300'
                    }`}
                >
                  <span className={formData.task_id ? 'text-slate-800 font-medium' : 'text-slate-400'}>
                    {formData.task_id
                      ? (() => { const t = tasks.find((t: any) => Number(t.id) === Number(formData.task_id)); return t ? (t.task_name || t.title) : `Task #${formData.task_id}`; })()
                      : '-- Select Task --'}
                  </span>
                  <svg
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${taskDropdownOpen ? 'rotate-180' : ''
                      }`}
                    fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {/* Dropdown panel */}
                {taskDropdownOpen && (
                  <div
                    className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden"
                    style={{ boxShadow: '0 8px 30px rgba(0,0,0,0.12)' }}
                  >
                    <div className="px-4 py-2 border-b border-slate-100 bg-slate-50">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Project Tasks</span>
                    </div>
                    <div className="max-h-48 overflow-y-auto">
                      <button
                        type="button"
                        onClick={() => { setFormData(prev => ({ ...prev, task_id: 0 })); setTaskDropdownOpen(false); }}
                        className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${!formData.task_id
                          ? 'bg-primary/5 text-primary font-semibold'
                          : 'text-slate-400 hover:bg-slate-50'
                          }`}
                      >
                        -- Select Task --
                      </button>
                      {tasks.length === 0 && (
                        <div className="px-4 py-3 text-xs text-slate-400 text-center">No tasks available</div>
                      )}
                      {tasks.map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => { setFormData(prev => ({ ...prev, task_id: t.id })); setTaskDropdownOpen(false); }}
                          className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center gap-3 ${Number(formData.task_id) === Number(t.id)
                            ? 'bg-primary/5 text-primary font-semibold'
                            : 'text-slate-700 hover:bg-slate-50 font-medium'
                            }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-primary/40 flex-shrink-0"></span>
                          <span className="truncate">{t.task_name || t.title || `Task #${t.id}`}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Click-outside overlay */}
                {taskDropdownOpen && (
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setTaskDropdownOpen(false)}
                  />
                )}
              </div>
            </div>
            <div>
              <label className={labelClasses}>Report Date <span className="text-rose-500 font-extrabold">*</span></label>
              <input type="date" name="report_date" max={new Date().toISOString().split("T")[0]} value={formData.report_date} onChange={handleChange} className={inputClasses(errors.report_date)} />
              {errors.report_date && <p className="text-[10px] font-bold text-red-500 uppercase tracking-wider mt-1 ml-0.5">Required</p>}
            </div>
            <div>
              <label className={labelClasses}>Site Location</label>
              <input type="text" name="site_location" value={formData.site_location} onChange={handleChange} placeholder="e.g. Pune Site A - Phase 1" className={inputClasses(errors.site_location)} />
              {errors.site_location && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.site_location}</p>}
            </div>
            <div>
              <label className={labelClasses}>Contractor</label>
              {contractors.length > 0 ? (
                <select
                  name="contractor_id"
                  value={formData.contractor_id || ""}
                  onChange={(e) => setFormData(prev => ({ ...prev, contractor_id: e.target.value ? Number(e.target.value) : 0 }))}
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
                  value={formData.contractor_id ? `Contractor #${formData.contractor_id}` : "Optional (No Contractors)"}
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
                  onChange={(e) => setFormData((prev) => ({ ...prev, latitude: e.target.value === "" ? undefined : Number(e.target.value) }))}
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
                  onChange={(e) => setFormData((prev) => ({ ...prev, longitude: e.target.value === "" ? undefined : Number(e.target.value) }))}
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
                value={formData.work_done}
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
                <p className="text-[11px] font-bold text-rose-600 mt-1 ml-0.5">
                  {errors.work_done || `Work Done must be at least ${MIN_DSR_WORK_DONE_CHARS} characters.`}
                </p>
              )}
            </div>
            <div>
              <label className={labelClasses}>Work Planned</label>
              <textarea name="work_planned" value={formData.work_planned} onChange={handleChange} placeholder="Describe work planned for tomorrow..." rows={2} className={`${inputClasses(errors.work_planned)} resize-none`} />
            </div>
          </div>
        </div>

        {/* Resources */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="mb-4 bg-slate-50/90 border-b border-slate-200 -mx-5 -mt-5 px-5 py-3.5 rounded-t-2xl">
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight border-l-4 border-primary pl-2.5">Resources Used</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className={labelClasses}>Machinery Used</label>
              <input type="text" name="machinery_used" value={formData.machinery_used} onChange={handleChange} placeholder="e.g. 2 Excavators, 1 Crane" className={inputClasses(errors.machinery_used)} />
              {errors.machinery_used && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.machinery_used}</p>}
            </div>
            <div>
              <label className={labelClasses}>Material Received</label>
              <textarea name="material_received" value={formData.material_received} onChange={handleChange} placeholder="Details of materials received today" rows={2} className={`${inputClasses(errors.material_received)} resize-none`} />
              {errors.material_received && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.material_received}</p>}
            </div>
            <div>
              <label className={labelClasses}>Material Used</label>
              <textarea name="material_used" value={formData.material_used} onChange={handleChange} placeholder="Details of materials consumed today" rows={2} className={`${inputClasses(errors.material_used)} resize-none`} />
              {errors.material_used && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.material_used}</p>}
            </div>
          </div>
        </div>

        {/* Issues & Observations */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="mb-4 bg-slate-50/90 border-b border-slate-200 -mx-5 -mt-5 px-5 py-3.5 rounded-t-2xl">
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight border-l-4 border-primary pl-2.5">Issues &amp; Observations</h3>
          </div>
          <div className="space-y-4">
            <div>
              <label className={labelClasses}>Issues</label>
              <textarea name="issues" value={formData.issues} onChange={handleChange} placeholder="Report any issues or delays..." rows={2} className={`${inputClasses(errors.issues)} resize-none`} />
              {errors.issues && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.issues}</p>}
            </div>
            <div>
              <label className={labelClasses}>Safety Observations</label>
              <textarea name="safety_observations" value={formData.safety_observations} onChange={handleChange} placeholder="Any safety concerns or observations..." rows={2} className={`${inputClasses(errors.safety_observations)} resize-none`} />
              {errors.safety_observations && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.safety_observations}</p>}
            </div>
            <div>
              <label className={labelClasses}>Remarks</label>
              <textarea name="remarks" value={formData.remarks} onChange={handleChange} placeholder="Additional notes..." rows={2} className={`${inputClasses(errors.remarks)} resize-none`} />
              {errors.remarks && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1">{errors.remarks}</p>}
            </div>
          </div>
        </div>

        {/* Extended DPR Sections: Site Leadership & Shift, Labour Planning, Safety Checklist, Tomorrow Planning, Final H Remarks */}
        <DSRExtendedSections
          projectId={formData.project_id || projectId}
          values={formData as DSRExtendedFormValues}
          showValidationErrors={hasAttemptedSubmit}
          onScalarChange={(field, value) => setFormData((prev) => ({ ...prev, [field]: value }))}
          onLabourPlansChange={(plans) => setFormData((prev) => ({ ...prev, labour_plans: plans }))}
          onSafetyChecklistChange={(items) => setFormData((prev) => ({ ...prev, safety_checklist: items }))}
          onTomorrowPlansChange={(plans) => setFormData((prev) => ({ ...prev, tomorrow_plans: plans }))}
        />

        {/* Photos Upload (multipart/form-data photos) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="mb-4 bg-slate-50/90 border-b border-slate-200 -mx-5 -mt-5 px-5 py-3.5 rounded-t-2xl flex items-center justify-between">
            <h3 className="text-base font-extrabold text-slate-900 tracking-tight border-l-4 border-primary pl-2.5">
              Site Photos ({photoFiles.length})
            </h3>
            {photoPreviews.length > 0 && (
              <button
                type="button"
                onClick={() => { setPhotoFiles([]); setPhotoPreviews([]); }}
                className="text-xs font-bold text-rose-500 hover:text-rose-600 transition-colors"
              >
                Clear All
              </button>
            )}
          </div>
          <div className="flex flex-col items-center justify-center">
            <input
              type="file"
              multiple
              ref={fileInputRef}
              className="hidden"
              accept="image/*"
              onChange={(e) => {
                const selected = Array.from(e.target.files || []);
                if (selected.length > 0) {
                  setPhotoFiles((prev) => [...prev, ...selected]);
                  selected.forEach((file) => {
                    const reader = new FileReader();
                    reader.onloadend = () => {
                      if (reader.result) {
                        setPhotoPreviews((prev) => [...prev, reader.result as string]);
                      }
                    };
                    reader.readAsDataURL(file);
                  });
                }
                e.target.value = "";
              }}
            />
            {photoPreviews.length > 0 ? (
              <div className="w-full space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {photoPreviews.map((src, idx) => (
                    <div key={idx} className="relative aspect-video rounded-xl overflow-hidden border border-slate-200 shadow-sm group">
                      <img src={src} alt={`Site ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoFiles((prev) => prev.filter((_, i) => i !== idx));
                          setPhotoPreviews((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        className="absolute top-1.5 right-1.5 p-1 bg-black/60 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                        title="Remove photo"
                      >
                        <XIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all"
                >
                  + Add More Photos
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => fileInputRef.current?.click()} className="w-full py-10 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center gap-3 bg-slate-50/50 hover:bg-slate-50 hover:border-primary/50 transition-all group">
                <div className="p-3.5 bg-white rounded-full shadow-sm text-slate-400 group-hover:text-primary group-hover:scale-110 transition-all">
                  <Upload className="w-7 h-7" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-bold text-slate-600">Upload Site Progress Photo(s)</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Select one or multiple images (multipart field: photos)</p>
                </div>
              </button>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
};

export default NewDSREntryModal;
