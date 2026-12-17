import React, { useState, useEffect } from "react";
import Modal from "../../../components/common/Modal";
import { Building2 } from "lucide-react";
import { CustomSelect } from "../../../components/common/CustomDropdown";
import { projectService } from "../../../services/projectService";
import { normalizeEquipmentCostUnit } from "../../../services/equipmentService";
import { formatApiDetail } from "../../../utils/apiError";

interface EquipmentFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (formData: any) => Promise<void>;
    initialData?: any;
    selectedProjectId?: number | null;
    isViewOnly?: boolean;
    projects?: any[];
}

const conditionDisplay: Record<string, string> = {
    'GOOD': 'GOOD',
    'REPAIR': 'REPAIR',
    'DAMAGED': 'DAMAGED',
    'MAINTENANCE': 'MAINTENANCE',
};

const getEquipmentSaveErrorMessage = (error: unknown) => {
    const fallback = "Unable to save equipment. Please check the entered values and try again.";
    const responseData = (error as { response?: { data?: unknown } } | null)?.response?.data;
    const data = responseData && typeof responseData === "object"
        ? responseData as Record<string, unknown>
        : undefined;
    const detail = data?.detail;
    let message = "";

    if (typeof detail === "string") {
        message = detail;
    } else if (Array.isArray(detail)) {
        message = formatApiDetail(detail, "");
    } else if (detail && typeof detail === "object") {
        const detailData = detail as Record<string, unknown>;
        const detailMessage = detailData.message || detailData.msg || detailData.error;
        if (typeof detailMessage === "string") message = detailMessage;
    }

    if (!message && typeof data?.message === "string") message = data.message;
    const normalized = message.toLowerCase();

    if (normalized.includes("equipment code") && /(already exists|duplicate|already used|in use|unique)/.test(normalized)) {
        return "This equipment code is already in use. Please enter a different code.";
    }
    if (normalized.includes("equipment code") && /(invalid|format|pattern)/.test(normalized)) {
        return "Invalid Equipment Code. Use letters, numbers, underscores, or hyphens.";
    }
    if (message.trim() && !/(internal server error|traceback|stack trace)/i.test(message)) {
        return message;
    }
    return fallback;
};

