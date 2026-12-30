/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { equipmentService, normalizeEquipmentCostUnit, type EquipmentItem as Equipment, type UsageReport, type MaintenanceAlert, type EquipmentAlert, type UtilizationReport, type AvailabilityReport } from "../../services/equipmentService";
import { boqService } from "../../services/boqService";
import toast from "react-hot-toast";
import PageTransition from "../../components/common/PageTransition";
import Pagination from "../../components/common/Pagination";
import Navbar from "../../components/common/Navbar";
import ProjectSelector from "../../components/common/ProjectSelector";
import StatCard from "../../components/common/StatCard";
import Modal from "../../components/common/Modal";
import { CustomSelect } from "../../components/common/CustomDropdown";

import {
    Search, Plus, Edit2, Eye, AlertTriangle, Activity, TrendingUp, Download, Trash2, FileText, ArrowRightLeft, Link2, Wrench, History, QrCode, Check, RefreshCcw, CheckCircle2, Briefcase
} from "lucide-react";
import EquipmentFormModal from "../engineer/MachineryManagement/EquipmentFormModal";
import EquipmentViewModal from "../engineer/MachineryManagement/EquipmentViewModal";
import TransferEquipmentModal from "../../components/forms/TransferEquipmentModal";
import CreatePurchaseModal from "../../components/forms/CreatePurchaseModal";
import ViewPurchaseModal from "../../components/forms/ViewPurchaseModal";
import EditPurchaseModal from "../../components/forms/EditPurchaseModal";
import ConfirmModal from "../../components/common/ConfirmModal";

import { useProject } from "../../context/ProjectContext";

const conditionColors: Record<string, string> = {
    'GOOD': 'bg-emerald-500 text-white',
    'REPAIR': 'bg-orange-500 text-white',
    'DAMAGED': 'bg-red-500 text-white',
    'MAINTENANCE': 'bg-blue-500 text-white',
};

const TABS = ["Equipment List", "Usage & Tracking", "Maintenance", "Rental", "Purchases", "Reports & Alerts", "Transfer Equipment"];

