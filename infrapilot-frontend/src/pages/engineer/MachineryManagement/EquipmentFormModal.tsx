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
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [submitError, setSubmitError] = useState<string | null>(null);

    const clearValidationField = (fieldKey: string, isValid: boolean) => {
        if (!isValid) return;
        setFieldErrors(prev => {
            if (!prev[fieldKey]) return prev;
            const next = { ...prev };
            delete next[fieldKey];
            return next;
        });
        if (fieldKey === "equipment_code") setSubmitError(null);
    };

    const getDefaultFormData = () => ({
        project_id: selectedProjectId || undefined,
        cost_unit: 'PER_MONTH',
        unit: 'PER_MONTH',
    });

    const handleClose = () => {
        setFormData(getDefaultFormData());
        setFieldErrors({});
        setSubmitError(null);
        onClose();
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
            setFieldErrors({});
            setSubmitError(null);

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
        } else {
            setFormData({});
            setFieldErrors({});
            setSubmitError(null);
        }
    }, [isOpen, initialData, selectedProjectId, propProjects]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isViewOnly) return;

        const nextErrors: Record<string, string> = {};
        if (!formData.equipment_name?.trim()) nextErrors.equipment_name = "Equipment Name is required";
        const eqCode = (formData.equipment_code || '').trim();
        if (!eqCode) {
            nextErrors.equipment_code = "Equipment Code is required";
        } else if (!/^[A-Za-z0-9_-]+$/.test(eqCode)) {
            nextErrors.equipment_code = "Invalid Equipment Code. Use letters, numbers, underscores, or hyphens.";
        }
        if (!formData.operator_name?.trim()) nextErrors.operator_name = "Operator Name is required";
        if (!formData.condition) nextErrors.condition = "Condition is required";
        if (formData.rental_cost === undefined || formData.rental_cost === null || formData.rental_cost === '' || Number(formData.rental_cost) < 0) {
            nextErrors.rental_cost = "Rental Cost is required";
        }
        if (!formData.maintenance_date) nextErrors.maintenance_date = "Maintenance Date is required";

        if (Object.keys(nextErrors).length > 0) {
            setFieldErrors(nextErrors);
            return;
        }

        setIsSaving(true);
        setFieldErrors({});
        setSubmitError(null);
        try {
            const selectedUnit = normalizeEquipmentCostUnit(formData.cost_unit || formData.unit);
            await onSave({
                ...formData,
                cost_unit: selectedUnit,
                unit: selectedUnit,
            });
            handleClose();
        } catch (error: any) {
            const msg = getEquipmentSaveErrorMessage(error);
            if (msg.toLowerCase().includes("equipment code")) {
                setFieldErrors(prev => ({ ...prev, equipment_code: msg }));
            } else {
                setSubmitError(msg);
            }
        } finally {
            setIsSaving(false);
        }
    };

    const modalFooter = (
        <div className="flex justify-end gap-3 mt-2">
            <button
                type="button"
                onClick={handleClose}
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
        <Modal isOpen={isOpen} onClose={handleClose} title={isViewOnly ? "View Equipment" : formData.id ? "Edit Equipment" : "Add Equipment"} maxWidth="max-w-3xl" footer={modalFooter}>

            <form id="equipment-form" onSubmit={handleSubmit} noValidate className="p-2 sm:p-4 font-inter space-y-6">
                {submitError && (
                    <p className="text-xs font-semibold text-rose-600 px-1">{submitError}</p>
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
                            <input type="text" required maxLength={100} placeholder="Enter equipment name (e.g. Excavator, Crane)" value={formData.equipment_name || ''} onChange={(e) => { const val = e.target.value; setFormData({ ...formData, equipment_name: val }); clearValidationField("equipment_name", Boolean(val.trim())); }} className={`${inputClasses} ${fieldErrors.equipment_name ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                            {fieldErrors.equipment_name && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{fieldErrors.equipment_name}</p>}
                        </div>
                        <div>
                            <label className={labelClasses}>Equipment Code <span className="text-rose-500">*</span></label>
                            <input type="text" required placeholder="e.g. EQ-0027" value={formData.equipment_code || ''} onChange={(e) => { const val = e.target.value; setFormData({ ...formData, equipment_code: val }); clearValidationField("equipment_code", Boolean(val.trim()) && /^[A-Za-z0-9_-]+$/.test(val.trim())); }} className={`${inputClasses} ${fieldErrors.equipment_code ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                            {fieldErrors.equipment_code && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{fieldErrors.equipment_code}</p>}
                        </div>
                        <div>
                            <label className={labelClasses}>Operator Name <span className="text-rose-500">*</span></label>
                            <input type="text" required placeholder="Enter operator name" value={formData.operator_name || ''} onChange={(e) => { const val = e.target.value; setFormData({ ...formData, operator_name: val }); clearValidationField("operator_name", Boolean(val.trim())); }} className={`${inputClasses} ${fieldErrors.operator_name ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                            {fieldErrors.operator_name && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{fieldErrors.operator_name}</p>}
                        </div>
                        <div>
                            <label className={labelClasses}>Condition <span className="text-rose-500">*</span></label>
                            <CustomSelect
                                value={formData.condition || ''}
                                onChange={(val) => {
                                    const next = String(val ?? '');
                                    setFormData({ ...formData, condition: next });
                                    clearValidationField("condition", Boolean(next));
                                }}
                                options={[
                                    { id: '', label: 'Select condition' },
                                    ...Object.keys(conditionDisplay).map(k => ({ id: k, label: conditionDisplay[k] }))
                                ]}
                                placeholder="Select condition"
                                disabled={isViewOnly}
                                error={Boolean(fieldErrors.condition)}
                                searchable={false}
                                maxHeight="max-h-48"
                            />
                            {fieldErrors.condition && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{fieldErrors.condition}</p>}
                        </div>

                        <div className="flex gap-2">
                            <div className="flex-1">
                                <label className={labelClasses}>Rental Cost (₹) <span className="text-rose-500">*</span></label>
                                <input type="number" min="0" required placeholder="0.00" value={formData.rental_cost ?? ''} onChange={(e) => { const raw = e.target.value; const val = raw === '' ? '' : Number(raw); setFormData({ ...formData, rental_cost: val }); clearValidationField("rental_cost", raw !== '' && !isNaN(Number(raw)) && Number(raw) >= 0); }} className={`${inputClasses} ${fieldErrors.rental_cost ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                                {fieldErrors.rental_cost && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{fieldErrors.rental_cost}</p>}
                            </div>
                            <div className="w-[150px]">
                                <label className={labelClasses}>Unit</label>
                                <CustomSelect
                                    value={normalizeEquipmentCostUnit(formData.cost_unit || formData.unit)}
                                    onChange={(val) => setFormData({ ...formData, cost_unit: String(val), unit: String(val) })}
                                    options={[
                                        { id: 'PER_MONTH', label: 'Per Month' },
                                        { id: 'PER_DAY', label: 'Per Day' },
                                        { id: 'PER_WEEK', label: 'Per Week' },
                                        { id: 'PER_HOUR', label: 'Per Hour' },
                                        { id: 'LUMP_SUM', label: 'Lump Sum' },
                                    ]}
                                    disabled={isViewOnly}
                                    searchable={false}
                                    maxHeight="max-h-48"
                                />
                            </div>
                        </div>
                        <div>
                            <label className={labelClasses}>Maintenance Date <span className="text-rose-500">*</span></label>
                            <input type="date" required value={formData.maintenance_date || ''} onChange={(e) => { const val = e.target.value; setFormData({ ...formData, maintenance_date: val }); clearValidationField("maintenance_date", Boolean(val)); }} className={`${inputClasses} ${fieldErrors.maintenance_date ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                            {fieldErrors.maintenance_date && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{fieldErrors.maintenance_date}</p>}
                        </div>
                    </div>
                </div>
            </form>
        </Modal>
    );
};

export default EquipmentFormModal;