const EquipmentFormModal: React.FC<EquipmentFormModalProps> = ({ isOpen, onClose, onSave, initialData, selectedProjectId, isViewOnly, projects: propProjects }) => {
    const [formData, setFormData] = useState<any>({});
    const [isSaving, setIsSaving] = useState(false);
    const [projects, setProjects] = useState<any[]>(propProjects || []);
    const [formNotification, setFormNotification] = useState<{ type: 'error' | 'success', message?: string, fields?: string[] } | null>(null);

    const clearValidationField = (fieldLabel: string, isValid: boolean) => {
        if (!isValid || !formNotification) return;
        setFormNotification(prev => {
            if (!prev) return null;
            const remainingFields = (prev.fields || []).filter(f => f !== fieldLabel);
            if (prev.fields && remainingFields.length > 0) {
                return { ...prev, fields: remainingFields };
            }
            if (!prev.fields && fieldLabel === "Equipment Code" && prev.message) {
                return null;
            }
            return remainingFields.length > 0 ? { ...prev, fields: remainingFields } : null;
        });
    };

    useEffect(() => {
        if (propProjects && propProjects.length > 0) {
            setProjects(propProjects);
        }
    }, [propProjects]);

    useEffect(() => {
        if (isOpen) {
            // If adding new equipment, default the project_id to the currently selected project
            const rawUnit = String(initialData?.cost_unit || initialData?.unit || initialData?.rental_cost_unit || '').toUpperCase();
            const normalizedUnit = normalizeEquipmentCostUnit(rawUnit);
            const defaultData = initialData && Object.keys(initialData).length > 0
                ? {
                    ...initialData,
                    cost_unit: normalizedUnit,
                    unit: normalizedUnit,
                  }
                : {
                    project_id: selectedProjectId || undefined,
                    cost_unit: 'PER_MONTH',
                    unit: 'PER_MONTH',
                  };
            setFormData(defaultData);
            setFormNotification(null);

            if (!propProjects || propProjects.length === 0) {
                const fetchProjects = async () => {
                    try {
                        const res = await projectService.getProjects(100, 0);
                        const projectsList = Array.isArray(res) ? res : (res.items || res.data || []);
                        setProjects(projectsList);
                    } catch (err) {
                        console.error("Failed to fetch projects", err);
                    }
                };
                fetchProjects();
            }
        }
    }, [isOpen, initialData, selectedProjectId, propProjects]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isViewOnly) return;

        const missingFields: string[] = [];
        if (!formData.equipment_name?.trim()) missingFields.push("Equipment Name");
        if (!formData.equipment_code?.trim()) missingFields.push("Equipment Code");
        if (!formData.operator_name?.trim()) missingFields.push("Operator Name");
        if (!formData.condition) missingFields.push("Condition");
        if (formData.rental_cost === undefined || formData.rental_cost === null || formData.rental_cost === '') missingFields.push("Rental Cost");
        if (!formData.maintenance_date) missingFields.push("Maintenance Date");

        if (missingFields.length > 0) {
            setFormNotification({ type: 'error', fields: missingFields });
            return;
        }

        const eqCode = (formData.equipment_code || '').trim();
        if (eqCode && !/^[A-Za-z0-9_-]+$/.test(eqCode)) {
            setFormNotification({
                type: 'error',
                message: "Invalid Equipment Code. Please enter a valid format"
            });
            return;
        }

        setIsSaving(true);
        setFormNotification(null);
        try {
            const selectedUnit = normalizeEquipmentCostUnit(formData.cost_unit || formData.unit);
        await onSave({
            ...formData,
            cost_unit: selectedUnit,
            unit: selectedUnit,
        });
            onClose();
        } catch (error: any) {
            setFormNotification({ type: 'error', message: getEquipmentSaveErrorMessage(error) });
        } finally {
            setIsSaving(false);
        }
    };

    const modalFooter = (
        <div className="flex justify-end gap-3 mt-2">
            <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50"
            >
                {isViewOnly ? "Close" : "Cancel"}
            </button>
            {!isViewOnly && (
                <button
                    form="equipment-form"
                    type="submit"
                    disabled={isSaving}
                    className={`px-8 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all flex items-center gap-2 ${isSaving ? 'opacity-70 cursor-not-allowed' : 'active:scale-95'}`}
                >
                    {isSaving ? "Saving..." : (formData.id ? "Save Changes" : "Save Equipment")}
                </button>
            )}
        </div>
    );

    const labelClasses = "block text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 ml-1";
    const inputClasses = `w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${isViewOnly ? 'opacity-70 bg-slate-50 pointer-events-none' : 'focus:ring-primary/20 focus:border-primary'}`;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={isViewOnly ? "View Equipment" : formData.id ? "Edit Equipment" : "Add Equipment"} maxWidth="max-w-3xl" footer={modalFooter}>

            <form id="equipment-form" onSubmit={handleSubmit} noValidate className="p-2 sm:p-4 font-inter space-y-6">
                {/* Inline Validation Error Banner */}
                {formNotification && formNotification.type === 'error' && (
                    <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 mb-4">
                        <svg className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                        </svg>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-red-600">Validation Error</p>
                            <p className="text-xs text-red-500 mt-0.5">{formNotification.fields ? `Mandatory fields required: ${formNotification.fields.join(', ')}` : formNotification.message}</p>
                        </div>
                        <button type="button" onClick={() => setFormNotification(null)} className="text-red-300 hover:text-red-500 text-base leading-none">×</button>
                    </div>
                )}
                <div className="bg-blue-50/50 p-5 rounded-2xl border border-blue-200 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-primary" />
                            <h3 className="text-sm font-bold text-primary">{formData.id ? "Change Assigned Project" : "Assign to project"}</h3>
                        </div>
                    </div>
                    <div className="ml-6">
                        <label className={labelClasses}>ASSIGNED PROJECT <span className="text-slate-400 font-normal lowercase text-[10px]">(optional for global)</span></label>
                        {isViewOnly ? (
                            <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700">
                                {projects.find(p => Number(p.id) === Number(formData.project_id))?.project_name || projects.find(p => Number(p.id) === Number(formData.project_id))?.name || (formData.project_id ? `Project ${formData.project_id}` : 'Global Asset')}
                            </div>
                        ) : (
                            <CustomSelect
                                value={formData.project_id || ''}
                                onChange={(val) => setFormData({ ...formData, project_id: val ? Number(val) : undefined })}
                                options={[
                                    { id: '', label: '-- Global / Unassigned --' },
                                    ...projects.map(p => ({
                                        id: p.id,
                                        label: p.project_name || p.name || `Project ${p.id}`
                                    }))
                                ]}
                                placeholder="-- Global / Unassigned --"
                                searchable={projects.length > 5}
                                maxHeight="max-h-48"
                            />
                        )}
                    </div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-800 mb-4 border-b border-slate-50 pb-2">Equipment Details</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className={labelClasses}>Equipment Name <span className="text-rose-500">*</span></label>
                            <input type="text" required maxLength={100} placeholder="Enter equipment name (e.g. Excavator, Crane)" value={formData.equipment_name || ''} onChange={(e) => { const val = e.target.value; setFormData({ ...formData, equipment_name: val }); clearValidationField("Equipment Name", Boolean(val.trim())); }} className={`${inputClasses} ${formNotification?.fields?.includes("Equipment Name") ? "!border-rose-500 !bg-rose-50" : ""}`} />
                            {formNotification?.fields?.includes("Equipment Name") && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">REQUIRED</p>}
                        </div>
                        <div>
                            <label className={labelClasses}>Equipment Code <span className="text-rose-500">*</span></label>
                            <input type="text" required placeholder="e.g. EQ-0027" value={formData.equipment_code || ''} onChange={(e) => { const val = e.target.value; setFormData({ ...formData, equipment_code: val }); clearValidationField("Equipment Code", Boolean(val.trim()) && /^[A-Za-z0-9_-]+$/.test(val.trim())); }} className={`${inputClasses} ${formNotification?.fields?.includes("Equipment Code") ? "!border-rose-500 !bg-rose-50" : ""}`} />
                            {formNotification?.fields?.includes("Equipment Code") && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">REQUIRED</p>}
                        </div>
                        <div>
                            <label className={labelClasses}>Operator Name <span className="text-rose-500">*</span></label>
                            <input type="text" required placeholder="Enter operator name" value={formData.operator_name || ''} onChange={(e) => { const val = e.target.value; setFormData({ ...formData, operator_name: val }); clearValidationField("Operator Name", Boolean(val.trim())); }} className={`${inputClasses} ${formNotification?.fields?.includes("Operator Name") ? "!border-rose-500 !bg-rose-50" : ""}`} />
                            {formNotification?.fields?.includes("Operator Name") && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">REQUIRED</p>}
                        </div>
                        <div>
                            <label className={labelClasses}>Condition <span className="text-rose-500">*</span></label>
                            <select required value={formData.condition || ''} onChange={(e) => { const val = e.target.value; setFormData({ ...formData, condition: val }); clearValidationField("Condition", Boolean(val)); }} className={`${inputClasses} ${formNotification?.fields?.includes("Condition") ? "!border-rose-500 !bg-rose-50" : ""}`}>
                                <option value="">Select condition</option>
                                {Object.keys(conditionDisplay).map(k => <option key={k} value={k}>{conditionDisplay[k]}</option>)}
                            </select>
                            {formNotification?.fields?.includes("Condition") && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">REQUIRED</p>}
                        </div>

                        <div className="flex gap-2">
                            <div className="flex-1">
                                <label className={labelClasses}>Rental Cost (₹) <span className="text-rose-500">*</span></label>
                                <input type="number" min="0" required placeholder="0.00" value={formData.rental_cost ?? ''} onChange={(e) => { const raw = e.target.value; const val = raw === '' ? '' : Number(raw); setFormData({ ...formData, rental_cost: val }); clearValidationField("Rental Cost", raw !== '' && !isNaN(Number(raw)) && Number(raw) >= 0); }} className={`${inputClasses} ${formNotification?.fields?.includes("Rental Cost") ? "!border-rose-500 !bg-rose-50" : ""}`} />
                                {formNotification?.fields?.includes("Rental Cost") && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">REQUIRED</p>}
                            </div>
                            <div className="w-[140px]">
                                <label className={labelClasses}>Unit</label>
                                <select
                                    value={normalizeEquipmentCostUnit(formData.cost_unit || formData.unit)}
                                    onChange={(e) => setFormData({ ...formData, cost_unit: e.target.value, unit: e.target.value })}
                                    className={inputClasses}
                                >
                                    <option value="PER_MONTH">Per Month</option>
                                    <option value="PER_DAY">Per Day</option>
                                    <option value="PER_WEEK">Per Week</option>
                                    <option value="PER_HOUR">Per Hour</option>
                                    <option value="LUMP_SUM">Lump Sum</option>
                                </select>
                            </div>
                        </div>
                        <div>
                            <label className={labelClasses}>Maintenance Date <span className="text-rose-500">*</span></label>
                            <input type="date" required value={formData.maintenance_date || ''} onChange={(e) => { const val = e.target.value; setFormData({ ...formData, maintenance_date: val }); clearValidationField("Maintenance Date", Boolean(val)); }} className={`${inputClasses} ${formNotification?.fields?.includes("Maintenance Date") ? "!border-rose-500 !bg-rose-50" : ""}`} />
                            {formNotification?.fields?.includes("Maintenance Date") && <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">REQUIRED</p>}
                        </div>
                    </div>
                </div>
            </form>
        </Modal>
    );
};

export default EquipmentFormModal;