const EquipmentPage = () => {
    const [searchParams] = useSearchParams();
    const { selectedProjectId, assignedProjects } = useProject();
    const projects = assignedProjects;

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
    const [filterCondition, setFilterCondition] = useState("All");
    const [isEquipmentModalOpen, setIsEquipmentModalOpen] = useState(false);
    const [globalEquipment, setGlobalEquipment] = useState<any[]>([]);
    const [globalRentals, setGlobalRentals] = useState<any[]>([]);
    const [globalMaintenance, setGlobalMaintenance] = useState<any[]>([]);
    const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);

    // Added Delete Equipment Modal States
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [equipmentToDelete, setEquipmentToDelete] = useState<number | null>(null);

    // Extracted states for advanced actions
    const [isAllocateModalOpen, setIsAllocateModalOpen] = useState(false);
    const [isUsageModalOpen, setIsUsageModalOpen] = useState(false);
    const [isMaintenanceModalOpen, setIsMaintenanceModalOpen] = useState(false);
    const [isRentalModalOpen, setIsRentalModalOpen] = useState(false);
    const [isLogsModalOpen, setIsLogsModalOpen] = useState(false);
    const [isRentalViewModalOpen, setIsRentalViewModalOpen] = useState(false);
    const [rentalToView, setRentalToView] = useState<any>(null);
    const [isRentalDeleteModalOpen, setIsRentalDeleteModalOpen] = useState(false);
    const [rentalToDelete, setRentalToDelete] = useState<{ id: number, equipment_id: number } | null>(null);
    const [isQrModalOpen, setIsQrModalOpen] = useState(false);
    const [qrCodeUrl, setQrCodeUrl] = useState('');
    const [qrEquipmentCode, setQrEquipmentCode] = useState('');
    const [isCreatePurchaseModalOpen, setIsCreatePurchaseModalOpen] = useState(false);
    const [viewPurchaseTarget, setViewPurchaseTarget] = useState<{ id: number; projectName: string } | null>(null);
    const [editPurchaseTarget, setEditPurchaseTarget] = useState<{ id: number; projectId: number; projectName: string } | null>(null);
    const [purchaseToDelete, setPurchaseToDelete] = useState<number | null>(null);
    const [allocationStatus, setAllocationStatus] = useState({ allocated: false, project_id: null as number | null });

    // Added Maintenance Table States
    const [selectedEquipmentLogs, setSelectedEquipmentLogs] = useState<{ maint: any[], usage: any[] }>({ maint: [], usage: [] });
    const [viewMaintenanceItem, setViewMaintenanceItem] = useState<any>(null);
    const [isViewMaintenanceModalOpen, setIsViewMaintenanceModalOpen] = useState(false);
    const [isMaintenanceDeleteModalOpen, setIsMaintenanceDeleteModalOpen] = useState(false);
    const [maintenanceToDelete, setMaintenanceToDelete] = useState<{ id: number, equipment_id: number } | null>(null);

    const [selectedEquipment, setSelectedEquipment] = useState<any>(null);
    const [boqsList, setBoqsList] = useState<any[]>([]);
    const [auditLogs, setAuditLogs] = useState<any[]>([]);
    const [isViewMode, setIsViewMode] = useState(false);
    const [formData, setFormData] = useState<any>({});
    const modalEquipmentList = equipmentList.length > 0 ? equipmentList : globalEquipment; // Render all available equipment
    const [currentPage, setCurrentPage] = useState(0);
    const PAGE_SIZE = 10;
    const [usageErrors, setUsageErrors] = useState<{ [key: string]: string }>({});
    const [allocateError, setAllocateError] = useState<string>("");
    const [maintenanceErrors, setMaintenanceErrors] = useState<{ [key: string]: string }>({});

    const [formNotification, setFormNotification] = useState<{ type: 'error' | 'success', message?: string, fields?: string[] } | null>(null);

    // Auto-hide form notification after 3 seconds
    useEffect(() => {
        if (formNotification) {
            const timer = setTimeout(() => {
                setFormNotification(null);
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [formNotification]);

    const renderFormNotification = () => {
        if (!formNotification || formNotification.type !== 'error') return null;
        return (
            <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 mb-4">
                <svg className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-red-600">{formNotification.fields && formNotification.fields.length > 0 ? "Validation Error" : "Error"}</p>
                    <p className="text-xs text-red-500 mt-0.5">{formNotification.fields && formNotification.fields.length > 0 ? `Mandatory fields required: ${formNotification.fields.join(', ')}` : formNotification.message}</p>
                </div>
                <button type="button" onClick={() => setFormNotification(null)} className="text-red-300 hover:text-red-500 text-base leading-none">×</button>
            </div>
        );
    };

    const renderFloatingToast = () => {
        if (!formNotification) return null;
        if (isUsageModalOpen || isRentalModalOpen || isMaintenanceModalOpen || isEquipmentModalOpen || isAllocateModalOpen || isTransferModalOpen || isCreatePurchaseModalOpen) return null;
        return (
            <div style={{ position: 'fixed', top: '18px', right: '18px', zIndex: 99999, minWidth: '260px', maxWidth: '380px', animation: 'slideDownIn 0.32s cubic-bezier(0.16,1,0.3,1)' }}>
                <style>{`@keyframes slideDownIn { from { opacity: 0; transform: translateY(-16px); } to { opacity: 1; transform: translateY(0); } }`}</style>
                <div className="bg-white rounded-2xl flex items-start gap-3 px-4 py-3.5" style={{ boxShadow: '0 4px 24px rgba(0,0,0,0.13)', border: '1px solid #f1f5f9' }}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${formNotification.type === 'error' ? 'bg-red-500' : 'bg-emerald-500'}`}><span className="text-white text-xs font-bold">{formNotification.type === 'error' ? '×' : '✓'}</span></div>
                    <p className="text-sm font-semibold text-slate-800 flex-1 leading-snug">{formNotification.type === 'error' ? (formNotification.fields && formNotification.fields.length > 0 ? `Mandatory fields required: ${formNotification.fields.join(', ')}` : formNotification.message) : formNotification.message}</p>
                    <button type="button" onClick={() => setFormNotification(null)} className="text-slate-300 hover:text-slate-500 text-base leading-none ml-1 mt-0.5">×</button>
                </div>
            </div>
        );
    };

    // Data States
    const [usageReport, setUsageReport] = useState<UsageReport[]>([]);
    const [maintenanceAlerts, setMaintenanceAlerts] = useState<MaintenanceAlert[]>([]);
    const [allMaintenance, setAllMaintenance] = useState<any[]>([]);
    const [rentalList, setRentalList] = useState<any[]>([]);
    const [purchaseList, setPurchaseList] = useState<any[]>([]);
    const [boqMap, setBoqMap] = useState<Record<number, string>>({});
    const [equipmentMap, setEquipmentMap] = useState<Record<number, string>>({});
    const [equipmentAlerts, setEquipmentAlerts] = useState<EquipmentAlert[]>([]);
    const [utilizationReport, setUtilizationReport] = useState<UtilizationReport[]>([]);
    const [availability, setAvailability] = useState<AvailabilityReport[]>([]);
    const [purchaseReport, setPurchaseReport] = useState<any[]>([]);
    const [costReport, setCostReport] = useState<any[]>([]);
    const [transferList, setTransferList] = useState<any[]>([]);

    // Reports Pagination
    const [utilizationPage, setUtilizationPage] = useState(0);
    const [utilizationItemsPerPage, setUtilizationItemsPerPage] = useState(10);
    const [costPage, setCostPage] = useState(0);
    const [costItemsPerPage, setCostItemsPerPage] = useState(10);
    const [usagePage, setUsagePage] = useState(0);
    const [usageItemsPerPage, setUsageItemsPerPage] = useState(10);
    const [purchasePage, setPurchasePage] = useState(0);
    const [purchaseItemsPerPage, setPurchaseItemsPerPage] = useState(10);
    const [availabilityPage, setAvailabilityPage] = useState(0);
    const [availabilityItemsPerPage, setAvailabilityItemsPerPage] = useState(10);

    // Reports Filters
    const [costDateFrom, setCostDateFrom] = useState("");
    const [costDateTo, setCostDateTo] = useState("");
    const [appliedCostDateFrom, setAppliedCostDateFrom] = useState("");
    const [appliedCostDateTo, setAppliedCostDateTo] = useState("");

    const [usageDateFrom, setUsageDateFrom] = useState("");
    const [usageDateTo, setUsageDateTo] = useState("");
    const [appliedUsageDateFrom, setAppliedUsageDateFrom] = useState("");
    const [appliedUsageDateTo, setAppliedUsageDateTo] = useState("");

    const [purchaseType, setPurchaseType] = useState("");
    const [appliedPurchaseType, setAppliedPurchaseType] = useState("");

    const [isAvailableFilter, setIsAvailableFilter] = useState("");
    const [appliedIsAvailableFilter, setAppliedIsAvailableFilter] = useState("");

    const [refreshTrigger, setRefreshTrigger] = useState(0);

    // KPI Data
    const projectMap = useMemo(() => {
        const map: Record<number, string> = {};
        assignedProjects.forEach(p => {
            map[p.id] = p.project_name || (p as any).name || `Project ${p.id}`;
        });
        return map;
    }, [assignedProjects]);

    const allocatedCount = useMemo(() => {
        return equipmentList.filter(item => Boolean(item.project_id) || ['IN_PROJECT', 'ALLOCATED'].includes(String(item.status || '').toUpperCase())).length;
    }, [equipmentList]);

    const availableCount = useMemo(() => {
        return Math.max(0, equipmentList.length - allocatedCount);
    }, [equipmentList, allocatedCount]);

    const activeRentalsCount = useMemo(() => {
        return rentalList.filter(r => r.status !== 'COMPLETED' && !r.is_completed).length;
    }, [rentalList]);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const pIdObj = selectedProjectId ? { project_id: selectedProjectId } : {};
            const params = { limit: 100, ...pIdObj };

            if (activeTab === "Equipment List") {
                const [res, rRes, mAlerts] = await Promise.all([
                    equipmentService.listEquipment(params),
                    equipmentService.getAllRentals(pIdObj).catch(() => []),
                    equipmentService.getMaintenanceAlerts({ days_ahead: 30 }).catch(() => [])
                ]);
                const unitOverrides = JSON.parse(localStorage.getItem('infrapilot_equipment_units') || '{}');
            const enhancedItems = (res.items || []).map((eq: any) => ({
                ...eq,
                cost_unit: unitOverrides[eq.id] || eq.cost_unit || eq.unit || 'PER_MONTH',
                unit: unitOverrides[eq.id] || eq.unit || eq.cost_unit || 'PER_MONTH'
            }));
            setEquipmentList(enhancedItems);
                setRentalList(Array.isArray(rRes) ? rRes : (rRes as any)?.items || []);
                setMaintenanceAlerts(Array.isArray(mAlerts) ? mAlerts : []);
            } else if (activeTab === "Usage & Tracking") {
                const [res, eqRes, mAlerts] = await Promise.all([
                    equipmentService.getUsageReport({ limit: 100, offset: 0, ...pIdObj }),
                    equipmentList.length === 0 ? equipmentService.listEquipment({ limit: 100 }).catch(() => ({ items: [] })) : Promise.resolve(null),
                    equipmentService.getMaintenanceAlerts({ days_ahead: 30 }).catch(() => [])
                ]);
                setUsageReport(res);
                if (eqRes && eqRes.items && eqRes.items.length > 0) {
                    setEquipmentList(eqRes.items);
                }
                setMaintenanceAlerts(Array.isArray(mAlerts) ? mAlerts : []);
            } else if (activeTab === "Maintenance") {
                const res = await equipmentService.getAllMaintenance(pIdObj);
                setAllMaintenance(res);
            } else if (activeTab === "Rental") {
                const res = await equipmentService.listRental(undefined, pIdObj);
                setRentalList(Array.isArray(res) ? res : (res as any).items || []);
            } else if (activeTab === "Purchases") {
                const res = await equipmentService.listPurchase(pIdObj);
                setPurchaseList(Array.isArray(res) ? res : (res as any).items || []);
            } else if (activeTab === "Reports & Alerts") {
                const utilParams = { ...pIdObj };
                const costParams = { ...pIdObj, start_date: appliedCostDateFrom || undefined, end_date: appliedCostDateTo || undefined };
                const usageParams = { ...pIdObj, start_date: appliedUsageDateFrom || undefined, end_date: appliedUsageDateTo || undefined };
                const purParams = { ...pIdObj, purchase_type: appliedPurchaseType || undefined };
                const availParams = { ...pIdObj, is_available: appliedIsAvailableFilter === "" ? undefined : appliedIsAvailableFilter === "true" };

                const [avail, util, eAlerts, purchaseRes, costRes, usageRes] = await Promise.all([
                    equipmentService.getAvailabilityReport(availParams).catch(() => []),
                    equipmentService.getUtilizationReport(utilParams).catch(() => []),
                    equipmentService.getEquipmentAlerts(pIdObj).catch(() => []),
                    equipmentService.getPurchaseReport(purParams).catch(() => []),
                    equipmentService.getCostReport(costParams).catch(() => []),
                    equipmentService.getUsageReport(usageParams).catch(() => [])
                ]);
                setAvailability(avail);
                setUtilizationReport(util);
                setEquipmentAlerts(eAlerts);
                setPurchaseReport(purchaseRes || []);
                setCostReport(costRes || []);
                setUsageReport(usageRes || []);
            } else if (activeTab === "Transfer Equipment") {
                const res = await equipmentService.listTransferHistory(pIdObj);
                setTransferList(res);
            }
        } catch (err) {
            toast.error("Failed to load equipment data");
        } finally {
            setIsLoading(false);
        }
    }, [activeTab, selectedProjectId, appliedCostDateFrom, appliedCostDateTo, appliedUsageDateFrom, appliedUsageDateTo, appliedPurchaseType, appliedIsAvailableFilter, refreshTrigger]);

    useEffect(() => {
        let isMounted = true;

        // Fetch fresh globals whenever a modal needing them opens
        if (isRentalModalOpen || isTransferModalOpen || isMaintenanceModalOpen || isUsageModalOpen) {
            const loadGlobals = async () => {
                try {
                    // Fetch equipment in batches of 100 to avoid backend 422 limit validation errors
                    const fetchAllEquipment = async () => {
                        const res = await equipmentService.listEquipment({ limit: 100, offset: 0 }).catch(() => ({ items: [] }));
                        return { items: res.items || [] };
                    };

                    const [eqRes, rRes, mRes] = await Promise.all([
                        fetchAllEquipment(),
                        equipmentService.listRental().catch(() => []),
                        equipmentService.getAllMaintenance({}).catch(() => [])
                    ]);
                    if (!isMounted) return;
                    setGlobalEquipment(eqRes.items || []);
                    setGlobalRentals(Array.isArray(rRes) ? rRes : (rRes as any).items || []);
                    setGlobalMaintenance(mRes || []);
                } catch (err) {
                    console.error("Failed to load globals");
                }
            };
            loadGlobals();
        }

        return () => { isMounted = false; };
    }, [isRentalModalOpen, isTransferModalOpen, isMaintenanceModalOpen, isUsageModalOpen]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    useEffect(() => {
        let isMounted = true;

        // Priority: if a modal is open and has a project/equipment selected, prioritize that.
        let targetProjectId = selectedProjectId;
        if ((isRentalModalOpen || isUsageModalOpen || isMaintenanceModalOpen) && formData.project_id) {
            targetProjectId = formData.project_id;
        } else if ((isUsageModalOpen || isMaintenanceModalOpen) && formData.equipment_id) {
            const eq = equipmentList.find(e => e.id === formData.equipment_id) || globalEquipment.find(e => e.id === formData.equipment_id);
            if (eq && eq.project_id) {
                targetProjectId = eq.project_id;
            }
        }

        if (targetProjectId) {
            Promise.allSettled([
                boqService.getBoqs({ project_id: Number(targetProjectId), limit: 100 } as any),
                boqService.getBoqsByProject(Number(targetProjectId))
            ]).then(([res1, res2]) => {
                if (!isMounted) return;
                let items: any[] = [];
                if (res1.status === 'fulfilled') {
                    const r = res1.value;
                    items = Array.isArray(r) ? r : ((r as any)?.items || (r as any)?.data || []);
                }
                if (items.length === 0 && res2.status === 'fulfilled') {
                    const r = res2.value;
                    items = Array.isArray(r) ? r : ((r as any)?.items || (r as any)?.data || (r as any)?.boqs || (r as any)?.boq_items || []);
                }
                const unwrap = (list: any[]): any[] => {
                    const res: any[] = [];
                    list.forEach((b: any) => {
                        if (!b) return;
                        if (Array.isArray(b.items) && b.items.length > 0) res.push(...unwrap(b.items));
                        else if (Array.isArray(b.boq_items) && b.boq_items.length > 0) res.push(...unwrap(b.boq_items));
                        else if (Array.isArray(b.sub_items) && b.sub_items.length > 0) res.push(...unwrap(b.sub_items));
                        else res.push(b);
                    });
                    return res;
                };
                setBoqsList(unwrap(items || []));
            });
        } else {
            setBoqsList([]);
        }
        return () => { isMounted = false; };
    }, [selectedProjectId, isRentalModalOpen, isUsageModalOpen, isMaintenanceModalOpen, formData.project_id, formData.equipment_id, globalEquipment, equipmentList]);

    useEffect(() => {
        if (!selectedEquipment) return;
        if (activeTab === "Maintenance") {
            equipmentService.listMaintenance(selectedEquipment.id).then(res => setSelectedEquipmentLogs(prev => ({ ...prev, maint: res })));
        } else if (activeTab === "Usage & Tracking") {
            equipmentService.listUsage(selectedEquipment.id).then(res => setSelectedEquipmentLogs(prev => ({ ...prev, usage: res })));
        }
    }, [selectedEquipment, activeTab]);

    useEffect(() => {
        let isMounted = true;
        const fetchBoqs = async () => {
            const missingBoqs = new Set<number>();
            purchaseList.forEach(p => {
                if (p.boq_item_id && !boqMap[p.boq_item_id]) missingBoqs.add(p.boq_item_id);
            });
            if (missingBoqs.size === 0) return;

            const fetchedMap: Record<number, string> = {};
            await Promise.all(
                Array.from(missingBoqs).map(async (id) => {
                    try {
                        const boq = await boqService.getBoqById(id);
                        fetchedMap[id] = boq.item_name || boq.description || `BOQ #${id}`;
                    } catch {
                        fetchedMap[id] = `BOQ #${id}`;
                    }
                })
            );
            if (isMounted && Object.keys(fetchedMap).length > 0) {
                setBoqMap(prev => ({ ...prev, ...fetchedMap }));
            }
        };
        fetchBoqs();
        return () => { isMounted = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [purchaseList]);

    useEffect(() => {
        let isMounted = true;
        const fetchEquipments = async () => {
            const missing = new Set<number>();
            rentalList.forEach(r => {
                const eqId = r.equipment_id;
                if (eqId && !equipmentMap[eqId] && !equipmentList.find(e => e.id === eqId)) {
                    missing.add(eqId);
                }
            });
            if (missing.size === 0) return;
            const fetched: Record<number, string> = {};
            await Promise.all(
                Array.from(missing).map(async (id) => {
                    try {
                        const eq = await equipmentService.getEquipment(id);
                        fetched[id] = eq.equipment_name || eq.equipment_code || `Asset ${id}`;
                    } catch {
                        fetched[id] = `Asset ${id}`;
                    }
                })
            );
            if (isMounted && Object.keys(fetched).length > 0) {
                setEquipmentMap(prev => ({ ...prev, ...fetched }));
            }
        };
        fetchEquipments();
        return () => { isMounted = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rentalList, equipmentList]);

    const currentListData = useMemo(() => {
        const term = searchTerm.toLowerCase();
        switch (activeTab) {
            case "Equipment List":
                return equipmentList.filter(item => {
                    const matchesSearch = (item.equipment_name || "").toLowerCase().includes(term) || (item.equipment_code || "").toLowerCase().includes(term);
                    const matchesCondition = filterCondition === "All" || (item.condition || "GOOD").toUpperCase() === filterCondition.toUpperCase();
                    return matchesSearch && matchesCondition;
                });
            case "Usage & Tracking":
                return usageReport.filter(u => {
                    if (!term) return true;
                    const eq = equipmentList.find(e => (u.equipment_id && e.id === u.equipment_id) || (u.equipment_code && e.equipment_code === u.equipment_code))
                        || globalEquipment.find(e => (u.equipment_id && e.id === u.equipment_id) || (u.equipment_code && e.equipment_code === u.equipment_code));
                    const eqName = (equipmentMap[u.equipment_id] || eq?.equipment_name || "").toLowerCase();
                    const eqCode = (u.equipment_code || "").toLowerCase();
                    return eqName.includes(term) || eqCode.includes(term);
                });
            case "Maintenance":
                console.log("[DEBUG] allMaintenance before filter:", allMaintenance);
                const filtered = allMaintenance.filter(m => {
                    const matchedName = String(equipmentMap[m.equipment_id] || m.equipment_id).toLowerCase();
                    return matchedName.includes(term) || (m.description || "").toLowerCase().includes(term);
                });
                console.log("[DEBUG] filtered maintenance:", filtered);
                return filtered;
            case "Rental":
                return rentalList.filter(r => {
                    const eq = equipmentList.find(e => e.id === r.equipment_id) || globalEquipment.find(e => e.id === r.equipment_id);
                    const eqName = (eq?.equipment_name || equipmentMap[r.equipment_id] || r.equipment_name || "").toLowerCase();
                    return (
                        eqName.includes(term) ||
                        (r.equipment_code || "").toLowerCase().includes(term) ||
                        (r.client_name || "").toLowerCase().includes(term) ||
                        (r.notes || "").toLowerCase().includes(term)
                    );
                });
            case "Purchases":
                return purchaseList.filter(p =>
                    (p.asset_name || "").toLowerCase().includes(term) ||
                    (p.equipment_code || "").toLowerCase().includes(term) ||
                    (p.asset_code || "").toLowerCase().includes(term) ||
                    (p.vendor_name || p.vendor || "").toLowerCase().includes(term) ||
                    (p.invoice_number || "").toLowerCase().includes(term)
                );
            case "Reports & Alerts":
                return equipmentAlerts.filter(a =>
                    (a.equipment_code || "").toLowerCase().includes(term) ||
                    (a.equipment_name || "").toLowerCase().includes(term)
                );
            case "Transfer Equipment":
                return transferList.filter(t =>
                    String(t.equipment_id).includes(term) ||
                    (t.equipment_name || "").toLowerCase().includes(term) ||
                    (t.from_project_name || "").toLowerCase().includes(term) ||
                    (t.to_project_name || "").toLowerCase().includes(term) ||
                    (t.transferred_by_name || "").toLowerCase().includes(term)
                );
            default:
                return [];
        }
    }, [activeTab, searchTerm, filterCondition, selectedProjectId, equipmentList, usageReport, maintenanceAlerts, rentalList, purchaseList, equipmentAlerts, transferList]);

    const pagedData = currentListData.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

    // Reset page
    useEffect(() => { setCurrentPage(0); }, [activeTab, searchTerm, filterCondition, selectedProjectId]);

    const handleDelete = async () => {
        if (!equipmentToDelete) return;
        try {
            await equipmentService.deleteEquipment(equipmentToDelete);
            toast.success("Equipment deleted successfully");
            setIsDeleteModalOpen(false);
            setEquipmentToDelete(null);
            fetchData();
        } catch (err: any) {
            const errorMsg = err.response?.data?.detail || err.response?.data?.message || err.message || "Failed to delete equipment";
            toast.error(typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg));
        }
    };

    const openAllocateModal = async (eq: any) => {
        setSelectedEquipment(eq);
        setAllocateError("");
        setIsAllocateModalOpen(true);
        try {
            const alloc = await equipmentService.getAllocation(eq.id);
            setAllocationStatus(alloc);
            setFormData({ project_id: alloc.project_id || selectedProjectId || '' });
        } catch (e) {
            setAllocationStatus({ allocated: false, project_id: null });
            setFormData({ project_id: selectedProjectId || '' });
        }
    };

    const handleAllocate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedEquipment) return;
        const targetProj = formData.project_id || selectedProjectId;
        if (!targetProj) {
            setAllocateError("Please select a target project");
            return;
        }
        setAllocateError("");
        try {
            await equipmentService.allocateEquipment(selectedEquipment.id, Number(targetProj));
            toast.success("Equipment allocated successfully!");
            setIsAllocateModalOpen(false);
            fetchData();
        } catch (error: any) {
            const detail = error.response?.data?.detail;
            const msg = Array.isArray(detail)
                ? detail.map((d: any) => d.msg || JSON.stringify(d)).join(", ")
                : (typeof detail === "string" ? detail : (error.message || "Failed to allocate equipment"));
            setAllocateError(msg);
        }
    };

    const handleDeallocate = async () => {
        if (!selectedEquipment) return;
        try {
            await equipmentService.deallocateEquipment(selectedEquipment.id, allocationStatus?.project_id || selectedEquipment?.project_id || 0);
            toast.success("Equipment deallocated!");
            setIsAllocateModalOpen(false);
            fetchData();
        } catch (error: any) {
            const detail = error.response?.data?.detail;
            const msg = typeof detail === "string" ? detail : (error.message || "Failed to deallocate equipment");
            toast.error(msg);
        }
    };

    const handleSaveUsage = async (e: React.FormEvent) => {
        e.preventDefault();
        const errors: { [key: string]: string } = {};

        if (!formData.equipment_id) {
            errors.equipment = "Please select an equipment";
        }

        if (formData.working_hours === undefined || formData.working_hours === null || formData.working_hours === '') {
            errors.working_hours = "Working hours is required";
        } else if (isNaN(Number(formData.working_hours)) || Number(formData.working_hours) < 0) {
            errors.working_hours = "Please enter valid working hours (0 or greater)";
        }

        if (formData.fuel_used === undefined || formData.fuel_used === null || formData.fuel_used === '') {
            errors.fuel_used = "Fuel used is required";
        } else if (isNaN(Number(formData.fuel_used)) || Number(formData.fuel_used) < 0) {
            errors.fuel_used = "Please enter valid fuel amount (0 or greater)";
        }

        if (!formData.usage_date) {
            errors.usage_date = "Usage date is required";
        }

        if (Object.keys(errors).length > 0) {
            setUsageErrors(errors);
            const missingNames: string[] = [];
            if (errors.equipment) missingNames.push("Equipment");
            if (errors.working_hours) missingNames.push("Working Hours");
            if (errors.fuel_used) missingNames.push("Fuel Used");
            if (errors.usage_date) missingNames.push("Usage Date");

            setFormNotification({
                type: 'error',
                fields: missingNames,
                message: `Mandatory fields required: ${missingNames.join(', ')}`
            });
            // Do not display duplicate toast.error here
            return;
        }

        setUsageErrors({});
        setFormNotification(null);
        try {
            if (formData.usage_id) {
                await equipmentService.updateUsage(formData.usage_id, {
                    equipment_id: formData.equipment_id,
                    working_hours: Number(formData.working_hours),
                    fuel_used: Number(formData.fuel_used),
                    usage_date: formData.usage_date || new Date().toISOString().split('T')[0],
                    notes: formData.notes,
                    boq_item_id: formData.boq_item_id ? Number(formData.boq_item_id) : null
                });
            } else {
                await equipmentService.createUsage(formData.equipment_id, {
                    ...formData,
                    usage_date: formData.usage_date || new Date().toISOString().split('T')[0],
                    boq_item_id: formData.boq_item_id ? Number(formData.boq_item_id) : null
                } as any);
            }
            toast.success(formData.usage_id ? "Usage updated successfully!" : "Usage logged successfully!");
            setIsUsageModalOpen(false);
            setUsageErrors({});
            fetchData();
            const targetEqId = formData.equipment_id || selectedEquipment?.id;
            if (targetEqId) {
                try {
                    const res = await equipmentService.listUsage(targetEqId);
                    const usageList = Array.isArray(res) ? res : ((res as any)?.items || []);
                    setSelectedEquipmentLogs((prev: any) => ({ ...prev, usage: usageList }));
                    const updatedEq = equipmentList.find(e => e.id === targetEqId) || globalEquipment.find(e => e.id === targetEqId);
                    if (updatedEq) setSelectedEquipment(updatedEq);
                } catch (err) {
                    console.error("Failed to refresh usage logs", err);
                }
            }
        } catch (error: any) {
            const errorMsg = error.response?.data?.detail || error.response?.data?.message || error.message || (formData.usage_id ? "Failed to update usage" : "Failed to log usage");
            setFormNotification({ type: 'error', message: typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg) });
            toast.error(formData.usage_id ? "Failed to update usage" : "Failed to log usage");
        }
    };

    const openUsageEditModal = (log: any) => {
        const eq = equipmentList.find(e => e.id === log.equipment_id) || globalEquipment.find(e => e.id === log.equipment_id);
        if (eq) setSelectedEquipment(eq);
        setFormData({
            usage_id: log.id,
            equipment_id: log.equipment_id,
            working_hours: log.working_hours,
            fuel_used: log.fuel_used,
            usage_date: log.usage_date,
            notes: log.notes || ''
        });
        setFormNotification(null);
        setUsageErrors({});
        setIsUsageModalOpen(true);
    };

    const handleUsageDelete = async (usageId: number) => {
        if (!usageId) return;
        setIsLoading(true);
        try {
            await equipmentService.deleteUsage(usageId);
            toast.success('Usage entry deleted');
            fetchData();
            if (activeTab === "Usage & Tracking" && selectedEquipment) {
                equipmentService.listUsage(selectedEquipment.id).then((res: any) => setSelectedEquipmentLogs((prev: any) => ({ ...prev, usage: res })));
            }
        } catch (err) {
            toast.error('Failed to delete usage entry');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSaveMaintenance = async (e: React.FormEvent) => {
        e.preventDefault();
        const nextErrors: { [key: string]: string } = {};
        if (!formData.equipment_id) {
            nextErrors.equipment_id = "Please select an equipment";
        }
        if (!formData.description?.trim()) {
            nextErrors.description = "Description is required";
        }
        if (!formData.project_id) {
            nextErrors.project_id = "Please select a project";
        }
        if (!formData.maintenance_date) {
            nextErrors.maintenance_date = "Maintenance Date is required";
        }
        const costRaw = formData.cost;
        if (costRaw === undefined || costRaw === null || costRaw === '' || isNaN(Number(costRaw)) || Number(costRaw) < 0) {
            nextErrors.cost = "Cost is required";
        }
        if (formData.next_maintenance_date && formData.maintenance_date && formData.next_maintenance_date < formData.maintenance_date) {
            nextErrors.next_maintenance_date = "Next maintenance date cannot be earlier than maintenance date";
        }

        if (Object.keys(nextErrors).length > 0) {
            setMaintenanceErrors(nextErrors);
            return;
        }
        setMaintenanceErrors({});

        try {
            const eqFromList = equipmentList.find(eq => eq.id === formData.equipment_id);
            const derivedProjectId = formData.project_id || allocationStatus?.project_id || selectedEquipment?.project_id || eqFromList?.project_id || undefined;

            if (formData.maintenance_id) {
                await equipmentService.updateMaintenance(formData.equipment_id, formData.maintenance_id, {
                    description: formData.description.trim(),
                    maintenance_date: formData.maintenance_date,
                    cost: Number(formData.cost),
                    next_maintenance_date: formData.next_maintenance_date || undefined,
                    project_id: derivedProjectId,
                    boq_item_id: formData.boq_item_id ? Number(formData.boq_item_id) : undefined
                });
            } else {
                await equipmentService.createMaintenance(formData.equipment_id, {
                    description: formData.description.trim(),
                    maintenance_date: formData.maintenance_date,
                    cost: Number(formData.cost),
                    next_maintenance_date: formData.next_maintenance_date || undefined,
                    project_id: derivedProjectId,
                    boq_item_id: formData.boq_item_id ? Number(formData.boq_item_id) : undefined
                });
            }
            toast.success(formData.maintenance_id ? "Maintenance updated successfully!" : "Maintenance scheduled successfully!");
            setIsMaintenanceModalOpen(false);
            setMaintenanceErrors({});
            fetchData();
        } catch (error: any) {
            const errorMsg = error.response?.data?.detail || "Failed to save maintenance";
            toast.error(typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg));
        }
    };

    const handleCompleteMaintenance = async (maint_id: number, equipment_id: number) => {
        if (!confirm("Start to mark maintenance as completed?")) return;
        try {
            await equipmentService.completeMaintenance(equipment_id, maint_id);
            toast.success("Maintenance marked as complete!");
            fetchData();
        } catch (error) {
            toast.error("Failed to complete maintenance");
        }
    };

    const handleDeleteMaintenance = async () => {
        if (maintenanceToDelete) {
            try {
                await equipmentService.deleteMaintenance(maintenanceToDelete.equipment_id, maintenanceToDelete.id);
                toast.success("Maintenance deleted successfully");
                fetchData();
            } catch (err: any) {
                toast.error("Failed to delete maintenance record");
            } finally {
                setIsMaintenanceDeleteModalOpen(false);
                setMaintenanceToDelete(null);
            }
        }
    };

    const handleSaveRental = async (e: React.FormEvent) => {
        e.preventDefault();
        const rentalEquipment = [...equipmentList, ...globalEquipment].find(eq => Number(eq.id) === Number(formData.equipment_id));
        const billingMode = normalizeEquipmentCostUnit(formData.billing_mode || rentalEquipment?.cost_unit || (rentalEquipment as any)?.unit);
        const isHourlyRental = billingMode === 'PER_HOUR';
        const missingFields: string[] = [];
        if (!formData.equipment_id) missingFields.push("Equipment");
        if (!formData.start_date) missingFields.push("Start Date");
        if (!formData.end_date) missingFields.push("End Date");
        if (formData.rental_cost === undefined || formData.rental_cost === null || formData.rental_cost === '' || isNaN(Number(formData.rental_cost)) || Number(formData.rental_cost) <= 0) {
            missingFields.push("Rental Cost");
        }
        if (!formData.client_name || !String(formData.client_name).trim()) {
            missingFields.push("Client Name");
        }
        if (isHourlyRental && (!(Number(formData.total_hours) > 0) || !Number.isFinite(Number(formData.total_hours)))) {
            missingFields.push("Total Hours");
        }

        if (missingFields.length > 0) {
            setFormNotification({
                type: 'error',
                fields: missingFields,
                message: `Mandatory fields required: ${missingFields.join(', ')}`
            });
            toast.error(`Mandatory fields required: ${missingFields.join(', ')}`);
            return;
        }

        setFormNotification(null);
        try {
            const eqFromList = equipmentList.find(eq => eq.id === formData.equipment_id);
            const derivedProjectId = allocationStatus?.project_id || selectedEquipment?.project_id || eqFromList?.project_id || undefined;

            const payload = {
                equipment_id: formData.equipment_id,
                start_date: formData.start_date || new Date().toISOString().split('T')[0],
                end_date: formData.end_date || new Date().toISOString().split('T')[0],
                rental_cost: Number(formData.rental_cost),
                billing_mode: billingMode,
                total_hours: isHourlyRental ? Number(formData.total_hours) : undefined,
                client_name: formData.client_name,
                notes: formData.notes,
                project_id: derivedProjectId
            };
            if (formData.rental_id) {
                await equipmentService.updateRental(formData.equipment_id, formData.rental_id, payload);
                toast.success("Rental updated successfully!");
            } else {
                await equipmentService.createRental(formData.equipment_id, payload);
                toast.success("Rental added successfully!");
            }
            setIsRentalModalOpen(false);
            fetchData();
        } catch (error: any) {
            const data = error.response?.data;
            const status = error.response?.status;
            const detail = data?.detail || data?.message || data?.error;
            const detailStr = typeof detail === 'string' ? detail : JSON.stringify(detail || '');

            let errorMsg = "Failed to add rental";
            if (status === 409 || /already exists|duplicate|rental code/i.test(detailStr)) {
                errorMsg = "A rental with this Rental Code already exists.";
            } else if (Array.isArray(detail)) {
                errorMsg = detail.map((d: any) => {
                    if (typeof d === 'string') return d;
                    const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : '';
                    const msg = d.msg || d.message || JSON.stringify(d);
                    return field ? `${field}: ${msg}` : msg;
                }).join(', ');
            } else if (typeof detail === 'string') {
                errorMsg = detail;
            } else if (error.message && typeof error.message === 'string') {
                errorMsg = error.message;
            }
            setFormNotification({ type: 'error', message: errorMsg });
            toast.error(errorMsg);
        }
    };

    const handleCompleteRental = async (rental_id: number) => {
        try {
            await equipmentService.completeRental(rental_id);
            toast.success("Rental marked as completed successfully");
            fetchData();
        } catch (error) {
            toast.error("Failed to complete rental");
        }
    };

    const handleDeleteRentalConfirm = async () => {
        if (!rentalToDelete) return;
        try {
            await equipmentService.deleteRental(rentalToDelete.id);
            toast.success("Rental record deleted");
            fetchData();
        } catch (error) {
            toast.error("Failed to delete rental");
        } finally {
            setIsRentalDeleteModalOpen(false);
            setRentalToDelete(null);
        }
    };

    const handleDeletePurchaseConfirm = async () => {
        if (!purchaseToDelete) return;
        try {
            await equipmentService.deletePurchase(purchaseToDelete);
            toast.success("Purchase record deleted");
            fetchData();
        } catch (error: any) {
            const msg = error?.response?.data?.detail || error?.message || "Failed to delete purchase";
            toast.error(typeof msg === "string" ? msg : "Failed to delete purchase");
        } finally {
            setPurchaseToDelete(null);
        }
    };

    const handleGenerateQR = async (equipment_id: number, code: string) => {
        try {
            const toastId = toast.loading("Generating QR Code...");
            const res = await equipmentService.generateQR(equipment_id);
            toast.dismiss(toastId);

            let url = "";
            if (typeof res === "string" && res.startsWith("data:image")) {
                url = res;
            } else if (res && res.qr_code_url) {
                url = res.qr_code_url;
            } else if (res && res.qr_code) {
                url = res.qr_code.startsWith("data:image") ? res.qr_code : `data:image/png;base64,${res.qr_code}`;
            } else if (res instanceof Blob) {
                url = window.URL.createObjectURL(res);
            }

            if (url) {
                setQrCodeUrl(url);
                setQrEquipmentCode(code);
                setIsQrModalOpen(true);
                toast.success("QR Code generated successfully!");
            } else {
                toast.error("Invalid QR Code response");
            }
        } catch (error) {
            toast.dismiss();
            toast.error("Failed to generate QR Code");
        }
    };

    useEffect(() => {
        if (selectedEquipment && isLogsModalOpen) {
            const fetchLogs = async () => {
                try {
                    const response = await equipmentService.getAuditLogs(selectedEquipment.id);
                    setAuditLogs(response.items || []);
                } catch (e: any) {
                    if (e.response && e.response.status === 404) {
                        setAuditLogs([]);
                        console.warn("Audit logs not available for this equipment.");
                    } else {
                        toast.error("Failed to load audit logs");
                        setAuditLogs([]);
                    }
                }
            };
            fetchLogs();
        }
    }, [selectedEquipment, isLogsModalOpen]);

    // Renders
    const renderList = () => (
        <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10">
                <tr>
                    <th className="px-6 py-4 min-w-[200px] max-w-[280px]">Equipment Name</th>
                    <th className="px-6 py-4">Project Name</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4">Maintenance Date</th>
                    <th className="px-6 py-4">Condition</th>
                    <th className="px-6 py-4">Operator</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 text-sm">
                {isLoading ? (
                    <tr><td colSpan={7} className="p-10 text-center text-slate-400">Loading equipment registry...</td></tr>
                ) : pagedData.length > 0 ? pagedData.map((item: any) => (
                    <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4 font-bold text-slate-800 max-w-[260px] md:max-w-[300px]">
                            <div className="truncate" title={item.equipment_name}>
                                {item.equipment_name}
                            </div>
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-600">{item.project_id ? projectMap[item.project_id] || `Project ID: ${item.project_id}` : "N/A"}</td>
                        <td className="px-6 py-4 text-slate-600">
                            <span className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-700">{item.status ? item.status.replace(/_/g, ' ') : "—"}</span>
                        </td>
                        <td className="px-6 py-4 text-slate-500 font-medium">{item.maintenance_date || "—"}</td>
                        <td className="px-6 py-4">
                            <span className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase ${conditionColors[item.condition] || 'bg-slate-100 text-slate-600'}`}>
                                {item.condition}
                            </span>
                        </td>
                        <td className="px-6 py-4 text-slate-600">{item.operator_name || "—"}</td>
                        <td className="px-6 py-4 text-right">
                            <div className="flex justify-end gap-1">
                                <button onClick={() => { setFormData(item); setIsViewMode(true); setIsEquipmentModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10 rounded" title="View"><Eye className="w-4 h-4" /></button>
                                <button onClick={() => { setFormData(item); setIsViewMode(false); setIsEquipmentModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded" title="Edit"><Edit2 className="w-4 h-4" /></button>
                                <button onClick={() => openAllocateModal(item)} className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded" title="Allocate"><Link2 className="w-4 h-4" /></button>
                                <button onClick={() => { setSelectedEquipment(item); setFormData({ equipment_id: item.id, usage_date: new Date().toISOString().split('T')[0] }); setFormNotification(null); setIsUsageModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-emerald-500 hover:bg-emerald-50 rounded" title="Log Usage"><Activity className="w-4 h-4" /></button>
                                <button onClick={() => { setSelectedEquipment(item); setFormData({ equipment_id: item.id, project_id: item.project_id || null, maintenance_date: new Date().toISOString().split('T')[0] }); setIsMaintenanceModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded" title="Maintenance"><Wrench className="w-4 h-4" /></button>
                                <button onClick={() => { setSelectedEquipment(null); setFormData({ equipment_id: '', start_date: new Date().toISOString().split('T')[0], end_date: new Date().toISOString().split('T')[0] }); setFormNotification(null); setIsRentalModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-purple-500 hover:bg-purple-50 rounded" title="Rental"><FileText className="w-4 h-4" /></button>
                                <button onClick={() => { setSelectedEquipment(item); setIsLogsModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded" title="Audit Logs"><History className="w-4 h-4" /></button>
                                <button onClick={() => handleGenerateQR(item.id, item.equipment_code)} className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded" title="Download QR"><QrCode className="w-4 h-4" /></button>
                                <button onClick={() => { setEquipmentToDelete(item.id); setIsDeleteModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded" title="Delete"><Trash2 className="w-4 h-4" /></button>
                            </div>
                        </td>
                    </tr>
                )) : (
                    <tr><td colSpan={7} className="p-10 text-center text-slate-400 font-medium">No equipment records found</td></tr>
                )}
            </tbody>
        </table>
    );

    const renderUsage = () => {
        const totalHrs = currentListData.reduce((sum, r) => sum + (r.total_hours || 0), 0);
        const totalFuel = currentListData.reduce((sum, r) => sum + (r.total_fuel || 0), 0);
        const totalCount = currentListData.reduce((sum, r) => sum + (r.usage_count || 0), 0);

        return (
            <div className="space-y-6 p-6">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div>
                        <h2 className="text-lg font-bold text-slate-800">Usage Analytics</h2>
                        <p className="text-sm text-slate-500">Track equipment activity, fuel consumption, and recent log details.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <button onClick={() => fetchData()} className="inline-flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-200 transition-all">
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
                                    ) : currentListData.length > 0 ? currentListData.map((report: any, idx: number) => {
                                        const equipment = equipmentList.find(eq => (report.equipment_id && eq.id === report.equipment_id) || (report.equipment_code && eq.equipment_code === report.equipment_code))
                                            || globalEquipment.find(eq => (report.equipment_id && eq.id === report.equipment_id) || (report.equipment_code && eq.equipment_code === report.equipment_code));
                                        return (
                                            <tr key={report.equipment_id ?? report.equipment_code ?? idx} onClick={() => equipment && setSelectedEquipment(equipment)} className={`cursor-pointer hover:bg-slate-50 transition-colors ${selectedEquipment?.id === report.equipment_id ? 'bg-slate-100' : ''}`}>
                                                <td className="px-4 py-4 font-semibold text-slate-800">{equipment?.equipment_name || report.equipment_code || `Asset #${report.equipment_id}`}</td>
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
                            {selectedEquipmentLogs.usage && selectedEquipmentLogs.usage.length > 0 ? selectedEquipmentLogs.usage.map((log: any) => (
                                <div key={log.id} className="rounded-3xl border border-slate-200 bg-slate-50 p-4 shadow-sm">
                                    <div className="flex items-start justify-between gap-3 mb-3">
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-semibold text-slate-800">{log.usage_date}</p>
                                            <p className="text-xs text-slate-500 break-words line-clamp-3 mt-0.5" title={log.notes || ''}>{log.notes || 'No notes added'}</p>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0 self-start">
                                            <button
                                                type="button"
                                                onClick={() => openUsageEditModal(log)}
                                                title="Edit usage log"
                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-amber-300 bg-amber-50 text-amber-600 hover:bg-amber-100 hover:border-amber-400 transition shadow-xs shrink-0 cursor-pointer"
                                            >
                                                <Edit2 className="w-4 h-4 shrink-0" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleUsageDelete(log.id)}
                                                title="Delete usage log"
                                                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-rose-300 bg-rose-50 text-rose-600 hover:bg-rose-100 hover:border-rose-400 transition shadow-xs shrink-0 cursor-pointer"
                                            >
                                                <Trash2 className="w-4 h-4 shrink-0" />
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

    const renderMaintenance = () => (
        <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-400 text-[10px] font-bold uppercase tracking-widest border-b sticky top-0 z-10">
                <tr>
                    <th className="px-6 py-4">Project</th>
                    <th className="px-6 py-4">BOQ Item</th>
                    <th className="px-6 py-4">Equipment</th>
                    <th className="px-6 py-4">Maintenance Date</th>
                    <th className="px-6 py-4">Cost</th>
                    <th className="px-6 py-4">Next Maintenance Date</th>
                    <th className="px-6 py-4">Created / Completed</th>
                    <th className="px-6 py-4">Status</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 text-sm">
                {isLoading ? (
                    <tr><td colSpan={9} className="p-10 text-center text-slate-400">Loading maintenance operations...</td></tr>
                ) : pagedData.length > 0 ? pagedData.map((log: any, idx: number) => {
                    const eqName = equipmentList.find(e => e.id === log.equipment_id)?.equipment_name || equipmentMap[log.equipment_id] || log.equipment_code || `Asset ${log.equipment_id}`;
                    const isCompleted = log.status === 'COMPLETED' || log.is_completed || !!log.completed_at;

                    const projectName = log.project_id ? (projects.find(p => p.id === log.project_id)?.project_name || (projects.find(p => p.id === log.project_id) as any)?.name || `Project #${log.project_id}`) : '-';
                    const boqName = log.boq_item_id ? (log.boq_item_name || log.boq_name || log.boq_item?.item_name || log.boq_item?.name || boqsList.find(b => Number(b.id) === Number(log.boq_item_id))?.item_name || `BOQ Item #${log.boq_item_id}`) : '-';

                    let safeMaintDate = "—";
                    if (log.maintenance_date) safeMaintDate = log.maintenance_date;
                    else if (log.created_at) {
                        try {
                            safeMaintDate = new Date(log.created_at).toISOString().split("T")[0];
                        } catch (e) { safeMaintDate = "—"; }
                    }

                    return (
                        <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-6 py-4 whitespace-nowrap">{projectName}</td>
                            <td className="px-6 py-4 whitespace-nowrap">{boqName}</td>
                            <td className="px-6 py-4 font-bold text-slate-800 whitespace-nowrap">{eqName}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-slate-700">{safeMaintDate}</td>
                            <td className="px-6 py-4 font-bold text-emerald-600">₹{(log.cost || 0).toLocaleString()}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-slate-700">{log.next_maintenance_date || '-'}</td>
                            <td className="px-6 py-4 whitespace-nowrap">
                                <div className="flex flex-col gap-1">
                                    <span className="text-[10px] text-slate-500">Created: {log.created_at ? new Date(log.created_at).toLocaleDateString() : '-'}</span>
                                    <span className="text-[10px] text-slate-500">Completed: {log.completed_at ? new Date(log.completed_at).toLocaleDateString() : '-'}</span>
                                </div>
                            </td>
                            <td className="px-6 py-4">
                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase ${isCompleted ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                    {log.status || (isCompleted ? 'COMPLETED' : 'PENDING')}
                                </span>
                            </td>
                            <td className="px-6 py-4 text-right">
                                <div className="flex justify-end gap-1">
                                    <button onClick={async () => {
                                        try {
                                            const detailedItem = await equipmentService.getMaintenance(log.equipment_id, log.id);
                                            setViewMaintenanceItem(detailedItem);
                                            setIsViewMaintenanceModalOpen(true);
                                        } catch (e) {
                                            toast.error("Failed to load details");
                                        }
                                    }} className="p-1.5 text-slate-400 hover:text-indigo-500 rounded hover:bg-slate-50 transition-colors" title="View Details">
                                        <Eye className="w-4 h-4" />
                                    </button>
                                    {!isCompleted && (
                                        <button onClick={() => handleCompleteMaintenance(log.id, log.equipment_id)} className="p-1.5 rounded text-emerald-500 hover:text-white hover:bg-emerald-500" title="Complete Maintenance">
                                            <Check className="w-4 h-4" />
                                        </button>
                                    )}
                                    <button onClick={() => { setSelectedEquipment(equipmentList.find(e => e.id === log.equipment_id) || globalEquipment.find(e => e.id === log.equipment_id) || null); setFormData({ ...log, equipment_id: log.equipment_id, maintenance_id: log.id }); setIsMaintenanceModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded" title="Edit">
                                        <Edit2 className="w-4 h-4" />
                                    </button>
                                    <button onClick={() => {
                                        setMaintenanceToDelete({ id: log.id, equipment_id: log.equipment_id });
                                        setIsMaintenanceDeleteModalOpen(true);
                                    }} className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded" title="Delete">
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </td>
                        </tr>
                    );
                }) : (
                    <tr><td colSpan={9} className="p-10 text-center text-slate-400 font-medium">No maintenance records found</td></tr>
                )}
            </tbody>
        </table>
    );

    const renderRental = () => (
        <div className="overflow-x-auto">
            <table className="w-full text-left whitespace-nowrap min-w-max">
                <thead className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10">
                    <tr>
                        <th className="px-6 py-4 font-extrabold">Equipment Name</th>
                        <th className="px-6 py-4 font-extrabold">Project</th>
                        <th className="px-6 py-4 font-extrabold">Client</th>
                        <th className="px-6 py-4 font-extrabold">Start Date</th>
                        <th className="px-6 py-4 font-extrabold">End Date</th>
                        <th className="px-6 py-4 font-extrabold">Duration</th>
                        <th className="px-6 py-4 font-extrabold">Per Day Cost</th>
                        <th className="px-6 py-4 font-extrabold">Total Cost</th>
                        <th className="px-6 py-4 font-extrabold">Status</th>
                        <th className="px-6 py-4 font-extrabold">Notes</th>
                        <th className="px-6 py-4 text-right font-extrabold">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 text-sm">
                    {isLoading ? (
                        <tr><td colSpan={11} className="p-10 text-center text-slate-400">Loading rentals...</td></tr>
                    ) : pagedData.length > 0 ? pagedData.map((report: any) => {
                        const eqName = equipmentList.find(e => e.id === report.equipment_id)?.equipment_name || equipmentMap[report.equipment_id] || report.equipment_name || report.equipment_code || `Asset ${report.equipment_id || 'N/A'}`;
                        const projName = report.project_id ? projectMap[report.project_id] || `Project ${report.project_id}` : "—";
                        return (
                            <tr key={report.id || Math.random()} className="hover:bg-slate-50/50 transition-colors">
                                <td className="px-6 py-4 font-bold text-slate-700">{eqName}</td>
                                <td className="px-6 py-4 font-bold text-slate-800">{projName}</td>
                                <td className="px-6 py-4 text-slate-600">{report.client_name || "—"}</td>
                                <td className="px-6 py-4 text-slate-500">{report.start_date || "—"}</td>
                                <td className="px-6 py-4 text-slate-500">{report.end_date || "—"}</td>
                                <td className="px-6 py-4 text-slate-500">{report.duration || "—"} {report.duration ? "days" : ""}</td>
                                <td className="px-6 py-4 text-slate-600">₹{(report.per_day_cost || 0).toLocaleString()}</td>
                                <td className="px-6 py-4 text-emerald-600 font-bold">₹{report.rental_cost?.toLocaleString() || "0"}</td>
                                <td className="px-6 py-4">
                                    <span className="px-2 py-1 rounded-lg text-[10px] font-bold uppercase bg-slate-100 text-slate-600">
                                        {report.status || "—"}
                                    </span>
                                </td>
                                <td className="px-6 py-4 text-slate-500 truncate max-w-[150px]" title={report.notes || ""}>{report.notes || "—"}</td>
                                <td className="px-6 py-4 whitespace-nowrap text-right">
                                    <div className="flex items-center justify-end gap-1">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setRentalToView(report);
                                                setIsRentalViewModalOpen(true);
                                                if (
                                                    report.equipment_id &&
                                                    !report.equipment_name &&
                                                    !equipmentMap[report.equipment_id] &&
                                                    !equipmentList.find(e => Number(e.id) === Number(report.equipment_id)) &&
                                                    !globalEquipment.find(e => Number(e.id) === Number(report.equipment_id))
                                                ) {
                                                    equipmentService.getEquipment(report.equipment_id)
                                                        .then(eq => {
                                                            if (eq) {
                                                                const name = eq.equipment_name || eq.equipment_code || `Asset ${report.equipment_id}`;
                                                                setEquipmentMap(prev => ({ ...prev, [report.equipment_id]: name }));
                                                            }
                                                        })
                                                        .catch(() => {});
                                                }
                                                if (report.id) {
                                                    equipmentService.getRental(report.id)
                                                        .then(details => { if (details) setRentalToView(details); })
                                                        .catch(e => console.warn("Failed to fetch additional rental details:", e));
                                                }
                                            }}
                                            className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                                            title="View"
                                        >
                                            <Eye className="w-4 h-4" />
                                        </button>
                                        <button onClick={() => handleCompleteRental(report.id)} disabled={report.status === 'COMPLETED'} className={`p-1.5 rounded ${report.status === 'COMPLETED' ? 'text-slate-300 cursor-not-allowed' : 'text-emerald-500 hover:text-white hover:bg-emerald-500'}`} title="Mark as Completed">
                                            <Check className="w-4 h-4" />
                                        </button>
                                        <button onClick={() => { setFormData({ ...report, rental_id: report.id }); setFormNotification(null); setIsRentalModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded" title="Edit">
                                            <Edit2 className="w-4 h-4" />
                                        </button>
                                        <button onClick={() => {
                                            setRentalToDelete({ id: report.id, equipment_id: report.equipment_id });
                                            setIsRentalDeleteModalOpen(true);
                                        }} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded" title="Delete">
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        )
                    }) : (
                        <tr><td colSpan={11} className="p-10 text-center text-slate-400 font-medium">No rentals found</td></tr>
                    )}
                </tbody>
            </table>
        </div>
    );

    const renderTransfer = () => (
        <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-400 text-[10px] font-bold uppercase tracking-widest border-b sticky top-0 z-10">
                <tr>
                    <th className="px-6 py-4">Equipment</th>
                    <th className="px-6 py-4">From Project</th>
                    <th className="px-6 py-4">To Project</th>
                    <th className="px-6 py-4">Date</th>
                    <th className="px-6 py-4">Transferred By</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 text-sm">
                {isLoading ? (
                    <tr><td colSpan={5} className="p-10 text-center text-slate-400">Loading transfer history...</td></tr>
                ) : pagedData.length > 0 ? pagedData.map((t: any) => (
                    <tr key={t.id || Math.random()} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4">
                            <p className="font-bold text-slate-800">{t.equipment_name || equipmentMap[t.equipment_id] || equipmentList.find(e => e.id === t.equipment_id)?.equipment_name || `Asset #${t.equipment_id}`}</p>
                        </td>
                        <td className="px-6 py-4 font-medium text-slate-600">
                            {t.from_project_name || (t.from_project_id ? projectMap[t.from_project_id] || `Project ${t.from_project_id}` : 'Global / Unassigned')}
                        </td>
                        <td className="px-6 py-4 font-medium text-primary">
                            {t.to_project_name || (t.to_project_id === 0 ? 'Global / Unassigned' : projectMap[t.to_project_id] || `Project ${t.to_project_id}`)}
                        </td>
                        <td className="px-6 py-4 text-slate-500 font-medium">
                            {t.transferred_at ? new Date(t.transferred_at).toLocaleDateString() : (t.transfer_date ? new Date(t.transfer_date).toLocaleDateString() : "—")}
                        </td>
                        <td className="px-6 py-4 text-slate-600 max-w-[200px] truncate">
                            <span>{t.transferred_by_name || "—"}</span>
                        </td>
                    </tr>
                )) : (
                    <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-medium">No transfer history found</td></tr>
                )}
            </tbody>
        </table>
    );

    const renderPurchases = () => (
        <div className="overflow-x-auto">
            <table className="w-full text-left whitespace-nowrap min-w-max">
                <thead className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10">
                    <tr>
                        <th className="px-6 py-4 font-extrabold">Asset Name</th>
                        <th className="px-6 py-4 font-extrabold">Project</th>
                        <th className="px-6 py-4 font-extrabold">Type</th>
                        <th className="px-6 py-4 font-extrabold">Date</th>
                        <th className="px-6 py-4 font-extrabold">Vendor</th>
                        <th className="px-6 py-4 font-extrabold">Invoice No.</th>
                        <th className="px-6 py-4 font-extrabold">Qty</th>
                        <th className="px-6 py-4 font-extrabold">Unit Price</th>
                        <th className="px-6 py-4 font-extrabold">Total Amount</th>
                        <th className="px-6 py-4 font-extrabold">Warranty End</th>
                        <th className="px-6 py-4 font-extrabold">Notes</th>
                        <th className="px-6 py-4 text-right font-extrabold">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 text-sm">
                    {isLoading ? (
                        <tr><td colSpan={12} className="p-10 text-center text-slate-400">Loading purchases...</td></tr>
                    ) : pagedData.length > 0 ? pagedData.map((report: any) => {
                        const projName = report.project_id ? projectMap[report.project_id] || `Project ${report.project_id}` : "—";
                        const resolvedProjName = report.project_id ? projectMap[report.project_id] || `Project ${report.project_id}` : "Unknown Project";
                        return (
                            <tr key={report.id || Math.random()} className="hover:bg-slate-50/50 transition-colors">
                                <td className="px-6 py-4 font-bold text-slate-700">{report.asset_name || report.equipment_code || report.asset_code || "—"}</td>
                                <td className="px-6 py-4 font-bold text-slate-800">{projName}</td>
                                <td className="px-6 py-4 text-slate-500">
                                    <span className="px-2 py-1 rounded-lg text-[10px] font-bold uppercase bg-slate-100 text-slate-600">
                                        {report.purchase_type || "—"}
                                    </span>
                                </td>
                                <td className="px-6 py-4 text-slate-500">{report.purchase_date || report.created_at?.split('T')[0] || "—"}</td>
                                <td className="px-6 py-4 text-slate-600">{report.vendor_name || report.vendor || "—"}</td>
                                <td className="px-6 py-4 text-slate-600 font-mono text-xs font-bold">{report.invoice_number || "—"}</td>
                                <td className="px-6 py-4 text-slate-700 font-medium">{report.quantity || 1}</td>
                                <td className="px-6 py-4 text-slate-600">₹{(report.unit_price || 0).toLocaleString()}</td>
                                <td className="px-6 py-4 text-emerald-600 font-bold">₹{(report.total_amount || report.cost || report.total_cost || 0).toLocaleString()}</td>
                                <td className="px-6 py-4 text-slate-500">{report.warranty_end_date || "—"}</td>
                                <td className="px-6 py-4 text-slate-500 truncate max-w-[150px]" title={report.notes || report.description || ""}>{report.notes || report.description || "—"}</td>
                                <td className="px-6 py-4 whitespace-nowrap text-right">
                                    <div className="flex items-center justify-end gap-1">
                                        <button
                                            type="button"
                                            onClick={() => setViewPurchaseTarget({ id: report.id, projectName: resolvedProjName })}
                                            className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                                            title="View"
                                        >
                                            <Eye className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setEditPurchaseTarget({
                                                id: report.id,
                                                projectId: Number(report.project_id || selectedProjectId || 0),
                                                projectName: resolvedProjName
                                            })}
                                            className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded transition-colors cursor-pointer"
                                            title="Edit"
                                        >
                                            <Edit2 className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPurchaseToDelete(report.id)}
                                            className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                            title="Delete"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        );
                    }) : (
                        <tr><td colSpan={12} className="p-10 text-center text-slate-400 font-medium">No purchases found</td></tr>
                    )}
                </tbody>
            </table>
        </div>
    );

    const renderReports = () => {
        const paginatedUtilization = utilizationReport.slice(utilizationPage * utilizationItemsPerPage, (utilizationPage + 1) * utilizationItemsPerPage);
        const paginatedCost = costReport.slice(costPage * costItemsPerPage, (costPage + 1) * costItemsPerPage);
        const paginatedUsage = usageReport.slice(usagePage * usageItemsPerPage, (usagePage + 1) * usageItemsPerPage);
        const paginatedPurchase = purchaseReport.slice(purchasePage * purchaseItemsPerPage, (purchasePage + 1) * purchaseItemsPerPage);
        const paginatedAvailability = availability.slice(availabilityPage * availabilityItemsPerPage, (availabilityPage + 1) * availabilityItemsPerPage);

        return (
            <div className="space-y-6 pt-2">
                {/* Equipment Alerts */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-800 uppercase tracking-widest mb-4 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-500" /> Equipment Alerts
                    </h3>
                    <div className="space-y-3 max-h-[400px] overflow-auto">
                        {pagedData.length > 0 ? pagedData.map((alert: any, idx: number) => (
                            <div key={idx} className="p-4 rounded-xl border border-slate-100 bg-slate-50">
                                <div className="flex justify-between items-start mb-2">
                                    <h4 className="font-bold text-sm text-slate-800">{alert.equipment_name || 'Equipment'}</h4>
                                </div>
                                <ul className="text-xs text-slate-600 list-disc list-inside mb-2">
                                    {alert.issues && alert.issues.map((issue: any, i: number) => (
                                        <li key={i} className={issue.severity === 'HIGH' ? 'text-rose-600 font-medium' : 'text-amber-600'}>
                                            {issue.type}: {issue.current_hours}hrs (Threshold: {issue.limit})
                                        </li>
                                    ))}
                                </ul>
                                <p className="text-xs font-medium text-slate-700 bg-white p-2 rounded border border-slate-200">Recommendation: {alert.recommendation}</p>
                            </div>
                        )) : (
                            <div className="text-center py-10 text-slate-400">
                                <Activity className="w-8 h-8 mx-auto mb-2 opacity-20" />
                                <p className="text-sm">All assets normal.</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Utilization Report */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                        <h3 className="font-bold text-sm text-slate-800">Utilization Report</h3>
                    </div>
                    <div className="overflow-auto max-h-[300px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 sticky top-0 font-bold text-slate-500 text-[10px] uppercase z-10">
                                <tr>
                                    <th className="p-4">Equipment</th>
                                    <th className="p-4">Total Hrs</th>
                                    <th className="p-4">Utilization Rate</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedUtilization.length > 0 ? paginatedUtilization.map((r: any) => (
                                    <tr key={r.equipment_id} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-700">{equipmentList.find(e => e.id === r.equipment_id)?.equipment_name || r.equipment_code}</td>
                                        <td className="p-4">{r.total_hours} hrs</td>
                                        <td className="p-4">
                                            <div className="flex items-center gap-2">
                                                <div className="w-16 bg-slate-200 rounded-full h-1.5"><div className={`h-1.5 rounded-full ${r.utilization_rate > 75 ? 'bg-rose-500' : r.utilization_rate > 30 ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${Math.min(100, r.utilization_rate)}%` }}></div></div>
                                                <span>{r.utilization_rate}%</span>
                                            </div>
                                        </td>
                                    </tr>
                                )) : <tr><td colSpan={3} className="p-8 text-center text-slate-400">No utilization data</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    <Pagination
                        totalItems={utilizationReport.length}
                        currentPage={utilizationPage}
                        pageSize={utilizationItemsPerPage}
                        onPageChange={setUtilizationPage}
                        onPageSizeChange={setUtilizationItemsPerPage}
                        label="Utilization Metrics"
                    />
                </div>

                {/* Cost Report */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm text-slate-800">Cost Report</h3>
                        <div className="flex items-center gap-2">
                            <input type="date" value={costDateFrom} onChange={e => setCostDateFrom(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary border-slate-200" title="Start Date" />
                            <span className="text-xs text-slate-500">to</span>
                            <input type="date" value={costDateTo} onChange={e => setCostDateTo(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary border-slate-200" title="End Date" />
                            <button onClick={() => { setAppliedCostDateFrom(costDateFrom); setAppliedCostDateTo(costDateTo); setRefreshTrigger(prev => prev + 1); }} className="px-3 py-1 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors">Apply</button>
                        </div>
                    </div>
                    <div className="overflow-auto max-h-[300px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 sticky top-0 font-bold text-slate-500 text-[10px] uppercase z-10">
                                <tr>
                                    <th className="p-4">Equipment</th>
                                    <th className="p-4">Total Cost</th>
                                    <th className="p-4">Rentals</th>
                                    <th className="p-4">Avg Cost</th>
                                    <th className="p-4">Total Days</th>
                                    <th className="p-4">Rev/Day</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedCost.length > 0 ? paginatedCost.map((c: any) => (
                                    <tr key={c.equipment_id} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-700">{equipmentList.find(e => e.id === c.equipment_id)?.equipment_name || c.equipment_code}</td>
                                        <td className="p-4 text-emerald-600 font-medium">₹{c.total_cost?.toLocaleString()}</td>
                                        <td className="p-4">{c.rental_count}</td>
                                        <td className="p-4">₹{c.avg_cost?.toLocaleString()}</td>
                                        <td className="p-4">{c.total_days}</td>
                                        <td className="p-4">₹{c.revenue_per_day?.toLocaleString()}</td>
                                    </tr>
                                )) : <tr><td colSpan={6} className="p-8 text-center text-slate-400">No cost data</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    <Pagination
                        totalItems={costReport.length}
                        currentPage={costPage}
                        pageSize={costItemsPerPage}
                        onPageChange={setCostPage}
                        onPageSizeChange={setCostItemsPerPage}
                        label="Records"
                    />
                </div>

                {/* Usage Report */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm text-slate-800">Usage Report</h3>
                        <div className="flex items-center gap-2">
                            <input type="date" value={usageDateFrom} onChange={e => setUsageDateFrom(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary border-slate-200" title="Start Date" />
                            <span className="text-xs text-slate-500">to</span>
                            <input type="date" value={usageDateTo} onChange={e => setUsageDateTo(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary border-slate-200" title="End Date" />
                            <button onClick={() => { setAppliedUsageDateFrom(usageDateFrom); setAppliedUsageDateTo(usageDateTo); setRefreshTrigger(prev => prev + 1); }} className="px-3 py-1 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors">Apply</button>
                        </div>
                    </div>
                    <div className="overflow-auto max-h-[300px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 sticky top-0 font-bold text-slate-500 text-[10px] uppercase z-10">
                                <tr>
                                    <th className="p-4">Equipment</th>
                                    <th className="p-4">Total Hrs</th>
                                    <th className="p-4">Total Fuel</th>
                                    <th className="p-4">Avg Hrs</th>
                                    <th className="p-4">Entries</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedUsage.length > 0 ? paginatedUsage.map((u: any) => (
                                    <tr key={u.equipment_id} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-700">{equipmentList.find(e => e.id === u.equipment_id)?.equipment_name || u.equipment_code}</td>
                                        <td className="p-4">{u.total_hours}</td>
                                        <td className="p-4">{u.total_fuel}</td>
                                        <td className="p-4">{u.avg_hours?.toFixed(1)}</td>
                                        <td className="p-4">{u.usage_count}</td>
                                    </tr>
                                )) : <tr><td colSpan={5} className="p-8 text-center text-slate-400">No usage data</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    <Pagination
                        totalItems={usageReport.length}
                        currentPage={usagePage}
                        pageSize={usageItemsPerPage}
                        onPageChange={setUsagePage}
                        onPageSizeChange={setUsageItemsPerPage}
                        label="Usage Records"
                    />
                </div>

                {/* Purchase Report */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm text-slate-800">Purchase Report</h3>
                        <div className="flex items-center gap-2">
                            <select value={purchaseType} onChange={e => setPurchaseType(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary border-slate-200">
                                <option value="">All Types</option>
                                <option value="NEW">NEW</option>
                                <option value="USED">USED</option>
                                <option value="RENT">RENT</option>
                                <option value="SPARE_PART">SPARE_PART</option>
                            </select>
                            <button onClick={() => { setAppliedPurchaseType(purchaseType); setRefreshTrigger(prev => prev + 1); }} className="px-3 py-1 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors">Apply</button>
                        </div>
                    </div>
                    <div className="overflow-auto max-h-[300px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 sticky top-0 font-bold text-slate-500 text-[10px] uppercase z-10">
                                <tr>
                                    <th className="p-4">Equipment</th>
                                    <th className="p-4">Purchase Count</th>
                                    <th className="p-4 text-center">Quantity</th>
                                    <th className="p-4">Cost</th>
                                    <th className="p-4">Type</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedPurchase.length > 0 ? paginatedPurchase.map((p: any, i) => (
                                    <tr key={i} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-700">{p.asset_name}</td>
                                        <td className="p-4">{p.purchase_count}</td>
                                        <td className="p-4 text-center">{p.total_quantity}</td>
                                        <td className="p-4">₹{p.total_purchase_amount?.toLocaleString()}</td>
                                        <td className="p-4">{p.purchase_type}</td>
                                    </tr>
                                )) : <tr><td colSpan={5} className="p-8 text-center text-slate-400">No purchase data</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    <Pagination
                        totalItems={purchaseReport.length}
                        currentPage={purchasePage}
                        pageSize={purchaseItemsPerPage}
                        onPageChange={setPurchasePage}
                        onPageSizeChange={setPurchaseItemsPerPage}
                        label="Purchase Analytics"
                    />
                </div>

                {/* Availability Report */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm text-slate-800">Availability Report</h3>
                        <div className="flex items-center gap-2">
                            <select value={isAvailableFilter} onChange={e => setIsAvailableFilter(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary border-slate-200">
                                <option value="">All</option>
                                <option value="true">Available</option>
                                <option value="false">Not Available</option>
                            </select>
                            <button onClick={() => { setAppliedIsAvailableFilter(isAvailableFilter); setRefreshTrigger(prev => prev + 1); }} className="px-3 py-1 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors">Apply</button>
                        </div>
                    </div>
                    <div className="overflow-auto max-h-[300px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-50 sticky top-0 font-bold text-slate-500 text-[10px] uppercase z-10">
                                <tr>
                                    <th className="p-4">Equipment</th>
                                    <th className="p-4">Status</th>
                                    <th className="p-4">Project</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedAvailability.length > 0 ? paginatedAvailability.map((a: any, i) => (
                                    <tr key={i} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-700">{a.equipment_name || a.equipment_code}</td>
                                        <td className="p-4">
                                            <span className={`px-2.5 py-1 text-[10px] font-bold rounded-lg uppercase tracking-wider ${a.is_available ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'}`}>
                                                {a.is_available ? "true" : "false"}
                                            </span>
                                        </td>
                                        <td className="p-4">{a.project_id ? (projectMap[a.project_id] || a.project_id) : '-'}</td>
                                    </tr>
                                )) : <tr><td colSpan={3} className="p-8 text-center text-slate-400">No availability data</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    <Pagination
                        totalItems={availability.length}
                        currentPage={availabilityPage}
                        pageSize={availabilityItemsPerPage}
                        onPageChange={setAvailabilityPage}
                        onPageSizeChange={setAvailabilityItemsPerPage}
                        label="Registries"
                    />
                </div>
            </div>
        );
    };

    const exportExcel = async () => {
        try {
            await equipmentService.exportExcel();
            toast.success("Excel exported successfully");
        } catch {
            toast.error("Failed to export Excel");
        }
    };

    const exportPdf = async () => {
        try {
            await equipmentService.exportPdf(selectedProjectId || undefined);
            toast.success("PDF exported successfully");
        } catch (error) {
            console.error("PDF export error:", error);
            toast.error("Failed to export PDF");
        }
    };

    return (
        <>
            {renderFloatingToast()}
            <Navbar title="Equipment Command Center" breadcrumb={["Admin", "Material & Inventory", "Equipment Management"]} />
            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter flex flex-col">
                {/* Header section */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Equipment & Machinery</h1>
                        <p className="text-slate-500 text-sm">Full lifecycle tracking of all assets, usage, maintenance, and rentals.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <ProjectSelector variant="page" />
                        <div className="h-8 w-[1px] bg-slate-200 mx-2 hidden md:block"></div>
                        {activeTab === "Transfer Equipment" ? (
                            <button onClick={() => setIsTransferModalOpen(true)} className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg shadow-indigo-500/20 h-10 transition-all active:scale-95 hover:bg-indigo-700">
                                <ArrowRightLeft className="w-4 h-4" /> Transfer
                            </button>
                        ) : activeTab === "Rental" ? (
                            <button onClick={() => { setSelectedEquipment(null); setFormData({ equipment_id: '', start_date: new Date().toISOString().split('T')[0], end_date: new Date().toISOString().split('T')[0] }); setIsRentalModalOpen(true); }} className="px-4 py-2 bg-purple-500 text-white rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg shadow-purple-500/20 h-10 transition-all active:scale-95 hover:bg-purple-600">
                                <Plus className="w-4 h-4" /> Add Rental
                            </button>
                        ) : activeTab === "Usage & Tracking" ? (
                            <button onClick={() => { setSelectedEquipment(null); setFormData({ equipment_id: '', usage_date: new Date().toISOString().split('T')[0] }); setFormNotification(null); setIsUsageModalOpen(true); }} className="px-4 py-2 bg-emerald-500 text-white rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg shadow-emerald-500/20 h-10 transition-all active:scale-95 hover:bg-emerald-600">
                                <Plus className="w-4 h-4" /> Log Usage
                            </button>
                        ) : activeTab === "Maintenance" ? (
                            <button onClick={() => { setSelectedEquipment(null); setFormData({ equipment_id: '' }); setIsMaintenanceModalOpen(true); }} className="px-4 py-2 bg-amber-500 text-white rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg shadow-amber-500/20 h-10 transition-all active:scale-95 hover:bg-amber-600">
                                <Plus className="w-4 h-4" /> Add Maintenance
                            </button>
                        ) : activeTab === "Equipment List" ? (
                            <button onClick={() => { setFormData({}); setIsViewMode(false); setIsEquipmentModalOpen(true); }} className="px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg shadow-primary/20 h-10 transition-all active:scale-95 hover:bg-primary/90">
                                <Plus className="w-4 h-4" /> Add Equipment
                            </button>
                        ) : activeTab === "Purchases" ? (
                            <button onClick={() => setIsCreatePurchaseModalOpen(true)} className="px-4 py-2 bg-blue-500 text-white rounded-xl text-sm font-bold flex items-center gap-2 shadow-lg shadow-blue-500/20 h-10 transition-all active:scale-95 hover:bg-blue-600">
                                <Plus className="w-4 h-4" /> Add Purchase
                            </button>
                        ) : null}
                        <div className="flex gap-2">
                            <button onClick={exportExcel} className="px-4 py-2 bg-emerald-50 text-emerald-600 rounded-xl hover:bg-emerald-100 transition-colors flex items-center gap-2 font-bold text-sm" title="Export Excel">
                                <Download className="w-4 h-4" /> Excel
                            </button>
                            <button onClick={exportPdf} className="px-4 py-2 bg-rose-50 text-rose-600 rounded-xl hover:bg-rose-100 transition-colors flex items-center gap-2 font-bold text-sm" title="Export PDF">
                                <Download className="w-4 h-4" /> PDF
                            </button>
                        </div>
                    </div>
                </div>

                {/* Dynamic STAT Cards based on active tab */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
                    <StatCard
                        title="Total Assets"
                        value={equipmentList.length.toString()}
                        sub="Registered in fleet"
                        accent="text-primary"
                        icon={<TrendingUp className="w-5 h-5" />}
                    />
                    <StatCard
                        title="Available"
                        value={availableCount.toString()}
                        sub="Ready for deploy"
                        accent="text-emerald-500"
                        icon={<CheckCircle2 className="w-5 h-5" />}
                    />
                    <StatCard
                        title="Allocated"
                        value={allocatedCount.toString()}
                        sub="Currently in use"
                        accent="text-blue-500"
                        icon={<Briefcase className="w-5 h-5" />}
                    />
                    <StatCard
                        title="Active Rentals"
                        value={activeRentalsCount.toString()}
                        sub="Current leased items"
                        accent="text-purple-500"
                        icon={<TrendingUp className="w-5 h-5" />}
                    />
                    <StatCard
                        title="Maintenance Alerts"
                        value={maintenanceAlerts.length.toString()}
                        sub="Overdue for service"
                        accent="text-rose-500"
                        icon={<AlertTriangle className="w-5 h-5" />}
                    />
                </div>

                {/* Tab Selection */}
                <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm w-fit mb-6 overflow-x-auto max-w-full scrollbar-none">
                    {TABS.map(tab => (
                        <button key={tab} onClick={() => setActiveTab(tab)} className={`shrink-0 px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === tab ? "bg-slate-100 text-slate-800 shadow-inner" : "text-slate-500 hover:bg-slate-50"}`}>
                            {tab}
                        </button>
                    ))}
                </div>

                {/* Main Content Pane */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex-1 flex flex-col min-h-0">
                    <div className="p-4 border-b border-slate-50 flex flex-col md:flex-row items-center justify-between gap-4">
                        <div className="flex w-full lg:max-w-2xl items-center gap-3 flex-1">
                            <div className="relative flex-1 min-w-[200px]">
                                <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input type="text" placeholder={`Search in ${activeTab}...`} value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-11 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20" />
                            </div>
                            {activeTab === "Equipment List" && (
                                <div className="flex gap-2 shrink-0">
                                    <select
                                        value={filterCondition}
                                        onChange={(e) => setFilterCondition(e.target.value)}
                                        className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer font-bold text-slate-600 shadow-sm"
                                    >
                                        <option value="All">Condition: All</option>
                                        <option value="Good">Good</option>
                                        <option value="Repair">Repair</option>
                                        <option value="Damaged">Damaged</option>
                                        <option value="Maintenance">Maintenance</option>
                                    </select>
                                </div>
                            )}
                        </div>
                        {activeTab !== "Equipment List" && activeTab !== "Maintenance" && activeTab !== "Usage & Tracking" && activeTab !== "Purchases" && (
                            <div className="text-xs font-bold text-slate-400 uppercase tracking-widest whitespace-nowrap">
                                Total: {currentListData.length}
                            </div>
                        )}
                    </div>

                    <div className="flex-1 overflow-auto">
                        {activeTab === "Equipment List" && renderList()}
                        {activeTab === "Usage & Tracking" && renderUsage()}
                        {activeTab === "Maintenance" && renderMaintenance()}
                        {activeTab === "Rental" && renderRental()}
                        {activeTab === "Purchases" && renderPurchases()}
                        {activeTab === "Reports & Alerts" && renderReports()}
                        {activeTab === "Transfer Equipment" && renderTransfer()}
                    </div>

                    <Pagination
                        currentPage={currentPage}
                        totalItems={currentListData.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setCurrentPage}
                        label={activeTab === "Equipment List" ? "Assets" : "Records"}
                    />
                </div>
            </PageTransition>

            {isViewMode ? (
                <EquipmentViewModal
                    isOpen={isEquipmentModalOpen}
                    onClose={() => setIsEquipmentModalOpen(false)}
                    equipment={formData}
                    projectsMap={projectMap}
                    onEdit={() => setIsViewMode(false)}
                />
            ) : (
                <EquipmentFormModal
                    isOpen={isEquipmentModalOpen}
                    onClose={() => setIsEquipmentModalOpen(false)}
                    onSave={async (data) => {
                        try {
                            if (data.id) {
                                // Save local unit preference as resilient fallback
                                try {
                                    const stored = JSON.parse(localStorage.getItem('infrapilot_equipment_units') || '{}');
                                    stored[data.id] = data.cost_unit || data.unit || 'PER_MONTH';
                                    localStorage.setItem('infrapilot_equipment_units', JSON.stringify(stored));
                                } catch {}
                                const updated = await equipmentService.updateEquipment(data.id, data);
                                setEquipmentList(prev => prev.map(e => e.id === data.id ? { ...e, ...data, ...updated, cost_unit: data.cost_unit, unit: data.unit } : e));
                            } else {
                                const newId = Date.now();
                                try {
                                    const stored = JSON.parse(localStorage.getItem('infrapilot_equipment_units') || '{}');
                                    stored[data.id || newId] = data.cost_unit || data.unit || 'PER_MONTH';
                                    localStorage.setItem('infrapilot_equipment_units', JSON.stringify(stored));
                                } catch {}
                                const payload = { ...data };
                                if (!payload.project_id) delete payload.project_id;
                                await equipmentService.createEquipment(payload);
                            }
                            toast.success("Registry updated");
                            setIsEquipmentModalOpen(false);
                            fetchData();
                        } catch (err: any) {
                            let errorMsg = "Failed to save asset";
                            const detail = err.response?.data?.detail;
                            if (Array.isArray(detail)) {
                                const eqCodeErr = detail.find((d: any) =>
                                    d.loc?.includes("equipment_code") ||
                                    (typeof d.msg === 'string' && d.msg.toLowerCase().includes("equipment code"))
                                );
                                if (eqCodeErr) {
                                    errorMsg = "Invalid Equipment Code. Please enter a valid format";
                                } else if (detail.length > 0 && detail[0].msg) {
                                    errorMsg = detail.map((d: any) => d.msg.replace(/^Value error,\s*/i, '')).join(". ");
                                }
                            } else if (typeof detail === 'string') {
                                if (detail.toLowerCase().includes("equipment code")) {
                                    errorMsg = "Invalid Equipment Code. Please enter a valid format";
                                } else {
                                    errorMsg = detail;
                                }
                            } else if (err.response?.data?.message) {
                                errorMsg = err.response.data.message;
                            } else if (err.message) {
                                errorMsg = err.message;
                            }
                            toast.error(errorMsg);
                            throw err;
                        }
                    }}
                    initialData={formData}
                    selectedProjectId={selectedProjectId}
                    projects={assignedProjects}
                />
            )}

            <TransferEquipmentModal
                isOpen={isTransferModalOpen}
                onClose={() => setIsTransferModalOpen(false)}
                equipmentList={globalEquipment}
                projects={assignedProjects}
                onSubmit={async (data: any) => {
                    try {
                        await equipmentService.transferEquipment({
                            equipment_id: Number(data.equipment_id),
                            to_project_id: Number(data.to_project_id)
                        });
                        toast.success("Equipment successfully transferred!");
                        setIsTransferModalOpen(false);
                        fetchData();
                    } catch (err: any) {
                        const backendDetail = err.response?.data?.detail;
                        const msg = (typeof backendDetail === "string" ? backendDetail : (backendDetail && backendDetail.msg)) || err.response?.data?.message || err.message || "Failed to transfer equipment";
                        toast.error(msg);
                    }
                }}
            />

            <CreatePurchaseModal
                isOpen={isCreatePurchaseModalOpen}
                onClose={() => setIsCreatePurchaseModalOpen(false)}
                projectId={selectedProjectId || 0}
                projectName={assignedProjects.find(p => p.id === selectedProjectId)?.project_name || "Unknown Project"}
                projects={assignedProjects}
                onSuccess={() => {
                    fetchData();
                    setIsCreatePurchaseModalOpen(false);
                }}
            />

            <ViewPurchaseModal
                isOpen={!!viewPurchaseTarget}
                onClose={() => setViewPurchaseTarget(null)}
                purchaseId={viewPurchaseTarget?.id ?? null}
                projectName={viewPurchaseTarget?.projectName || "Unknown Project"}
            />

            <EditPurchaseModal
                isOpen={!!editPurchaseTarget}
                onClose={() => setEditPurchaseTarget(null)}
                purchaseId={editPurchaseTarget?.id ?? null}
                projectId={editPurchaseTarget?.projectId ?? 0}
                projectName={editPurchaseTarget?.projectName || "Unknown Project"}
                onSuccess={() => {
                    fetchData();
                    setEditPurchaseTarget(null);
                }}
            />

            <ConfirmModal
                isOpen={purchaseToDelete !== null}
                onClose={() => setPurchaseToDelete(null)}
                onConfirm={handleDeletePurchaseConfirm}
                title="Delete Purchase Record"
                message="Are you sure you want to delete this purchase record? This action cannot be undone."
                confirmText="Delete"
                type="danger"
            />

            {/* Add New Modals From Engineer Module */}
            {/* 4. Allocate Equipment */}
            <Modal isOpen={isAllocateModalOpen} onClose={() => { setAllocateError(""); setIsAllocateModalOpen(false); }} title="Allocate Equipment" maxWidth="max-w-md">
                <div className="p-6 font-inter">
                    <form onSubmit={handleAllocate} noValidate className="space-y-5">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5 ml-1">EQUIPMENT NAME <span className="text-rose-500">*</span></label>
                            <input type="text" readOnly value={selectedEquipment?.equipment_name || ''} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none text-slate-500 font-medium cursor-not-allowed" />
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5 ml-1">TARGET PROJECT <span className="text-rose-500">*</span></label>
                            <select
                                value={formData.project_id || ''}
                                onChange={(e) => {
                                    const val = e.target.value ? Number(e.target.value) : undefined;
                                    setFormData({ ...formData, project_id: val });
                                    if (val) setAllocateError("");
                                }}
                                className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${allocateError ? "border-rose-500 bg-rose-50/30 ring-2 ring-rose-500/20" : "border-slate-200 focus:ring-primary/20 focus:border-primary"}`}
                            >
                                <option value="">-- Select project to allocate --</option>
                                {projects.map(p => (
                                    <option key={p.id} value={p.id}>{p.project_name || (p as any).name}</option>
                                ))}
                            </select>
                            {allocateError && (
                                <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{allocateError}</p>
                            )}
                        </div>

                        <div className="flex justify-end gap-3 mt-8">
                            {(allocationStatus.allocated || Boolean(selectedEquipment?.project_id)) ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={handleDeallocate}
                                        className="px-6 py-2.5 text-sm font-bold rounded-xl transition-all bg-rose-600 text-white hover:bg-rose-700 shadow-md shadow-rose-600/20 active:scale-95"
                                    >
                                        Deallocate
                                    </button>
                                    <button type="button" onClick={() => { setAllocateError(""); setIsAllocateModalOpen(false); }} className="px-6 py-2.5 text-sm font-bold bg-slate-200 text-slate-800 hover:bg-slate-300 border border-slate-300 rounded-xl transition-all shadow-sm">Cancel</button>
                                </>
                            ) : (
                                <>
                                    <button type="button" onClick={() => { setAllocateError(""); setIsAllocateModalOpen(false); }} className="px-6 py-2.5 text-sm font-bold bg-slate-200 text-slate-800 hover:bg-slate-300 border border-slate-300 rounded-xl transition-all shadow-sm">Cancel</button>
                                    <button type="submit" className="px-8 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all flex items-center gap-2 active:scale-95">Allocate</button>
                                </>
                            )}
                        </div>
                    </form>
                </div>
            </Modal>

            {/* 5. Log Usage */}
            <Modal isOpen={isUsageModalOpen} onClose={() => { setFormNotification(null); setUsageErrors({}); setIsUsageModalOpen(false); }} title={formData.usage_id ? "Edit Equipment Usage" : "Log Equipment Usage"} maxWidth="max-w-md">
                <form onSubmit={handleSaveUsage} noValidate className="p-6 font-inter space-y-4">
                    {renderFormNotification()}
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">EQUIPMENT <span className="text-rose-500">*</span></label>
                        <CustomSelect
                            value={formData.equipment_id || ''}
                            onChange={(val) => {
                                const eqId = val ? Number(val) : '';
                                const selectedEq = modalEquipmentList.find(e => e.id === eqId);
                                const pId = selectedEq?.project_id || formData.project_id || null;
                                setFormData({ ...formData, equipment_id: eqId, project_id: pId, boq_item_id: null, billing_mode: undefined, total_hours: undefined });
                                setUsageErrors(prev => { const n = { ...prev }; delete n.equipment; return n; });
                            }}
                            options={[
                                { id: '', label: '-- Select Equipment --' },
                                ...modalEquipmentList.map(eq => ({
                                    id: eq.id,
                                    label: `${eq.equipment_name} (${eq.equipment_code})`,
                                    searchKey: `${eq.equipment_name} ${eq.equipment_code}`
                                }))
                            ]}
                            placeholder="-- Select Equipment --"
                            searchable={modalEquipmentList.length > 5}
                            maxHeight="max-h-48"
                            error={Boolean(usageErrors.equipment || formNotification?.fields?.some(f => f.toUpperCase().includes('EQUIPMENT')))}
                        />
                        {(usageErrors.equipment || (formNotification?.fields?.some(f => f.toUpperCase().includes('EQUIPMENT')) && !formData.equipment_id)) && (
                            <p className="text-[11px] font-semibold text-rose-500 mt-1 flex items-center gap-1">
                                <span>⚠</span> {usageErrors.equipment || "Please select an equipment"}
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">LINK TO BOQ ITEM (OPTIONAL)</label>
                        <CustomSelect
                            value={formData.boq_item_id ? String(formData.boq_item_id) : ''}
                            onChange={(val) => setFormData({ ...formData, boq_item_id: val ? Number(val) : null })}
                            options={[
                                { id: '', label: '-- No BOQ item linked --' },
                                ...boqsList.map(boq => {
                                    const id = boq.id || boq.boq_item_id || boq.boq_id;
                                    const name = boq.item_name || boq.item_description || boq.description || boq.work_description || boq.name || `BOQ Item #${id}`;
                                    return { id: String(id), label: name };
                                })
                            ]}
                            placeholder="-- No BOQ item linked --"
                            searchable={false}
                            maxHeight="max-h-48"
                            portal
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Working Hours <span className="text-rose-500">*</span></label>
                            <input
                                type="number"
                                min="0"
                                step="0.1"
                                value={formData.working_hours ?? ''}
                                onChange={(e) => {
                                    setFormData({ ...formData, working_hours: e.target.value === '' ? '' : Number(e.target.value) });
                                    setUsageErrors(prev => { const n = { ...prev }; delete n.working_hours; return n; });
                                }}
                                placeholder="e.g. 8.5"
                                className={`w-full px-4 py-2 rounded-xl text-sm outline-none transition-all ${
                                    usageErrors.working_hours || (formNotification?.fields?.some(f => f.toUpperCase().includes('WORKING')) && (formData.working_hours === '' || formData.working_hours === undefined || formData.working_hours === null))
                                        ? "!border-2 !border-rose-500 !bg-rose-50 text-rose-900"
                                        : (formData.working_hours !== '' && formData.working_hours !== undefined && formData.working_hours !== null)
                                        ? "border-2 border-primary/50 bg-blue-50/25 font-semibold text-slate-800"
                                        : "border border-slate-200 bg-white text-slate-800 focus:border-primary"
                                }`}
                            />
                            {(usageErrors.working_hours || (formNotification?.fields?.some(f => f.toUpperCase().includes('WORKING')) && (formData.working_hours === '' || formData.working_hours === undefined || formData.working_hours === null))) && (
                                <p className="text-[11px] font-semibold text-rose-500 mt-1 flex items-center gap-1">
                                    <span>⚠</span> {usageErrors.working_hours || "Working hours is required"}
                                </p>
                            )}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Fuel Used (L) <span className="text-rose-500">*</span></label>
                            <input
                                type="number"
                                min="0"
                                step="0.1"
                                value={formData.fuel_used ?? ''}
                                onChange={(e) => {
                                    setFormData({ ...formData, fuel_used: e.target.value === '' ? '' : Number(e.target.value) });
                                    setUsageErrors(prev => { const n = { ...prev }; delete n.fuel_used; return n; });
                                }}
                                placeholder="e.g. 50"
                                className={`w-full px-4 py-2 rounded-xl text-sm outline-none transition-all ${
                                    usageErrors.fuel_used || (formNotification?.fields?.some(f => f.toUpperCase().includes('FUEL')) && (formData.fuel_used === '' || formData.fuel_used === undefined || formData.fuel_used === null))
                                        ? "!border-2 !border-rose-500 !bg-rose-50 text-rose-900"
                                        : (formData.fuel_used !== '' && formData.fuel_used !== undefined && formData.fuel_used !== null)
                                        ? "border-2 border-primary/50 bg-blue-50/25 font-semibold text-slate-800"
                                        : "border border-slate-200 bg-white text-slate-800 focus:border-primary"
                                }`}
                            />
                            {(usageErrors.fuel_used || (formNotification?.fields?.some(f => f.toUpperCase().includes('FUEL')) && (formData.fuel_used === '' || formData.fuel_used === undefined || formData.fuel_used === null))) && (
                                <p className="text-[11px] font-semibold text-rose-500 mt-1 flex items-center gap-1">
                                    <span>⚠</span> {usageErrors.fuel_used || "Fuel used is required"}
                                </p>
                            )}
                        </div>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Usage Date <span className="text-rose-500">*</span></label>
                        <input
                            type="date"
                            value={formData.usage_date || new Date().toISOString().split('T')[0]}
                            onChange={(e) => {
                                setFormData({ ...formData, usage_date: e.target.value });
                                setUsageErrors(prev => { const n = { ...prev }; delete n.usage_date; return n; });
                            }}
                            className={`w-full px-4 py-2 rounded-xl text-sm outline-none transition-all ${
                                usageErrors.usage_date || (formNotification?.fields?.some(f => f.toUpperCase().includes('USAGE DATE')) && !formData.usage_date)
                                    ? "!border-2 !border-rose-500 !bg-rose-50 text-rose-900"
                                    : formData.usage_date
                                    ? "border-2 border-primary/50 bg-blue-50/25 font-semibold text-slate-800"
                                    : "border border-slate-200 bg-white text-slate-800 focus:border-primary"
                            }`}
                        />
                        {(usageErrors.usage_date || (formNotification?.fields?.some(f => f.toUpperCase().includes('USAGE DATE')) && !formData.usage_date)) && (
                            <p className="text-[11px] font-semibold text-rose-500 mt-1 flex items-center gap-1">
                                <span>⚠</span> {usageErrors.usage_date || "Usage date is required"}
                            </p>
                        )}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Notes</label>
                        <textarea rows={2} value={formData.notes || ''} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary" />
                    </div>
                    <div className="flex justify-end gap-3 mt-6">
                        <button type="button" onClick={() => { setFormNotification(null); setUsageErrors({}); setIsUsageModalOpen(false); }} className="px-6 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-bold hover:bg-slate-50 transition-colors">Cancel</button>
                        <button type="submit" className="px-6 py-2.5 bg-emerald-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-emerald-500/20 hover:bg-emerald-600 transition-all active:scale-95">Save Usage</button>
                    </div>
                </form>
            </Modal>

            {/* 6. Schedule Maintenance */}
            <Modal isOpen={isMaintenanceModalOpen} onClose={() => { setFormData({}); setMaintenanceErrors({}); setIsMaintenanceModalOpen(false); }} title="Schedule Maintenance" maxWidth="max-w-md">
                <form onSubmit={handleSaveMaintenance} noValidate className="p-6 font-inter space-y-4">
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">EQUIPMENT <span className="text-rose-500">*</span></label>
                        <CustomSelect
                            value={formData.equipment_id || ''}
                            onChange={(val) => {
                                const eqId = val ? Number(val) : '';
                                const selectedEq = modalEquipmentList.find(e => e.id === eqId);
                                const pId = selectedEq?.project_id || formData.project_id || null;
                                setFormData({ ...formData, equipment_id: eqId, project_id: pId, boq_item_id: null });
                                if (eqId) {
                                    setMaintenanceErrors(prev => {
                                        const next = { ...prev };
                                        delete next.equipment_id;
                                        if (pId) delete next.project_id;
                                        return next;
                                    });
                                }
                            }}
                            options={[
                                { id: '', label: '-- Select Equipment --' },
                                ...modalEquipmentList.map(eq => ({
                                    id: eq.id,
                                    label: `${eq.equipment_name} (${eq.equipment_code})`,
                                    searchKey: `${eq.equipment_name} ${eq.equipment_code}`
                                }))
                            ]}
                            placeholder="-- Select Equipment --"
                            searchable={false}
                            portal
                            maxHeight="max-h-48"
                            error={Boolean(maintenanceErrors.equipment_id)}
                        />
                        {maintenanceErrors.equipment_id && (
                            <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{maintenanceErrors.equipment_id}</p>
                        )}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">DESCRIPTION <span className="text-rose-500">*</span></label>
                        <input
                            type="text"
                            value={formData.description || ''}
                            onChange={(e) => {
                                const val = e.target.value;
                                setFormData({ ...formData, description: val });
                                if (val.trim()) setMaintenanceErrors(prev => { const next = { ...prev }; delete next.description; return next; });
                            }}
                            placeholder="Enter maintenance description"
                            className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${maintenanceErrors.description ? "border-rose-500 bg-rose-50/30 ring-2 ring-rose-500/20" : "border-slate-200 focus:ring-primary/20 focus:border-primary"}`}
                        />
                        {maintenanceErrors.description && (
                            <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{maintenanceErrors.description}</p>
                        )}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">PROJECT <span className="text-rose-500">*</span></label>
                        <select
                            value={formData.project_id || ''}
                            onChange={(e) => {
                                const val = e.target.value ? Number(e.target.value) : null;
                                setFormData({ ...formData, project_id: val, boq_item_id: null });
                                if (val) setMaintenanceErrors(prev => { const next = { ...prev }; delete next.project_id; return next; });
                            }}
                            className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${maintenanceErrors.project_id ? "border-rose-500 bg-rose-50/30 ring-2 ring-rose-500/20" : "border-slate-200 focus:ring-primary/20 focus:border-primary"}`}
                        >
                            <option value="">-- Select Project --</option>
                            {projects.map(p => (
                                <option key={p.id} value={p.id}>{p.project_name}</option>
                            ))}
                        </select>
                        {maintenanceErrors.project_id && (
                            <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{maintenanceErrors.project_id}</p>
                        )}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">LINK TO BOQ ITEM (OPTIONAL)</label>
                        <CustomSelect
                            value={formData.boq_item_id ? String(formData.boq_item_id) : ''}
                            onChange={(val) => setFormData({ ...formData, boq_item_id: val ? Number(val) : null })}
                            options={[
                                { id: '', label: '-- No BOQ item linked --' },
                                ...boqsList.map(boq => {
                                    const id = boq.id || boq.boq_item_id || boq.boq_id;
                                    const name = boq.item_name || boq.item_description || boq.description || boq.work_description || boq.name || `BOQ Item #${id}`;
                                    return { id: String(id), label: name };
                                })
                            ]}
                            placeholder="-- No BOQ item linked --"
                            searchable={false}
                            maxHeight="max-h-48"
                            portal
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">MAINTENANCE DATE <span className="text-rose-500">*</span></label>
                            <input
                                type="date"
                                value={formData.maintenance_date || ''}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setFormData({ ...formData, maintenance_date: val });
                                    if (val) setMaintenanceErrors(prev => { const next = { ...prev }; delete next.maintenance_date; return next; });
                                }}
                                className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${maintenanceErrors.maintenance_date ? "border-rose-500 bg-rose-50/30 ring-2 ring-rose-500/20" : "border-slate-200 focus:ring-primary/20 focus:border-primary"}`}
                            />
                            {maintenanceErrors.maintenance_date && (
                                <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{maintenanceErrors.maintenance_date}</p>
                            )}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">COST (₹) <span className="text-rose-500">*</span></label>
                            <input
                                type="number"
                                min="0"
                                value={formData.cost ?? ''}
                                onChange={(e) => {
                                    const raw = e.target.value;
                                    const val = raw === '' ? '' : Number(raw);
                                    setFormData({ ...formData, cost: val });
                                    if (raw !== '' && !isNaN(Number(raw)) && Number(raw) >= 0) {
                                        setMaintenanceErrors(prev => { const next = { ...prev }; delete next.cost; return next; });
                                    }
                                }}
                                placeholder="0"
                                className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${maintenanceErrors.cost ? "border-rose-500 bg-rose-50/30 ring-2 ring-rose-500/20" : "border-slate-200 focus:ring-primary/20 focus:border-primary"}`}
                            />
                            {maintenanceErrors.cost && (
                                <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{maintenanceErrors.cost}</p>
                            )}
                        </div>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">NEXT MAINTENANCE DATE (OPTIONAL)</label>
                        <input
                            type="date"
                            value={formData.next_maintenance_date || ''}
                            onChange={(e) => {
                                const val = e.target.value;
                                setFormData({ ...formData, next_maintenance_date: val });
                                if (!val || !formData.maintenance_date || val >= formData.maintenance_date) {
                                    setMaintenanceErrors(prev => { const next = { ...prev }; delete next.next_maintenance_date; return next; });
                                }
                            }}
                            className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${maintenanceErrors.next_maintenance_date ? "border-rose-500 bg-rose-50/30 ring-2 ring-rose-500/20" : "border-slate-200 focus:ring-primary/20 focus:border-primary"}`}
                        />
                        {maintenanceErrors.next_maintenance_date && (
                            <p className="text-[11px] font-semibold text-rose-500 mt-1 ml-1">{maintenanceErrors.next_maintenance_date}</p>
                        )}
                    </div>
                    <div className="flex justify-end gap-3 mt-6">
                        <button type="button" onClick={() => { setFormData({}); setMaintenanceErrors({}); setIsMaintenanceModalOpen(false); }} className="px-6 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all">Cancel</button>
                        <button type="submit" className="px-6 py-2.5 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95">Schedule</button>
                    </div>
                </form>
            </Modal>

            {/* 7. Add/Update Rental */}
            <Modal isOpen={isRentalModalOpen} onClose={() => { setFormData({}); setFormNotification(null); setIsRentalModalOpen(false); }} title={formData.rental_id ? "Update Rental" : "Add Rental Record"} maxWidth="max-w-md">
                <form onSubmit={handleSaveRental} noValidate className="p-6 font-inter space-y-4">
                    {renderFormNotification()}
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">EQUIPMENT <span className="text-rose-500">*</span></label>
                        <CustomSelect
                            value={formData.equipment_id || ''}
                            onChange={(val) => {
                                const eqId = val ? Number(val) : '';
                                const selectedEq = modalEquipmentList.find(e => e.id === eqId);
                                const pId = selectedEq?.project_id || formData.project_id || null;
                                setFormData({ ...formData, equipment_id: eqId, project_id: pId, boq_item_id: null });
                                if (formNotification?.fields?.some(f => f.toUpperCase().includes('EQUIPMENT'))) {
                                    setFormNotification(prev => prev && prev.fields ? { ...prev, fields: prev.fields.filter(f => !f.toUpperCase().includes('EQUIPMENT')) } : null);
                                }
                            }}
                            options={[
                                { id: '', label: 'Select Equipment' },
                                ...globalEquipment.filter(eq => {
                                    if (Number(eq.id) === Number(formData.equipment_id)) return true;
                                    const isRented = globalRentals.some((r: any) => Number(r.equipment_id) === Number(eq.id) && r.status !== 'CANCELLED' && r.status !== 'COMPLETED');
                                    const isInMaintenance = globalMaintenance.some((m: any) => Number(m.equipment_id) === Number(eq.id) && m.status !== 'COMPLETED');
                                    return !isRented && !isInMaintenance;
                                }).map(eq => ({
                                    id: eq.id,
                                    label: `${eq.equipment_name} (${eq.equipment_code}) ${eq.project_id ? '[Allocated]' : '[Global]'}`,
                                    searchKey: `${eq.equipment_name} ${eq.equipment_code}`
                                }))
                            ]}
                            placeholder="Select Equipment"
                            searchable={false}
                            portal
                            maxHeight="max-h-48"
                            error={formNotification?.fields?.some(f => f.toUpperCase().includes('EQUIPMENT'))}
                        />
                        {formNotification?.fields?.some(f => f.toUpperCase().includes('EQUIPMENT')) && (
                            <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">START DATE <span className="text-rose-500">*</span></label>
                            <input
                                type="date"
                                value={formData.start_date || ''}
                                onChange={(e) => {
                                    setFormData({ ...formData, start_date: e.target.value });
                                    if (formNotification?.fields?.some(f => f.toUpperCase().includes('START DATE'))) {
                                        setFormNotification(prev => prev && prev.fields ? { ...prev, fields: prev.fields.filter(f => !f.toUpperCase().includes('START DATE')) } : null);
                                    }
                                }}
                                className={`w-full px-4 py-2.5 bg-white border ${formNotification?.fields?.some(f => f.toUpperCase().includes('START DATE')) ? "!border-rose-500 !bg-rose-50 ring-2 ring-rose-200" : "border-slate-200"} focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300`}
                            />
                            {formNotification?.fields?.some(f => f.toUpperCase().includes('START DATE')) && (
                                <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>
                            )}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">END DATE <span className="text-rose-500">*</span></label>
                            <input
                                type="date"
                                value={formData.end_date || ''}
                                onChange={(e) => {
                                    setFormData({ ...formData, end_date: e.target.value });
                                    if (formNotification?.fields?.some(f => f.toUpperCase().includes('END DATE'))) {
                                        setFormNotification(prev => prev && prev.fields ? { ...prev, fields: prev.fields.filter(f => !f.toUpperCase().includes('END DATE')) } : null);
                                    }
                                }}
                                className={`w-full px-4 py-2.5 bg-white border ${formNotification?.fields?.some(f => f.toUpperCase().includes('END DATE')) ? "!border-rose-500 !bg-rose-50 ring-2 ring-rose-200" : "border-slate-200"} focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300`}
                            />
                            {formNotification?.fields?.some(f => f.toUpperCase().includes('END DATE')) && (
                                <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>
                            )}
                        </div>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">RENTAL COST (₹) <span className="text-rose-500">*</span></label>
                        <input
                            type="number"
                            min="0"
                            placeholder="Enter rental cost"
                            value={formData.rental_cost ?? ''}
                            onWheel={(e) => e.currentTarget.blur()}
                            onChange={(e) => {
                                setFormData({ ...formData, rental_cost: e.target.value === '' ? '' : Number(e.target.value) });
                                if (formNotification?.fields?.some(f => f.toUpperCase().includes('RENTAL COST'))) {
                                    setFormNotification(prev => prev && prev.fields ? { ...prev, fields: prev.fields.filter(f => !f.toUpperCase().includes('RENTAL COST')) } : null);
                                }
                            }}
                            className={`w-full px-4 py-2.5 bg-white border ${formNotification?.fields?.some(f => f.toUpperCase().includes('RENTAL COST')) ? "!border-rose-500 !bg-rose-50 ring-2 ring-rose-200" : "border-slate-200"} focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300`}
                        />
                        {formNotification?.fields?.some(f => f.toUpperCase().includes('RENTAL COST')) && (
                            <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>
                        )}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">BILLING MODE <span className="text-rose-500">*</span></label>
                        <select
                            value={normalizeEquipmentCostUnit(formData.billing_mode || ([...equipmentList, ...globalEquipment].find(eq => Number(eq.id) === Number(formData.equipment_id)) as any)?.cost_unit)}
                            onChange={(e) => {
                                const billingMode = normalizeEquipmentCostUnit(e.target.value);
                                setFormData({ ...formData, billing_mode: billingMode, total_hours: billingMode === 'PER_HOUR' ? formData.total_hours : undefined });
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
                    {normalizeEquipmentCostUnit(formData.billing_mode || ([...equipmentList, ...globalEquipment].find(eq => Number(eq.id) === Number(formData.equipment_id)) as any)?.cost_unit) === 'PER_HOUR' && (
                        <div>
                            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Total Hours <span className="text-rose-500">*</span></label>
                            <input type="number" min="0.01" step="any" required value={formData.total_hours ?? ''} onChange={(e) => setFormData({ ...formData, total_hours: e.target.value === '' ? '' : Number(e.target.value) })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all" />
                        </div>
                    )}
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">CLIENT NAME <span className="text-rose-500">*</span></label>
                        <input
                            type="text"
                            placeholder="Enter client name"
                            value={formData.client_name || ''}
                            onChange={(e) => {
                                setFormData({ ...formData, client_name: e.target.value });
                                if (formNotification?.fields?.some(f => f.toUpperCase().includes('CLIENT NAME'))) {
                                    setFormNotification(prev => prev && prev.fields ? { ...prev, fields: prev.fields.filter(f => !f.toUpperCase().includes('CLIENT NAME')) } : null);
                                }
                            }}
                            className={`w-full px-4 py-2.5 bg-white border ${formNotification?.fields?.some(f => f.toUpperCase().includes('CLIENT NAME')) ? "!border-rose-500 !bg-rose-50 ring-2 ring-rose-200" : "border-slate-200"} focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300`}
                        />
                        {formNotification?.fields?.some(f => f.toUpperCase().includes('CLIENT NAME')) && (
                            <p className="text-[10px] font-bold text-rose-500 mt-1 uppercase tracking-wider">Required</p>
                        )}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">PROJECT (OPTIONAL)</label>
                        <select value={formData.project_id || ''} onChange={(e) => setFormData({ ...formData, project_id: e.target.value ? Number(e.target.value) : '', boq_item_id: '' })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300">
                            <option value="">-- Select Project --</option>
                            {projects.map(p => (
                                <option key={p.id} value={p.id}>{p.project_name || (p as any).name}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">BOQ ITEM (OPTIONAL)</label>
                        <select value={formData.boq_item_id || ''} onChange={(e) => setFormData({ ...formData, boq_item_id: e.target.value ? Number(e.target.value) : '' })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300">
                            <option value="">-- Choose BOQ Item --</option>
                            {boqsList
                                .filter(boq => !formData.project_id || !boq.project_id || Number(boq.project_id) === Number(formData.project_id))
                                .map((boq, bIdx) => {
                                    const bId = boq.id || boq.boq_item_id || boq.boq_id || `boq-${bIdx}`;
                                    const bName = boq.item_name || boq.item_description || boq.description || boq.name || boq.work_description || `BOQ Item #${bId}`;
                                    return (
                                        <option key={bId} value={bId}>{bName}</option>
                                    );
                                })}
                        </select>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">NOTES</label>
                        <textarea rows={2} value={formData.notes || ''} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300" />
                    </div>
                    <div className="flex justify-end gap-3 mt-6">
                        <button type="button" onClick={() => { setFormData({}); setFormNotification(null); setIsRentalModalOpen(false); }} className="px-6 py-2.5 bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 rounded-xl text-sm font-bold transition-all shadow-sm">Cancel</button>
                        <button type="submit" className="px-6 py-2.5 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95">Save Rental</button>
                    </div>
                </form>
            </Modal>

            {/* Rental View Modal */}
            <Modal isOpen={isRentalViewModalOpen} onClose={() => setIsRentalViewModalOpen(false)} title="Rental Details" maxWidth="max-w-xl">
                {rentalToView && (
                    <div className="p-6 font-inter">
                        <div className={`rounded-2xl p-6 mb-6 text-white shadow-lg relative overflow-hidden ${rentalToView.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-500'}`}>
                            <div className="relative z-10">
                                <div className="flex flex-col mb-1">
                                    <h3 className="text-2xl font-bold tracking-tight">
                                        {rentalToView.equipment_name ||
                                            equipmentList.find(e => Number(e.id) === Number(rentalToView.equipment_id))?.equipment_name ||
                                            globalEquipment.find(e => Number(e.id) === Number(rentalToView.equipment_id))?.equipment_name ||
                                            equipmentMap[rentalToView.equipment_id] ||
                                            rentalToView.equipment_code ||
                                            `Asset ${rentalToView.equipment_id || 'N/A'}`}
                                    </h3>
                                </div>
                                <span className="inline-block px-2.5 py-1 bg-white/20 rounded-lg text-[10px] font-bold uppercase tracking-widest mt-2">
                                    Status: {rentalToView.status || 'COMPLETED'}
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-6 p-4 bg-slate-50 rounded-xl border border-slate-100 mb-4">
                            <div><p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Start Date</p><p className="text-sm font-bold text-slate-800">{rentalToView.start_date}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">End Date</p><p className="text-sm font-bold text-slate-800">{rentalToView.end_date}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Duration</p><p className="text-sm font-bold text-slate-800">{rentalToView.duration} days</p></div>
                            <div><p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Client Name</p><p className="text-sm font-bold text-slate-800">{rentalToView.client_name || 'N/A'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Project</p><p className="text-sm font-bold text-slate-800 font-mono">{rentalToView.project_id ? (projectMap[rentalToView.project_id] || projects.find(p => Number(p.id) === Number(rentalToView.project_id))?.project_name || (projects.find(p => Number(p.id) === Number(rentalToView.project_id)) as any)?.name || `Project ${rentalToView.project_id}`) : 'N/A'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Rental Cost</p><p className="text-sm font-bold text-purple-600">₹{rentalToView.rental_cost?.toLocaleString()}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Billing Mode</p><p className="text-sm font-bold text-slate-800">{rentalToView.billing_mode || 'N/A'}</p></div>
                            {rentalToView.total_hours != null && <div><p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Total Hours</p><p className="text-sm font-bold text-slate-800">{rentalToView.total_hours} hrs</p></div>}
                            <div><p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Per Day Cost</p><p className="text-sm font-bold text-blue-600">₹{rentalToView.per_day_cost?.toLocaleString()}</p></div>
                            <div className="col-span-2">
                                <p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">Notes</p>
                                <p className="text-sm font-medium text-slate-700 whitespace-pre-wrap bg-white p-3 rounded-lg border border-slate-200">{rentalToView.notes || 'No notes provided.'}</p>
                            </div>
                        </div>

                        <div className="flex gap-3">
                            <button onClick={() => setIsRentalViewModalOpen(false)} className="w-full py-3 bg-blue-600 hover:bg-blue-700 transition-colors text-white rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-blue-500/20">Close</button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Delete Rental Modal */}
            <Modal isOpen={isRentalDeleteModalOpen} onClose={() => setIsRentalDeleteModalOpen(false)} title="Delete Rental Record" maxWidth="max-w-md">
                <div className="p-6">
                    <p className="text-slate-600 mb-6 font-medium">Are you sure you want to delete this rental record? This action cannot be undone.</p>
                    <div className="flex justify-end gap-3">
                        <button onClick={() => setIsRentalDeleteModalOpen(false)} className="px-6 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-bold">Cancel</button>
                        <button onClick={handleDeleteRentalConfirm} className="px-6 py-2.5 bg-rose-500 text-white rounded-xl text-sm font-bold hover:bg-rose-600 transition-colors">Delete</button>
                    </div>
                </div>
            </Modal>

            {/* View Maintenance Modal */}
            <Modal isOpen={isViewMaintenanceModalOpen} onClose={() => setIsViewMaintenanceModalOpen(false)} title="Maintenance Details" maxWidth="max-w-lg">
                <div className="p-6 font-inter space-y-6">
                    {viewMaintenanceItem ? (
                        <>
                            {/* Header Status & Equipment Banner */}
                            <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-xl relative overflow-hidden">
                                <div className="absolute right-0 top-0 w-48 h-48 bg-primary/15 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />
                                <div className="relative z-10 flex items-start justify-between gap-4">
                                    <div className="space-y-1.5">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-black tracking-widest uppercase text-slate-400">Equipment</span>
                                            {equipmentList.find(e => e.id === viewMaintenanceItem.equipment_id)?.equipment_code && (
                                                <span className="px-2 py-0.5 rounded bg-white/10 text-slate-300 text-[10px] font-mono font-bold">
                                                    {equipmentList.find(e => e.id === viewMaintenanceItem.equipment_id)?.equipment_code}
                                                </span>
                                            )}
                                        </div>
                                        <h3 className="text-2xl font-black tracking-tight text-white">
                                            {equipmentList.find(e => e.id === viewMaintenanceItem.equipment_id)?.equipment_name || viewMaintenanceItem.equipment_name || `ID: ${viewMaintenanceItem.equipment_id}`}
                                        </h3>
                                        <p className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                                            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                                            {projects.find(p => p.id === viewMaintenanceItem.project_id)?.project_name || (projects.find(p => p.id === viewMaintenanceItem.project_id) as any)?.name || viewMaintenanceItem.project_name || 'Project Unassigned'}
                                        </p>
                                    </div>
                                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-sm shrink-0 ${
                                        viewMaintenanceItem.is_completed 
                                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                    }`}>
                                        <span className={`w-2 h-2 rounded-full ${viewMaintenanceItem.is_completed ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
                                        {viewMaintenanceItem.is_completed ? 'COMPLETED' : 'PENDING'}
                                    </span>
                                </div>
                            </div>

                            {/* Key Stats Row: Cost & Dates */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/70">
                                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Maintenance Cost</p>
                                    <p className="text-lg font-black text-indigo-600">
                                        ₹{viewMaintenanceItem.cost?.toLocaleString() || '0'}
                                    </p>
                                </div>
                                <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/70">
                                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Service Date</p>
                                    <p className="text-sm font-bold text-slate-800">
                                        {viewMaintenanceItem.maintenance_date || '-'}
                                    </p>
                                </div>
                                <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/70">
                                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1">Next Service</p>
                                    <p className="text-sm font-bold text-slate-800">
                                        {viewMaintenanceItem.next_maintenance_date || 'Not Scheduled'}
                                    </p>
                                </div>
                            </div>

                            {/* Details List */}
                            <div className="rounded-2xl border border-slate-100 bg-white p-5 space-y-3.5 shadow-sm">
                                <div className="flex justify-between items-center text-sm py-1 border-b border-slate-50">
                                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">BOQ Item</span>
                                    <span className="font-semibold text-slate-800">
                                        {boqsList.find(b => b.id === viewMaintenanceItem.boq_item_id)?.item_name || viewMaintenanceItem.boq_item_name || '—'}
                                    </span>
                                </div>

                                <div>
                                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">Description & Notes</span>
                                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed">
                                        {viewMaintenanceItem.description ? viewMaintenanceItem.description : <span className="text-slate-400 italic">No description provided.</span>}
                                    </div>
                                </div>

                                {/* Timestamps */}
                                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 border-t border-slate-50">
                                    <div>Created: <span className="font-semibold text-slate-600">{viewMaintenanceItem.created_at ? new Date(viewMaintenanceItem.created_at).toLocaleString() : 'N/A'}</span></div>
                                    {viewMaintenanceItem.completed_at && (
                                        <div>Completed: <span className="font-semibold text-emerald-600">{new Date(viewMaintenanceItem.completed_at).toLocaleString()}</span></div>
                                    )}
                                </div>
                            </div>

                            {/* Prominently Highlighted Close Button */}
                            <button
                                onClick={() => setIsViewMaintenanceModalOpen(false)}
                                className="w-full py-3.5 bg-primary hover:bg-blue-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/25 hover:shadow-primary/40 active:scale-[0.98] transition-all flex items-center justify-center gap-2 tracking-wide uppercase"
                            >
                                CLOSE
                            </button>
                        </>
                    ) : (
                        <div className="text-center text-slate-400 py-8">Loading details...</div>
                    )}
                </div>
            </Modal>

            {/* Delete Maintenance Modal */}
            <Modal isOpen={isMaintenanceDeleteModalOpen} onClose={() => setIsMaintenanceDeleteModalOpen(false)} title="Delete Maintenance Record" maxWidth="max-w-md">
                <div className="p-6">
                    <p className="text-slate-600 mb-6 font-medium">Are you sure you want to delete this maintenance record? This action cannot be undone.</p>
                    <div className="flex justify-end gap-3">
                        <button onClick={() => setIsMaintenanceDeleteModalOpen(false)} className="px-6 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-bold">Cancel</button>
                        <button onClick={handleDeleteMaintenance} className="px-6 py-2.5 bg-rose-500 text-white rounded-xl text-sm font-bold hover:bg-rose-600 transition-colors">Delete</button>
                    </div>
                </div>
            </Modal>

            {/* 8. Audit Logs Modal */}
            <Modal isOpen={isLogsModalOpen} onClose={() => setIsLogsModalOpen(false)} title="Audit Logs" maxWidth="max-w-2xl">
                {selectedEquipment && (
                    <div className="p-6 font-inter">
                        <div className={`rounded-2xl p-6 mb-6 text-white shadow-lg relative overflow-hidden bg-slate-800`}>
                            <div className="relative z-10">
                                <div className="flex items-center gap-3 mb-1">
                                    <h3 className="text-2xl font-bold tracking-tight">{selectedEquipment.equipment_name}</h3>
                                    <span className="px-2 py-0.5 bg-white/20 rounded text-[10px] font-bold uppercase tracking-widest">{selectedEquipment.equipment_code}</span>
                                </div>
                                <span className="inline-block px-2.5 py-1 bg-white/20 rounded-lg text-[10px] font-bold uppercase tracking-widest mt-2">
                                    Operator: {selectedEquipment.operator_name}
                                </span>
                            </div>
                        </div>

                        <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2 mb-6">
                            {auditLogs.length > 0 ? auditLogs.map(log => {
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

                                // Helper: get project name from projects list by id
                                const getProjectName = (id: any) => {
                                    if (!id) return 'Not Allocated';
                                    const p = projects.find(p => Number(p.id) === Number(id));
                                    return p ? (p.project_name || (p as any).name) : `Project #${id}`;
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
                                            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                                                {vals.equipment_name && <div><span className="text-slate-400 text-xs">Name: </span><span className="font-semibold text-slate-700">{vals.equipment_name}</span></div>}
                                                {vals.equipment_code && <div><span className="text-slate-400 text-xs">Code: </span><span className="font-semibold text-slate-700">{vals.equipment_code}</span></div>}
                                                {vals.operator_name && <div><span className="text-slate-400 text-xs">Operator: </span><span className="font-semibold text-slate-700">{vals.operator_name}</span></div>}
                                                {vals.condition && <div><span className="text-slate-400 text-xs">Condition: </span><span className="font-semibold text-slate-700">{vals.condition}</span></div>}
                                            </div>
                                        );
                                    }

                                    if (log.action === 'RENTAL_CREATE') {
                                        const vals = nv || {};
                                        return (
                                            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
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
                                            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                                                {vals.description && <div className="col-span-2"><span className="text-slate-400 text-xs">Description: </span><span className="font-semibold text-slate-700">{vals.description}</span></div>}
                                                {vals.maintenance_date && <div><span className="text-slate-400 text-xs">Date: </span><span className="font-semibold text-slate-700">{vals.maintenance_date}</span></div>}
                                                {vals.cost !== undefined && <div><span className="text-slate-400 text-xs">Cost: </span><span className="font-semibold text-slate-700">₹{vals.cost}</span></div>}
                                            </div>
                                        );
                                    }

                                    if (log.action === 'USAGE_CREATE') {
                                        const vals = nv || {};
                                        return (
                                            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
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
                                    <div key={log.id} className="bg-white border border-slate-200 rounded-xl p-4 flex gap-4 items-start shadow-sm hover:shadow-md transition-shadow">
                                        <div className="shrink-0">
                                            <span className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded-lg ${colorClass}`}>{log.action.replace(/_/g, ' ')}</span>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            {renderDetails()}
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className="text-[10px] text-slate-400">{new Date(log.created_at).toLocaleDateString()}</p>
                                            <p className="text-[10px] text-slate-400">{new Date(log.created_at).toLocaleTimeString()}</p>
                                        </div>
                                    </div>
                                );
                            }) : (
                                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                                    <p className="text-sm font-medium">No audit logs found</p>
                                </div>
                            )}
                        </div>

                        <div className="flex gap-3">
                            <button onClick={() => setIsLogsModalOpen(false)} className="w-full py-3.5 bg-primary hover:bg-blue-600 text-white rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-primary/20 transition-all active:scale-95">Close</button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* QR Code Modal */}
            <Modal isOpen={isQrModalOpen} onClose={() => setIsQrModalOpen(false)} title="Equipment QR Code" maxWidth="max-w-xs">
                <div className="p-6 font-inter bg-slate-50 flex flex-col items-center">
                    <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 mb-6 flex flex-col items-center">
                        <img src={qrCodeUrl} alt={`QR for ${qrEquipmentCode}`} className="w-48 h-48 object-contain mb-3" />
                        <span className="text-sm font-bold text-slate-800 tracking-widest">{qrEquipmentCode}</span>
                    </div>
                    <div className="flex gap-3 w-full">
                        <button onClick={() => setIsQrModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-slate-50 transition-colors">Close</button>
                        <a href={qrCodeUrl} download={`QR_${qrEquipmentCode}.png`} className="flex-1 py-3 bg-indigo-600 text-white rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-indigo-700 transition-colors flex items-center justify-center text-center">
                            Download
                        </a>
                    </div>
                </div>
            </Modal>
            {/* Delete Equipment Modal */}
            <ConfirmModal
                isOpen={isDeleteModalOpen}
                onClose={() => { setIsDeleteModalOpen(false); setEquipmentToDelete(null); }}
                onConfirm={handleDelete}
                title="Delete Equipment"
                message="Are you sure you want to delete this equipment? This action cannot be undone."
                confirmText="Delete"
                type="danger"
            />
        </>
    );
};

export default EquipmentPage;
