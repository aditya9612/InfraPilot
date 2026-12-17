import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type {
    Equipment, UsageReport, MaintenanceAlert, EquipmentAlert, CostReport, RentalItem,
    UtilizationReport, AvailabilityReport, MaintenanceItem
} from "../../../services/equipmentService";
import { equipmentService, normalizeEquipmentCostUnit } from "../../../services/equipmentService";
import toast from "react-hot-toast";
import PageTransition from "../../../components/common/PageTransition";
import Pagination from "../../../components/common/Pagination";
import Navbar from "../../../components/common/Navbar";

import {
    Search, Plus, Edit2, Eye, Activity, ArrowRightLeft,
    Trash2, Link2, Wrench, FileText, History, RefreshCcw, Download, ShieldCheck, Check,
    RotateCcw
} from "lucide-react";
import Modal from "../../../components/common/Modal";
import { CustomSelect } from "../../../components/common/CustomDropdown";
import ConfirmModal from "../../../components/common/ConfirmModal";
import { parseNonNegativeInput } from "../../../utils/numberInput";

const conditionDisplay: Record<string, string> = {
    'GOOD': 'GOOD',
    'REPAIR': 'REPAIR',
    'DAMAGED': 'DAMAGED',
    'MAINTENANCE': 'MAINTENANCE',
};

interface EquipmentFormModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (formData: any) => Promise<void>;
    initialData?: any;
    selectedProjectId?: number | null;
    isViewOnly?: boolean;
    hideStatus?: boolean;
    projects?: any[];
}

const EquipmentFormModal: React.FC<EquipmentFormModalProps> = ({ isOpen, onClose, onSave, initialData, selectedProjectId, isViewOnly, hideStatus, projects = [] }) => {
    const [formData, setFormData] = useState<any>({});
    const [isSaving, setIsSaving] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [formError, setFormError] = useState<string | null>(null);
    const clearFieldError = (field: string) => {
        if (fieldErrors[field]) {
            setFieldErrors((prev) => {
                const next = { ...prev };
                delete next[field];
                return next;
            });
        }
        if (formError) setFormError(null);
    };
    const fieldErrorCls = (key: string) =>
        fieldErrors[key] ? "!border-rose-400 !bg-rose-50/40 focus:border-rose-500 focus:ring-rose-200" : "";
    useEffect(() => {
        if (isOpen) {
            const defaultData = initialData && Object.keys(initialData).length > 0
                ? { ...initialData }
                : { project_id: selectedProjectId || undefined };
            setFormData(defaultData);
            setFieldErrors({});
            setFormError(null);
        }
    }, [isOpen, initialData, selectedProjectId]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isViewOnly) return;

        const errors: Record<string, string> = {};
        const missingLabels: string[] = [];

        if (!String(formData.equipment_name || "").trim()) {
            errors.equipment_name = "Equipment Name is required";
            missingLabels.push("Equipment Name");
        }
        const eqCode = String(formData.equipment_code || "").trim();
        if (!eqCode) {
            errors.equipment_code = "Equipment Code is required";
            missingLabels.push("Equipment Code");
        } else if (!/^[A-Za-z0-9_-]+$/.test(eqCode)) {
            errors.equipment_code = "Use only letters, numbers, hyphens (-) or underscores (_)";
            missingLabels.push("Equipment Code");
        }
        if (!String(formData.operator_name || "").trim()) {
            errors.operator_name = "Operator Name is required";
            missingLabels.push("Operator Name");
        }
        if (!String(formData.condition || "").trim()) {
            errors.condition = "Condition is required";
            missingLabels.push("Condition");
        }
        if (
            formData.rental_cost === undefined ||
            formData.rental_cost === null ||
            formData.rental_cost === "" ||
            isNaN(Number(formData.rental_cost)) ||
            Number(formData.rental_cost) < 0
        ) {
            errors.rental_cost = "Valid Rental Cost is required";
            missingLabels.push("Rental Cost");
        }
        if (!String(formData.maintenance_date || "").trim()) {
            errors.maintenance_date = "Maintenance Date is required";
            missingLabels.push("Maintenance Date");
        }

        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            const msg = `Please fill all required fields: ${missingLabels.join(", ")}`;
            setFormError(msg);
            toast.error(msg, { id: "pm-equipment-validation" });
            return;
        }

        setFieldErrors({});
        setFormError(null);
        setIsSaving(true);
        try {
            await onSave({
                ...formData,
                equipment_name: String(formData.equipment_name).trim(),
                equipment_code: String(formData.equipment_code).trim(),
                operator_name: String(formData.operator_name).trim(),
                rental_cost: Number(formData.rental_cost),
            });
            onClose();

        } catch (err: any) {
            setFormError(err?.message || "Failed to save equipment details");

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
                className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all disabled:opacity-50 ${
                    isViewOnly
                        ? "bg-primary hover:bg-blue-600 text-white shadow-lg shadow-primary/20"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200"
                }`}
            >
                {isViewOnly ? "Close" : "Cancel"}
            </button>
            {!isViewOnly && (
                <button
                    form="pm-equipment-form"
                    type="submit"
                    disabled={isSaving}
                    className={`px-8 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all flex items-center gap-2 ${isSaving ? 'opacity-70 cursor-not-allowed' : 'active:scale-95'}`}
                >
                    {isSaving ? "Saving..." : (formData.id ? "Save Changes" : "Add Equipment")}
                </button>
            )}
        </div>
    );

    const labelClasses = "block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5 ml-1";
    const inputClasses = `w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${isViewOnly ? 'border-transparent bg-slate-50 text-slate-700 font-medium pointer-events-none appearance-none' : 'focus:ring-primary/20 focus:border-primary'}`;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={isViewOnly ? "View Equipment" : formData.id ? "Edit Equipment" : "Add Equipment"} maxWidth="max-w-3xl" footer={modalFooter}>
            <form id="pm-equipment-form" noValidate onSubmit={handleSubmit} className="p-2 sm:p-4 font-inter space-y-4">
                {formError && !isViewOnly && (
                    <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                        {formError}
                    </div>
                )}


                <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-800 mb-4 border-b border-slate-50 pb-2">Equipment Details</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className={labelClasses}>Equipment Name {!isViewOnly && <span className="text-rose-500">*</span>}</label>
                            <input type="text" placeholder="Enter equipment name (e.g. Excavator, Crane)" value={formData.equipment_name || ''} onChange={(e) => { setFormData({ ...formData, equipment_name: e.target.value }); clearFieldError('equipment_name'); }} className={`${inputClasses} ${fieldErrorCls('equipment_name')}`} />
                            {fieldErrors.equipment_name && <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{fieldErrors.equipment_name}</p>}
                        </div>
                        <div>
                            <label className={labelClasses}>Assigned Project (Optional)</label>
                            {isViewOnly ? (
                                <input type="text" readOnly value={projects.find(p => p.id === formData.project_id)?.project_name || projects.find(p => p.id === formData.project_id)?.name || "No Project (Unassigned)"} className={inputClasses} />
                            ) : (
                                <CustomSelect
                                    value={formData.project_id || ''}
                                    onChange={(val) => setFormData({ ...formData, project_id: val ? Number(val) : null })}
                                    options={[
                                        { id: '', label: 'No Project (Unassigned)' },
                                        ...projects.map(p => ({
                                            id: p.id,
                                            label: p.project_name || p.name || `Project ${p.id}`
                                        }))
                                    ]}
                                    placeholder="No Project (Unassigned)"
                                    searchable={projects.length > 5}
                                    maxHeight="max-h-48"
                                />
                            )}
                        </div>
                        <div>
                            <label className={labelClasses}>Equipment Code {!isViewOnly && <span className="text-rose-500">*</span>}</label>
                            <input type="text" placeholder="e.g. EQ-0027" value={formData.equipment_code || ''} onChange={(e) => { setFormData({ ...formData, equipment_code: e.target.value }); clearFieldError('equipment_code'); }} className={`${inputClasses} ${fieldErrorCls('equipment_code')}`} />
                            {fieldErrors.equipment_code && <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{fieldErrors.equipment_code}</p>}
                        </div>
                        <div>
                            <label className={labelClasses}>Operator Name {!isViewOnly && <span className="text-rose-500">*</span>}</label>
                            <input type="text" placeholder="Enter operator name" value={formData.operator_name || ''} onChange={(e) => { setFormData({ ...formData, operator_name: e.target.value }); clearFieldError('operator_name'); }} className={`${inputClasses} ${fieldErrorCls('operator_name')}`} />
                            {fieldErrors.operator_name && <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{fieldErrors.operator_name}</p>}
                        </div>
                        <div>
                            <label className={labelClasses}>Condition {!isViewOnly && <span className="text-rose-500">*</span>}</label>
                            {isViewOnly ? (
                                <input type="text" readOnly value={conditionDisplay[formData.condition as keyof typeof conditionDisplay] || formData.condition || '—'} className={inputClasses} />
                            ) : (
                                <select value={formData.condition || ''} onChange={(e) => { setFormData({ ...formData, condition: e.target.value }); clearFieldError('condition'); }} className={`${inputClasses} ${fieldErrorCls('condition')}`}>
                                    <option value="">Select condition</option>
                                    {Object.keys(conditionDisplay).map(k => <option key={k} value={k}>{conditionDisplay[k]}</option>)}
                                </select>
                            )}
                        </div>
                        {!hideStatus && (
                            <div>
                                <label className={labelClasses}>Status</label>
                                <input type="text" value={formData.status || ''} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className={inputClasses} />
                            </div>
                        )}
                        <div>
                            <label className={labelClasses}>Rental Cost (₹) {!isViewOnly && <span className="text-rose-500">*</span>}</label>
                            <input type="number" min="0" placeholder="0.00" value={formData.rental_cost ?? ''} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => { setFormData({ ...formData, rental_cost: parseNonNegativeInput(e) }); clearFieldError('rental_cost'); }} className={`${inputClasses} ${fieldErrorCls('rental_cost')}`} />
                            {fieldErrors.rental_cost && <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{fieldErrors.rental_cost}</p>}
                        </div>
                        <div>
                            <label className={labelClasses}>Maintenance Date {!isViewOnly && <span className="text-rose-500">*</span>}</label>
                            <input type={isViewOnly ? "text" : "date"} value={formData.maintenance_date || ''} onChange={(e) => { setFormData({ ...formData, maintenance_date: e.target.value }); clearFieldError('maintenance_date'); }} className={`${inputClasses} ${fieldErrorCls('maintenance_date')}`} />
                            {fieldErrors.maintenance_date && <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{fieldErrors.maintenance_date}</p>}
                        </div>
                    </div>
                </div>
            </form>
        </Modal>
    );
};

const conditionColors: Record<string, string> = {
    'GOOD': 'bg-emerald-500 text-white',
    'REPAIR': 'bg-orange-500 text-white',
    'DAMAGED': 'bg-red-500 text-white',
    'MAINTENANCE': 'bg-blue-500 text-white',
};

import { useProject } from "../../../context/ProjectContext";
import { projectService } from "../../../services/projectService";
import { boqService } from "../../../services/boqService";
import { userService } from "../../../services/userService";

const TABS = ["Dashboard", "Machinery & Equipment List", "Usage", "Transfer Equipment", "Maintenance", "Rental", "Reports & Alerts"];

const EquipmentRegistryPage = () => {
    const [searchParams] = useSearchParams();
    const { assignedProjects, isLoading: isProjectLoading } = useProject();

    const [localProjectId, setLocalProjectId] = useState<number | "">("");

    // Effective project ID for data fetching
    const effectiveProjectId = localProjectId === "" ? undefined : Number(localProjectId);

    const initialTab = (() => {
        const qTab = searchParams.get("tab")?.trim().toLowerCase();
        return TABS.find((t) => t.toLowerCase() === qTab) || TABS[0];
    })();
    const [activeTab, setActiveTab] = useState(initialTab);
    const [isLoading, setIsLoading] = useState(false);
    const [equipmentList, setEquipmentList] = useState<Equipment[]>([]);
    const [searchTerm, setSearchTerm] = useState(() => searchParams.get("search") || "");

    useEffect(() => {
        const qTab = searchParams.get("tab")?.trim().toLowerCase();
        if (qTab) {
            const matched = TABS.find((t) => t.toLowerCase() === qTab);
            if (matched) setActiveTab(matched);
        }
        const qSearch = searchParams.get("search");
        if (qSearch) setSearchTerm(qSearch);
    }, [searchParams]);
    const [showDeleted, setShowDeleted] = useState(false);
    const [isEquipmentModalOpen, setIsEquipmentModalOpen] = useState(false);
    const [, setIsModalLoading] = useState(false);
    const [formData, setFormData] = useState<any>({});
    const [currentPage, setCurrentPage] = useState(0);
    const PAGE_SIZE = 10;

    // Data States for Other Tabs
    const [usageReport, setUsageReport] = useState<UsageReport[]>([]);
    const [maintenanceAlerts, setMaintenanceAlerts] = useState<MaintenanceAlert[]>([]);
    const [kpiData, setKpiData] = useState<any>(null);
    const [rentalCostReport, setRentalCostReport] = useState<CostReport[]>([]);
    const [equipmentAlerts, setEquipmentAlerts] = useState<EquipmentAlert[]>([]);
    const [utilizationReport, setUtilizationReport] = useState<UtilizationReport[]>([]);
    const [availability, setAvailability] = useState<AvailabilityReport[]>([]);
    const [purchaseReport, setPurchaseReport] = useState<any[]>([]);
    const [conditionFilter, setConditionFilter] = useState("All");
    const [projects, setProjects] = useState<any[]>([]);
    const [clients, setClients] = useState<any[]>([]);
    const [boqItems, setBoqItems] = useState<any[]>([]);
    const [rentalBoqItems, setRentalBoqItems] = useState<any[]>([]);
    const [selectedEquipment, setSelectedEquipment] = useState<Equipment | null>(null);
    const [allocationStatus, setAllocationStatus] = useState<{ allocated: boolean, project_id: number | null }>({ allocated: false, project_id: null });
    const [isViewOnly, setIsViewOnly] = useState(false);
    const [isAllocateModalOpen, setIsAllocateModalOpen] = useState(false);
    const [isUsageModalOpen, setIsUsageModalOpen] = useState(false);
    const [isMaintenanceModalOpen, setIsMaintenanceModalOpen] = useState(false);
    const [isRentalModalOpen, setIsRentalModalOpen] = useState(false);
    const [isLogsModalOpen, setIsLogsModalOpen] = useState(false);
    const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isMaintenanceDeleteModalOpen, setIsMaintenanceDeleteModalOpen] = useState(false);
    const [maintenanceToDelete, setMaintenanceToDelete] = useState<{ id: number; equipment_id: number } | null>(null);
    const [isRentalDeleteModalOpen, setIsRentalDeleteModalOpen] = useState(false);
    const [rentalToDelete, setRentalToDelete] = useState<number | null>(null);
    const [auditLogs, setAuditLogs] = useState<any[]>([]);
    const [selectedEquipmentLogs, setSelectedEquipmentLogs] = useState<{ usage: any[]; maint: any[]; rental: any[]; transfer: any[] }>({ usage: [], maint: [], rental: [], transfer: [] });
    const [allRentalLogs, setAllRentalLogs] = useState<RentalItem[]>([]);
    const [allMaintenanceLogs, setAllMaintenanceLogs] = useState<MaintenanceItem[]>([]);
    const [, setAllTransferLogs] = useState<any[]>([]);
    const [isRentalViewOnly, setIsRentalViewOnly] = useState(false);
    const [transferForm, setTransferForm] = useState<any>({ equipment_id: undefined, to_project_id: undefined, transfer_date: new Date().toISOString().split('T')[0], condition_notes: '' });
    const [usageError, setUsageError] = useState<string | null>(null);
    const [usageFieldErrors, setUsageFieldErrors] = useState<Record<string, string>>({});
    const [rentalError, setRentalError] = useState<string | null>(null);
    const [rentalFieldErrors, setRentalFieldErrors] = useState<Record<string, string>>({});
    const [transferError, setTransferError] = useState<string | null>(null);
    const [transferFieldErrors, setTransferFieldErrors] = useState<Record<string, string>>({});
    const [maintenanceError, setMaintenanceError] = useState<string | null>(null);
    const [maintenanceFieldErrors, setMaintenanceFieldErrors] = useState<Record<string, string>>({});
    const [isTransferHistoryModalOpen, setIsTransferHistoryModalOpen] = useState(false);
    const [transferHistoryLoading, setTransferHistoryLoading] = useState(false);
    const [transferHistoryList, setTransferHistoryList] = useState<any[]>([]);

    const extractBackendError = (err: any, fallback: string): string => {
        const detail = err?.response?.data?.detail;
        if (typeof detail === 'string' && detail.trim()) return detail.trim();
        if (Array.isArray(detail) && detail.length > 0) {
            return detail.map((d: any) => {
                const field = Array.isArray(d?.loc) ? d.loc[d.loc.length - 1] : '';
                const msg = d?.msg || d?.message || JSON.stringify(d);
                return field ? `${String(field).replace(/_/g, ' ')}: ${msg}` : msg;
            }).join(', ');
        }
        if (err?.response?.data?.message) return String(err.response.data.message);
        if (err?.message) return String(err.message);
        return fallback;
    };

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const params: any = { limit: 100, project_id: effectiveProjectId };
            if (showDeleted || conditionFilter === 'DELETED') {
                params.is_deleted = true;
            }
            const pIdObj = { project_id: effectiveProjectId };

            if (activeTab === "Dashboard") {
                const [eqRes, usageRes, maintRes, rentalRes, alertsRes, availRes, kpiRes] = await Promise.all([
                    equipmentService.listEquipment(params).catch(() => ({ items: [] })),
                    equipmentService.getUsageReport(pIdObj).catch(() => []),
                    equipmentService.getMaintenanceAlerts(pIdObj).catch(() => []),
                    equipmentService.getCostReport(pIdObj).catch(() => []),
                    equipmentService.getEquipmentAlerts(pIdObj).catch(() => []),
                    equipmentService.getAvailabilityReport(pIdObj).catch(() => []),
                    equipmentService.getKpi(pIdObj).catch(() => null)
                ]);
                setEquipmentList(eqRes.items || []);
                setUsageReport(usageRes);
                setMaintenanceAlerts(maintRes);
                setRentalCostReport(rentalRes);
                setEquipmentAlerts(alertsRes);
                setAvailability(availRes || []);
                setKpiData(kpiRes || null);
            } else if (activeTab === "Machinery & Equipment List") {
                const res = await equipmentService.listEquipment(params);
                setEquipmentList(res.items || []);
            } else if (activeTab === "Usage") {
                const [eqRes, usageRes] = await Promise.all([
                    equipmentService.listEquipment(params).catch(() => ({ items: [] })),
                    equipmentService.getUsageReport(pIdObj).catch(() => [])
                ]);
                const eqList = eqRes.items || [];
                setEquipmentList(eqList);
                setUsageReport(usageRes);
                if (!selectedEquipment && eqList.length > 0) {
                    setSelectedEquipment(eqList[0]);
                }
            } else if (activeTab === "Transfer Equipment") {
                const res = await equipmentService.listEquipment(params).catch(() => ({ items: [] }));
                setEquipmentList(res.items || []);
            } else if (activeTab === "Maintenance") {
                const [eqRes, maintRes, allMaint] = await Promise.all([
                    equipmentService.listEquipment(params).catch(() => ({ items: [] })),
                    equipmentService.getMaintenanceAlerts(pIdObj).catch(() => []),
                    equipmentService.getAllMaintenance({}).catch(() => [])
                ]);
                const eqList = eqRes.items || [];
                setEquipmentList(eqList);
                setMaintenanceAlerts(maintRes);
                setAllMaintenanceLogs(allMaint || []);
            } else if (activeTab === "Rental") {
                const [eqRes, cost, allRentals, allMaint] = await Promise.all([
                    equipmentService.listEquipment(params).catch(() => ({ items: [] })),
                    equipmentService.getCostReport(pIdObj).catch(() => []),
                    equipmentService.getAllRentals(pIdObj).catch(() => []),
                    equipmentService.getAllMaintenance({}).catch(() => [])
                ]);
                const eqList = eqRes.items || [];
                setEquipmentList(eqList);
                setRentalCostReport(cost);
                setAllRentalLogs(allRentals || []);
                setAllMaintenanceLogs(allMaint || []);
                const currentEq = selectedEquipment;
                if (currentEq) {
                    equipmentService.listRental(currentEq.id)
                        .then(res => setSelectedEquipmentLogs(prev => ({ ...prev, rental: res })))
                        .catch(() => setSelectedEquipmentLogs(prev => ({ ...prev, rental: [] })));
                }
            } else if (activeTab === "Reports & Alerts") {
                const [util, avail, alerts, purchaseRes, usageRes, costRes] = await Promise.all([
                    equipmentService.getUtilizationReport(pIdObj).catch(() => []),
                    equipmentService.getAvailabilityReport(pIdObj).catch(() => []),
                    equipmentService.getEquipmentAlerts(pIdObj).catch(() => []),
                    equipmentService.getPurchaseReport(pIdObj).catch(() => []),
                    equipmentService.getUsageReport(pIdObj).catch(() => []),
                    equipmentService.getCostReport(pIdObj).catch(() => [])
                ]);
                setUtilizationReport(util || []);
                setAvailability(avail || []);
                setEquipmentAlerts(alerts || []);
                setPurchaseReport(purchaseRes || []);
                setUsageReport(usageRes || []);
                setRentalCostReport(costRes || []);
            }
        } catch (err) {
            toast.error("Failed to load machinery data");
        } finally {
            setIsLoading(false);
        }
    }, [activeTab, effectiveProjectId, selectedEquipment, conditionFilter, showDeleted]);

    useEffect(() => {
        if (isProjectLoading) return;
        fetchData();
    }, [fetchData, isProjectLoading, effectiveProjectId]);

    const validEquipmentIds = useMemo(() => {
        if (!effectiveProjectId) return null;
        return new Set(
            (equipmentList || [])
                .filter(item => String(item.project_id) === String(effectiveProjectId))
                .map(item => Number(item.id))
        );
    }, [equipmentList, effectiveProjectId]);

    const activeEquipmentList = useMemo(() => {
        if (!effectiveProjectId) return equipmentList || [];
        return (equipmentList || []).filter(item => String(item.project_id) === String(effectiveProjectId));
    }, [equipmentList, effectiveProjectId]);

    const filteredEquipment = activeEquipmentList.filter(item => {
        const term = searchTerm.toLowerCase();
        const matchesSearch = (item.equipment_name || "").toLowerCase().includes(term)
            || (item.equipment_code || "").toLowerCase().includes(term)
            || (item.operator_name || "").toLowerCase().includes(term);
        const matchesCondition = conditionFilter === "All" || conditionFilter === "DELETED" || item.condition === conditionFilter;
        return matchesSearch && matchesCondition;
    });

    const filteredUsage = (usageReport || []).filter(u => (!validEquipmentIds || validEquipmentIds.has(Number(u.equipment_id))) && (u.equipment_code || "").toLowerCase().includes(searchTerm.toLowerCase()));

    const filteredMaintenanceLogs = (selectedEquipment ? selectedEquipmentLogs.maint : allMaintenanceLogs).filter((log: any) => (!validEquipmentIds || validEquipmentIds.has(Number(log.equipment_id))) && (!searchTerm || (log.description || "").toLowerCase().includes(searchTerm.toLowerCase()) || (equipmentList.find(e => e.id === log.equipment_id)?.equipment_code || "").toLowerCase().includes(searchTerm.toLowerCase())));
    const filteredRental = (rentalCostReport || []).filter(r => (!validEquipmentIds || validEquipmentIds.has(Number(r.equipment_id))) && (r.equipment_code || "").toLowerCase().includes(searchTerm.toLowerCase()));
    const filteredAlerts = (equipmentAlerts || []).filter(a => (!effectiveProjectId || (a.project_id && String(a.project_id) === String(effectiveProjectId)) || (!a.project_id && validEquipmentIds?.has(Number(a.equipment_id)))) && ((a.equipment_code || "").toLowerCase().includes(searchTerm.toLowerCase()) || (a.equipment_name || "").toLowerCase().includes(searchTerm.toLowerCase())));

    const filteredUtilization = (utilizationReport || []).filter(u => !validEquipmentIds || validEquipmentIds.has(Number(u.equipment_id)));
    const filteredAvailability = (availability || []).filter(a => !effectiveProjectId || (a.project_id && String(a.project_id) === String(effectiveProjectId)) || (!a.project_id && validEquipmentIds?.has(Number(a.equipment_id))));

    const currentListData = activeTab === "Machinery & Equipment List" ? filteredEquipment :
        activeTab === "Usage" ? filteredUsage :
            activeTab === "Transfer Equipment" ? filteredEquipment :
                activeTab === "Maintenance" ? filteredMaintenanceLogs :
                    activeTab === "Rental" ? allRentalLogs :
                        activeTab === "Reports & Alerts" ? filteredAlerts : [];

    const pagedData = currentListData.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

    const dashStats = useMemo(() => {
        const availList = !effectiveProjectId ? availability : filteredAvailability;
        const maintList = !validEquipmentIds ? maintenanceAlerts : (maintenanceAlerts || []).filter(m => validEquipmentIds.has(Number(m.equipment_id)));
        const alertList = !validEquipmentIds ? equipmentAlerts : (equipmentAlerts || []).filter(a => (a.project_id && String(a.project_id) === String(effectiveProjectId)) || (!a.project_id && validEquipmentIds.has(Number(a.equipment_id))));
        const rentalList = !validEquipmentIds ? rentalCostReport : (rentalCostReport || []).filter(r => validEquipmentIds.has(Number(r.equipment_id)));

        const useBackendKpi = !effectiveProjectId && kpiData;
        return {
            totalEquipment: useBackendKpi ? kpiData.total_equipment : activeEquipmentList.length,
            available: useBackendKpi ? kpiData.available : (availList.filter(a => a.is_available).length || activeEquipmentList.filter(item => !item.project_id).length),
            allocated: useBackendKpi ? kpiData.allocated : activeEquipmentList.filter(item => item.project_id).length,
            rented: useBackendKpi ? (kpiData.rented ?? 0) : activeEquipmentList.filter(item => String(item.status || '').toUpperCase() === 'RENTED').length,
            maintenanceAlerts: useBackendKpi ? kpiData.maintenance : maintList.length,
            damaged: useBackendKpi
                ? (kpiData.damaged ?? 0)
                : activeEquipmentList.filter(item =>
                    String(item.condition || '').toUpperCase() === 'DAMAGED' ||
                    String(item.status || '').toUpperCase() === 'DAMAGED'
                ).length || alertList.filter(a => (a.issues || []).some((i: any) => String(i?.type || '').toUpperCase() === 'DAMAGED')).length,
            rentalCost: useBackendKpi ? kpiData.total_rental_revenue : rentalList.reduce((sum, item) => sum + (item.total_cost || 0), 0),
            utilizationRate: useBackendKpi
                ? Number((kpiData as any).utilization_rate || 0)
                : (filteredUtilization.length > 0
                    ? filteredUtilization.reduce((sum, item) => sum + Number(item.utilization_rate || 0), 0) / filteredUtilization.length
                    : 0),
            maintenanceCost: useBackendKpi ? (kpiData as any).total_maintenance_cost : allMaintenanceLogs.reduce((sum, log) => sum + (log.cost || 0), 0)
        };
    }, [activeEquipmentList, maintenanceAlerts, equipmentAlerts, rentalCostReport, kpiData, availability, effectiveProjectId, validEquipmentIds, filteredAvailability, filteredUtilization, allMaintenanceLogs]);

    // Reset page on tab or search change
    useEffect(() => { setCurrentPage(0); }, [activeTab, searchTerm, conditionFilter, effectiveProjectId, showDeleted]);

    useEffect(() => {
        const loadProjectsAndClients = async () => {
            try {
                const [res, usersRes] = await Promise.all([
                    projectService.getProjects(100, 0),
                    userService.getAllUsers(100, 0).catch(() => [])
                ]);
                const projectsList = Array.isArray(res) ? res : (res.items || res.data || []);
                setProjects(projectsList);
                const usersList = Array.isArray(usersRes) ? usersRes : (usersRes?.items || usersRes?.data || usersRes?.users || []);
                const clientUsers = usersList.filter((u: any) => {
                    const role = typeof u?.role === "string" ? u.role : u?.role?.name || "";
                    return role.toLowerCase() === "client";
                });
                setClients(clientUsers);
            } catch (err) {
                console.error("Failed to load projects", err);
            }
        };
        loadProjectsAndClients();
    }, []);

    useEffect(() => {
        if (!isRentalModalOpen || !formData.project_id) {
            setRentalBoqItems([]);
            return;
        }
        let active = true;
        boqService.getBoqsByProject(Number(formData.project_id))
            .then((items) => {
                if (active) setRentalBoqItems(Array.isArray(items) ? items : []);
            })
            .catch(() => {
                if (active) setRentalBoqItems([]);
            });
        return () => { active = false; };
    }, [isRentalModalOpen, formData.project_id]);

    useEffect(() => {
        const loadBoqItems = async () => {
            try {
                const filters: any = { limit: 100 };
                if (effectiveProjectId) filters.project_id = effectiveProjectId;
                const res = await boqService.getBoqs(filters);
                const items = Array.isArray(res.items) ? res.items : [];
                setBoqItems(items);
            } catch (err) {
                console.error("Failed to load BOQ items", err);
            }
        };
        loadBoqItems();
    }, [effectiveProjectId]);

    useEffect(() => {
        if (activeTab !== "Usage" || !selectedEquipment) return;

        equipmentService.listUsage(selectedEquipment.id)
            .then(res => setSelectedEquipmentLogs(prev => ({ ...prev, usage: res })))
            .catch(() => setSelectedEquipmentLogs(prev => ({ ...prev, usage: [] })));
    }, [activeTab, selectedEquipment]);

    useEffect(() => {
        if (activeTab !== "Maintenance") return;

        if (selectedEquipment) {
            equipmentService.listMaintenance(selectedEquipment.id)
                .then(res => setSelectedEquipmentLogs(prev => ({ ...prev, maint: res })))
                .catch(() => setSelectedEquipmentLogs(prev => ({ ...prev, maint: [] })));
        } else {
            setSelectedEquipmentLogs(prev => ({ ...prev, maint: [] }));
        }

        // aggregate all maintenance logs for history view
        (async () => {
            try {
                const results = await equipmentService.getAllMaintenance({});
                setAllMaintenanceLogs(results || []);
            } catch (err) {
                setAllMaintenanceLogs([]);
            }
        })();
    }, [activeTab, selectedEquipment, effectiveProjectId]);

    useEffect(() => {
        let isMounted = true;
        if (isRentalModalOpen && !isRentalViewOnly) {
            const fetchFreshData = async () => {
                try {
                    const pIdObj = effectiveProjectId ? { project_id: effectiveProjectId } : {};
                    const [eqRes, allMaint, allRentals] = await Promise.all([
                        equipmentService.listEquipment({ limit: 100, ...pIdObj }).catch(() => ({ items: [] })),
                        equipmentService.getAllMaintenance({}).catch(() => []),
                        equipmentService.getAllRentals(pIdObj).catch(() => [])
                    ]);
                    if (isMounted) {
                        setEquipmentList(eqRes.items || []);
                        setAllMaintenanceLogs(allMaint || []);
                        setAllRentalLogs(allRentals || []);
                    }
                } catch (e) {
                    console.error("Failed to fetch fresh data for modal", e);
                }
            };
            fetchFreshData();
        }
        return () => { isMounted = false; };
    }, [isRentalModalOpen, isRentalViewOnly, effectiveProjectId]);

    useEffect(() => {
        if (activeTab !== "Rental") return;

        // load rentals for selected equipment
        if (selectedEquipment) {
            equipmentService.listRental(selectedEquipment.id)
                .then(res => setSelectedEquipmentLogs(prev => ({ ...prev, rental: res })))
                .catch(() => setSelectedEquipmentLogs(prev => ({ ...prev, rental: [] })));
        } else {
            setSelectedEquipmentLogs(prev => ({ ...prev, rental: [] }));
        }

        // aggregate all rentals for history view
        (async () => {
            try {
                const results = await equipmentService.getAllRentals({ project_id: effectiveProjectId || undefined });
                setAllRentalLogs(results || []);
            } catch (err) {
                setAllRentalLogs([]);
            }
        })();
    }, [activeTab, selectedEquipment, effectiveProjectId]);

    useEffect(() => {
        if (activeTab !== "Transfer Equipment") return;

        // load transfers for selected equipment
        if (selectedEquipment) {
            equipmentService.getTransferHistory(selectedEquipment.id)
                .then(res => setSelectedEquipmentLogs(prev => ({ ...prev, transfer: res })))
                .catch(() => setSelectedEquipmentLogs(prev => ({ ...prev, transfer: [] })));
        } else {
            setSelectedEquipmentLogs(prev => ({ ...prev, transfer: [] }));
        }

        // aggregate all transfers (one call per equipment) for history view
        (async () => {
            try {
                const results = await Promise.all((equipmentList || []).map(eq => equipmentService.getTransferHistory(eq.id).catch(() => [])));
                setAllTransferLogs(results.flat());
            } catch (err) {
                setAllTransferLogs([]);
            }
        })();
    }, [activeTab, selectedEquipment, equipmentList]);

    const openViewModal = async (item: Equipment) => {
        setSelectedEquipment(item);
        setFormData(item);
        setIsViewOnly(true);
        setIsEquipmentModalOpen(true);
        try {
            setIsModalLoading(true);
            const fresh = await equipmentService.getEquipment(item.id);
            if (fresh) {
                setFormData(fresh as any);
                setSelectedEquipment(fresh as any);
            }
        } catch (err) {
            toast.error('Failed to load equipment details');
        } finally {
            setIsModalLoading(false);
        }
    };

    const openEditModal = (item: Equipment) => {
        setSelectedEquipment(item);
        setFormData(item);
        setIsViewOnly(false);
        setIsEquipmentModalOpen(true);
    };

    const openAllocateModal = async (item: Equipment) => {
        setSelectedEquipment(item);
        setIsAllocateModalOpen(true);
        try {
            const alloc = await equipmentService.getAllocation(item.id);
            setAllocationStatus(alloc);
            setFormData({ equipment_id: item.id, project_id: alloc.project_id || item.project_id || effectiveProjectId || undefined });
        } catch (e) {
            setAllocationStatus({ allocated: Boolean(item.project_id), project_id: item.project_id ? Number(item.project_id) : null });
            setFormData({ equipment_id: item.id, project_id: item.project_id || effectiveProjectId || undefined });
        }
    };

    const openUsageModal = (item: Equipment) => {
        setSelectedEquipment(item);
        setFormData({
            equipment_id: item.id,
            working_hours: (item as any).working_hours || '',
            fuel_used: (item as any).fuel_used || '',
            fuel_cost: (item as any).fuel_cost ?? '',
            boq_item_id: (item as any).boq_item_id ?? '',
            usage_date: new Date().toISOString().split('T')[0],
            notes: ''
        });
        setUsageError(null);
        setUsageFieldErrors({});
        setIsUsageModalOpen(true);
    };

    const openTransferModal = (item: Equipment) => {
        setSelectedEquipment(item);
        setTransferForm({
            equipment_id: item.id,
            to_project_id: undefined,
            transfer_date: new Date().toISOString().split('T')[0],
            condition_notes: ''
        });
        setTransferError(null);
        setTransferFieldErrors({});
        setIsTransferModalOpen(true);
    };

    const openTransferHistoryModal = async (item: Equipment) => {
        setSelectedEquipment(item);
        setTransferHistoryList([]);
        setTransferHistoryLoading(true);
        setIsTransferHistoryModalOpen(true);
        try {
            const history = await equipmentService.getTransferHistory(item.id);
            setTransferHistoryList(Array.isArray(history) ? history : []);
        } catch (err: any) {
            toast.error(extractBackendError(err, 'Failed to fetch transfer history'));
            setTransferHistoryList([]);
        } finally {
            setTransferHistoryLoading(false);
        }
    };

    const openMaintenanceModal = (item: Equipment) => {
        setSelectedEquipment(item);
        setFormData({
            equipment_id: item.id,
            description: '',
            maintenance_date: new Date().toISOString().split('T')[0],
            cost: 0,
            next_maintenance_date: '',
            project_id: effectiveProjectId || item.project_id || '',
            boq_item_id: ''
        });
        setMaintenanceError(null);
        setMaintenanceFieldErrors({});
        setIsMaintenanceModalOpen(true);
    };

    const buildRentalFormState = (source?: Partial<RentalItem> | null, equipment?: Equipment | null) => {
        const todayStr = new Date().toISOString().split('T')[0];
        const eqId = source?.equipment_id ?? equipment?.id;
        const eq = equipment || equipmentList.find(e => Number(e.id) === Number(eqId)) || null;
        const resolvedBillingMode = source?.billing_mode
            ? normalizeEquipmentCostUnit(source.billing_mode)
            : ((eq as any)?.billing_mode || eq?.cost_unit)
                ? normalizeEquipmentCostUnit((eq as any)?.billing_mode || eq?.cost_unit)
                : 'PER_DAY';
        return {
            id: source?.id,
            equipment_id: eqId || '',
            start_date: source?.start_date || todayStr,
            end_date: source?.end_date || todayStr,
            expected_end_date: source?.expected_end_date || '',
            actual_return_date: source?.actual_return_date || '',
            rental_cost: source?.rental_cost ?? '',
            billing_mode: resolvedBillingMode,
            total_hours: source?.total_hours ?? '',
            client_id: source?.client_id ?? '',
            client_name: source?.client_name || '',
            project_id: source?.project_id ?? effectiveProjectId ?? eq?.project_id ?? '',
            boq_item_id: source?.boq_item_id ?? '',
            is_received: Boolean(source?.is_received),
            is_returned: Boolean(source?.is_returned),
            notes: source?.notes || ''
        };
    };

    const openAddRentalModal = (item?: Equipment) => {
        setSelectedEquipment(item || null);
        setIsRentalViewOnly(false);
        setRentalError(null);
        setRentalFieldErrors({});
        setFormData(buildRentalFormState(null, item || null));
        setIsRentalModalOpen(true);
    };

    const openRentalModal = (item: Equipment) => {
        openAddRentalModal(item);
    };

    const openEditRentalModal = async (rental: RentalItem) => {
        const eq = equipmentList.find(e => Number(e.id) === Number(rental.equipment_id)) || null;
        setIsRentalViewOnly(false);
        setSelectedEquipment(eq);
        setRentalError(null);
        setRentalFieldErrors({});
        setFormData(buildRentalFormState(rental, eq));
        setIsRentalModalOpen(true);
        try {
            const full = await equipmentService.getRental(rental.id);
            if (full) {
                const fullEq = equipmentList.find(e => Number(e.id) === Number(full.equipment_id)) || eq;
                setFormData(buildRentalFormState(full, fullEq));
            }
        } catch {
            // Keep initial row fields if detail fetch fails
        }
    };

    const openLogsModal = async (item: Equipment) => {
        setSelectedEquipment(item);
        setIsLogsModalOpen(true);
        try {
            const res = await equipmentService.getAuditLogs(item.id);
            setAuditLogs(res?.items || []);
        } catch (err) {
            toast.error('Failed to load audit logs');
            setAuditLogs([]);
        }
    };

    const handleAllocate = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!selectedEquipment || !formData.project_id) {
            toast.error('Select a project to allocate');
            return;
        }
        setIsLoading(true);
        try {
            await equipmentService.updateEquipment(selectedEquipment.id, { project_id: Number(formData.project_id) });
            toast.success('Equipment allocated');
            setIsAllocateModalOpen(false);
            fetchData();
        } catch (err) {
            toast.error('Failed to allocate equipment');
        } finally {
            setIsLoading(false);
        }
    };

    const handleDeallocate = async () => {
        if (!selectedEquipment) return;
        const pId = allocationStatus.project_id || selectedEquipment.project_id || effectiveProjectId || formData.project_id;
        if (!pId) {
            toast.error("Cannot determine project ID to deallocate from");
            return;
        }
        setIsLoading(true);
        try {
            await equipmentService.deallocateEquipment(selectedEquipment.id, Number(pId));
            toast.success("Equipment deallocated!");
            setIsAllocateModalOpen(false);
            fetchData();
        } catch (error) {
            toast.error("Failed to deallocate equipment");
        } finally {
            setIsLoading(false);
        }
    };

    const handleUsageSave = async (e: React.FormEvent) => {
        e.preventDefault();
        const equipmentId = selectedEquipment?.id || formData.equipment_id;
        const nextErrors: Record<string, string> = {};
        if (!equipmentId) nextErrors.equipment_id = 'Equipment is required';
        if (formData.working_hours === '' || formData.working_hours === undefined || formData.working_hours === null || isNaN(Number(formData.working_hours)) || Number(formData.working_hours) < 0) {
            nextErrors.working_hours = 'Valid working hours are required';
        }
        if (formData.fuel_used === '' || formData.fuel_used === undefined || formData.fuel_used === null || isNaN(Number(formData.fuel_used)) || Number(formData.fuel_used) < 0) {
            nextErrors.fuel_used = 'Valid fuel quantity is required';
        }
        if (formData.fuel_cost !== '' && formData.fuel_cost !== undefined && formData.fuel_cost !== null && (isNaN(Number(formData.fuel_cost)) || Number(formData.fuel_cost) < 0)) {
            nextErrors.fuel_cost = 'Valid fuel cost is required';
        }
        if (!String(formData.usage_date || '').trim()) {
            nextErrors.usage_date = 'Usage date is required';
        }
        if (Object.keys(nextErrors).length > 0) {
            setUsageFieldErrors(nextErrors);
            const msg = Object.values(nextErrors).join(', ');
            setUsageError(msg);
            toast.error(msg);
            return;
        }
        setUsageFieldErrors({});
        setUsageError(null);
        setIsLoading(true);
        try {
            const payload = {
                equipment_id: equipmentId,
                working_hours: Number(formData.working_hours || 0),
                fuel_used: Number(formData.fuel_used || 0),
                fuel_cost: formData.fuel_cost !== '' && formData.fuel_cost !== undefined && formData.fuel_cost !== null
                    ? Number(formData.fuel_cost)
                    : undefined,
                boq_item_id: formData.boq_item_id ? Number(formData.boq_item_id) : undefined,
                usage_date: formData.usage_date,
                notes: formData.notes || ''
            };

            if (formData?.id) {
                await equipmentService.updateUsage(formData.id, payload);
                toast.success('Usage entry updated');
            } else {
                await equipmentService.createUsage(equipmentId, payload);
                toast.success('Usage logged');
            }

            setIsUsageModalOpen(false);
            await handleUsageRefresh();
        } catch (err: any) {
            const msg = extractBackendError(err, 'Failed to save usage');
            setUsageError(msg);
            toast.error(msg);
        } finally {
            setIsLoading(false);
        }
    };

    const openUsageEditModal = (log: any) => {
        const equipment = equipmentList.find(eq => eq.id === log.equipment_id);
        if (equipment) setSelectedEquipment(equipment);
        setFormData({
            id: log.id,
            equipment_id: log.equipment_id,
            working_hours: log.working_hours,
            fuel_used: log.fuel_used,
            fuel_cost: log.fuel_cost ?? '',
            boq_item_id: log.boq_item_id ?? '',
            usage_date: log.usage_date,
            notes: log.notes || ''
        });
        setUsageError(null);
        setUsageFieldErrors({});
        setIsUsageModalOpen(true);
    };

    const handleUsageDelete = async (usageId: number) => {
        if (!usageId) return;
        setIsLoading(true);
        try {
            await equipmentService.deleteUsage(usageId);
            toast.success('Usage entry deleted');
            await handleUsageRefresh();
        } catch (err) {
            toast.error('Failed to delete usage entry');
        } finally {
            setIsLoading(false);
        }
    };

    const handleTransferSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const tErrors: Record<string, string> = {};
        if (!transferForm.equipment_id) {
            tErrors.equipment_id = 'Equipment selection is required';
        }
        if (!transferForm.to_project_id) {
            tErrors.to_project_id = 'Target Project is required';
        } else {
            const eq = activeEquipmentList.find(x => Number(x.id) === Number(transferForm.equipment_id)) || selectedEquipment;
            if (eq?.project_id && Number(eq.project_id) === Number(transferForm.to_project_id)) {
                tErrors.to_project_id = 'Equipment is already allocated to this project';
            }
        }
        if (Object.keys(tErrors).length > 0) {
            setTransferFieldErrors(tErrors);
            const msg = Object.values(tErrors).join(', ');
            setTransferError(msg);
            toast.error(msg);
            return;
        }
        setTransferFieldErrors({});
        setTransferError(null);

        setIsLoading(true);
        try {
            await equipmentService.transferEquipment({
                equipment_id: Number(transferForm.equipment_id),
                to_project_id: Number(transferForm.to_project_id)
            });
            toast.success('Equipment transfer initiated');
            setIsTransferModalOpen(false);
            fetchData();
        } catch (err: any) {
            const msg = extractBackendError(err, 'Failed to initiate transfer');
            setTransferError(msg);
            toast.error(msg);
        } finally {
            setIsLoading(false);
        }
    };

    const handleUsageRefresh = async () => {
        await fetchData();
        if (selectedEquipment) {
            try {
                const logs = await equipmentService.listUsage(selectedEquipment.id);
                setSelectedEquipmentLogs(prev => ({ ...prev, usage: logs }));
            } catch (err) {
                console.error('Failed to refresh usage logs', err);
            }
        }
    };

    const handleCompleteMaintenance = async (maintenance_id: number, equipment_id: number) => {
        try {
            await equipmentService.completeMaintenance(equipment_id, maintenance_id);
            toast.success("Maintenance marked as completed!");

            // Optimistic UI Update
            setSelectedEquipmentLogs(prev => ({
                ...prev,
                maint: prev.maint.map((l: any) => l.id === maintenance_id ? { ...l, status: 'COMPLETED', is_completed: true, completed_at: new Date().toISOString() } : l)
            }));

            setAllMaintenanceLogs(prev => prev.map(l => l.id === maintenance_id ? { ...l, status: 'COMPLETED', is_completed: true, completed_at: new Date().toISOString() } : l));

            if (activeTab === "Maintenance") {
                const alerts = await equipmentService.getMaintenanceAlerts({ project_id: effectiveProjectId || undefined });
                setMaintenanceAlerts(alerts);
            }
        } catch (error) {
            toast.error("Failed to complete maintenance");
        }
    };

    const handleDeleteMaintenanceConfirm = async () => {
        if (!maintenanceToDelete) return;
        try {
            await equipmentService.deleteMaintenance(maintenanceToDelete.equipment_id, maintenanceToDelete.id);
            toast.success("Maintenance record deleted");
            if (activeTab === "Maintenance") {
                const alerts = await equipmentService.getMaintenanceAlerts({ project_id: effectiveProjectId || undefined });
                setMaintenanceAlerts(alerts);
                const eq = equipmentList.find(e => e.id === maintenanceToDelete.equipment_id) || selectedEquipment;
                if (eq) {
                    const logs = await equipmentService.listMaintenance(eq.id);
                    setSelectedEquipmentLogs(prev => ({ ...prev, maint: logs }));
                }
            }
        } catch (error) {
            toast.error("Failed to delete maintenance record");
        } finally {
            setIsMaintenanceDeleteModalOpen(false);
            setMaintenanceToDelete(null);
        }
    };

    const validateMaintenanceForm = (): boolean => {
        const eqId = formData.equipment_id || selectedEquipment?.id;
        const mErrors: Record<string, string> = {};
        if (!formData.project_id) mErrors.project_id = 'Project selection is required';
        if (!eqId) mErrors.equipment_id = 'Equipment selection is required';
        if (!String(formData.description || '').trim()) mErrors.description = 'Description is required';
        if (!String(formData.maintenance_date || '').trim()) mErrors.maintenance_date = 'Maintenance Date is required';
        if (formData.cost === '' || formData.cost === undefined || formData.cost === null || isNaN(Number(formData.cost)) || Number(formData.cost) < 0) {
            mErrors.cost = 'Valid Cost is required';
        }
        if (formData.next_maintenance_date && formData.maintenance_date && String(formData.next_maintenance_date) < String(formData.maintenance_date)) {
            mErrors.next_maintenance_date = 'Next Maintenance Date cannot be earlier than Maintenance Date';
        }
        if (Object.keys(mErrors).length > 0) {
            setMaintenanceFieldErrors(mErrors);
            const msg = Object.values(mErrors).join(', ');
            setMaintenanceError(msg);
            toast.error(msg);
            return false;
        }
        setMaintenanceFieldErrors({});
        setMaintenanceError(null);
        return true;
    };

    const handleMaintenanceSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validateMaintenanceForm()) return;
        e.preventDefault();
        const equipmentId = formData.equipment_id || selectedEquipment?.id;
        if (!equipmentId) return;
        setIsLoading(true);
        try {
            const payload = {
                description: formData.description || '',
                maintenance_date: formData.maintenance_date || new Date().toISOString().split('T')[0],
                cost: Number(formData.cost || 0),
                next_maintenance_date: formData.next_maintenance_date || undefined,
                project_id: formData.project_id ? Number(formData.project_id) : selectedEquipment?.project_id,
                boq_item_id: formData.boq_item_id ? Number(formData.boq_item_id) : undefined
            };
            if (formData.id) {
                await equipmentService.updateMaintenance(equipmentId, formData.id, payload);
                toast.success('Maintenance updated');
            } else {
                await equipmentService.createMaintenance(equipmentId, payload);
                toast.success('Maintenance scheduled');
            }
            setIsMaintenanceModalOpen(false);
            await fetchData();
            if (activeTab === "Maintenance") {
                const eq = equipmentList.find(e => e.id === equipmentId) || selectedEquipment;
                if (eq) {
                    setSelectedEquipment(eq);
                    try {
                        const maintLogs = await equipmentService.listMaintenance(eq.id);
                        setSelectedEquipmentLogs(prev => ({ ...prev, maint: maintLogs }));
                    } catch (err) {
                        setSelectedEquipmentLogs(prev => ({ ...prev, maint: [] }));
                    }
                }
            }
        } catch (err: any) {
            const msg = extractBackendError(err, 'Failed to schedule maintenance');
            setMaintenanceError(msg);
            toast.error(msg);
        } finally {
            setIsLoading(false);
        }
    };

    const handleRentalSave = async (e: React.FormEvent) => {
        e.preventDefault();
        const equipmentId = formData.equipment_id || selectedEquipment?.id;
        const rentalEquipment = equipmentList.find(eq => Number(eq.id) === Number(equipmentId)) || selectedEquipment;
        const billingMode = normalizeEquipmentCostUnit(formData.billing_mode || rentalEquipment?.cost_unit || (rentalEquipment as any)?.unit || 'PER_DAY');
        const isHourlyRental = billingMode === 'PER_HOUR';

        const rErrors: Record<string, string> = {};
        if (!equipmentId) rErrors.equipment_id = 'Equipment is required';
        if (!String(formData.start_date || '').trim()) rErrors.start_date = 'Start date is required';
        if (!String(formData.end_date || '').trim()) rErrors.end_date = 'End date is required';
        if (formData.rental_cost === '' || formData.rental_cost === undefined || formData.rental_cost === null || isNaN(Number(formData.rental_cost)) || Number(formData.rental_cost) < 0) {
            rErrors.rental_cost = 'Valid rental cost is required';
        }
        if (isHourlyRental && (!(Number(formData.total_hours) > 0) || !Number.isFinite(Number(formData.total_hours)))) {
            rErrors.total_hours = 'Total hours must be greater than 0';
        } else if (formData.total_hours !== '' && formData.total_hours !== undefined && formData.total_hours !== null && (isNaN(Number(formData.total_hours)) || Number(formData.total_hours) < 0)) {
            rErrors.total_hours = 'Total hours cannot be negative';
        }
        if (!String(formData.client_name || '').trim()) {
            rErrors.client_name = 'Client name is required';
        }
        if (Object.keys(rErrors).length > 0) {
            setRentalFieldErrors(rErrors);
            const msg = Object.values(rErrors).join(', ');
            setRentalError(msg);
            toast.error(msg);
            return;
        }
        setRentalFieldErrors({});
        setRentalError(null);

        const parsedTotalHours =
            formData.total_hours !== '' && formData.total_hours !== undefined && formData.total_hours !== null
                ? Number(formData.total_hours)
                : null;

        setIsLoading(true);
        try {
            const payload = {
                start_date: formData.start_date,
                end_date: formData.end_date,
                rental_cost: Number(formData.rental_cost || 0),
                client_id: formData.client_id ? Number(formData.client_id) : null,
                client_name: String(formData.client_name || '').trim(),
                notes: formData.notes || '',
                billing_mode: billingMode,
                total_hours: parsedTotalHours,
                expected_end_date: formData.expected_end_date ? String(formData.expected_end_date) : null,
                actual_return_date: formData.actual_return_date ? String(formData.actual_return_date) : null,
                is_received: Boolean(formData.is_received),
                is_returned: Boolean(formData.is_returned),
                project_id: formData.project_id ? Number(formData.project_id) : null,
                boq_item_id: formData.boq_item_id ? Number(formData.boq_item_id) : null
            };
            if (formData.id) {
                await equipmentService.updateRental(Number(equipmentId), formData.id, payload);
                toast.success('Rental record updated');
            } else {
                await equipmentService.createRental(Number(equipmentId), payload);
                toast.success('Rental record added');
            }
            setIsRentalModalOpen(false);
            setIsRentalViewOnly(false);
            await fetchData();
            if (activeTab === "Rental") {
                const allR = await equipmentService.getAllRentals({ project_id: effectiveProjectId || undefined }).catch(() => []);
                setAllRentalLogs(allR || []);
            }
        } catch (err: any) {
            const errorMsg = extractBackendError(err, formData.id ? 'Failed to update rental record' : 'Failed to add rental record');
            setRentalError(errorMsg);
            toast.error(errorMsg);
        } finally {
            setIsLoading(false);
        }
    };

    const handleRentalDeleteClick = (rentalId: number) => {
        if (!rentalId) return;
        setRentalToDelete(rentalId);
        setIsRentalDeleteModalOpen(true);
    };

    const handleConfirmRentalDelete = async () => {
        if (!rentalToDelete) return;
        setIsLoading(true);
        try {
            await equipmentService.deleteRental(rentalToDelete);
            toast.success('Rental record deleted');
            // refresh selected equipment rentals
            if (selectedEquipment) {
                const res = await equipmentService.listRental(selectedEquipment.id);
                setSelectedEquipmentLogs(prev => ({ ...prev, rental: res }));
            }
            // refresh aggregated history
            const results = await equipmentService.getAllRentals({ project_id: effectiveProjectId || undefined }).catch(() => []);
            setAllRentalLogs(results || []);
            setIsRentalDeleteModalOpen(false);
            setRentalToDelete(null);
        } catch (err) {
            toast.error('Failed to delete rental record');
        } finally {
            setIsLoading(false);
        }
    };

    const viewRental = async (rentalId: number) => {
        try {
            const res = await equipmentService.getRental(rentalId);
            setFormData(res);
            const eq = equipmentList.find(eq => eq.id === res.equipment_id);
            if (eq) setSelectedEquipment(eq);
            setIsRentalViewOnly(true);
            setIsRentalModalOpen(true);
        } catch (err) {
            toast.error('Failed to load rental details');
        }
    };

    const handleDelete = async () => {
        if (!selectedEquipment) return;
        setIsLoading(true);
        try {
            await equipmentService.deleteEquipment(selectedEquipment.id);
            toast.success('Equipment deleted');
            setIsDeleteModalOpen(false);
            fetchData();
        } catch (err: any) {
            const errorMsg = err.response?.data?.detail || err.response?.data?.message || err.message || "Failed to delete equipment";
            toast.error(typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg));
        } finally {
            setIsLoading(false);
        }
    };

    const handleRestore = async (id: number) => {
        setIsLoading(true);
        try {
            await equipmentService.restoreEquipment(id);
            toast.success("Equipment restored successfully!");
            fetchData();
        } catch (error) {
            toast.error("Failed to restore equipment");
        } finally {
            setIsLoading(false);
        }
    };

    const renderRegistry = () => (
        <div className="space-y-4 h-full flex flex-col">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em]">Equipment Register</h2>
            <div className="flex flex-col gap-4 bg-white rounded-2xl shadow-sm border border-slate-200 p-4">
                <div className="flex flex-col gap-4">
                    <div className="flex flex-col lg:flex-row lg:items-center gap-4">
                        <div className="relative flex-1 max-w-sm">
                            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="text" placeholder="Search by equipment or operator..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                        </div>
                        <select value={conditionFilter} onChange={(e) => setConditionFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20">
                            <option value="All">All Conditions</option>
                            <option value="GOOD">GOOD</option>
                            <option value="REPAIR">REPAIR</option>
                            <option value="DAMAGED">DAMAGED</option>
                            <option value="MAINTENANCE">MAINTENANCE</option>
                            <option value="DELETED">DELETED</option>
                        </select>

                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="text-sm text-slate-500">Use table actions to update equipment or log activity.</div>
                        <button onClick={() => { setFormData({}); setIsViewOnly(false); setIsEquipmentModalOpen(true); }} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all">
                            <Plus className="w-4 h-4" /> Add Equipment
                        </button>
                    </div>
                </div>

                <div className="overflow-auto rounded-2xl border border-slate-100">
                    <table className="w-full text-left min-w-[900px]">
                        <thead className="bg-slate-100 sticky top-0 z-10 text-[11px] uppercase font-extrabold text-slate-900 tracking-wider">
                            <tr>
                                <th className="px-6 py-4 border-b border-slate-200">Equipment</th>
                                <th className="px-6 py-4 border-b border-slate-200">Allocation</th>
                                <th className="px-6 py-4 border-b border-slate-200">Status</th>
                                <th className="px-6 py-4 border-b border-slate-200">Project</th>
                                <th className="px-6 py-4 border-b border-slate-200">Operator</th>
                                <th className="px-6 py-4 border-b border-slate-200 whitespace-nowrap">Working Hours</th>
                                <th className="px-6 py-4 border-b border-slate-200 whitespace-nowrap">Fuel Used</th>
                                <th className="px-6 py-4 border-b border-slate-200">Condition</th>
                                <th className="px-6 py-4 border-b border-slate-200">Maintenance</th>
                                <th className="px-6 py-4 border-b border-slate-200 whitespace-nowrap">Rental Cost</th>
                                <th className="px-6 py-4 border-b border-slate-200 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                            {isLoading ? (
                                <tr><td colSpan={11} className="p-10 text-center text-slate-400">Loading equipment registry...</td></tr>
                            ) : pagedData.length > 0 ? pagedData.map((item: any) => (
                                <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                                    <td className="px-6 py-4">
                                        <p className="font-bold text-slate-800">{item.equipment_name}</p>
                                    </td>
                                    <td className="px-6 py-4">
                                        {item.project_id ? (
                                            <span className="inline-flex items-center px-2.5 py-1 text-[10px] font-bold rounded-lg bg-blue-100 text-blue-700 whitespace-nowrap">
                                                Allocated
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center px-2.5 py-1 text-[10px] font-bold rounded-lg bg-slate-100 text-slate-600 whitespace-nowrap">
                                                Not Allocated
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className={`px-2 py-1 text-[10px] font-bold uppercase rounded-lg ${item.status === 'AVAILABLE' ? 'bg-emerald-100 text-emerald-700' : item.status === 'RENTED' ? 'bg-purple-100 text-purple-700' : 'bg-amber-100 text-amber-700'}`}>
                                            {item.status || 'AVAILABLE'}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-slate-700 text-xs font-semibold">
                                        {item.project_id ? (projects.find((p: any) => Number(p.id) === Number(item.project_id))?.project_name || projects.find((p: any) => Number(p.id) === Number(item.project_id))?.name || `Project ${item.project_id}`) : '—'}
                                    </td>
                                    <td className="px-6 py-4 text-slate-700">{item.operator_name || '—'}</td>
                                    <td className="px-6 py-4 text-slate-700 font-semibold whitespace-nowrap tabular-nums">
                                        {item.working_hours ?? 0} hrs
                                    </td>
                                    <td className="px-6 py-4 text-slate-700 font-semibold whitespace-nowrap tabular-nums">
                                        {item.fuel_used ?? 0} L
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className={`px-2 py-1 text-[10px] font-bold rounded-lg ${conditionColors[item.condition] || 'bg-slate-100 text-slate-600'}`}>
                                            {item.condition}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-slate-700 whitespace-nowrap">{item.maintenance_date || 'N/A'}</td>
                                    <td className="px-6 py-4 font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                                        {item.rental_cost !== undefined && item.rental_cost !== null
                                            ? `₹${Number(item.rental_cost).toLocaleString()}`
                                            : '—'}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex justify-end gap-1">
                                            {item.is_deleted ? (
                                                <button onClick={() => handleRestore(item.id)} className="px-3 py-1.5 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer" title="Restore">
                                                    <RotateCcw className="w-3.5 h-3.5" /> Restore
                                                </button>
                                            ) : (
                                                <>
                                                    <button onClick={() => openViewModal(item)} className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10 rounded" title="View"><Eye className="w-4 h-4" /></button>
                                                    <button onClick={() => openEditModal(item)} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded" title="Edit"><Edit2 className="w-4 h-4" /></button>
                                                    <button onClick={() => openAllocateModal(item)} className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded" title="Allocate"><Link2 className="w-4 h-4" /></button>
                                                    <button onClick={() => openTransferModal(item)} className="p-1.5 text-slate-400 hover:text-sky-500 hover:bg-sky-50 rounded" title="Transfer"><ArrowRightLeft className="w-4 h-4" /></button>
                                                    <button onClick={() => openUsageModal(item)} className="p-1.5 text-slate-400 hover:text-emerald-500 hover:bg-emerald-50 rounded" title="Log Usage"><Activity className="w-4 h-4" /></button>
                                                    <button onClick={() => openMaintenanceModal(item)} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded" title="Maintenance"><Wrench className="w-4 h-4" /></button>
                                                    <button onClick={() => openRentalModal(item)} className="p-1.5 text-slate-400 hover:text-purple-500 hover:bg-purple-50 rounded" title="Rental"><FileText className="w-4 h-4" /></button>
                                                    <button onClick={() => openLogsModal(item)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded" title="Audit Logs"><History className="w-4 h-4" /></button>
                                                    <button onClick={() => {
                                                        if (item.project_id) {
                                                            toast.error("Cannot delete allocated equipment");
                                                            return;
                                                        }
                                                        setSelectedEquipment(item);
                                                        setIsDeleteModalOpen(true);
                                                    }} className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded" title="Delete"><Trash2 className="w-4 h-4" /></button>
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            )) : (
                                <tr><td colSpan={11} className="p-10 text-center text-slate-400 font-medium">No machinery records found</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );

    const renderUsage = () => {
        const totalHrs = filteredUsage.reduce((sum, r) => sum + (r.total_hours || 0), 0);
        const totalFuel = filteredUsage.reduce((sum, r) => sum + (r.total_fuel || 0), 0);
        const totalCount = filteredUsage.reduce((sum, r) => sum + (r.usage_count || 0), 0);

        return (
            <div className="space-y-6 p-6">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div>
                        <h2 className="text-lg font-bold text-slate-800">Usage Analytics</h2>
                        <p className="text-sm text-slate-500">Track equipment activity, fuel consumption, and recent log details.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <button onClick={handleUsageRefresh} className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-200 transition-all">
                            <RefreshCcw className="w-4 h-4" /> Refresh
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[
                        { title: "Total Hours Logged", value: totalHrs.toString(), sub: "Across all equipment", accent: "text-blue-500" },
                        { title: "Total Fuel Consumed", value: `${totalFuel} L`, sub: "Across all equipment", accent: "text-orange-500" },
                        { title: "Usage Entries", value: totalCount.toString(), sub: "Total log records", accent: "text-emerald-500" }
                    ].map((stat) => (
                        <div key={stat.title} className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm hover:shadow-md transition-shadow">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-slate-400 mb-3">{stat.title}</p>
                            <p className={`text-2xl font-bold ${stat.accent}`}>{stat.value}</p>
                            <p className="text-xs text-slate-500 mt-2">{stat.sub}</p>
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_0.9fr] gap-6">
                    <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
                        <div className="p-4 border-b border-slate-100 bg-slate-50">
                            <h3 className="font-bold text-sm text-slate-800">Usage Report Summary</h3>
                        </div>
                        <div className="overflow-auto max-h-[500px]">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-white sticky top-0 text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                                    <tr>
                                        <th className="px-4 py-3">Equipment</th>
                                        <th className="px-4 py-3">Hours</th>
                                        <th className="px-4 py-3">Fuel (L)</th>
                                        <th className="px-4 py-3">Entries</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {isLoading ? (
                                        <tr><td colSpan={4} className="p-8 text-center text-slate-400">Loading usage report...</td></tr>
                                    ) : filteredUsage.length > 0 ? filteredUsage.map((report: any) => {
                                        const equipment = equipmentList.find(eq => eq.id === report.equipment_id);
                                        return (
                                            <tr key={report.equipment_id} onClick={() => equipment && setSelectedEquipment(equipment)} className={`cursor-pointer hover:bg-slate-50 transition-colors ${selectedEquipment?.id === report.equipment_id ? 'bg-slate-100' : ''}`}>
                                                <td className="px-4 py-4 font-semibold text-slate-800">{equipment?.equipment_name || report.equipment_code}</td>
                                                <td className="px-4 py-4 text-slate-700">{report.total_hours != null ? Number(report.total_hours).toFixed(1) : '-'}</td>
                                                <td className="px-4 py-4 text-orange-600 font-bold">{report.total_fuel}</td>
                                                <td className="px-4 py-4 text-slate-500">{report.usage_count}</td>
                                            </tr>
                                        );
                                    }) : (
                                        <tr><td colSpan={4} className="p-10 text-center text-slate-400">No usage reports found</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden flex flex-col">
                        <div className="p-4 border-b border-slate-100 bg-slate-50">
                            <h3 className="font-bold text-sm text-slate-800">Logs {selectedEquipment ? `— ${selectedEquipment.equipment_code}` : "(Select equipment)"}</h3>
                        </div>
                        <div className="flex-1 overflow-auto p-4 space-y-4 max-h-[500px]">
                            {selectedEquipmentLogs.usage.length > 0 ? selectedEquipmentLogs.usage.map((log) => (
                                <div key={log.id} className="rounded-3xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
                                    <div className="flex items-center justify-between gap-4 mb-3">
                                        <div>
                                            <p className="text-sm font-semibold text-slate-800">{log.usage_date}</p>
                                            <p className="text-xs text-slate-500">{log.notes || 'No notes added'}</p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button type="button" onClick={() => openUsageEditModal(log)} className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:text-primary hover:border-primary transition">
                                                <Edit2 className="w-4 h-4" />
                                            </button>
                                            <button type="button" onClick={() => handleUsageDelete(log.id)} className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:text-rose-600 hover:border-rose-200 transition">
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between gap-4">
                                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Fuel</p>
                                        <span className="rounded-2xl bg-slate-100 px-3 py-1 text-sm font-bold text-slate-800">{log.fuel_used} L</span>
                                        <span className="rounded-2xl bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-700">{log.working_hours} hrs</span>
                                    </div>
                                </div>
                            )) : (
                                <div className="text-center text-slate-400 text-sm mt-10">Select equipment to view logs</div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const renderTransfer = () => (
        <div className="space-y-6 p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-lg font-bold text-slate-800">Transfer Equipment</h2>
                    <p className="text-sm text-slate-500">Create a transfer request for equipment between active projects or return it to the central yard.</p>
                </div>
                <button onClick={() => { setTransferForm({ equipment_id: selectedEquipment?.id, to_project_id: undefined, transfer_date: new Date().toISOString().split('T')[0], condition_notes: '' }); setTransferError(null); setTransferFieldErrors({}); setIsTransferModalOpen(true); }} className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-500/20 hover:bg-blue-700 transition-all">
                    <ArrowRightLeft className="w-4 h-4" /> Create Transfer
                </button>
            </div>

            <div className="rounded-[2rem] border border-slate-200 bg-white p-8 shadow-sm">
                {isLoading ? (
                    <div className="text-center max-w-xl mx-auto mb-10">
                        <div className="mx-auto mb-6 grid h-16 w-16 place-items-center rounded-full bg-slate-100 text-slate-500 shadow-sm">
                            <div className="h-6 w-6 animate-spin rounded-full border-2 border-current border-t-transparent" />
                        </div>
                        <h3 className="text-xl font-bold text-slate-900">Loading Equipment</h3>
                        <p className="mt-3 text-sm leading-6 text-slate-500">Please wait while equipment data is being loaded.</p>
                    </div>
                ) : filteredEquipment.length === 0 ? (
                    <div className="text-center max-w-xl mx-auto mb-10">
                        <div className="mx-auto mb-6 grid h-16 w-16 place-items-center rounded-full bg-blue-100 text-blue-600 shadow-sm">
                            <ArrowRightLeft className="w-6 h-6" />
                        </div>
                        <h3 className="text-xl font-bold text-slate-900">Initiate Equipment Transfer</h3>
                        <p className="mt-3 text-sm leading-6 text-slate-500">Click the Create Transfer button at the top right to seamlessly transfer equipment between active projects or return it to the central yard.</p>
                    </div>
                ) : (
                    <div className="overflow-auto rounded-3xl border border-slate-100 bg-slate-50 shadow-sm">
                        <table className="w-full text-left min-w-[900px]">
                            <thead className="bg-slate-100 sticky top-0 z-10 text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                                <tr>
                                    <th className="px-6 py-4 border-b border-slate-200">Equipment</th>
                                    <th className="px-6 py-4 border-b border-slate-200">Current Project</th>
                                    <th className="px-6 py-4 border-b border-slate-200">Condition</th>
                                    <th className="px-6 py-4 border-b border-slate-200">Usage</th>
                                    <th className="px-6 py-4 border-b border-slate-200 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {pagedData.map((item: any) => (
                                    <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="px-6 py-4">
                                            <p className="font-bold text-slate-800">{item.equipment_name}</p>
                                            <p className="text-xs text-slate-500">{item.equipment_code}</p>
                                        </td>
                                        <td className="px-6 py-4 text-slate-700">{item.project_id ? (projects.find(p => Number(p.id) === Number(item.project_id))?.project_name || projects.find(p => Number(p.id) === Number(item.project_id))?.name || `Project ${item.project_id}`) : 'Not Allocated'}</td>
                                        <td className="px-6 py-4">
                                            <span className={`px-2 py-1 text-[10px] font-bold rounded-lg ${conditionColors[item.condition] || 'bg-slate-100 text-slate-600'}`}>
                                                {item.condition}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-slate-700">{item.working_hours ?? 'N/A'} hrs</td>
                                        <td className="px-6 py-4 text-right">
                                            <div className="flex justify-end items-center gap-2">
                                                <button type="button" onClick={() => openTransferHistoryModal(item)} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 hover:text-primary transition-all" title="View Transfer History">
                                                    <Eye className="w-4 h-4" /> View
                                                </button>
                                                <button onClick={() => { setSelectedEquipment(item); openTransferModal(item); }} className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-3 py-2 text-xs font-bold text-white hover:bg-blue-600 transition-all">
                                                    <ArrowRightLeft className="w-4 h-4" /> Transfer
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );

    const renderMaintenance = () => (
        <div className="space-y-6 p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h2 className="text-lg font-bold text-slate-800">Maintenance & Servicing</h2>
                    <p className="text-sm text-slate-500">Schedule and review equipment maintenance records with project-level visibility.</p>
                </div>
                <button onClick={() => {
                    setFormData({
                        equipment_id: selectedEquipment?.id || undefined,
                        description: '',
                        maintenance_date: new Date().toISOString().split('T')[0],
                        cost: 0,
                        next_maintenance_date: '',
                        project_id: selectedEquipment?.project_id || effectiveProjectId || ''
                    });
                    setMaintenanceError(null);
        setMaintenanceFieldErrors({});
        setIsMaintenanceModalOpen(true);
                }} className="px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-blue-600 transition-all shadow-lg shadow-primary/20">
                    <Plus className="w-4 h-4" /> Schedule Maintenance
                </button>
            </div>

            {(validEquipmentIds ? maintenanceAlerts.filter(a => validEquipmentIds.has(Number(a.equipment_id))) : maintenanceAlerts).length > 0 && (
                <div className="flex gap-4 overflow-x-auto pb-2">
                    {(validEquipmentIds ? maintenanceAlerts.filter(a => validEquipmentIds.has(Number(a.equipment_id))) : maintenanceAlerts).map((alert, i) => (
                        <div key={i} onClick={() => {
                            const eq = activeEquipmentList.find(e => e.id === alert.equipment_id) || equipmentList.find(e => e.id === alert.equipment_id);
                            if (eq) setSelectedEquipment(eq);
                        }} className={`cursor-pointer min-w-[250px] rounded-xl border p-4 ${alert.status === 'OVERDUE' ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'} hover:scale-[1.02] transition-transform`}>
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <h4 className="font-bold text-sm text-slate-800">{alert.equipment_code}</h4>
                                    <p className="text-xs text-slate-600 mt-1">Due: {alert.maintenance_date} ({alert.days_until} days)</p>
                                </div>
                                <Wrench className={`w-4 h-4 ${alert.status === 'OVERDUE' ? 'text-red-500' : 'text-amber-500'}`} />
                            </div>
                            <span className={`inline-block mt-3 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${alert.status === 'OVERDUE' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                                {alert.status}
                            </span>
                        </div>
                    ))}
                </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-6">
                <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <h3 className="font-bold text-sm text-slate-800">Maintenance Logs {selectedEquipment ? `- ${selectedEquipment.equipment_name}` : "- All Equipment"}</h3>
                    <div className="flex items-center gap-3">
                        <select
                            value={selectedEquipment?.id || ''}
                            onChange={(e) => {
                                const id = e.target.value ? Number(e.target.value) : null;
                                const eq = activeEquipmentList.find(x => Number(x.id) === Number(id));
                                setSelectedEquipment(eq || null);
                            }}
                            className="px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none bg-white font-medium text-slate-700 min-w-[200px]"
                        >
                            <option value="">All Equipment (Fleet View)</option>
                            {activeEquipmentList.map(eq => (
                                <option key={eq.id} value={eq.id}>{eq.equipment_code} - {eq.equipment_name}</option>
                            ))}
                        </select>

                    </div>
                </div>
                <div className="overflow-auto max-h-[520px]">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 sticky top-0 text-[10px] uppercase font-bold text-slate-500 tracking-wider whitespace-nowrap">
                            <tr>
                                <th className="p-4">Project</th>
                                <th className="p-4">BOQ Item</th>
                                <th className="p-4">Equipment</th>
                                <th className="p-4 min-w-[260px]">Description</th>
                                <th className="p-4">Maintenance Date</th>
                                <th className="p-4">Cost</th>
                                <th className="p-4">Next Maintenance Date</th>
                                <th className="p-4">Created / Completed</th>
                                <th className="p-4">Status</th>
                                <th className="p-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {isLoading ? (
                                <tr><td colSpan={10} className="p-8 text-center text-slate-400">Loading maintenance records...</td></tr>
                            ) : pagedData.length > 0 ? pagedData.map((logItem: any) => {
                                const log = logItem as any;
                                return (
                                    <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="p-4 whitespace-nowrap align-top">{log.project_id ? (projects.find(p => Number(p.id) === Number(log.project_id))?.project_name || projects.find(p => Number(p.id) === Number(log.project_id))?.name || `Project #${log.project_id}`) : '-'}</td>
                                        <td className="p-4 whitespace-nowrap align-top">{log.boq_item_id ? (boqItems.find(b => Number(b.id) === Number(log.boq_item_id))?.item_name || boqItems.find(b => Number(b.id) === Number(log.boq_item_id))?.name || `BOQ Item #${log.boq_item_id}`) : '-'}</td>
                                        <td className="p-4 whitespace-nowrap font-bold align-top">{log.equipment_id ? (equipmentList.find(e => e.id === log.equipment_id)?.equipment_name || equipmentList.find(e => e.id === log.equipment_id)?.equipment_code || `EQ-${log.equipment_id}`) : '-'}</td>
                                        <td className="p-4 text-slate-700 min-w-[260px] max-w-[380px] whitespace-normal leading-relaxed break-words align-top">{log.description || '—'}</td>
                                        <td className="p-4 whitespace-nowrap align-top">{log.maintenance_date || '-'}</td>
                                        <td className="p-4 font-bold text-slate-800 whitespace-nowrap align-top">₹{(log.cost || 0).toLocaleString()}</td>
                                        <td className="p-4 whitespace-nowrap align-top">{log.next_maintenance_date || '-'}</td>






                                        <td className="p-4 whitespace-nowrap">
                                            <div className="flex flex-col gap-1">
                                                <span className="text-[10px] text-slate-500">Created: {log.created_at ? new Date(log.created_at).toLocaleDateString() : '-'}</span>
                                                <span className="text-[10px] text-slate-500">Completed: {log.completed_at ? new Date(log.completed_at).toLocaleDateString() : '-'}</span>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <span className={`px-2 py-1 text-[10px] font-bold rounded-lg ${(log.status === 'COMPLETED' || log.is_completed || !!log.completed_at) ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                                {(log.status === 'COMPLETED' || log.is_completed || !!log.completed_at) ? 'Completed' : (log.status || 'Pending')}
                                            </span>
                                        </td>
                                        <td className="p-4 text-right">
                                            <div className="flex justify-end gap-1">
                                                {!(log.status === 'COMPLETED' || log.is_completed || !!log.completed_at) && (
                                                    <button onClick={() => handleCompleteMaintenance(log.id, log.equipment_id || selectedEquipment?.id || 0)} className="p-1.5 rounded text-emerald-500 hover:text-white hover:bg-emerald-500" title="Complete Maintenance">
                                                        <Check className="w-4 h-4" />
                                                    </button>
                                                )}
                                                <button onClick={() => { setSelectedEquipment(equipmentList.find(eq => eq.id === log.equipment_id) || null); setFormData({ ...log, equipment_id: log.equipment_id || selectedEquipment?.id }); setIsMaintenanceModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded" title="Edit">
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                                <button onClick={() => {
                                                    setMaintenanceToDelete({ id: log.id, equipment_id: log.equipment_id || selectedEquipment?.id || 0 });
                                                    setIsMaintenanceDeleteModalOpen(true);
                                                }} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded" title="Delete">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            }) : (
                                <tr><td colSpan={10} className="p-10 text-center text-slate-400">No maintenance records found</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );

    const renderRental = () => {
        const totalCost = filteredRental.reduce((s, r) => s + (r.total_cost || 0), 0);
        const rentalCount = allRentalLogs.length > 0 ? allRentalLogs.length : filteredRental.reduce((s, r) => s + (r.rental_count || 0), 0);
        const totalDays = filteredRental.reduce((s, r) => s + (r.total_days || 0), 0);
        const avgRevPerDay = totalDays ? Math.round(totalCost / totalDays) : 0;

        return (
            <div className="space-y-6 p-6">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div>
                        <h2 className="text-lg font-bold text-slate-800">Rental & Cost Tracking</h2>
                        <p className="text-sm text-slate-500">Overview of rentals and per-equipment rental history.</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <button onClick={() => openAddRentalModal()} className="inline-flex items-center gap-2 rounded-full bg-violet-500 px-4 py-2 text-white text-sm font-bold hover:bg-violet-600 transition-all shadow-lg">
                            <Plus className="w-4 h-4" /> Add Rental
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">Total Rental Cost</p>
                        <p className="text-2xl font-bold text-violet-600">₹{totalCost.toLocaleString()}</p>
                        <p className="text-xs text-slate-500 mt-1">All time</p>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">Rental Count</p>
                        <p className="text-2xl font-bold text-slate-800">{rentalCount}</p>
                        <p className="text-xs text-slate-500 mt-1">Contracts executed</p>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">Total Days</p>
                        <p className="text-2xl font-bold text-slate-800">{totalDays}</p>
                        <p className="text-xs text-slate-500 mt-1">Days rented out</p>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">Avg Rev/Day</p>
                        <p className="text-2xl font-bold text-amber-500">₹{avgRevPerDay.toLocaleString()}</p>
                        <p className="text-xs text-slate-500 mt-1">Across fleet</p>
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-100 bg-white p-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-3 gap-3">
                        <h3 className="font-bold text-sm text-slate-800">Rental History</h3>
                    </div>
                    <div className="overflow-auto max-h-[500px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 sticky top-0 text-[10px] uppercase font-bold text-slate-500">
                                <tr>
                                    <th className="p-3">Equipment</th>
                                    <th className="p-3">Start Date</th>
                                    <th className="p-3">End Date</th>
                                    <th className="p-3">Rental Cost</th>
                                    <th className="p-3">Client</th>
                                    <th className="p-3">Duration</th>
                                    <th className="p-3">Per Day Cost</th>
                                    <th className="p-3">Notes</th>
                                    <th className="p-3">Created At</th>
                                    <th className="p-3">Status</th>
                                    <th className="p-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {isLoading ? (
                                    <tr><td colSpan={11} className="p-8 text-center text-slate-400">Loading rental records...</td></tr>
                                ) : (() => {
                                    const displayedLogs = pagedData;

                                    if (displayedLogs.length === 0) {
                                        return <tr><td colSpan={11} className="p-10 text-center text-slate-400">No rental records found</td></tr>;
                                    }

                                    return displayedLogs.map((r: any) => {
                                        const eq = equipmentList.find(e => e.id === r.equipment_id);
                                        const eqName = eq ? eq.equipment_name || eq.equipment_code : `EQ-${r.equipment_id}`;
                                        return (
                                            <tr key={r.id} className="hover:bg-slate-50">
                                                <td className="p-3 font-bold text-slate-800">{eqName}</td>
                                                <td className="p-3 whitespace-nowrap">{r.start_date}</td>
                                                <td className="p-3 whitespace-nowrap">{r.end_date}</td>
                                                <td className="p-3 font-bold text-violet-600">₹{(r.rental_cost || 0).toLocaleString()}</td>
                                                <td className="p-3 font-medium text-slate-700">{r.client_name}</td>
                                                <td className="p-3 text-slate-700 whitespace-nowrap">{r.duration ? `${r.duration} days` : '-'}</td>
                                                <td className="p-3 text-slate-600 whitespace-nowrap">{r.per_day_cost ? `₹${r.per_day_cost.toLocaleString()}` : '-'}</td>
                                                <td className="p-3 text-slate-500 max-w-[150px] truncate" title={r.notes}>{r.notes || '-'}</td>
                                                <td className="p-3 text-xs text-slate-500 whitespace-nowrap">{r.created_at ? r.created_at.split('T')[0] : '-'}</td>
                                                <td className="p-3 whitespace-nowrap">
                                                    <span className={`px-2 py-1 text-[10px] font-bold rounded-lg ${r.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                        {r.status || 'COMPLETED'}
                                                    </span>
                                                </td>
                                                <td className="p-3 text-right whitespace-nowrap">
                                                    <div className="flex items-center justify-end gap-1">
                                                        <button onClick={() => viewRental(r.id)} className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded" title="View"><Eye className="w-4 h-4" /></button>
                                                        <button onClick={() => openEditRentalModal(r)} className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10 rounded" title="Edit"><Edit2 className="w-4 h-4" /></button>
                                                        <button onClick={() => handleRentalDeleteClick(r.id)} className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded" title="Delete"><Trash2 className="w-4 h-4" /></button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    });
                                })()}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        );
    };

    const renderAlerts = () => (
        <div className="space-y-6 p-6">
            <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-slate-800">Intelligence & Export</h2>
                <div className="flex gap-3">
                    <button onClick={async () => { toast.loading("Generating PDF...", { id: 'pdf' }); await equipmentService.exportPdf(effectiveProjectId || undefined); toast.success("PDF downloaded!", { id: 'pdf' }); }} className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-sm font-bold flex items-center gap-2 hover:bg-slate-50 shadow-sm">
                        <FileText className="w-4 h-4 text-rose-500" /> Export PDF
                    </button>
                    <button onClick={async () => { toast.loading("Generating Excel...", { id: 'xl' }); await equipmentService.exportExcel(effectiveProjectId || undefined); toast.success("Excel downloaded!", { id: 'xl' }); }} className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-sm font-bold flex items-center gap-2 hover:bg-slate-50 shadow-sm">
                        <Download className="w-4 h-4 text-emerald-500" /> Export Excel
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                        <Activity className="w-4 h-4 text-primary" /> <h3 className="font-bold text-sm text-slate-800">Utilization Rate</h3>
                    </div>
                    <div className="p-4 space-y-4 max-h-[400px] overflow-auto">
                        {filteredUtilization.map(r => (
                            <div key={r.equipment_id}>
                                <div className="flex justify-between text-xs mb-1">
                                    <span className="font-bold text-slate-700">{equipmentList.find(e => e.id === r.equipment_id)?.equipment_name || r.equipment_code}</span>
                                    <span className="font-medium text-slate-500">{r.total_hours} hrs ({r.utilization_rate}%)</span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-2">
                                    <div className={`h-2 rounded-full ${r.utilization_rate > 75 ? 'bg-rose-500' : r.utilization_rate > 30 ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${Math.min(100, r.utilization_rate)}%` }}></div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-500" /> <h3 className="font-bold text-sm text-slate-800">Availability Map</h3>
                    </div>
                    <div className="overflow-auto max-h-[400px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-white sticky top-0 font-bold text-slate-400 text-[10px] uppercase">
                                <tr><th className="p-4">Equipment Name</th><th className="p-4">Status</th><th className="p-4">Project Name</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredAvailability.map(a => (
                                    <tr key={a.equipment_id} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-700">{(a as any).equipment_name || equipmentList.find(e => e.id === a.equipment_id)?.equipment_name || a.equipment_code}</td>
                                        <td className="p-4">
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${a.is_available ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                                                {a.is_available ? 'Available' : 'Allocated'}
                                            </span>
                                        </td>
                                        <td className="p-4 text-slate-500 font-medium">{a.project_id ? ((a as any).project_name || projects.find(p => Number(p.id) === Number(a.project_id))?.project_name || (projects.find(p => Number(p.id) === Number(a.project_id)) as any)?.name || assignedProjects.find(p => Number(p.id) === Number(a.project_id))?.project_name || (assignedProjects.find(p => Number(p.id) === Number(a.project_id)) as any)?.name || `Project #${a.project_id}`) : '-'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                        <Activity className="w-4 h-4 text-blue-500" /> <h3 className="font-bold text-sm text-slate-800">Usage Report</h3>
                    </div>
                    <div className="overflow-auto max-h-[400px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-white sticky top-0 font-bold text-slate-400 text-[10px] uppercase">
                                <tr><th className="p-4">Equipment</th><th className="p-4">Total Hrs</th><th className="p-4">Total Fuel</th><th className="p-4">Avg Hrs</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {(usageReport || []).map(u => (
                                    <tr key={u.equipment_id} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-700">{equipmentList.find(e => e.id === u.equipment_id)?.equipment_name || u.equipment_code}</td>
                                        <td className="p-4 text-slate-600 font-medium">{u.total_hours}</td>
                                        <td className="p-4 text-slate-600 font-medium">{u.total_fuel} L</td>
                                        <td className="p-4 text-slate-600 font-medium">{u.avg_hours}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                        <Activity className="w-4 h-4 text-violet-500" /> <h3 className="font-bold text-sm text-slate-800">Cost Report</h3>
                    </div>
                    <div className="overflow-auto max-h-[400px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-white sticky top-0 font-bold text-slate-400 text-[10px] uppercase">
                                <tr>
                                    <th className="p-4">Equipment</th>
                                    <th className="p-4">Total Cost</th>
                                    <th className="p-4">Rentals</th>
                                    <th className="p-4">Total Days</th>
                                    <th className="p-4">Rev/Day</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {(rentalCostReport || []).map((c: any) => (
                                    <tr key={c.equipment_id} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-700">{equipmentList.find(e => e.id === c.equipment_id)?.equipment_name || c.equipment_code}</td>
                                        <td className="p-4 text-slate-600 font-bold text-violet-600">₹{c.total_cost?.toLocaleString()}</td>
                                        <td className="p-4 text-slate-600 font-medium">{c.rental_count}</td>
                                        <td className="p-4 text-slate-600 font-medium">{c.total_days ?? 0}</td>
                                        <td className="p-4 text-slate-600 font-medium">₹{c.revenue_per_day?.toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden lg:col-span-2">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                        <Activity className="w-4 h-4 text-amber-500" /> <h3 className="font-bold text-sm text-slate-800">Purchase Report</h3>
                    </div>
                    <div className="overflow-auto max-h-[400px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-white sticky top-0 font-bold text-slate-400 text-[10px] uppercase">
                                <tr><th className="p-4">Type</th><th className="p-4">Asset Name</th><th className="p-4">Count</th><th className="p-4">Quantity</th><th className="p-4 text-right">Total Amount</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {purchaseReport.map((p, idx) => (
                                    <tr key={idx} className="hover:bg-slate-50">
                                        <td className="p-4 font-medium text-slate-700">
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${p.purchase_type === 'NEW' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                                                {p.purchase_type || 'NEW'}
                                            </span>
                                        </td>
                                        <td className="p-4 font-bold text-slate-800">{p.asset_name || '-'}</td>
                                        <td className="p-4 font-medium text-slate-600">{p.purchase_count || 0}</td>
                                        <td className="p-4 text-slate-500 whitespace-nowrap">{p.total_quantity || 0}</td>
                                        <td className="p-4 text-right font-bold text-primary">₹{(p.total_purchase_amount || 0).toLocaleString()}</td>
                                    </tr>
                                ))}
                                {purchaseReport.length === 0 && (
                                    <tr><td colSpan={5} className="p-8 text-center text-slate-400 text-sm">No purchase items found</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );

    const renderDashboard = () => (
        <div className="space-y-8 p-6">
            <div>
                <h2 className="inline-block text-sm font-extrabold text-slate-900 uppercase tracking-[0.16em] bg-blue-100/80 border-l-4 border-primary px-3 py-1 rounded-r-lg mb-4">Overview</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[
                        { title: "Total Equipment", value: dashStats.totalEquipment.toString(), sub: "Registered units", accent: "text-slate-800" },
                        { title: "Available", value: dashStats.available.toString(), sub: "Not allocated", accent: "text-emerald-500" },
                        { title: "Allocated", value: dashStats.allocated.toString(), sub: "Deployed to projects", accent: "text-blue-500" },
                        { title: "Rented", value: dashStats.rented.toString(), sub: "Active rentals", accent: "text-violet-600" },
                        { title: "Maintenance Alerts", value: dashStats.maintenanceAlerts.toString(), sub: "Pending checks", accent: "text-amber-500" },
                        { title: "Damaged", value: dashStats.damaged.toString(), sub: "Damaged units", accent: "text-rose-500" },
                        { title: "Rental Cost", value: `₹${dashStats.rentalCost.toLocaleString()}`, sub: "Current period", accent: "text-purple-500" },
                        { title: "Utilization Rate", value: `${Number(dashStats.utilizationRate || 0).toFixed(1).replace(/\.0$/, "")}%`, sub: "Average usage", accent: "text-indigo-500" },
                        { title: "Maintenance Cost", value: `₹${(dashStats.maintenanceCost || 0).toLocaleString()}`, sub: "Total spent", accent: "text-orange-500" }
                    ].map((stat) => (
                        <div key={stat.title} className="bg-slate-50 border border-slate-100 rounded-3xl p-5 shadow-sm hover:shadow-md transition-shadow">
                            <p className="inline-block text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-900 bg-blue-50/80 border-l-4 border-primary px-2.5 py-0.5 rounded-r-md mb-3">{stat.title}</p>
                            <p className={`text-2xl font-bold ${stat.accent}`}>{stat.value}</p>
                            <p className="text-xs text-slate-500 mt-2">{stat.sub}</p>
                        </div>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
                    <h3 className="text-sm font-bold text-slate-800 mb-4">Recent Alerts</h3>
                    <div className="space-y-4">
                        {filteredAlerts.length > 0 ? filteredAlerts.slice(0, 4).map((alert) => (
                            <div key={alert.equipment_id || alert.equipment_code || Math.random()} className="p-4 rounded-2xl border border-slate-100 bg-slate-50">
                                <div className="flex items-center justify-between gap-3">
                                    <div>
                                        <p className="text-sm font-semibold text-slate-900">{alert.equipment_name}</p>
                                        <p className="text-xs text-slate-500">{alert.equipment_code}</p>
                                    </div>
                                    <span className="text-[10px] uppercase tracking-[0.22em] font-bold text-rose-600 bg-rose-100 rounded-full px-2 py-1">Alert</span>
                                </div>
                                <p className="mt-3 text-xs text-slate-600">{alert.issues.map((issue: any) => issue.current_hours != null && issue.limit != null ? `${issue.type} (${issue.current_hours}/${issue.limit})` : (issue.message || issue.type)).join(' • ')}</p>
                            </div>
                        )) : (
                            <div className="text-center py-10 text-slate-400">No current alerts.</div>
                        )}
                    </div>
                </div>

                <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
                    <h3 className="text-sm font-bold text-slate-800 mb-4">Equipment Alerts</h3>
                    <div className="space-y-4">
                        {filteredAlerts && filteredAlerts.length > 0 ? (
                            filteredAlerts.slice(0, 6).map((alert) => (
                                <div key={alert.equipment_id || alert.equipment_code || Math.random()} className="p-3 rounded-2xl border border-slate-100 bg-slate-50">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <p className="text-sm font-semibold text-slate-900">{alert.equipment_name}</p>
                                            <p className="text-xs text-slate-500">{alert.equipment_code} {alert.project_id ? `— Project ${alert.project_id}` : ''}</p>
                                        </div>
                                        <span className="text-[10px] uppercase tracking-[0.22em] font-bold text-rose-600 bg-rose-100 rounded-full px-2 py-1">Alert</span>
                                    </div>
                                    {alert.issues && alert.issues.length > 0 && (
                                        <p className="mt-2 text-xs text-slate-600">{alert.issues.map((issue: any) => issue.current_hours != null && issue.limit != null ? `${issue.type} (${issue.current_hours}/${issue.limit})` : (issue.message || issue.type)).join(' • ')}</p>
                                    )}
                                </div>
                            ))
                        ) : (
                            <div className="text-center py-6 text-slate-400">No equipment alerts.</div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );

    return (
        <>
            <Navbar title="Asset Command" breadcrumb={["Manager", "Resources", "Equipment Registry"]} />
            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter flex flex-col">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Machinery & Equipment</h1>
                        <p className="text-slate-500 text-sm">Complete lifecycle tracking — allocation, usage, maintenance, cost.</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <select value={localProjectId} onChange={(e) => setLocalProjectId(e.target.value === "" ? "" : Number(e.target.value))} className="px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-primary/20 min-w-[220px] shadow-sm">
                            <option value="">All Projects</option>
                            {assignedProjects.map((p: any) => (
                                <option key={p.id || p.project_id} value={p.id || p.project_id}>
                                    {p.name || p.project_name || `Project #${p.id || p.project_id}`}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm w-fit mb-6 overflow-x-auto max-w-full">
                    {TABS.map(tab => (
                        <button key={tab} onClick={() => setActiveTab(tab)} className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === tab ? "bg-slate-100 text-slate-800 shadow-inner" : "text-slate-500 hover:bg-slate-50"}`}>
                            {tab}
                        </button>
                    ))}
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex-1 flex flex-col min-h-0">
                    <div className="flex-1 overflow-auto">
                        {activeTab === "Dashboard" && renderDashboard()}
                        {activeTab === "Machinery & Equipment List" && renderRegistry()}
                        {activeTab === "Usage" && renderUsage()}
                        {activeTab === "Transfer Equipment" && renderTransfer()}
                        {activeTab === "Maintenance" && renderMaintenance()}
                        {activeTab === "Rental" && renderRental()}
                        {activeTab === "Reports & Alerts" && renderAlerts()}
                    </div>
                    {activeTab !== "Dashboard" && (
                        <Pagination
                            currentPage={currentPage}
                            totalItems={currentListData.length}
                            pageSize={PAGE_SIZE}
                            onPageChange={setCurrentPage}
                            label={activeTab === "Machinery & Equipment List" ? "Assets" : activeTab === "Transfer Equipment" ? "Transfers" : "Records"}
                        />
                    )}
                </div>
            </PageTransition>

            <EquipmentFormModal
                isOpen={isEquipmentModalOpen}
                onClose={() => setIsEquipmentModalOpen(false)}
                onSave={async (data) => {
                    try {
                        const { cost_unit, unit, billing_mode, ...cleanData } = data;
                        if (cleanData.id) {
                            const { equipment_code, ...updatePayload } = cleanData;
                            await equipmentService.updateEquipment(cleanData.id, updatePayload);
                        } else {
                            await equipmentService.createEquipment(cleanData);
                        }
                        toast.success("Registry updated");
                        setIsEquipmentModalOpen(false);
                        fetchData();
                    } catch (err: any) {
                        const detail = err?.response?.data?.detail;
                        const msg = Array.isArray(detail)
                            ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(". ")
                            : (typeof detail === "string" ? detail : (err?.response?.data?.message || err?.message || "Failed to save asset"));
                        toast.error(msg);
                        throw new Error(msg);
                    }
                }}
                initialData={formData}
                selectedProjectId={effectiveProjectId}
                isViewOnly={isViewOnly}
                hideStatus={!formData.id}
                projects={assignedProjects}
            />

            <Modal isOpen={isAllocateModalOpen} onClose={() => setIsAllocateModalOpen(false)} title="Allocate Equipment" maxWidth="max-w-md">
                <div className="p-6 font-inter">
                    <form onSubmit={handleAllocate} className="space-y-5">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5 ml-1">EQUIPMENT NAME <span className="text-rose-500">*</span></label>
                            <input type="text" readOnly value={selectedEquipment?.equipment_name || ''} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none text-slate-500 font-medium cursor-not-allowed" />
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5 ml-1">TARGET PROJECT <span className="text-rose-500">*</span></label>
                            <select
                                required
                                value={formData.project_id || ''}
                                onChange={(e) => setFormData({ ...formData, project_id: e.target.value ? Number(e.target.value) : undefined })}
                                className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300"
                            >
                                <option value="">-- Select project to allocate --</option>
                                {projects.map(p => (
                                    <option key={p.id} value={p.id}>{p.project_name || p.name}</option>
                                ))}
                            </select>
                        </div>


                        <div className="flex justify-end gap-3 mt-8">
                            {(allocationStatus.allocated || Boolean(selectedEquipment?.project_id)) ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={handleDeallocate}
                                        className="px-6 py-2.5 text-sm font-bold rounded-xl transition-colors text-rose-500 hover:bg-rose-50 border border-transparent"
                                    >
                                        Deallocate
                                    </button>
                                    <button type="button" onClick={() => setIsAllocateModalOpen(false)} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                                </>
                            ) : (
                                <>
                                    <button type="button" onClick={() => setIsAllocateModalOpen(false)} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                                    <button type="submit" className="px-8 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all flex items-center gap-2 active:scale-95">Allocate</button>
                                </>
                            )}
                        </div>
                    </form>
                </div>
            </Modal>

            <Modal isOpen={isUsageModalOpen} onClose={() => { setIsUsageModalOpen(false); setUsageError(null); setUsageFieldErrors({}); }} title={formData?.id ? "Edit Equipment Usage" : "Log Equipment Usage"} maxWidth="max-w-md">
                <form onSubmit={handleUsageSave} noValidate className="p-6 font-inter space-y-4">
                    {usageError && (
                        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                            {usageError}
                        </div>
                    )}

                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Equipment <span className="text-rose-500">*</span></label>
                        <CustomSelect
                            value={formData.equipment_id || selectedEquipment?.id || ''}
                            onChange={(val) => {
                                setFormData({ ...formData, equipment_id: val ? Number(val) : '' });
                                setUsageFieldErrors(prev => { const n = { ...prev }; delete n.equipment_id; return n; });
                                if (usageError) setUsageError(null);
                            }}
                            options={[
                                { id: '', label: '-- Choose equipment --' },
                                ...activeEquipmentList.map(eq => ({
                                    id: eq.id,
                                    label: `${eq.equipment_name} (${eq.equipment_code})`
                                }))
                            ]}
                            placeholder="-- Choose equipment --"
                            searchable={false}
                            maxHeight="max-h-56"
                            portal
                            error={Boolean(usageFieldErrors.equipment_id)}
                        />
                        {usageFieldErrors.equipment_id && <p className="text-[11px] font-semibold text-rose-500 mt-1">{usageFieldErrors.equipment_id}</p>}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Working Hours <span className="text-rose-500">*</span></label>
                            <input type="number" min="0" value={formData.working_hours ?? ''} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => { setFormData({ ...formData, working_hours: parseNonNegativeInput(e) }); setUsageFieldErrors(prev => { const n = { ...prev }; delete n.working_hours; return n; }); if (usageError) setUsageError(null); }} className={`w-full px-4 py-2 bg-slate-50 border ${usageFieldErrors.working_hours ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} rounded-xl text-sm outline-none focus:border-primary`} />
                            {usageFieldErrors.working_hours && <p className="text-[11px] font-semibold text-rose-500 mt-1">{usageFieldErrors.working_hours}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Fuel Used (L) <span className="text-rose-500">*</span></label>
                            <input type="number" min="0" value={formData.fuel_used ?? ''} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => { setFormData({ ...formData, fuel_used: parseNonNegativeInput(e) }); setUsageFieldErrors(prev => { const n = { ...prev }; delete n.fuel_used; return n; }); if (usageError) setUsageError(null); }} className={`w-full px-4 py-2 bg-slate-50 border ${usageFieldErrors.fuel_used ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} rounded-xl text-sm outline-none focus:border-primary`} />
                            {usageFieldErrors.fuel_used && <p className="text-[11px] font-semibold text-rose-500 mt-1">{usageFieldErrors.fuel_used}</p>}
                        </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Fuel Cost (₹) (Optional)</label>
                            <input type="number" min="0" placeholder="0.00" value={formData.fuel_cost ?? ''} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => { setFormData({ ...formData, fuel_cost: parseNonNegativeInput(e) }); setUsageFieldErrors(prev => { const n = { ...prev }; delete n.fuel_cost; return n; }); if (usageError) setUsageError(null); }} className={`w-full px-4 py-2 bg-slate-50 border ${usageFieldErrors.fuel_cost ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} rounded-xl text-sm outline-none focus:border-primary`} />
                            {usageFieldErrors.fuel_cost && <p className="text-[11px] font-semibold text-rose-500 mt-1">{usageFieldErrors.fuel_cost}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">BOQ Item (Optional)</label>
                            <CustomSelect
                                value={formData.boq_item_id || ''}
                                onChange={(val) => setFormData({ ...formData, boq_item_id: val ? Number(val) : '' })}
                                options={[
                                    { id: '', label: '-- Choose BOQ Item --' },
                                    ...boqItems.map((boq: any) => ({
                                        id: boq.id,
                                        label: boq.item_name || boq.name || `BOQ ${boq.id}`
                                    }))
                                ]}
                                placeholder="-- Choose BOQ Item --"
                                searchable={false}
                                maxHeight="max-h-48"
                                portal
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Usage Date <span className="text-rose-500">*</span></label>
                        <input type="date" value={formData.usage_date || new Date().toISOString().split('T')[0]} onChange={(e) => { setFormData({ ...formData, usage_date: e.target.value }); setUsageFieldErrors(prev => { const n = { ...prev }; delete n.usage_date; return n; }); if (usageError) setUsageError(null); }} className={`w-full px-4 py-2 bg-slate-50 border ${usageFieldErrors.usage_date ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} rounded-xl text-sm outline-none focus:border-primary`} />
                        {usageFieldErrors.usage_date && <p className="text-[11px] font-semibold text-rose-500 mt-1">{usageFieldErrors.usage_date}</p>}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Notes</label>
                        <textarea rows={2} value={formData.notes || ''} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary" />
                    </div>
                    <div className="flex justify-end gap-3 mt-6">
                        <button type="button" onClick={() => setIsUsageModalOpen(false)} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                        <button type="submit" className="px-6 py-2.5 bg-emerald-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-emerald-500/20">Save Usage</button>
                    </div>
                </form>
            </Modal>

            <Modal isOpen={isMaintenanceModalOpen} onClose={() => { setIsMaintenanceModalOpen(false); setMaintenanceError(null); setMaintenanceFieldErrors({}); }} title={formData?.id ? "Edit Maintenance" : "Schedule Maintenance"} maxWidth="max-w-md">
                <form onSubmit={handleMaintenanceSave} noValidate className="p-6 font-inter space-y-4">
                    {maintenanceError && (
                        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                            {maintenanceError}
                        </div>
                    )}

                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Project <span className="text-rose-500">*</span></label>
                        <select value={formData.project_id || ''} onChange={(e) => { setFormData({ ...formData, project_id: e.target.value ? Number(e.target.value) : '' }); setMaintenanceFieldErrors(prev => { const n = { ...prev }; delete n.project_id; return n; }); if (maintenanceError) setMaintenanceError(null); }} className={`w-full px-4 py-2 bg-slate-50 border ${maintenanceFieldErrors.project_id ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} rounded-xl text-sm outline-none focus:border-primary`}>
                            <option value="">-- Select Project --</option>
                            {assignedProjects.map(project => (
                                <option key={project.id} value={project.id}>{project.project_name || `Project ${project.id}`}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">EQUIPMENT <span className="text-rose-500">*</span></label>
                        <CustomSelect
                            value={formData.equipment_id || selectedEquipment?.id || ''}
                            onChange={(val) => {
                                setFormData({ ...formData, equipment_id: val ? Number(val) : '' });
                                setMaintenanceFieldErrors(prev => { const n = { ...prev }; delete n.equipment_id; return n; });
                                if (maintenanceError) setMaintenanceError(null);
                            }}
                            options={[
                                { id: '', label: '-- Choose equipment --' },
                                ...equipmentList.filter(eq => {
                                    if (formData.equipment_id && Number(eq.id) === Number(formData.equipment_id)) return true;
                                    const isUnderMaintenance = allMaintenanceLogs.some(m => Number(m.equipment_id) === Number(eq.id) && m.status !== 'COMPLETED');
                                    const isOnRent = allRentalLogs.some(r => Number(r.equipment_id) === Number(eq.id) && r.status !== 'CANCELLED' && r.status !== 'COMPLETED');
                                    return !isUnderMaintenance && !isOnRent;
                                }).map(eq => ({
                                    id: eq.id,
                                    label: `${eq.equipment_name} (${eq.equipment_code})`
                                }))
                            ]}
                            placeholder="-- Choose equipment --"
                            searchable={false}
                            maxHeight="max-h-56"
                            portal
                            error={Boolean(maintenanceFieldErrors.equipment_id)}
                        />
                        {maintenanceFieldErrors.equipment_id && <p className="text-[11px] font-semibold text-rose-500 mt-1">{maintenanceFieldErrors.equipment_id}</p>}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Description <span className="text-rose-500">*</span></label>
                            <input type="text" placeholder="Enter maintenance details..." value={formData.description || ''} onChange={(e) => { setFormData({ ...formData, description: e.target.value }); setMaintenanceFieldErrors(prev => { const n = { ...prev }; delete n.description; return n; }); if (maintenanceError) setMaintenanceError(null); }} className={`w-full px-4 py-2 bg-slate-50 border ${maintenanceFieldErrors.description ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} rounded-xl text-sm outline-none focus:border-primary`} />
                            {maintenanceFieldErrors.description && <p className="text-[11px] font-semibold text-rose-500 mt-1">{maintenanceFieldErrors.description}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Maintenance Date <span className="text-rose-500">*</span></label>
                            <input type="date" value={formData.maintenance_date || ''} onChange={(e) => { setFormData({ ...formData, maintenance_date: e.target.value }); setMaintenanceFieldErrors(prev => { const n = { ...prev }; delete n.maintenance_date; return n; }); if (maintenanceError) setMaintenanceError(null); }} className={`w-full px-4 py-2 bg-slate-50 border ${maintenanceFieldErrors.maintenance_date ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} rounded-xl text-sm outline-none focus:border-primary`} />
                            {maintenanceFieldErrors.maintenance_date && <p className="text-[11px] font-semibold text-rose-500 mt-1">{maintenanceFieldErrors.maintenance_date}</p>}
                        </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Cost (₹) <span className="text-rose-500">*</span></label>
                            <input type="number" min="0" placeholder="0" value={formData.cost ?? ''} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => { setFormData({ ...formData, cost: parseNonNegativeInput(e) }); setMaintenanceFieldErrors(prev => { const n = { ...prev }; delete n.cost; return n; }); if (maintenanceError) setMaintenanceError(null); }} className={`w-full px-4 py-2 bg-slate-50 border ${maintenanceFieldErrors.cost ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} rounded-xl text-sm outline-none focus:border-primary`} />
                            {maintenanceFieldErrors.cost && <p className="text-[11px] font-semibold text-rose-500 mt-1">{maintenanceFieldErrors.cost}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Next Maintenance Date</label>
                            <input type="date" value={formData.next_maintenance_date || ''} onChange={(e) => { setFormData({ ...formData, next_maintenance_date: e.target.value }); setMaintenanceFieldErrors(prev => { const n = { ...prev }; delete n.next_maintenance_date; return n; }); if (maintenanceError) setMaintenanceError(null); }} className={`w-full px-4 py-2 bg-slate-50 border ${maintenanceFieldErrors.next_maintenance_date ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} rounded-xl text-sm outline-none focus:border-primary`} />
                            {maintenanceFieldErrors.next_maintenance_date && <p className="text-[11px] font-semibold text-rose-500 mt-1">{maintenanceFieldErrors.next_maintenance_date}</p>}
                        </div>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">BOQ Item (Optional)</label>
                        <select value={formData.boq_item_id || ''} onChange={(e) => setFormData({ ...formData, boq_item_id: e.target.value ? Number(e.target.value) : '' })} className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary">
                            <option value="">-- Choose BOQ Item --</option>
                            {boqItems.map((boq: any) => (
                                <option key={boq.id} value={boq.id}>{boq.item_name || boq.name || `BOQ ${boq.id}`}</option>
                            ))}
                        </select>
                    </div>
                    <div className="flex justify-end gap-3 mt-6">
                        <button type="button" onClick={() => setIsMaintenanceModalOpen(false)} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                        <button type="submit" className="px-6 py-2.5 bg-emerald-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-emerald-500/20">Save Maintenance</button>
                    </div>
                </form>
            </Modal>

            <Modal isOpen={isRentalModalOpen} onClose={() => { setIsRentalModalOpen(false); setIsRentalViewOnly(false); setRentalError(null); setRentalFieldErrors({}); }} title={isRentalViewOnly ? "View Rental" : (formData.id ? "Edit Rental" : "Add Rental Record")} maxWidth="max-w-2xl">
                {isRentalViewOnly ? (
                    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Equipment</p><p className="text-sm font-medium text-slate-700">{activeEquipmentList.find(eq => eq.id === formData.equipment_id)?.equipment_name || equipmentList.find(eq => eq.id === formData.equipment_id)?.equipment_name || `EQ-${formData.equipment_id}`}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Status</p><p className="text-sm font-bold text-slate-800"><span className={`px-2 py-1 text-[10px] rounded-lg ${formData.status === 'CANCELLED' ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-700'}`}>{formData.status || 'ACTIVE'}</span></p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Start Date</p><p className="text-sm font-medium text-slate-700">{formData.start_date || '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">End Date</p><p className="text-sm font-medium text-slate-700">{formData.end_date || '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Expected End Date</p><p className="text-sm font-medium text-slate-700">{formData.expected_end_date || '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Actual Return Date</p><p className="text-sm font-medium text-slate-700">{formData.actual_return_date || '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Rental Cost</p><p className="text-sm font-medium text-slate-700">{formData.rental_cost !== undefined && formData.rental_cost !== null ? `₹${Number(formData.rental_cost).toLocaleString()}` : '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Billing Mode</p><p className="text-sm font-medium text-slate-700">{formData.billing_mode || 'N/A'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Total Hours</p><p className="text-sm font-medium text-slate-700">{formData.total_hours != null ? `${formData.total_hours} hrs` : '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Duration (Days)</p><p className="text-sm font-medium text-slate-700">{formData.duration || '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Per Day Cost</p><p className="text-sm font-medium text-slate-700">{formData.per_day_cost !== undefined && formData.per_day_cost !== null ? `₹${Number(formData.per_day_cost).toLocaleString()}` : '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Client ID</p><p className="text-sm font-medium text-slate-700">{formData.client_id ?? '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Client Name</p><p className="text-sm font-medium text-slate-700">{formData.client_name || '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Project</p><p className="text-sm font-medium text-slate-700">{(projects.find(p => Number(p.id) === Number(formData.project_id)) || assignedProjects.find(p => Number(p.id) === Number(formData.project_id)))?.project_name || '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">BOQ Item</p><p className="text-sm font-medium text-slate-700">{(rentalBoqItems.find((b: any) => Number(b.id) === Number(formData.boq_item_id)) || boqItems.find((b: any) => Number(b.id) === Number(formData.boq_item_id)))?.item_name || '-'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Is Received</p><p className="text-sm font-medium text-slate-700">{formData.is_received ? 'Yes' : 'No'}</p></div>
                            <div><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Is Returned</p><p className="text-sm font-medium text-slate-700">{formData.is_returned ? 'Yes' : 'No'}</p></div>
                            <div className="sm:col-span-2"><p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1">Notes</p><p className="text-sm font-medium text-slate-700 whitespace-pre-wrap">{formData.notes || '-'}</p></div>
                        </div>
                        <div className="flex justify-end pt-4">
                            <button type="button" onClick={() => { setIsRentalModalOpen(false); setIsRentalViewOnly(false); }} className="px-6 py-2.5 bg-blue-500 text-white text-sm font-bold rounded-xl shadow-lg shadow-blue-500/20 hover:bg-blue-600 transition-all">Close</button>
                        </div>
                    </div>
                ) : (
                    <form onSubmit={handleRentalSave} noValidate className="p-6 font-inter space-y-4 max-h-[75vh] overflow-y-auto">
                        {rentalError && (
                            <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                                {rentalError}
                            </div>
                        )}
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">EQUIPMENT <span className="text-rose-500">*</span></label>
                            <CustomSelect
                                disabled={isRentalViewOnly || Boolean(formData.id)}
                                value={formData.equipment_id || selectedEquipment?.id || ''}
                                onChange={(val) => {
                                    const eq = equipmentList.find(item => Number(item.id) === Number(val));
                                    const eqBilling = (eq as any)?.billing_mode || eq?.cost_unit
                                        ? normalizeEquipmentCostUnit((eq as any)?.billing_mode || eq?.cost_unit)
                                        : 'PER_DAY';
                                    setFormData({ ...formData, equipment_id: val ? Number(val) : '', billing_mode: eqBilling });
                                    setRentalFieldErrors(prev => { const n = { ...prev }; delete n.equipment_id; return n; });
                                    if (rentalError) setRentalError(null);
                                }}
                                options={[
                                    { id: '', label: '-- Choose equipment --' },
                                    ...activeEquipmentList.filter(eq => {
                                        if (Number(eq.id) === Number(formData.equipment_id)) return true;
                                        const isRented = allRentalLogs.some(r => Number(r.equipment_id) === Number(eq.id) && r.status !== 'CANCELLED' && r.status !== 'COMPLETED');
                                        const isInMaintenance = allMaintenanceLogs.some(m => Number(m.equipment_id) === Number(eq.id) && m.status !== 'COMPLETED');
                                        return !isRented && !isInMaintenance && (!eq.project_id);
                                    }).map(eq => ({
                                        id: eq.id,
                                        label: `${eq.equipment_name} (${eq.equipment_code})`
                                    }))
                                ]}
                                placeholder="-- Choose equipment --"
                                searchable={false}
                                maxHeight="max-h-56"
                                portal
                                error={Boolean(rentalFieldErrors.equipment_id)}
                            />
                            {rentalFieldErrors.equipment_id && <p className="text-[11px] font-semibold text-rose-500 mt-1">{rentalFieldErrors.equipment_id}</p>}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">START DATE <span className="text-rose-500">*</span></label>
                                <input type="date" required value={formData.start_date || ''} onChange={(e) => { setFormData({ ...formData, start_date: e.target.value }); setRentalFieldErrors(prev => { const n = { ...prev }; delete n.start_date; return n; }); if (rentalError) setRentalError(null); }} className={`w-full px-4 py-2.5 bg-white border ${rentalFieldErrors.start_date ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all`} />
                                {rentalFieldErrors.start_date && <p className="text-[11px] font-semibold text-rose-500 mt-1">{rentalFieldErrors.start_date}</p>}
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">END DATE <span className="text-rose-500">*</span></label>
                                <input type="date" required value={formData.end_date || ''} onChange={(e) => { setFormData({ ...formData, end_date: e.target.value }); setRentalFieldErrors(prev => { const n = { ...prev }; delete n.end_date; return n; }); if (rentalError) setRentalError(null); }} className={`w-full px-4 py-2.5 bg-white border ${rentalFieldErrors.end_date ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all`} />
                                {rentalFieldErrors.end_date && <p className="text-[11px] font-semibold text-rose-500 mt-1">{rentalFieldErrors.end_date}</p>}
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">EXPECTED END DATE</label>
                                <input type="date" value={formData.expected_end_date || ''} onChange={(e) => setFormData({ ...formData, expected_end_date: e.target.value })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all" />
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">ACTUAL RETURN DATE</label>
                                <input type="date" value={formData.actual_return_date || ''} onChange={(e) => setFormData({ ...formData, actual_return_date: e.target.value })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all" />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">RENTAL COST (₹) <span className="text-rose-500">*</span></label>
                                <input type="number" min="0" step="any" required placeholder="0" value={formData.rental_cost ?? ''} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => { setFormData({ ...formData, rental_cost: parseNonNegativeInput(e) }); setRentalFieldErrors(prev => { const n = { ...prev }; delete n.rental_cost; return n; }); if (rentalError) setRentalError(null); }} className={`w-full px-4 py-2.5 bg-white border ${rentalFieldErrors.rental_cost ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300`} />
                                {rentalFieldErrors.rental_cost && <p className="text-[11px] font-semibold text-rose-500 mt-1">{rentalFieldErrors.rental_cost}</p>}
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">BILLING MODE <span className="text-rose-500">*</span></label>
                                <select
                                    value={normalizeEquipmentCostUnit(formData.billing_mode || (equipmentList.find(eq => Number(eq.id) === Number(formData.equipment_id || selectedEquipment?.id)) || selectedEquipment)?.cost_unit || 'PER_DAY')}
                                    onChange={(e) => {
                                        const billingMode = normalizeEquipmentCostUnit(e.target.value);
                                        setFormData({ ...formData, billing_mode: billingMode });
                                        setRentalFieldErrors(prev => { const n = { ...prev }; delete n.total_hours; return n; });
                                        if (rentalError) setRentalError(null);
                                    }}
                                    className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all"
                                >
                                    <option value="PER_DAY">Per Day</option>
                                    <option value="PER_WEEK">Per Week</option>
                                    <option value="PER_MONTH">Per Month</option>
                                    <option value="PER_HOUR">Per Hour</option>
                                    <option value="LUMP_SUM">Lump Sum</option>
                                </select>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                                    TOTAL HOURS {normalizeEquipmentCostUnit(formData.billing_mode || 'PER_DAY') === 'PER_HOUR' ? <span className="text-rose-500">*</span> : '(OPTIONAL)'}
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    placeholder="0"
                                    value={formData.total_hours ?? ''}
                                    onWheel={(e) => e.currentTarget.blur()}
                                    onChange={(e) => {
                                        setFormData({ ...formData, total_hours: parseNonNegativeInput(e) });
                                        setRentalFieldErrors(prev => { const n = { ...prev }; delete n.total_hours; return n; });
                                        if (rentalError) setRentalError(null);
                                    }}
                                    className={`w-full px-4 py-2.5 bg-white border ${rentalFieldErrors.total_hours ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300`}
                                />
                                {rentalFieldErrors.total_hours && <p className="text-[11px] font-semibold text-rose-500 mt-1">{rentalFieldErrors.total_hours}</p>}
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">CLIENT (OPTIONAL)</label>
                                <select
                                    value={formData.client_id ?? ''}
                                    onChange={(e) => {
                                        const cId = e.target.value ? Number(e.target.value) : '';
                                        const matchedClient = clients.find((c: any) => Number(c.user_id || c.id) === Number(cId));
                                        setFormData({
                                            ...formData,
                                            client_id: cId,
                                            client_name: matchedClient ? (matchedClient.full_name || matchedClient.username || formData.client_name) : formData.client_name
                                        });
                                        if (matchedClient) {
                                            setRentalFieldErrors(prev => { const n = { ...prev }; delete n.client_name; return n; });
                                        }
                                    }}
                                    className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all"
                                >
                                    <option value="">-- Select Client (Optional) --</option>
                                    {clients.map((c: any) => {
                                        const cid = c.user_id || c.id;
                                        return (
                                            <option key={cid} value={cid}>
                                                {c.full_name || c.username || `Client #${cid}`}
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">CLIENT NAME <span className="text-rose-500">*</span></label>
                                <input type="text" required placeholder="Enter client name" value={formData.client_name || ''} onChange={(e) => { setFormData({ ...formData, client_name: e.target.value }); setRentalFieldErrors(prev => { const n = { ...prev }; delete n.client_name; return n; }); if (rentalError) setRentalError(null); }} className={`w-full px-4 py-2.5 bg-white border ${rentalFieldErrors.client_name ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300`} />
                                {rentalFieldErrors.client_name && <p className="text-[11px] font-semibold text-rose-500 mt-1">{rentalFieldErrors.client_name}</p>}
                            </div>
                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">PROJECT (OPTIONAL)</label>
                                <select value={formData.project_id || ''} onChange={(e) => setFormData({ ...formData, project_id: e.target.value ? Number(e.target.value) : '', boq_item_id: '' })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all">
                                    <option value="">-- Select Project --</option>
                                    {(projects.length > 0 ? projects : assignedProjects).map(project => (
                                        <option key={project.id} value={project.id}>{project.project_name || project.name || `Project ${project.id}`}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">BOQ ITEM (OPTIONAL)</label>
                            <select value={formData.boq_item_id || ''} onChange={(e) => setFormData({ ...formData, boq_item_id: e.target.value ? Number(e.target.value) : '' })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all">
                                <option value="">-- Choose BOQ Item --</option>
                                {(() => {
                                    const scopedBoqs = rentalBoqItems.length > 0
                                        ? rentalBoqItems
                                        : boqItems.filter((boq: any) => !formData.project_id || Number(boq.project_id) === Number(formData.project_id));
                                    return scopedBoqs.map((boq: any) => (
                                        <option key={boq.id} value={boq.id}>{boq.item_name || boq.name || `BOQ ${boq.id}`}</option>
                                    ));
                                })()}
                            </select>
                        </div>
                        <div className="flex flex-wrap items-center gap-6 p-3.5 bg-slate-50 rounded-xl border border-slate-200">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={Boolean(formData.is_received)}
                                    onChange={(e) => setFormData({ ...formData, is_received: e.target.checked })}
                                    className="w-4 h-4 rounded text-primary focus:ring-primary/20"
                                />
                                Is Received
                            </label>
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={Boolean(formData.is_returned)}
                                    onChange={(e) => setFormData({ ...formData, is_returned: e.target.checked })}
                                    className="w-4 h-4 rounded text-primary focus:ring-primary/20"
                                />
                                Is Returned
                            </label>
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">NOTES</label>
                            <textarea rows={2} placeholder="Enter notes..." value={formData.notes || ''} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300" />
                        </div>
                        <div className="flex justify-end gap-3 pt-2">
                            <button type="button" onClick={() => { setIsRentalModalOpen(false); setIsRentalViewOnly(false); setRentalError(null); setRentalFieldErrors({}); }} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                            <button type="submit" className={`px-6 py-2.5 text-white rounded-xl text-sm font-bold shadow-lg transition-all ${formData.id ? 'bg-primary hover:bg-blue-600 shadow-primary/20' : 'bg-purple-500 hover:bg-purple-600 shadow-purple-500/20'}`}>{formData.id ? 'Save Changes' : 'Save Rental'}</button>
                        </div>
                    </form>
                )}
            </Modal>

            <Modal isOpen={isTransferModalOpen} onClose={() => { setIsTransferModalOpen(false); setTransferError(null); setTransferFieldErrors({}); }} title="Transfer Equipment" maxWidth="max-w-md">
                <form onSubmit={handleTransferSubmit} noValidate className="p-6 font-inter space-y-4">
                    {transferError && (
                        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                            {transferError}
                        </div>
                    )}

                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Equipment <span className="text-rose-500">*</span></label>
                        <CustomSelect
                            value={transferForm.equipment_id || selectedEquipment?.id || ''}
                            onChange={(val) => {
                                setTransferForm({ ...transferForm, equipment_id: val ? Number(val) : '' });
                                setTransferFieldErrors(prev => { const n = { ...prev }; delete n.equipment_id; return n; });
                                if (transferError) setTransferError(null);
                            }}
                            options={[
                                { id: '', label: '-- Choose equipment --' },
                                ...activeEquipmentList.map(eq => ({
                                    id: eq.id,
                                    label: `${eq.equipment_name} (${eq.equipment_code})`
                                }))
                            ]}
                            placeholder="-- Choose equipment --"
                            searchable={false}
                            maxHeight="max-h-56"
                            portal
                            error={Boolean(transferFieldErrors.equipment_id)}
                        />
                    </div>
                    <div>
                        {transferFieldErrors.equipment_id && <p className="text-[11px] font-semibold text-rose-500 mt-1">{transferFieldErrors.equipment_id}</p>}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Target Project <span className="text-rose-500">*</span></label>
                        <select value={transferForm.to_project_id || ''} onChange={(e) => { setTransferForm({ ...transferForm, to_project_id: Number(e.target.value) }); setTransferFieldErrors(prev => { const n = { ...prev }; delete n.to_project_id; return n; }); if (transferError) setTransferError(null); }} className={`w-full px-4 py-2.5 bg-white border ${transferFieldErrors.to_project_id ? 'border-rose-400 bg-rose-50/40' : 'border-slate-200'} rounded-xl text-sm outline-none focus:border-primary focus:ring-primary/20`}>
                            <option value="">-- Select destination project --</option>
                            {assignedProjects.filter(project => Number(project.id) !== Number(selectedEquipment?.project_id)).map(project => (
                                <option key={project.id} value={project.id}>{project.project_name || `Project ${project.id}`}</option>
                            ))}
                        </select>
                    </div>
                        {transferFieldErrors.to_project_id && <p className="text-[11px] font-semibold text-rose-500 mt-1">{transferFieldErrors.to_project_id}</p>}
                    <div className="flex justify-end gap-3 mt-3">
                        <button type="button" onClick={() => setIsTransferModalOpen(false)} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                        <button type="submit" className="px-6 py-2.5 bg-blue-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-blue-500/20">Initiate Transfer</button>
                    </div>
                </form>
            </Modal>

            <Modal isOpen={isTransferHistoryModalOpen} onClose={() => setIsTransferHistoryModalOpen(false)} title={`Transfer History — ${selectedEquipment?.equipment_name || ''}`} maxWidth="max-w-2xl">
                <div className="p-6 font-inter space-y-3 max-h-[540px] overflow-y-auto">
                    {transferHistoryLoading ? (
                        <div className="py-10 text-center text-sm text-slate-400 font-semibold">Loading transfer history...</div>
                    ) : transferHistoryList.length > 0 ? transferHistoryList.map((tr: any, idx: number) => {
                        const resolveProj = (id: any, fallback?: string) => {
                            if (fallback) return fallback;
                            if (!id) return 'Central Yard / Unassigned';
                            const p = projects.find((x: any) => Number(x.id) === Number(id));
                            return p ? (p.project_name || p.name) : `Project #${id}`;
                        };
                        return (
                            <div key={tr.id || idx} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                                <div className="flex items-center justify-between gap-3 flex-wrap">
                                    <span className="px-2.5 py-1 rounded-lg bg-blue-100 text-blue-700 text-[10px] font-bold uppercase tracking-wider">
                                        {tr.transfer_date || (tr.created_at ? new Date(tr.created_at).toLocaleDateString() : 'Transfer')}
                                    </span>
                                    {tr.status && (
                                        <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase">
                                            {String(tr.status).replace(/_/g, ' ')}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-3 flex-wrap text-sm">
                                    <div>
                                        <span className="text-[10px] uppercase font-bold text-slate-400 block">From Project</span>
                                        <span className="font-semibold text-slate-700">{resolveProj(tr.from_project_id, tr.from_project_name)}</span>
                                    </div>
                                    <span className="text-slate-400 text-lg">→</span>
                                    <div>
                                        <span className="text-[10px] uppercase font-bold text-slate-400 block">To Project</span>
                                        <span className="font-bold text-blue-700">{resolveProj(tr.to_project_id, tr.to_project_name)}</span>
                                    </div>
                                </div>
                                {(tr.condition_notes || tr.notes) && (
                                    <p className="text-xs text-slate-600 pt-1 border-t border-slate-200/70">
                                        <span className="font-bold text-slate-700">Notes:</span> {tr.condition_notes || tr.notes}
                                    </p>
                                )}
                            </div>
                        );
                    }) : (
                        <div className="py-10 text-center text-sm text-slate-400 font-medium">No transfer history recorded for this equipment.</div>
                    )}
                    <div className="flex justify-end pt-2">
                        <button type="button" onClick={() => setIsTransferHistoryModalOpen(false)} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-bold transition-all">
                            Close
                        </button>
                    </div>
                </div>
            </Modal>

            <Modal isOpen={isLogsModalOpen} onClose={() => setIsLogsModalOpen(false)} title={`Audit Logs — ${selectedEquipment?.equipment_name || ''}`} maxWidth="max-w-2xl">
                <div className="p-6 font-inter space-y-3 max-h-[600px] overflow-y-auto">
                    {auditLogs.length > 0 ? auditLogs.map((log: any, idx: number) => {
                        const actionColors: Record<string, string> = {
                            ALLOCATE: 'bg-blue-100 text-blue-700',
                            DEALLOCATE: 'bg-amber-100 text-amber-700',
                            CREATE: 'bg-emerald-100 text-emerald-700',
                            UPDATE: 'bg-purple-100 text-purple-700',
                            DELETE: 'bg-rose-100 text-rose-700',
                            RENTAL_CREATE: 'bg-violet-100 text-violet-700',
                            MAINTENANCE_CREATE: 'bg-orange-100 text-orange-700',
                            USAGE_CREATE: 'bg-cyan-100 text-cyan-700',
                        };
                        const colorClass = actionColors[log.action] || 'bg-slate-100 text-slate-600';

                        const getProjectName = (id: any) => {
                            if (!id) return 'Not Allocated';
                            const p = projects.find(p => Number(p.id) === Number(id));
                            return p ? (p.project_name || p.name) : `Project #${id}`;
                        };

                        const renderDetails = () => {
                            const ov = log.old_values;
                            const nv = log.new_values;

                            if (log.action === 'ALLOCATE') {
                                return (
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <div className="flex flex-col">
                                            <span className="text-[10px] text-slate-400 uppercase font-bold">From</span>
                                            <span className="text-sm font-semibold text-slate-600">{getProjectName(ov?.project_id)}</span>
                                        </div>
                                        <span className="text-slate-400 text-lg">→</span>
                                        <div className="flex flex-col">
                                            <span className="text-[10px] text-slate-400 uppercase font-bold">To</span>
                                            <span className="text-sm font-bold text-blue-700">{getProjectName(nv?.project_id)}</span>
                                        </div>
                                    </div>
                                );
                            }

                            if (log.action === 'DEALLOCATE') {
                                return (
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <div className="flex flex-col">
                                            <span className="text-[10px] text-slate-400 uppercase font-bold">Released From</span>
                                            <span className="text-sm font-semibold text-slate-600">{getProjectName(ov?.project_id)}</span>
                                        </div>
                                        <span className="text-slate-400 text-lg">→</span>
                                        <div className="flex flex-col">
                                            <span className="text-[10px] text-slate-400 uppercase font-bold">Status</span>
                                            <span className="text-sm font-bold text-amber-600">Not Allocated</span>
                                        </div>
                                    </div>
                                );
                            }

                            if (log.action === 'CREATE') {
                                const vals = nv || {};
                                return (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                                        {vals.equipment_name && <div><span className="text-slate-400 text-xs">Name: </span><span className="font-semibold text-slate-700">{vals.equipment_name}</span></div>}
                                        {vals.equipment_code && <div><span className="text-slate-400 text-xs">Code: </span><span className="font-semibold text-slate-700">{vals.equipment_code}</span></div>}
                                        {vals.operator_name && <div><span className="text-slate-400 text-xs">Operator: </span><span className="font-semibold text-slate-700">{vals.operator_name}</span></div>}
                                        {vals.condition && <div><span className="text-slate-400 text-xs">Condition: </span><span className="font-semibold text-slate-700">{vals.condition}</span></div>}
                                        {vals.project_id && <div><span className="text-slate-400 text-xs">Project: </span><span className="font-semibold text-slate-700">{getProjectName(vals.project_id)}</span></div>}
                                        {vals.rental_cost !== undefined && <div><span className="text-slate-400 text-xs">Rental Cost: </span><span className="font-semibold text-slate-700">₹{vals.rental_cost}</span></div>}
                                    </div>
                                );
                            }

                            if (log.action === 'RENTAL_CREATE') {
                                const vals = nv || {};
                                return (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                                        {vals.client_name && <div><span className="text-slate-400 text-xs">Client: </span><span className="font-semibold text-slate-700">{vals.client_name}</span></div>}
                                        {vals.rental_cost !== undefined && <div><span className="text-slate-400 text-xs">Cost: </span><span className="font-semibold text-slate-700">₹{vals.rental_cost}</span></div>}
                                        {vals.start_date && <div><span className="text-slate-400 text-xs">Start: </span><span className="font-semibold text-slate-700">{vals.start_date}</span></div>}
                                        {vals.end_date && <div><span className="text-slate-400 text-xs">End: </span><span className="font-semibold text-slate-700">{vals.end_date}</span></div>}
                                    </div>
                                );
                            }

                            if (log.action === 'MAINTENANCE_CREATE') {
                                const vals = nv || {};
                                return (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                                        {vals.description && <div className="col-span-2"><span className="text-slate-400 text-xs">Description: </span><span className="font-semibold text-slate-700">{vals.description}</span></div>}
                                        {vals.maintenance_date && <div><span className="text-slate-400 text-xs">Date: </span><span className="font-semibold text-slate-700">{vals.maintenance_date}</span></div>}
                                        {vals.cost !== undefined && <div><span className="text-slate-400 text-xs">Cost: </span><span className="font-semibold text-slate-700">₹{vals.cost}</span></div>}
                                    </div>
                                );
                            }

                            if (log.action === 'USAGE_CREATE') {
                                const vals = nv || {};
                                return (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                                        {vals.working_hours !== undefined && <div><span className="text-slate-400 text-xs">Working Hours: </span><span className="font-semibold text-slate-700">{vals.working_hours} hrs</span></div>}
                                        {vals.fuel_used !== undefined && <div><span className="text-slate-400 text-xs">Fuel Used: </span><span className="font-semibold text-slate-700">{vals.fuel_used} L</span></div>}
                                        {vals.usage_date && <div><span className="text-slate-400 text-xs">Date: </span><span className="font-semibold text-slate-700">{vals.usage_date}</span></div>}
                                        {vals.notes && <div className="col-span-2"><span className="text-slate-400 text-xs">Notes: </span><span className="font-semibold text-slate-700">{vals.notes}</span></div>}
                                    </div>
                                );
                            }

                            if (log.action === 'UPDATE') {
                                const allKeys = Array.from(new Set([...Object.keys(ov || {}), ...Object.keys(nv || {})]));
                                const changedKeys = allKeys.filter(k => JSON.stringify((ov || {})[k]) !== JSON.stringify((nv || {})[k]));
                                if (changedKeys.length === 0) return <span className="text-xs text-slate-400">No meaningful changes</span>;
                                return (
                                    <div className="space-y-1">
                                        {changedKeys.map(k => (
                                            <div key={k} className="flex items-center gap-2 text-sm flex-wrap">
                                                <span className="text-slate-500 text-xs capitalize">{k.replace(/_/g, ' ')}:</span>
                                                <span className="text-slate-500 line-through text-xs">{k === 'project_id' ? getProjectName((ov || {})[k]) : String((ov || {})[k] ?? '—')}</span>
                                                <span className="text-slate-400">→</span>
                                                <span className="font-semibold text-slate-700 text-xs">{k === 'project_id' ? getProjectName((nv || {})[k]) : String((nv || {})[k] ?? '—')}</span>
                                            </div>
                                        ))}
                                    </div>
                                );
                            }

                            return <span className="text-xs text-slate-400">Action recorded</span>;
                        };

                        return (
                            <div key={idx} className={`rounded-2xl border border-slate-200 p-4 ${colorClass}`}>
                                <div className="flex items-center justify-between gap-3 flex-wrap">
                                    <div>
                                        <p className="text-sm font-semibold text-slate-900 uppercase tracking-[0.18em]">{log.action?.replace(/_/g, ' ') || 'Audit Event'}</p>
                                        <p className="text-xs text-slate-500 mt-1">{new Date(log.created_at || log.timestamp || Date.now()).toLocaleString()}</p>
                                    </div>
                                    <span className="text-xs font-semibold text-slate-500">{log.user_name || log.performed_by || 'System'}</span>
                                </div>
                                <div className="mt-4 text-sm text-slate-700">
                                    {renderDetails()}
                                </div>
                            </div>
                        );
                    }) : (
                        <p className="text-sm text-slate-500">No audit logs available for this equipment.</p>
                    )}
                </div>
            </Modal>

            <ConfirmModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={handleDelete}
                title="Delete Equipment"
                message="Are you sure you want to delete this equipment record? This action cannot be undone."
                confirmText="Delete"
                cancelText="Cancel"
            />

            <ConfirmModal
                isOpen={isMaintenanceDeleteModalOpen}
                onClose={() => setIsMaintenanceDeleteModalOpen(false)}
                onConfirm={handleDeleteMaintenanceConfirm}
                title="Remove Maintenance Entry"
                message="Are you sure you want to delete this maintenance record?"
                confirmText="Confirm Deletion"
                type="danger"
            />

            <ConfirmModal
                isOpen={isRentalDeleteModalOpen}
                onClose={() => {
                    setIsRentalDeleteModalOpen(false);
                    setRentalToDelete(null);
                }}
                onConfirm={handleConfirmRentalDelete}
                title="Delete Rental Record"
                message="Are you sure you want to delete this rental record? This action cannot be undone."
                confirmText="Delete"
                cancelText="Cancel"
                type="danger"
            />
        </>
    );
};

export default EquipmentRegistryPage;
