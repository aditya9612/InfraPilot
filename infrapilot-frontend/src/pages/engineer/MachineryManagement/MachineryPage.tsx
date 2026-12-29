import { useState, useMemo, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import PageTransition from "../../../components/common/PageTransition";
import Navbar from "../../../components/common/Navbar";
import ConfirmModal from "../../../components/common/ConfirmModal";
import Modal from "../../../components/common/Modal";
import CommonPagination from "../../../components/common/Pagination";
import toast from "react-hot-toast";
import { equipmentService, getEquipmentCostUnitLabel, normalizeEquipmentCostUnit } from "../../../services/equipmentService";
import { projectService } from "../../../services/projectService";
import { boqService } from "../../../services/boqService";
import { userService } from "../../../services/userService";
import type {
    Equipment, UsageReport, MaintenanceAlert, EquipmentAlert, CostReport,
    UtilizationReport, AvailabilityReport, UsageItem, MaintenanceItem, RentalItem, AuditLog
} from "../../../services/equipmentService";

import {
    Search, Edit2, Trash2, Eye, FileText, Wrench, Activity,
    AlertTriangle, ShieldCheck, Download, Link2, History, ExternalLink, Check, RefreshCw, RotateCcw, QrCode
} from "lucide-react";
import EquipmentFormModal from "./EquipmentFormModal";
import { CustomSelect } from "../../../components/common/CustomDropdown";


// Types mapping for condition colors
const conditionColors: Record<string, string> = {
    'GOOD': 'bg-emerald-500 text-white',
    'REPAIR': 'bg-orange-500 text-white',
    'DAMAGED': 'bg-red-500 text-white',
    'MAINTENANCE': 'bg-blue-500 text-white',
};

const conditionCloseColors: Record<string, string> = {
    'GOOD': 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20',
    'REPAIR': 'bg-orange-500 hover:bg-orange-600 shadow-orange-500/20',
    'DAMAGED': 'bg-red-500 hover:bg-red-600 shadow-red-500/20',
    'MAINTENANCE': 'bg-blue-500 hover:bg-blue-600 shadow-blue-500/20',
};

const conditionDisplay: Record<string, string> = {
    'GOOD': 'GOOD',
    'REPAIR': 'REPAIR',
    'DAMAGED': 'DAMAGED',
    'MAINTENANCE': 'MAINTENANCE',
};

const TABS = ["Dashboard", "Machinery & Equipment List", "Usage", "Transfer Equipment", "Maintenance", "Rental", "Purchase", "Reports", "Project Report"];

const Pagination = ({
    totalItems,
    itemsPerPage,
    currentPage,
    onPageChange,
    onItemsPerPageChange: _onItemsPerPageChange,
}: {
    totalItems: number;
    itemsPerPage: number;
    currentPage: number;
    onPageChange: (page: number) => void;
    onItemsPerPageChange: (items: number) => void;
}) => (
    <CommonPagination
        currentPage={Math.max(0, currentPage - 1)}
        totalItems={totalItems}
        pageSize={itemsPerPage}
        onPageChange={(page) => onPageChange(page + 1)}
        label="Records"
    />
);

const MachineryPage = () => {
    const [searchParams] = useSearchParams();
    // ─── Project State ──────────────────────────────────────────────
    const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

    // ─── Main States ──────────────────────────────────────────────────
    const initialTab = (() => {
        const qTab = searchParams.get("tab")?.trim().toLowerCase();
        return TABS.find((t) => t.toLowerCase() === qTab) || TABS[0];
    })();
    const [activeTab, setActiveTab] = useState(initialTab);

    useEffect(() => {
        const qTab = searchParams.get("tab")?.trim().toLowerCase();
        if (qTab) {
            const matched = TABS.find((t) => t.toLowerCase() === qTab);
            if (matched) setActiveTab(matched);
        }
        const qSearch = searchParams.get("search");
        if (qSearch) setSearchTerm(qSearch);
    }, [searchParams]);
    const [isLoading, setIsLoading] = useState(false);

    // ─── Data States ──────────────────────────────────────────────────
    const [equipmentList, setEquipmentList] = useState<Equipment[]>([]);
    const [usageMap, setUsageMap] = useState<Record<number, { totalHours: number; latestHours: number; fuelUsed?: number }>>({});
    const [unallocatedEquipmentList, setUnallocatedEquipmentList] = useState<Equipment[]>([]);

    const modalEquipmentList = useMemo(() => {
        const combined = [...equipmentList];
        unallocatedEquipmentList.forEach(eq => {
            if (!combined.find(e => e.id === eq.id)) {
                combined.push(eq);
            }
        });
        return combined;
    }, [equipmentList, unallocatedEquipmentList]);

    const [availability, setAvailability] = useState<AvailabilityReport[]>([]);
    const [maintenanceAlerts, setMaintenanceAlerts] = useState<MaintenanceAlert[]>([]);
    const [equipmentAlerts, setEquipmentAlerts] = useState<EquipmentAlert[]>([]);

    // Tab 3: Usage
    const [usageReport, setUsageReport] = useState<UsageReport[]>([]);
    const [boqsList, setBoqsList] = useState<any[]>([]);
    const [selectedEquipmentLogs, setSelectedEquipmentLogs] = useState<{ usage: UsageItem[], maint: MaintenanceItem[], rental: RentalItem[], transfer?: any[] }>({ usage: [], maint: [], rental: [] });

    // Tab 5: Rental
    const [costReport, setCostReport] = useState<CostReport[]>([]);
    const [allRentals, setAllRentals] = useState<RentalItem[]>([]);
    const [rentalCurrentPage, setRentalCurrentPage] = useState(1);
    const [rentalItemsPerPage, setRentalItemsPerPage] = useState(10);

    const [transferHistory, setTransferHistory] = useState<any[]>([]);
    // Users map: id → name (for Transferred By column)
    const [usersMap, setUsersMap] = useState<Record<number, string>>({});

    // Tab 6: Reports
    const [utilizationReport, setUtilizationReport] = useState<UtilizationReport[]>([]);
    const [purchaseReport, setPurchaseReport] = useState<any[]>([]);
    const [availabilityReportList, setAvailabilityReportList] = useState<any[]>([]);
    const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

    // ─── UI / Form States ──────────────────────────────────────────────
    const [searchTerm, setSearchTerm] = useState("");
    const [showDeleted] = useState(false);
    const [conditionFilter, setConditionFilter] = useState("All");
    const [allocationFilter, setAllocationFilter] = useState<'All' | 'Allocated' | 'Unallocated'>("All");

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [utilizationPage, setUtilizationPage] = useState(1);
    const [utilizationItemsPerPage, setUtilizationItemsPerPage] = useState(10);
    const [costPage, setCostPage] = useState(1);
    const [costItemsPerPage, setCostItemsPerPage] = useState(10);
    const [usagePage, setUsagePage] = useState(1);
    const [usageItemsPerPage, setUsageItemsPerPage] = useState(10);
    const [purchasePage, setPurchasePage] = useState(1);
    const [purchaseItemsPerPage, setPurchaseItemsPerPage] = useState(10);
    const [availabilityPage, setAvailabilityPage] = useState(1);
    const [availabilityItemsPerPage, setAvailabilityItemsPerPage] = useState(10);

    // Date filters for reports
    const [costDateFrom, setCostDateFrom] = useState("");
    const [costDateTo, setCostDateTo] = useState("");
    const [usageDateFrom, setUsageDateFrom] = useState("");
    const [usageDateTo, setUsageDateTo] = useState("");
    const [appliedCostDateFrom, setAppliedCostDateFrom] = useState("");
    const [appliedCostDateTo, setAppliedCostDateTo] = useState("");
    const [appliedUsageDateFrom, setAppliedUsageDateFrom] = useState("");
    const [appliedUsageDateTo, setAppliedUsageDateTo] = useState("");

    // Purchase/Availability filters
    const [purchaseType, setPurchaseType] = useState("");
    const [appliedPurchaseType, setAppliedPurchaseType] = useState("");
    const [isAvailableFilter, setIsAvailableFilter] = useState("");
    const [appliedIsAvailableFilter, setAppliedIsAvailableFilter] = useState("");

    // Purchase List Tab States
    const [purchaseList, setPurchaseList] = useState<any[]>([]);
    const [purchaseListType, setPurchaseListType] = useState("");
    const [purchaseListDateFrom, setPurchaseListDateFrom] = useState("");
    const [purchaseListDateTo, setPurchaseListDateTo] = useState("");
    const [appliedPurchaseListType, setAppliedPurchaseListType] = useState("");
    const [appliedPurchaseListDateFrom, setAppliedPurchaseListDateFrom] = useState("");
    const [appliedPurchaseListDateTo, setAppliedPurchaseListDateTo] = useState("");

    const formatISTDateTime = (dateStr?: string) => {
        if (!dateStr) return { date: '—', time: '' };
        try {
            let str = String(dateStr).trim();
            if (!str.endsWith('Z') && !str.includes('+') && !/[0-9]{2}:[0-9]{2}-[0-9]{2}:[0-9]{2}$/.test(str)) {
                str = str.includes('T') ? `${str}Z` : `${str.replace(' ', 'T')}Z`;
            }
            const dateObj = new Date(str);
            if (isNaN(dateObj.getTime())) return { date: dateStr, time: '' };

            const date = dateObj.toLocaleDateString(undefined, {
                timeZone: 'Asia/Kolkata'
            });
            const time = dateObj.toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: '2-digit',
                second: '2-digit',
                hour12: true,
                timeZone: 'Asia/Kolkata'
            });
            return { date, time };
        } catch {
            return { date: dateStr, time: '' };
        }
    };

    // Selected items for modals
    const [selectedEquipment, setSelectedEquipment] = useState<Equipment | null>(null);
    const [allocationStatus, setAllocationStatus] = useState<{ allocated: boolean, project_id: number | null }>({ allocated: false, project_id: null });

    // Modals visibility
    const [isEquipmentModalOpen, setIsEquipmentModalOpen] = useState(false);
    const [isViewModalOpen, setIsViewModalOpen] = useState(false);
    const [isAllocateModalOpen, setIsAllocateModalOpen] = useState(false);
    const [isUsageModalOpen, setIsUsageModalOpen] = useState(false);
    const [isMaintenanceModalOpen, setIsMaintenanceModalOpen] = useState(false);
    const [isRentalModalOpen, setIsRentalModalOpen] = useState(false);
    const [isLogsModalOpen, setIsLogsModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [itemToDelete, setItemToDelete] = useState<number | null>(null);
    const [isMaintenanceDeleteModalOpen, setIsMaintenanceDeleteModalOpen] = useState(false);
    const [maintenanceToDelete, setMaintenanceToDelete] = useState<{ id: number, equipment_id: number } | null>(null);
    const [isRentalViewModalOpen, setIsRentalViewModalOpen] = useState(false);
    const [rentalToView, setRentalToView] = useState<any>(null);
    const [isRentalDeleteModalOpen, setIsRentalDeleteModalOpen] = useState(false);
    const [rentalToDelete, setRentalToDelete] = useState<{ id: number, equipment_id: number } | null>(null);

    // Maintenance Complete Modal
    const [isMaintenanceCompleteModalOpen, setIsMaintenanceCompleteModalOpen] = useState(false);
    const [maintenanceToComplete, setMaintenanceToComplete] = useState<{ id: number, equipment_id: number } | null>(null);

    // BOQ Names Cache
    const [boqNamesMap, setBoqNamesMap] = useState<Record<number, string>>({});

    // New Modals for Transfer & Purchase
    const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
    const [isTransferring, setIsTransferring] = useState(false);
    const [isPurchaseHistoryModalOpen, setIsPurchaseHistoryModalOpen] = useState(false);
    const [purchaseHistoryData, setPurchaseHistoryData] = useState<any>(null);
    const [isCreatePurchaseModalOpen, setIsCreatePurchaseModalOpen] = useState(false);
    const [createPurchaseForm, setCreatePurchaseForm] = useState<any>({});
    const [purchaseBoqItems, setPurchaseBoqItems] = useState<any[]>([]);
    const [isFetchingPurchaseBoqs, setIsFetchingPurchaseBoqs] = useState(false);

    useEffect(() => {
        let isMounted = true;
        const pId = Number(createPurchaseForm.project_id);
        if (!pId || isNaN(pId) || !isCreatePurchaseModalOpen) {
            setPurchaseBoqItems([]);
            return;
        }

        const fetchBoqsForPurchase = async () => {
            setIsFetchingPurchaseBoqs(true);
            try {
                let items: any[] = [];
                try {
                    const bItems = await boqService.getBoqItems(pId);
                    const list = Array.isArray(bItems) ? bItems : (bItems as any)?.items || (bItems as any)?.boq_items || (bItems as any)?.data || [];
                    if (list.length > 0) items = list;
                } catch (err) { }

                if (items.length === 0) {
                    try {
                        const byProj = await boqService.getBoqsByProject(pId);
                        const list = Array.isArray(byProj) ? byProj : (byProj as any)?.items || (byProj as any)?.boq_items || (byProj as any)?.data || [];
                        if (list.length > 0) items = list;
                    } catch (err) { }
                }

                if (items.length === 0) {
                    try {
                        const data = await boqService.getBoqs({ project_id: pId, limit: 100, skip: 0 } as any);
                        const raw = Array.isArray(data) ? data : (data?.items || (data as any)?.data || []);
                        if (raw.length > 0) items = raw;
                    } catch (err) { }
                }

                const unwrapItems = (list: any[]): any[] => {
                    const res: any[] = [];
                    list.forEach((b: any) => {
                        if (!b) return;
                        if (Array.isArray(b.items) && b.items.length > 0) {
                            res.push(...unwrapItems(b.items));
                        } else if (Array.isArray(b.boq_items) && b.boq_items.length > 0) {
                            res.push(...unwrapItems(b.boq_items));
                        } else if (Array.isArray(b.sub_items) && b.sub_items.length > 0) {
                            res.push(...unwrapItems(b.sub_items));
                        } else {
                            res.push(b);
                        }
                    });
                    return res;
                };

                const flattened = unwrapItems(items);
                if (isMounted) {
                    setPurchaseBoqItems(flattened.filter(Boolean));
                }
            } catch (error) {
                console.error("Failed to load BOQ items for purchase modal:", error);
                if (isMounted) setPurchaseBoqItems([]);
            } finally {
                if (isMounted) setIsFetchingPurchaseBoqs(false);
            }
        };

        fetchBoqsForPurchase();
        return () => { isMounted = false; };
    }, [createPurchaseForm.project_id, isCreatePurchaseModalOpen]);

    // Resolve BOQ Item Names dynamically for Maintenance, Usage Logs & Purchase History
    useEffect(() => {
        const idsToFetch = new Set<number>();
        const purchaseProjectIds = new Set<number>();
        const resolvedDirect: Record<number, string> = {};

        const inspectRecord = (log: any, isPurchase = false) => {
            if (!log?.boq_item_id) return;
            const id = Number(log.boq_item_id);
            const explicitName = log.boq_item_name || log.boq_name || log.boq_item?.item_name || log.boq_item?.name;
            if (explicitName) {
                resolvedDirect[id] = explicitName;
            } else if (!boqNamesMap[id]) {
                idsToFetch.add(id);
                if (isPurchase && log.project_id) {
                    purchaseProjectIds.add(Number(log.project_id));
                }
            }
        };

        (selectedEquipmentLogs.maint || []).forEach((log: any) => inspectRecord(log));
        (selectedEquipmentLogs.usage || []).forEach((log: any) => inspectRecord(log));
        (purchaseList || []).forEach((p: any) => inspectRecord(p, true));

        if (Object.keys(resolvedDirect).length > 0) {
            setBoqNamesMap(prev => ({ ...prev, ...resolvedDirect }));
        }

        if (idsToFetch.size === 0 && purchaseProjectIds.size === 0) return;

        let isMounted = true;

        // First resolve by project BOQ lists (covers nested/group BOQ items in Purchase History)
        const unwrapBoqItems = (list: any[]): any[] => {
            const res: any[] = [];
            list.forEach((b: any) => {
                if (!b) return;
                if (Array.isArray(b.items) && b.items.length > 0) res.push(...unwrapBoqItems(b.items));
                else if (Array.isArray(b.boq_items) && b.boq_items.length > 0) res.push(...unwrapBoqItems(b.boq_items));
                else if (Array.isArray(b.sub_items) && b.sub_items.length > 0) res.push(...unwrapBoqItems(b.sub_items));
                else res.push(b);
            });
            return res;
        };

        purchaseProjectIds.forEach(async (pId) => {
            try {
                let rawList: any[] = [];
                try {
                    const bItems = await boqService.getBoqItems(pId);
                    rawList = Array.isArray(bItems) ? bItems : ((bItems as any)?.items || (bItems as any)?.boq_items || (bItems as any)?.data || []);
                } catch { }
                if (rawList.length === 0) {
                    try {
                        const byProj = await boqService.getBoqsByProject(pId);
                        rawList = Array.isArray(byProj) ? byProj : ((byProj as any)?.items || (byProj as any)?.boq_items || (byProj as any)?.data || []);
                    } catch { }
                }
                const items = unwrapBoqItems(rawList);
                if (isMounted && items.length > 0) {
                    const mapUpdates: Record<number, string> = {};
                    items.forEach((b: any) => {
                        const bid = Number(b.id ?? b.boq_item_id ?? b.item_id);
                        const bName = b.item_name || b.name || b.description || b.title || b.work_description || b.item_code;
                        if (bid && bName) mapUpdates[bid] = bName;
                    });
                    if (Object.keys(mapUpdates).length > 0) {
                        setBoqNamesMap(prev => ({ ...prev, ...mapUpdates }));
                    }
                }
            } catch { }
        });

        idsToFetch.forEach(async (id) => {
            try {
                const item = await boqService.getBoqById(id);
                if (isMounted && item) {
                    const name = item.item_name || (item as any).name || (item as any).description || (item as any).title || (item as any).work_description || (item as any).item_code;
                    if (name) {
                        setBoqNamesMap(prev => ({ ...prev, [id]: name }));
                        return;
                    }
                }
            } catch { }

            // Fallback: try project boqs if matching log has project_id
            const matchingLog = (selectedEquipmentLogs.maint || []).find((l: any) => Number(l.boq_item_id) === id) ||
                (selectedEquipmentLogs.usage || []).find((l: any) => Number(l.boq_item_id) === id) ||
                (purchaseList || []).find((l: any) => Number(l.boq_item_id) === id);
            const pId = (matchingLog as any)?.project_id || selectedProjectId;
            if (pId) {
                try {
                    const pBoqs = await boqService.getBoqsByProject(pId);
                    const match = unwrapBoqItems(Array.isArray(pBoqs) ? pBoqs : []).find(b => Number(b.id) === id || Number((b as any).boq_item_id) === id);
                    if (match && isMounted) {
                        const name = match.item_name || (match as any).name || (match as any).description || (match as any).title || (match as any).work_description;
                        if (name) setBoqNamesMap(prev => ({ ...prev, [id]: name }));
                    }
                } catch { }
            }
        });

        return () => { isMounted = false; };
    }, [selectedEquipmentLogs.maint, selectedEquipmentLogs.usage, purchaseList, selectedProjectId]);

    // ─── Form Notification State & Helpers ──────────────────────────────
    const [formNotification, setFormNotification] = useState<{ type: 'error' | 'success', message?: string, fields?: string[], fieldMessages?: Record<string, string> } | null>(null);

    const clearFormErrorField = (fieldNames: string | string[], isValid = true) => {
        if (!isValid) return;
        const targets = (Array.isArray(fieldNames) ? fieldNames : [fieldNames]).map(s => s.toUpperCase());
        setFormNotification(prev => {
            if (!prev || prev.type !== 'error') return prev;
            if (!prev.fields || prev.fields.length === 0) return null;
            const remaining = prev.fields.filter(f => !targets.includes(f.toUpperCase()));
            if (remaining.length === 0) return null;
            const nextMessages = prev.fieldMessages ? { ...prev.fieldMessages } : undefined;
            if (nextMessages) {
                targets.forEach(t => { delete nextMessages[t]; });
            }
            return { ...prev, fields: remaining, fieldMessages: nextMessages };
        });
    };

    const getFieldError = (fieldName: string, fallbackMessage: string) => {
        if (!formNotification || formNotification.type !== 'error') return undefined;
        const key = fieldName.toUpperCase();
        if (!formNotification.fields?.some(f => f.toUpperCase() === key)) return undefined;
        return formNotification.fieldMessages?.[key] || fallbackMessage;
    };

    const closeAllocateModal = () => {
        setFormNotification(null);
        setFormData({});
        setIsAllocateModalOpen(false);
    };

    const closeUsageModal = () => {
        setFormNotification(null);
        setFormData({});
        setIsUsageModalOpen(false);
    };

    const closeMaintenanceModal = () => {
        setFormNotification(null);
        setFormData({});
        setIsMaintenanceModalOpen(false);
    };

    const closeRentalModal = () => {
        setFormNotification(null);
        setFormData({});
        setIsRentalModalOpen(false);
    };

    const closeTransferModal = () => {
        setFormNotification(null);
        setFormData({});
        setIsTransferModalOpen(false);
    };

    const closeCreatePurchaseModal = () => {
        setFormNotification(null);
        setCreatePurchaseForm({});
        setIsCreatePurchaseModalOpen(false);
    };

    const [viewEquipmentUsage, setViewEquipmentUsage] = useState<{ working_hours?: number; fuel_used?: number } | null>(null);
    // View and Delete Purchase Modals
    const [isViewPurchaseModalOpen, setIsViewPurchaseModalOpen] = useState(false);
    const [viewPurchaseData, setViewPurchaseData] = useState<any>(null);
    const [isDeletePurchaseModalOpen, setIsDeletePurchaseModalOpen] = useState(false);
    const [purchaseToDelete, setPurchaseToDelete] = useState<number | null>(null);

    // View Modals for Usage and Maintenance
    const [viewUsageItem, setViewUsageItem] = useState<any>(null);
    const [isViewUsageModalOpen, setIsViewUsageModalOpen] = useState(false);
    const [viewMaintenanceItem, setViewMaintenanceItem] = useState<any>(null);
    const [isViewMaintenanceModalOpen, setIsViewMaintenanceModalOpen] = useState(false);

    // QR Modal
    const [isQrModalOpen, setIsQrModalOpen] = useState(false);
    const [qrCodeUrl, setQrCodeUrl] = useState("");
    const [qrEquipmentCode, setQrEquipmentCode] = useState("");

    // Form Data
    const [formData, setFormData] = useState<any>({});
    const [projects, setProjects] = useState<any[]>([]);

    const fetchProjects = useCallback(async () => {
        try {
            const res = await projectService.getProjects(100, 0);
            const projectsList = Array.isArray(res) ? res : (res.items || res.data || []);
            setProjects(projectsList);
        } catch (err) {
            console.error("Failed to fetch projects", err);
        }
    }, []);

    useEffect(() => {
        fetchProjects();
    }, [fetchProjects]);

    const [isRefreshingEq, setIsRefreshingEq] = useState(false);

    const getMinNextMaintenanceDate = (mDateStr?: string) => {
        const base = mDateStr || new Date().toISOString().split('T')[0];
        const d = new Date(base);
        if (isNaN(d.getTime())) return '';
        d.setDate(d.getDate() + 1);
        return d.toISOString().split('T')[0];
    };

    // ─── Data Fetching ─────────────────────────────────────────────────

    const [refreshTrigger, setRefreshTrigger] = useState(0);

    const withLoading = async (fn: () => Promise<void>, silent = false) => {
        if (!silent) setIsLoading(true);
        try { await fn(); }
        catch (err) { console.error(err); if (!silent) toast.error("Failed to load data"); }
        finally { if (!silent) setIsLoading(false); }
    };

    const fetchTabData = useCallback(async (silent = false) => {
        const eqParams = { limit: 100, ...(selectedProjectId ? { project_id: selectedProjectId } : {}), ...(showDeleted ? { is_deleted: true } : {}) };
        const pIdObj = selectedProjectId ? { project_id: selectedProjectId } : undefined;
        await withLoading(async () => {
            if (selectedProjectId) {
                equipmentService.listEquipment({ limit: 100 }).then(res => {
                    const unalloc = (res.items || []).filter((e: Equipment) => e.project_id === null);
                    setUnallocatedEquipmentList(unalloc);
                }).catch(() => setUnallocatedEquipmentList([]));
            } else {
                setUnallocatedEquipmentList([]);
            }


            if (activeTab === "Dashboard") {
                const [eqRes, avail, mAlerts, eAlerts, cost] = await Promise.all([
                    equipmentService.listEquipment(eqParams),
                    equipmentService.getAvailabilityReport(pIdObj),
                    equipmentService.getMaintenanceAlerts(pIdObj),
                    equipmentService.getEquipmentAlerts(pIdObj),
                    equipmentService.getCostReport(pIdObj)
                ]);
                setEquipmentList(eqRes.items || []);
                setAvailability(avail);
                setMaintenanceAlerts(mAlerts);
                setEquipmentAlerts(eAlerts);
                setCostReport(cost);
            }
            else if (activeTab === "Machinery & Equipment List") {
                const [res, usageLogs, usageReports] = await Promise.all([
                    equipmentService.listEquipment(eqParams),
                    equipmentService.listUsage(undefined, pIdObj).catch(() => []),
                    equipmentService.getUsageReport(pIdObj).catch(() => [])
                ]);
                const eqItems = res.items || [];
                setEquipmentList(eqItems);

                const uMap: Record<number, { totalHours: number; latestHours: number; fuelUsed?: number }> = {};
                (usageReports || []).forEach((r: any) => {
                    const eqId = Number(r.equipment_id);
                    if (eqId) {
                        uMap[eqId] = {
                            totalHours: Number(r.total_hours) || 0,
                            latestHours: Number(r.total_hours) || 0,
                            fuelUsed: Number(r.total_fuel) || 0
                        };
                    }
                });
                (usageLogs || []).forEach((u: any) => {
                    const eqId = Number(u.equipment_id);
                    if (eqId) {
                        const existing = uMap[eqId] || { totalHours: 0, latestHours: 0 };
                        const wHours = Number(u.working_hours) || 0;
                        uMap[eqId] = {
                            totalHours: existing.totalHours > 0 ? existing.totalHours : wHours,
                            latestHours: wHours || existing.latestHours,
                            fuelUsed: u.fuel_used !== undefined ? Number(u.fuel_used) : existing.fuelUsed
                        };
                    }
                });
                setUsageMap(uMap);
            }
            else if (activeTab === "Usage") {
                const [res, report, boqs] = await Promise.all([
                    equipmentService.listEquipment(eqParams),
                    equipmentService.getUsageReport(pIdObj),
                    boqService.getBoqs({ project_id: selectedProjectId || undefined, limit: 100, skip: 0 } as any).catch(() => ({ items: [] }))
                ]);
                const eqList = res.items || [];
                setEquipmentList(eqList);
                setUsageReport(report);
                setBoqsList(Array.isArray(boqs) ? boqs : ((boqs as any).items || (boqs as any).data || []));
                if (!selectedEquipment && eqList.length > 0) setSelectedEquipment(eqList[0]);
            }
            else if (activeTab === "Maintenance") {
                const [res, mAlerts, boqs] = await Promise.all([
                    equipmentService.listEquipment(eqParams),
                    equipmentService.getMaintenanceAlerts(pIdObj),
                    boqService.getBoqs({ project_id: selectedProjectId || undefined, limit: 100, skip: 0 } as any).catch(() => ({ items: [] }))
                ]);
                const eqList = res.items || [];
                setEquipmentList(eqList);
                setMaintenanceAlerts(mAlerts);
                setBoqsList(Array.isArray(boqs) ? boqs : ((boqs as any).items || (boqs as any).data || []));
                if (!selectedEquipment && eqList.length > 0) setSelectedEquipment(eqList[0]);
            }
            else if (activeTab === "Rental") {
                const [res, cost] = await Promise.all([
                    equipmentService.listEquipment(eqParams),
                    equipmentService.getCostReport(pIdObj)
                ]);
                const eqList = res.items || [];
                setEquipmentList(eqList);
                setCostReport(cost);
                // Do not auto-select first equipment for Rental tab, show all rentals by default
                // if (!selectedEquipment && eqList.length > 0) setSelectedEquipment(eqList[0]);

                // Fetch all rentals in one call
                try {
                    const flatRentals = await equipmentService.getAllRentals(pIdObj);
                    flatRentals.sort((a, b) => new Date(b.created_at || b.start_date).getTime() - new Date(a.created_at || a.start_date).getTime());
                    setAllRentals(flatRentals);
                } catch (e) { console.error("Failed to fetch all rentals", e); }
            }
            else if (activeTab === "Purchase") {
                const purchParams: any = { ...pIdObj };
                if (appliedPurchaseListDateFrom) purchParams.purchase_date_from = appliedPurchaseListDateFrom;
                if (appliedPurchaseListDateTo) purchParams.purchase_date_to = appliedPurchaseListDateTo;

                const [res, eqRes] = await Promise.all([
                    equipmentService.listPurchase(purchParams),
                    equipmentService.listEquipment(eqParams)
                ]);
                setPurchaseList(res.items || res || []);
                setEquipmentList(eqRes.items || []);
            }
            else if (activeTab === "Transfer Equipment") {
                const [res, history] = await Promise.all([
                    equipmentService.listEquipment(eqParams),
                    equipmentService.listTransferHistory(pIdObj).catch(() => [])
                ]);
                const eqList = res.items || [];
                setEquipmentList(eqList);
                setTransferHistory(history);
                if (!selectedEquipment && eqList.length > 0) setSelectedEquipment(eqList[0]);
                // Fetch all users for Transferred By name resolution
                userService.getAllUsers(100, 0).then((res: any) => {
                    const items: any[] = Array.isArray(res) ? res : (res?.items || res?.users || []);
                    const map: Record<number, string> = {};
                    items.forEach((u: any) => { if (u.id) map[u.id] = u.full_name || u.name || u.username || `User #${u.id}`; });
                    setUsersMap(map);
                }).catch(() => { });
            }
            else if (activeTab === "Reports") {
                const [avail, util, eqRes, costRes, usageRes] = await Promise.all([
                    equipmentService.getAvailabilityReport(pIdObj),
                    equipmentService.getUtilizationReport(pIdObj),
                    equipmentService.listEquipment(eqParams),
                    equipmentService.getCostReport({ ...pIdObj, date_from: appliedCostDateFrom || undefined, date_to: appliedCostDateTo || undefined }),
                    equipmentService.getUsageReport({ ...pIdObj, date_from: appliedUsageDateFrom || undefined, date_to: appliedUsageDateTo || undefined })
                ]);
                setAvailability(avail);
                setUtilizationReport(util);
                setEquipmentList(eqRes.items || []);
                setCostReport(costRes || []);
                setUsageReport(usageRes || []);
            }
            else if (activeTab === "Project Report") {
                const [eqRes, purchRes, availListRes] = await Promise.all([
                    equipmentService.listEquipment(eqParams),
                    equipmentService.getPurchaseReport({ ...pIdObj, purchase_type: appliedPurchaseType || undefined }),
                    equipmentService.getAvailabilityReport({ ...pIdObj, is_available: appliedIsAvailableFilter === 'true' ? true : appliedIsAvailableFilter === 'false' ? false : undefined })
                ]);
                setEquipmentList(eqRes.items || []);
                setPurchaseReport(purchRes || []);
                setAvailabilityReportList(availListRes || []);
            }

        }, silent);
    }, [activeTab, selectedProjectId, showDeleted, appliedCostDateFrom, appliedCostDateTo, appliedUsageDateFrom, appliedUsageDateTo, appliedPurchaseType, appliedIsAvailableFilter, appliedPurchaseListType, appliedPurchaseListDateFrom, appliedPurchaseListDateTo]);

    useEffect(() => {
        fetchTabData();
    }, [fetchTabData, refreshTrigger]);

    useEffect(() => {
        const interval = setInterval(() => {
            fetchTabData(true);
        }, 30000);
        return () => clearInterval(interval);
    }, [fetchTabData]);

    // Fetch equipment specific logs when selected in Usage/Maintenance/Rental/Logs tabs
    useEffect(() => {
        if (!selectedEquipment) return;

        if (activeTab === "Usage") {
            equipmentService.listUsage(selectedEquipment.id).then(res => setSelectedEquipmentLogs(prev => ({ ...prev, usage: res })));
        } else if (activeTab === "Maintenance") {
            equipmentService.listMaintenance(selectedEquipment.id).then(res => setSelectedEquipmentLogs(prev => ({ ...prev, maint: res })));
        } else if (activeTab === "Rental") {
            equipmentService.listRental(selectedEquipment.id).then(res => setSelectedEquipmentLogs(prev => ({ ...prev, rental: res })));
        } else if (activeTab === "Transfer Equipment") {
            equipmentService.getTransferHistory(selectedEquipment.id).then(res => setSelectedEquipmentLogs(prev => ({ ...prev, transfer: res })));
        } else if (activeTab === "Reports" || activeTab === "Alerts" || isLogsModalOpen) {
            equipmentService.getAuditLogs(selectedEquipment.id, { limit: 20, offset: 0 }).then(res => setAuditLogs(res.items || []));
        }
    }, [selectedEquipment, activeTab, isLogsModalOpen]);

    // Fetch BOQs dynamically for Usage, Maintenance, and Rental modals
    useEffect(() => {
        if (isUsageModalOpen || isMaintenanceModalOpen || isRentalModalOpen) {
            const eq = equipmentList.find(e => e.id === formData.equipment_id);
            const projectId = formData.project_id || eq?.project_id || selectedProjectId;
            if (projectId) {
                boqService.getBoqs({ project_id: projectId, limit: 100, skip: 0 } as any)
                    .then(boqs => setBoqsList(Array.isArray(boqs) ? boqs : ((boqs as any).items || (boqs as any).data || [])))
                    .catch(() => setBoqsList([]));
            } else {
                boqService.getBoqs({ limit: 100, skip: 0 } as any)
                    .then(boqs => setBoqsList(Array.isArray(boqs) ? boqs : ((boqs as any).items || (boqs as any).data || [])))
                    .catch(() => setBoqsList([]));
            }
        }
    }, [isUsageModalOpen, isMaintenanceModalOpen, isRentalModalOpen, formData.project_id, formData.equipment_id, selectedProjectId, equipmentList]);


    // ─── Handlers ─────────────────────────────────────────────────────

    const handleRefreshEquipmentList = async () => {
        setIsRefreshingEq(true);
        setSearchTerm("");
        setCurrentPage(1);
        try {
            await Promise.all([
                fetchTabData(),
                fetchProjects()
            ]);
            toast.success("Equipment records reloaded successfully");
        } catch (error) {
            console.error("Refresh error:", error);
            toast.error("Failed to reload equipment records");
        } finally {
            setIsRefreshingEq(false);
        }
    };

    const handleSaveEquipmentModal = async (submittedData: any) => {
        try {
            const targetUnit = normalizeEquipmentCostUnit(submittedData.cost_unit || submittedData.unit);
            try {
                const stored = JSON.parse(localStorage.getItem('infrapilot_equipment_units') || '{}');
                if (submittedData.id) stored[submittedData.id] = targetUnit;
                localStorage.setItem('infrapilot_equipment_units', JSON.stringify(stored));
            } catch {}

            if (submittedData.id) {
                const { equipment_code, ...updatePayload } = submittedData;
                updatePayload.cost_unit = targetUnit;
                updatePayload.unit = targetUnit;
                await equipmentService.updateEquipment(submittedData.id, updatePayload);
                toast.success("Equipment updated successfully!");
            } else {
                const payload = { ...submittedData, cost_unit: targetUnit, unit: targetUnit };
                // If no project selected, remove it from payload
                if (!payload.project_id) {
                    delete payload.project_id;
                }
                await equipmentService.createEquipment(payload);

                toast.success("Equipment added successfully!");
            }
            setIsEquipmentModalOpen(false);
            const res = await equipmentService.listEquipment({ limit: 100 });
            const unitOverrides = JSON.parse(localStorage.getItem('infrapilot_equipment_units') || '{}');
            const enhancedItems = (res.items || []).map((eq: any) => ({
                ...eq,
                cost_unit: unitOverrides[eq.id] || eq.cost_unit || eq.unit || 'PER_MONTH',
                unit: unitOverrides[eq.id] || eq.unit || eq.cost_unit || 'PER_MONTH'
            }));
            setEquipmentList(enhancedItems);
        } catch (error) {
            console.error("Failed to save equipment:", error);
            throw error;
        }
    };

    const handleDelete = async () => {
        if (!itemToDelete) return;
        try {
            await equipmentService.deleteEquipment(itemToDelete);
            toast.success("Equipment deleted successfully!");
            setIsDeleteModalOpen(false);
            setItemToDelete(null);
            const res = await equipmentService.listEquipment({ limit: 100, ...(selectedProjectId ? { project_id: selectedProjectId } : {}), ...(showDeleted ? { is_deleted: true } : {}) });
            setEquipmentList(res.items || []);
        } catch (error: any) {
            let errorMsg = "Cannot delete allocated equipment";
            if (error?.response?.data?.detail) {
                const detail = error.response.data.detail;
                if (typeof detail === "string") {
                    errorMsg = detail;
                } else if (Array.isArray(detail)) {
                    errorMsg = detail.map((d: any) => d.msg || d.message || JSON.stringify(d)).join(", ");
                } else if (typeof detail === "object") {
                    errorMsg = detail.msg || detail.message || JSON.stringify(detail);
                }
            } else if (error?.response?.data?.message) {
                errorMsg = error.response.data.message;
            } else if (error?.message) {
                errorMsg = error.message;
            }
            toast.error(errorMsg);
            setIsDeleteModalOpen(false);
            setItemToDelete(null);
        }
    };

    const handleRestore = async (id: number) => {
        try {
            await equipmentService.restoreEquipment(id);
            toast.success("Equipment restored successfully!");
            const res = await equipmentService.listEquipment({ limit: 100, ...(selectedProjectId ? { project_id: selectedProjectId } : {}), ...(showDeleted ? { is_deleted: true } : {}) });
            setEquipmentList(res.items || []);
        } catch (error) {
            toast.error("Failed to restore equipment");
        }
    };

    const handleAllocate = async (e: React.FormEvent) => {
        e.preventDefault();

        const missing: string[] = [];
        if (!formData.project_id) missing.push('TARGET PROJECT');
        if (missing.length > 0) {
            setFormNotification({
                type: 'error',
                fields: missing,
                fieldMessages: { 'TARGET PROJECT': 'Target Project is required' }
            });
            return;
        }
        setFormNotification(null);
        if (!selectedEquipment) return;
        try {
            const result = await equipmentService.allocateEquipment(selectedEquipment.id, formData.project_id || selectedProjectId);

            // The API returns a batch response — check if allocation actually succeeded
            if (result.success_count === 0 || (result.failed && result.failed.length > 0)) {
                const rawReason = result.failed?.[0]?.reason || "";
                const reasonLower = rawReason.toLowerCase();
                let userMessage: string;
                if (reasonLower.includes('maintenance')) {
                    userMessage = `Equipment "${selectedEquipment.equipment_name}" is currently under maintenance and cannot be allocated to a project. Please wait until the maintenance is complete.`;
                } else if (reasonLower.includes('already allocated') || reasonLower.includes('in use')) {
                    userMessage = `Equipment "${selectedEquipment.equipment_name}" is already allocated to another project.`;
                } else {
                    userMessage = rawReason || "Equipment could not be allocated. Please try again.";
                }
                toast.error(userMessage, { id: "allocate-error", duration: 6000 });
                return;
            }

            toast.success("Equipment allocated successfully!");
            closeAllocateModal();
            // Refetch equipment list so UI reflects the new allocation status immediately
            const res = await equipmentService.listEquipment({ limit: 100 });
            setEquipmentList(res.items || []);
        } catch (error: any) {
            const detail = error.response?.data?.detail;
            const msg = Array.isArray(detail)
                ? detail.map((d: any) => d.msg || JSON.stringify(d)).join(", ")
                : (typeof detail === "string" ? detail : (error.message || "Failed to allocate equipment"));
            toast.error(msg, { id: "allocate-error", duration: 6000 });
        }
    };

    const handleDeallocate = async () => {
        if (!selectedEquipment) return;

        const targetProjectId = formData.project_id || selectedEquipment.project_id || selectedProjectId;
        if (!targetProjectId) {
            toast.error("Please select a project to deallocate from");
            return;
        }

        try {
            await equipmentService.deallocateEquipment(selectedEquipment.id, targetProjectId);
            toast.success("Equipment deallocated!");
            closeAllocateModal();
            // Refetch equipment list so UI reflects the new allocation status immediately
            const res = await equipmentService.listEquipment({ limit: 100 });
            setEquipmentList(res.items || []);
        } catch (error) {
            toast.error("Failed to deallocate equipment");
        }
    };

    const handleTransfer = async (e: React.FormEvent) => {
        e.preventDefault();

        const missing: string[] = [];
        if (!formData.equipment_id) missing.push('SELECT EQUIPMENT');
        if (!formData.project_id) missing.push('TARGET PROJECT');
        if (missing.length > 0) {
            setFormNotification({
                type: 'error',
                fields: missing,
                fieldMessages: {
                    'SELECT EQUIPMENT': 'Equipment is required',
                    'TARGET PROJECT': 'Target Project is required'
                }
            });
            return;
        }
        setFormNotification(null);
        if (!formData.equipment_id || !formData.project_id) return;

        // Prevent transfer if already allocated to the same target project
        const selectedEq = equipmentList.find(eq => eq.id === formData.equipment_id);
        if (selectedEq && selectedEq.project_id && Number(selectedEq.project_id) === Number(formData.project_id)) {
            toast.dismiss();
            toast.error("Already allocated to same project", { id: "transfer-error" });
            setFormNotification({
                type: 'error',
                fields: ['TARGET PROJECT'],
                fieldMessages: { 'TARGET PROJECT': 'Already allocated to the same project' }
            });
            return;
        }

        if (isTransferring) return;
        setIsTransferring(true);
        try {
            await equipmentService.transferEquipment({ equipment_id: formData.equipment_id, to_project_id: formData.project_id });
            toast.dismiss();
            toast.success("Equipment transferred successfully!");
            closeTransferModal();
            const res = await equipmentService.listEquipment({ limit: 100 });
            setEquipmentList(res.items || []);
        } catch (error: any) {
            const backendDetail = error.response?.data?.detail;
            let errorMsg = "Failed to transfer equipment";
            if (typeof backendDetail === "string") {
                errorMsg = backendDetail;
            } else if (Array.isArray(backendDetail) && backendDetail.length > 0) {
                errorMsg = backendDetail.map((d: any) => d.msg || d.message || (typeof d === 'string' ? d : JSON.stringify(d))).join(", ");
            } else if (backendDetail && typeof backendDetail === "object") {
                errorMsg = backendDetail.msg || backendDetail.message || JSON.stringify(backendDetail);
            } else if (error.response?.data?.message) {
                errorMsg = error.response.data.message;
            } else if (error.message) {
                errorMsg = error.message;
            }
            toast.dismiss();
            toast.error(errorMsg, { id: "transfer-error" });
        } finally {
            setIsTransferring(false);
        }
    };

    const handleSavePurchase = async (e: React.FormEvent) => {
        e.preventDefault();

        const missing: string[] = [];
        const fieldMessages: Record<string, string> = {};
        if (!createPurchaseForm.purchase_type) missing.push("PURCHASE TYPE");
        if (!createPurchaseForm.project_id) missing.push("PROJECT");
        if (!createPurchaseForm.warranty_end_date) missing.push("WARRANTY END DATE");
        if (!createPurchaseForm.purchase_date) missing.push("PURCHASE DATE");
        if (!String(createPurchaseForm.vendor_name || "").trim()) missing.push("VENDOR NAME");
        if (!String(createPurchaseForm.invoice_number || "").trim()) missing.push("INVOICE NUMBER");
        if (!createPurchaseForm.quantity || Number(createPurchaseForm.quantity) <= 0) {
            missing.push("QUANTITY");
        } else if (String(createPurchaseForm.quantity).replace(/[^0-9]/g, '').length > 12) {
            missing.push("QUANTITY");
            fieldMessages["QUANTITY"] = "Quantity cannot exceed 12 digits";
        }
        if (createPurchaseForm.unit_price === undefined || createPurchaseForm.unit_price === "" || isNaN(Number(createPurchaseForm.unit_price)) || Number(createPurchaseForm.unit_price) < 0) {
            missing.push("UNIT PRICE");
        } else if (String(createPurchaseForm.unit_price).replace(/[^0-9]/g, '').length > 12) {
            missing.push("UNIT PRICE");
            fieldMessages["UNIT PRICE"] = "Unit price cannot exceed 12 digits";
        }

        if (missing.length > 0) {
            setFormNotification({ type: 'error', fields: missing, fieldMessages });
            return;
        }
        setFormNotification(null);
        try {
            const qtyNum = Number(createPurchaseForm.quantity);
            const priceNum = Number(createPurchaseForm.unit_price);
            const payload = {
                ...createPurchaseForm,
                quantity: qtyNum,
                unit_price: priceNum,
                total_amount: Number((qtyNum * priceNum).toFixed(2))
            };
            if (createPurchaseForm.id) {
                await equipmentService.updatePurchase(createPurchaseForm.id, payload);
                toast.success("Purchase updated successfully!");
            } else {
                await equipmentService.createPurchase(payload);
                toast.success("Purchase created successfully!");
            }
            closeCreatePurchaseModal();
            setRefreshTrigger(prev => prev + 1);
        } catch (error: any) {
            const detail = error?.response?.data?.detail;
            let errorMsg = "Failed to save purchase";
            if (typeof detail === 'string') {
                errorMsg = detail;
            } else if (Array.isArray(detail) && detail.length > 0) {
                errorMsg = detail.map((d: any) => (typeof d === 'string' ? d : d?.msg || "Validation error")).join(', ');
            } else if (error?.response?.data?.message) {
                errorMsg = error.response.data.message;
            } else if (error?.message) {
                errorMsg = error.message;
            }
            toast.error(errorMsg, { id: "purchase-save-error" });
        }
    };

    const handleDeletePurchase = async () => {
        if (!purchaseToDelete) return;
        try {
            await equipmentService.deletePurchase(purchaseToDelete);
            toast.success("Purchase deleted successfully!");
            setIsDeletePurchaseModalOpen(false);
            setPurchaseToDelete(null);
            setRefreshTrigger(prev => prev + 1);
        } catch (error) {
            toast.error("Failed to delete purchase");
        }
    };

    const handleSaveUsage = async (e: React.FormEvent) => {
        e.preventDefault();

        const today = new Date().toISOString().split('T')[0];
        const enteredDate = formData.usage_date === undefined ? today : formData.usage_date;
        const missing: string[] = [];
        const fieldMessages: Record<string, string> = {};

        if (!formData.equipment_id) missing.push('EQUIPMENT');
        if (formData.working_hours === undefined || formData.working_hours === '' || isNaN(Number(formData.working_hours)) || Number(formData.working_hours) < 0) {
            missing.push('WORKING HOURS');
        }
        if (formData.fuel_used === undefined || formData.fuel_used === '' || isNaN(Number(formData.fuel_used)) || Number(formData.fuel_used) < 0) {
            missing.push('FUEL USED (L)');
        }
        if (!enteredDate) {
            missing.push('USAGE DATE');
        } else if (enteredDate > today) {
            missing.push('USAGE DATE');
            fieldMessages['USAGE DATE'] = 'Usage date cannot be in the future';
        }

        if (missing.length > 0) {
            setFormNotification({ type: 'error', fields: missing, fieldMessages });
            return;
        }

        setFormNotification(null);
        try {
            if (formData.usage_id) {
                await equipmentService.updateUsage(formData.usage_id, {
                    equipment_id: formData.equipment_id,
                    working_hours: Number(formData.working_hours),
                    fuel_used: Number(formData.fuel_used),
                    usage_date: formData.usage_date || new Date().toISOString().split('T')[0],
                    notes: formData.notes
                });
            } else {
                await equipmentService.createUsage(formData.equipment_id, {
                    ...formData,
                    usage_date: formData.usage_date || new Date().toISOString().split('T')[0]
                } as any);
            }
            toast.success(formData.usage_id ? "Usage updated successfully!" : "Usage logged successfully!");
            setIsUsageModalOpen(false);
            if (formData.equipment_id && formData.working_hours) {
                const wHours = Number(formData.working_hours);
                setUsageMap(prev => ({
                    ...prev,
                    [formData.equipment_id]: {
                        totalHours: (prev[formData.equipment_id]?.totalHours || 0) + wHours,
                        latestHours: wHours,
                        fuelUsed: Number(formData.fuel_used) || 0
                    }
                }));
            }
            if (activeTab === "Usage") {
                const report = await equipmentService.getUsageReport({ project_id: selectedProjectId || undefined });
                setUsageReport(report);
                const eq = equipmentList.find(e => e.id === formData.equipment_id);
                if (eq) {
                    setSelectedEquipment(eq);
                    const logs = await equipmentService.listUsage(eq.id);
                    setSelectedEquipmentLogs(prev => ({ ...prev, usage: logs }));
                }
            }
        } catch (error: any) {
            let errorMsg = formData.usage_id ? "Failed to update usage" : "Failed to log usage";
            let fields: string[] = [];

            const detail = error.response?.data?.detail;
            if (typeof detail === 'string') {
                errorMsg = detail;
                if (detail.toLowerCase().includes('date') || detail.toLowerCase().includes('usage already exists')) {
                    fields = ['USAGE DATE'];
                }
            } else if (Array.isArray(detail) && detail.length > 0) {
                const firstErr = detail[0];
                let rawMsg = firstErr.msg || JSON.stringify(firstErr);
                if (rawMsg.startsWith("Value error, ")) {
                    rawMsg = rawMsg.replace("Value error, ", "");
                }
                errorMsg = rawMsg;
                if (firstErr.loc && Array.isArray(firstErr.loc)) {
                    const lastLoc = String(firstErr.loc[firstErr.loc.length - 1]).toUpperCase();
                    fields = [lastLoc.replace('_', ' ')];
                }
            } else if (error.response?.data?.message) {
                errorMsg = error.response?.data?.message;
            } else if (error.message) {
                errorMsg = error.message;
            }

            if (fields.length > 0) {
                setFormNotification({ type: 'error', fields });
            }
            toast.error(errorMsg, { id: 'usage-save-error' });
        }
    };

    const handleDeleteUsage = async (usage_id: number, equipment_id: number) => {
        if (!window.confirm("Are you sure you want to delete this usage log?")) return;
        try {
            await equipmentService.deleteUsage(usage_id);
            toast.success("Usage log deleted");
            if (activeTab === "Usage") {
                const report = await equipmentService.getUsageReport({ project_id: selectedProjectId || undefined });
                setUsageReport(report);
                const eq = equipmentList.find(e => e.id === equipment_id);
                if (eq) {
                    const logs = await equipmentService.listUsage(eq.id);
                    setSelectedEquipmentLogs(prev => ({ ...prev, usage: logs }));
                }
            }
        } catch (error) {
            toast.error("Failed to delete usage log");
        }
    };

    const handleConfirmCompleteMaintenance = async () => {
        if (!maintenanceToComplete) return;
        try {
            await equipmentService.completeMaintenance(maintenanceToComplete.equipment_id, maintenanceToComplete.id);
            toast.success("Maintenance marked as complete");
            if (activeTab === "Maintenance") {
                const alerts = await equipmentService.getMaintenanceAlerts({ project_id: selectedProjectId || undefined });
                setMaintenanceAlerts(alerts);
                const eq = equipmentList.find(e => e.id === maintenanceToComplete.equipment_id);
                if (eq) {
                    const logs = await equipmentService.listMaintenance(eq.id);
                    setSelectedEquipmentLogs(prev => ({ ...prev, maint: logs }));
                }
            }
        } catch (error: any) {
            const detail = error.response?.data?.detail;
            toast.error(typeof detail === 'string' ? detail : "Failed to complete maintenance");
        } finally {
            setIsMaintenanceCompleteModalOpen(false);
            setMaintenanceToComplete(null);
        }
    };

    const handleDeleteMaintenance = async () => {
        if (!maintenanceToDelete) return;
        try {
            await equipmentService.deleteMaintenance(maintenanceToDelete.equipment_id, maintenanceToDelete.id);
            toast.success("Maintenance record deleted");
            if (activeTab === "Maintenance") {
                const alerts = await equipmentService.getMaintenanceAlerts({ project_id: selectedProjectId || undefined });
                setMaintenanceAlerts(alerts);
                const eq = equipmentList.find(e => e.id === maintenanceToDelete.equipment_id);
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

    const handleSaveMaintenance = async (e: React.FormEvent) => {
        e.preventDefault();

        // Normalize dates: strip time part if stored as ISO datetime (e.g. "2026-09-22T00:00:00" → "2026-09-22")
        // Also handles DD-MM-YYYY → converts to YYYY-MM-DD for the backend
        const normalizeDate = (val: string | undefined): string | undefined => {
            if (!val) return undefined;
            if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
            if (/^\d{4}-\d{2}-\d{2}T/.test(val)) return val.split('T')[0];
            const ddmmyyyy = val.match(/^(\d{2})-(\d{2})-(\d{4})$/);
            if (ddmmyyyy) return `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
            const parsed = new Date(val);
            if (!isNaN(parsed.getTime())) return parsed.toISOString().split('T')[0];
            return val;
        };

        const today = new Date().toISOString().split('T')[0];
        const rawMaintDate = formData.maintenance_date === undefined ? today : formData.maintenance_date;
        const normalizedMaintDate = normalizeDate(rawMaintDate);
        const normalizedNextDate = normalizeDate(formData.next_maintenance_date);

        const missing: string[] = [];
        const fieldMessages: Record<string, string> = {};

        if (!formData.equipment_id) missing.push('EQUIPMENT');
        if (!formData.description || !formData.description.trim()) {
            missing.push('DESCRIPTION');
            fieldMessages['DESCRIPTION'] = 'Description is required';
        } else if (formData.description.trim().length < 3) {
            missing.push('DESCRIPTION');
            fieldMessages['DESCRIPTION'] = 'Description must be at least 3 characters';
        }
        if (!normalizedMaintDate) missing.push('MAINTENANCE DATE');
        if (!normalizedNextDate) {
            missing.push('NEXT MAINTENANCE DATE');
            fieldMessages['NEXT MAINTENANCE DATE'] = 'Next Maintenance Date is required';
        } else if (normalizedMaintDate && normalizedNextDate <= normalizedMaintDate) {
            missing.push('NEXT MAINTENANCE DATE');
            fieldMessages['NEXT MAINTENANCE DATE'] = 'Next maintenance date must be after maintenance date.';
        }
        if (!formData.project_id) missing.push('PROJECT');

        if (missing.length > 0) {
            setFormNotification({ type: 'error', fields: missing, fieldMessages });
            return;
        }
        setFormNotification(null);

        const sanitizedFormData = {
            ...formData,
            maintenance_date: normalizedMaintDate,
            next_maintenance_date: normalizedNextDate,
        };

        try {
            if (sanitizedFormData.id || sanitizedFormData.maintenance_id) {
                const mid = sanitizedFormData.id || sanitizedFormData.maintenance_id;
                await equipmentService.updateMaintenance(Number(sanitizedFormData.equipment_id), mid, sanitizedFormData as any);
                toast.success("Maintenance updated successfully");
            } else {
                await equipmentService.createMaintenance(Number(sanitizedFormData.equipment_id), sanitizedFormData as any);
                toast.success("Maintenance scheduled successfully");
            }
            setIsMaintenanceModalOpen(false);
            if (activeTab === "Maintenance") {
                const alerts = await equipmentService.getMaintenanceAlerts({ project_id: selectedProjectId || undefined });
                setMaintenanceAlerts(alerts);
                const eq = equipmentList.find(e => e.id === sanitizedFormData.equipment_id);
                if (eq) {
                    setSelectedEquipment(eq);
                    const logs = await equipmentService.listMaintenance(eq.id);
                    setSelectedEquipmentLogs(prev => ({ ...prev, maint: logs }));
                }
            }
        } catch (error: any) {
            let errorMsg = "Failed to save maintenance";
            let fields: string[] = [];
            const detail = error.response?.data?.detail;
            if (typeof detail === 'string') {
                errorMsg = detail;
                if (detail.toLowerCase().includes('description')) fields = ['DESCRIPTION'];
                if (detail.toLowerCase().includes('date')) fields = ['NEXT MAINTENANCE DATE'];
            } else if (Array.isArray(detail) && detail.length > 0) {
                const firstErr = detail[0];
                let rawMsg = firstErr.msg || JSON.stringify(firstErr);
                if (rawMsg.includes("at least 3 characters") || rawMsg.includes("string_too_short")) {
                    rawMsg = "Description must be at least 3 characters";
                } else if (rawMsg.startsWith("Value error, ")) {
                    rawMsg = rawMsg.replace("Value error, ", "");
                }
                errorMsg = rawMsg;
                if (firstErr.loc && Array.isArray(firstErr.loc)) {
                    const lastLoc = String(firstErr.loc[firstErr.loc.length - 1]).toUpperCase();
                    fields = [lastLoc.replace('_', ' ')];
                }
            } else if (error.message) {
                errorMsg = error.message;
            }
            if (fields.length > 0) {
                setFormNotification({ type: 'error', fields });
            }
            toast.error(errorMsg, { id: 'maint-save-error' });
        }
    };

    const handleSaveRental = async (e: React.FormEvent) => {
        e.preventDefault();
        const rentalEquipment = equipmentList.find(eq => Number(eq.id) === Number(formData.equipment_id)) || selectedEquipment;
        const billingMode = normalizeEquipmentCostUnit(formData.billing_mode || rentalEquipment?.cost_unit || (rentalEquipment as any)?.unit);
        const isHourlyRental = billingMode === 'PER_HOUR';
        const todayStr = new Date().toISOString().split('T')[0];
        const effectiveStartDate = formData.start_date === undefined ? todayStr : formData.start_date;
        const effectiveEndDate = formData.end_date === undefined ? todayStr : formData.end_date;

        const missing: string[] = [];
        if (!formData.equipment_id) {
            missing.push("EQUIPMENT");
        }
        if (formData.rental_cost === undefined || formData.rental_cost === null || formData.rental_cost === '' || isNaN(Number(formData.rental_cost)) || Number(formData.rental_cost) < 0) {
            missing.push("RENTAL COST (₹)");
        }
        if (!effectiveStartDate) {
            missing.push("START DATE");
        }
        if (!effectiveEndDate) {
            missing.push("END DATE");
        }
        if (isHourlyRental && (!(Number(formData.total_hours) > 0) || !Number.isFinite(Number(formData.total_hours)))) {
            missing.push("TOTAL HOURS");
        }
        if (!formData.client_name || !String(formData.client_name).trim()) {
            missing.push("CLIENT NAME");
        }

        if (missing.length > 0) {
            setFormNotification({ type: 'error', fields: Array.from(new Set(missing)) });
            return;
        }
        setFormNotification(null);
        try {
            const payload = {
                ...formData,
                client_name: String(formData.client_name || '').trim(),
                start_date: effectiveStartDate,
                end_date: effectiveEndDate,
                billing_mode: billingMode,
                total_hours: isHourlyRental ? Number(formData.total_hours) : undefined
            } as any;

            if (formData.id) {
                await equipmentService.updateRental(formData.equipment_id, formData.id, payload);
                toast.success("Rental updated successfully!");
            } else {
                await equipmentService.createRental(formData.equipment_id, payload);
                toast.success("Rental added successfully!");
            }
            closeRentalModal();
            if (activeTab === "Rental") {
                const report = await equipmentService.getCostReport({ project_id: selectedProjectId || undefined });
                setCostReport(report);
                // Keep filter set to All Equipment by default
                setSelectedEquipment(null);
                setRentalCurrentPage(1);
                try {
                    const flatRentals = await equipmentService.getAllRentals(selectedProjectId ? { project_id: selectedProjectId } : undefined);
                    flatRentals.sort((a, b) => new Date(b.created_at || b.start_date).getTime() - new Date(a.created_at || a.start_date).getTime());
                    setAllRentals(flatRentals);
                } catch (e) {
                    console.error("Failed to refresh all rentals", e);
                }
            }
        } catch (error: any) {
            if (error.response?.status === 422) {
                const details = error.response.data?.detail;
                if (Array.isArray(details)) {
                    const messages = details.map((d: any) => `${d.loc?.[d.loc.length - 1] || 'Field'}: ${d.msg}`).join(', ');
                    toast.error(`Validation failed: ${messages}`, { id: 'rental-save-error' });
                    return;
                }
            }
            const errorMsg = error.response?.data?.detail || "Failed to add rental";
            toast.error(typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg), { id: 'rental-save-error' });
        }
    };

    const handleCompleteRental = async (rental_id: number, equipment_id: number) => {
        try {
            await equipmentService.completeRental(rental_id);
            toast.success("Rental marked as completed successfully");
            const logs = await equipmentService.listRental(equipment_id);
            setSelectedEquipmentLogs(prev => ({ ...prev, rental: logs }));
            setRefreshTrigger(prev => prev + 1);
        } catch (error) {
            toast.error("Failed to mark rental as completed");
        }
    };

    const handleGenerateQR = async (equipment_id: number, code: string) => {
        try {
            const toastId = toast.loading("Generating QR Code...");
            const res = await equipmentService.generateQR(equipment_id);
            toast.dismiss(toastId);

            // Handle if the response is a blob or base64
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

    const handleDeleteRentalConfirm = async () => {
        if (!rentalToDelete) return;
        try {
            await equipmentService.deleteRental(rentalToDelete.id);
            toast.success("Rental record deleted");
            if (activeTab === "Rental") {
                const report = await equipmentService.getCostReport({ project_id: selectedProjectId || undefined });
                setCostReport(report);
                const eq = equipmentList.find(e => e.id === rentalToDelete.equipment_id);
                if (eq) {
                    const logs = await equipmentService.listRental(eq.id);
                    setSelectedEquipmentLogs(prev => ({ ...prev, rental: logs }));
                }
                try {
                    const rentalsArrays = await Promise.all(equipmentList.map(eq => equipmentService.listRental(eq.id)));
                    const flatRentals = rentalsArrays.flat().sort((a, b) => new Date(b.created_at || b.start_date).getTime() - new Date(a.created_at || a.start_date).getTime());
                    setAllRentals(flatRentals);
                } catch (e) { }
            }
        } catch (error) {
            toast.error("Failed to delete rental record");
        } finally {
            setIsRentalDeleteModalOpen(false);
            setRentalToDelete(null);
        }
    };

    // Open view modal and fetch allocation
    const openViewModal = async (eq: Equipment) => {
        setSelectedEquipment(eq);
        setIsViewModalOpen(true);
        const cached = usageMap[eq.id];
        setViewEquipmentUsage(cached ? { working_hours: cached.latestHours, fuel_used: cached.fuelUsed } : null);
        try {
            const fetchedEq = await equipmentService.getEquipment(eq.id);
            setSelectedEquipment(fetchedEq as unknown as Equipment);
        } catch (e) {
            console.error("Failed to fetch equipment details", e);
        }
        try {
            const alloc = await equipmentService.getAllocation(eq.id);
            setAllocationStatus(alloc);
        } catch (e) {
            setAllocationStatus({ allocated: false, project_id: null });
        }
        try {
            const logs = await equipmentService.listUsage(eq.id);
            if (Array.isArray(logs) && logs.length > 0) {
                const sorted = [...logs].sort((a: any, b: any) => {
                    const dateA = new Date(a.usage_date || a.created_at || 0).getTime();
                    const dateB = new Date(b.usage_date || b.created_at || 0).getTime();
                    return dateB - dateA;
                });
                const latest = sorted[0];
                setViewEquipmentUsage({
                    working_hours: latest.working_hours,
                    fuel_used: latest.fuel_used
                });
                setUsageMap(prev => ({
                    ...prev,
                    [eq.id]: {
                        totalHours: prev[eq.id]?.totalHours || latest.working_hours || 0,
                        latestHours: latest.working_hours || 0,
                        fuelUsed: latest.fuel_used
                    }
                }));
            }
        } catch (e) {
            console.error("Failed to fetch equipment usage logs", e);
        }
    };

    const openAllocateModal = async (eq: Equipment) => {
        setSelectedEquipment(eq);
        setIsAllocateModalOpen(true);
        try {
            const alloc = await equipmentService.getAllocation(eq.id);
            setAllocationStatus(alloc);
            setFormData({ project_id: alloc.project_id || selectedProjectId });
        } catch (e) {
            setAllocationStatus({ allocated: false, project_id: null });
            setFormData({ project_id: selectedProjectId });
        }
    };

    // ─── Filters & Computations ───────────────────────────────────────

    const filteredEquipmentList = useMemo(() => {
        return equipmentList.filter(item => {
            const term = searchTerm.toLowerCase();
            const matchesSearch = searchTerm === "" ||
                (item.equipment_name || "").toLowerCase().includes(term) ||
                (item.equipment_code || "").toLowerCase().includes(term) ||
                (item.operator_name || "").toLowerCase().includes(term);
            const matchesCondition = conditionFilter === "All" || item.condition === conditionFilter;

            // Allocation filter takes priority over project filter
            // "All" → apply project filter if a project is selected
            // "Allocated" → show only items with project_id set (across all projects)
            // "Unallocated" → show only items with no project_id
            let matchesAllocation = true;
            if (allocationFilter === "Allocated") {
                matchesAllocation = item.project_id != null;
                return matchesSearch && matchesCondition && matchesAllocation;
            } else if (allocationFilter === "Unallocated") {
                matchesAllocation = item.project_id == null;
                return matchesSearch && matchesCondition && matchesAllocation;
            }

            // allocationFilter === "All": apply project filter if a project is selected
            let matchesProject = true;
            if (selectedProjectId) {
                matchesProject = Number(item.project_id) === Number(selectedProjectId);
            }

            return matchesSearch && matchesCondition && matchesProject;
        });
    }, [equipmentList, searchTerm, conditionFilter, allocationFilter, selectedProjectId]);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, conditionFilter, allocationFilter]);

    const paginatedEquipmentList = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        return filteredEquipmentList.slice(startIndex, startIndex + itemsPerPage);
    }, [filteredEquipmentList, currentPage, itemsPerPage]);

    const filteredAllRentals = useMemo(() => {
        return selectedEquipment ? allRentals.filter(r => r.equipment_id === selectedEquipment.id) : allRentals;
    }, [allRentals, selectedEquipment]);

    const paginatedAllRentals = useMemo(() => {
        const startIndex = (rentalCurrentPage - 1) * rentalItemsPerPage;
        return filteredAllRentals.slice(startIndex, startIndex + rentalItemsPerPage);
    }, [filteredAllRentals, rentalCurrentPage, rentalItemsPerPage]);

    // Dashboard Stats
    const dashStats = useMemo(() => {
        const total = equipmentList.length;
        const avail = availability.filter(a => a.is_available).length;
        const alloc = availability.filter(a => !a.is_available).length;
        const maint = maintenanceAlerts.length;
        const alerts = equipmentAlerts.length;
        const totalRental = costReport.reduce((sum, item) => sum + (item.total_cost || 0), 0);
        return { total, avail, alloc, maint, alerts, totalRental };
    }, [equipmentList, availability, maintenanceAlerts, equipmentAlerts, costReport]);


    // ─── Tab Renderers ────────────────────────────────────────────────

    const renderDashboard = () => (
        <div className="space-y-8">
            <div>
                <h2 className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">Quick Stats</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4">
                    {[
                        { title: "Total Equipment", value: dashStats.total.toString(), sub: "Registered Units", accent: "text-slate-800", action: () => { setActiveTab("Machinery & Equipment List"); setAllocationFilter("All"); } },
                        { title: "Available", value: dashStats.avail.toString(), sub: "Ready for deploy", accent: "text-emerald-500", action: () => { setActiveTab("Machinery & Equipment List"); setAllocationFilter("Unallocated"); } },
                        { title: "Allocated", value: dashStats.alloc.toString(), sub: "Currently in use", accent: "text-blue-500", action: () => { setActiveTab("Machinery & Equipment List"); setAllocationFilter("Allocated"); } },
                        { title: "Maintenance Due", value: dashStats.maint.toString(), sub: "Upcoming/Overdue", accent: "text-amber-500", action: () => setActiveTab("Maintenance") },
                        { title: "Equipment Alerts", value: dashStats.alerts.toString(), sub: "Issues detected", accent: "text-red-600", action: () => setActiveTab("Alerts") },
                        { title: "Total Rental/Mo", value: `₹${dashStats.totalRental.toLocaleString()}`, sub: "Estimated cost", accent: "text-purple-500", action: () => { setActiveTab("Rental"); setSelectedEquipment(null); } }
                    ].map((s) => (
                        <div key={s.title} onClick={s.action} className="bg-white rounded-xl p-5 shadow-sm border border-slate-100 transition-all cursor-pointer hover:shadow-md hover:scale-[1.02] active:scale-95 group">
                            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 group-hover:text-primary transition-colors">{s.title}</p>
                            <p className={`text-2xl font-bold ${s.accent}`}>{s.value}</p>
                            <p className="text-[10px] text-slate-400 mt-1.5 font-medium">{s.sub}</p>
                        </div>
                    ))}
                </div>
            </div>

            <div>
                <h2 className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">Alerts & Maintenance</h2>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-2">
                    {/* Maintenance Alerts */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-widest mb-4 flex items-center gap-2">
                            <Wrench className="w-4 h-4 text-amber-500" /> Maintenance Alerts
                        </h3>
                        <div className="space-y-3">
                            {maintenanceAlerts.length > 0 ? maintenanceAlerts.map((alert, i) => (
                                <div key={i} className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50">
                                    <div>
                                        <p className="font-bold text-sm text-slate-800">{alert.equipment_code || 'Equipment'}</p>
                                        <p className="text-xs text-slate-500">Due in {alert.days_until} days ({alert.maintenance_date})</p>
                                    </div>
                                    <span className={`px-2.5 py-1 text-[10px] font-bold rounded-lg uppercase tracking-wider ${alert.status === 'OVERDUE' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'}`}>
                                        {alert.status}
                                    </span>
                                </div>
                            )) : (
                                <div className="p-8 text-center text-slate-400 text-sm">No maintenance alerts</div>
                            )}
                        </div>
                    </div>

                    {/* Equipment Alerts */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-widest mb-4 flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 text-red-600" /> Equipment Alerts
                        </h3>
                        <div className="space-y-3">
                            {equipmentAlerts.length > 0 ? equipmentAlerts.map((alert, i) => (
                                <div key={i} className="p-4 rounded-xl border border-slate-100 bg-slate-50">
                                    <div className="flex justify-between items-start mb-2">
                                        <h4 className="font-bold text-sm text-slate-800">{alert.equipment_name || 'Equipment'}</h4>
                                    </div>
                                    <ul className="text-xs text-slate-600 list-disc list-inside mb-2">
                                        {alert.issues.map((issue, j) => (
                                            <li key={j} className={issue.severity === 'HIGH' ? 'text-rose-600 font-medium' : 'text-amber-600'}>
                                                {issue.type}: {issue.current_hours}hrs (Limit: {issue.limit})
                                            </li>
                                        ))}
                                    </ul>
                                    <p className="text-xs font-medium text-slate-900 bg-white p-2 rounded border border-slate-200">Recommendation: {alert.recommendation}</p>
                                </div>
                            )) : (
                                <div className="p-8 text-center text-slate-400 text-sm">No equipment alerts</div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );

    const renderEquipmentList = () => (
        <div className="space-y-4 h-full flex flex-col">
            <h2 className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em]">Equipment Register</h2>
            <div className="flex flex-col flex-1 bg-white rounded-2xl shadow-sm border border-slate-200">
                <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full">
                    <div className="flex items-center gap-4 flex-1">
                        <div className="relative flex-1 max-w-sm">
                            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="text" placeholder="Search by equipment or operator..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-primary" />
                        </div>
                        <select value={conditionFilter} onChange={(e) => setConditionFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary">
                            <option value="All">All Conditions</option>
                            {Object.keys(conditionDisplay).map(k => <option key={k} value={k}>{conditionDisplay[k]}</option>)}
                        </select>
                        <select value={allocationFilter} onChange={(e) => setAllocationFilter(e.target.value as any)} className="px-3 py-2 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary">
                            <option value="All">All Projects</option>
                            <option value="Allocated">Allocated</option>
                            <option value="Unallocated">Deallocated</option>
                        </select>

                    </div>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={handleRefreshEquipmentList}
                            disabled={isRefreshingEq}
                            className="px-5 py-2.5 bg-slate-50 border border-slate-200 text-slate-600 rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-slate-100 transition-all shrink-0 cursor-pointer disabled:opacity-50"
                            title="Reload latest records while preserving filters"
                        >
                            <RotateCcw className={`w-4 h-4 ${isRefreshingEq ? 'animate-spin text-primary' : ''}`} />
                            {isRefreshingEq ? "Refreshing..." : "Refresh"}
                        </button>
                        <button onClick={() => { setFormNotification(null); setFormData({}); setIsEquipmentModalOpen(true); }} className="px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-blue-600 transition-all shadow-lg shadow-primary/20 whitespace-nowrap shrink-0">
                            Add Equipment
                        </button>
                    </div>
                </div>

                <div className="flex-1 overflow-auto">
                    <table className="w-full text-left min-w-[1150px]">
                        <thead className="bg-slate-100 sticky top-0 z-10 text-[11px] uppercase font-bold tracking-wider text-slate-800 border-b border-slate-200 shadow-sm">
                            <tr>
                                <th className="px-6 py-4 font-bold text-slate-800 whitespace-nowrap">Equipment</th>
                                <th className="px-6 py-4 font-bold text-slate-800 whitespace-nowrap min-w-[170px]">Project Name</th>
                                <th className="px-6 py-4 font-bold text-slate-800 whitespace-nowrap">Status</th>
                                <th className="px-6 py-4 font-bold text-slate-800 whitespace-nowrap">Operator</th>
                                <th className="px-6 py-4 font-bold text-slate-800 whitespace-nowrap">Working Hours</th>
                                <th className="px-6 py-4 font-bold text-slate-800 whitespace-nowrap">Fuel Used</th>
                                <th className="px-6 py-4 font-bold text-slate-800 whitespace-nowrap">Condition</th>
                                <th className="px-6 py-4 font-bold text-slate-800 whitespace-nowrap">Rental Cost</th>
                                <th className="px-6 py-4 font-bold text-slate-800 whitespace-nowrap">Maintenance</th>
                                <th className="px-6 py-4 font-bold text-slate-800 whitespace-nowrap text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {paginatedEquipmentList.length > 0 ? paginatedEquipmentList.map(item => (
                                <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                                    <td className="px-6 py-3">
                                        <p className="font-bold text-sm text-slate-800 truncate max-w-[260px]" title={item.equipment_name}>{item.equipment_name}</p>
                                        {item.equipment_code && (
                                            <p className="text-[11px] font-semibold text-slate-500 mt-0.5">{item.equipment_code}</p>
                                        )}
                                    </td>
                                    <td className="px-6 py-3 min-w-[170px] whitespace-nowrap">
                                        {(() => {
                                            const pName = (item as any).project_name || (item as any).project?.project_name || (item as any).project?.name || (item.project_id ? (projects.find(p => Number(p.id) === Number(item.project_id))?.project_name || projects.find(p => Number(p.id) === Number(item.project_id))?.name || `PRJ-${item.project_id}`) : null);
                                            return pName ? (
                                                <span className="inline-block px-2.5 py-1 text-[10px] font-bold rounded-lg bg-blue-100 text-blue-700 whitespace-nowrap" title={pName}>
                                                    {pName}
                                                </span>
                                            ) : (
                                                <span className="inline-block px-2.5 py-1 text-[10px] font-bold rounded-lg bg-slate-100 text-slate-600 whitespace-nowrap">
                                                    Not Allocated
                                                </span>
                                            );
                                        })()}
                                    </td>
                                    <td className="px-6 py-3 whitespace-nowrap">
                                        {(() => {
                                            const rawStatus = String((item as any).status || (item.project_id ? 'IN_PROJECT' : 'AVAILABLE')).toUpperCase();
                                            const badgeClass =
                                                rawStatus.includes('MAINT') || rawStatus.includes('REPAIR') || rawStatus.includes('DAMAG')
                                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                                    : rawStatus.includes('IN_PROJECT') || rawStatus.includes('ACTIVE') || rawStatus.includes('ALLOCATED')
                                                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                                                        : rawStatus.includes('RENT')
                                                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                                                            : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                                            return (
                                                <span className={`inline-flex items-center px-2.5 py-1 text-[10px] font-bold rounded-lg uppercase tracking-wider border ${badgeClass}`}>
                                                    {rawStatus}
                                                </span>
                                            );
                                        })()}
                                    </td>
                                    <td className="px-6 py-3 text-sm text-slate-900 whitespace-nowrap">{item.operator_name || '—'}</td>
                                    <td className="px-6 py-3 text-sm font-semibold text-slate-800 whitespace-nowrap">
                                        {(() => {
                                            const directUsage = (item as any).working_hours ?? (item as any).total_hours ?? (item as any).usage;
                                            if (directUsage !== undefined && directUsage !== null && directUsage !== '' && directUsage !== 'N/A') {
                                                return typeof directUsage === 'number' ? `${directUsage} hrs` : (String(directUsage).includes('hr') ? directUsage : `${directUsage} hrs`);
                                            }
                                            const mapped = usageMap[item.id];
                                            if (mapped) {
                                                const hrs = mapped.latestHours ?? mapped.totalHours;
                                                if (hrs !== undefined && hrs !== null) {
                                                    return `${hrs} hrs`;
                                                }
                                            }
                                            return '—';
                                        })()}
                                    </td>
                                    <td className="px-6 py-3 text-sm font-semibold text-slate-800 whitespace-nowrap">
                                        {(() => {
                                            const directFuel = (item as any).fuel_used;
                                            if (directFuel !== undefined && directFuel !== null && directFuel !== '') {
                                                return `${directFuel} L`;
                                            }
                                            const mapped = usageMap[item.id];
                                            if (mapped && mapped.fuelUsed !== undefined && mapped.fuelUsed !== null) {
                                                return `${mapped.fuelUsed} L`;
                                            }
                                            return '—';
                                        })()}
                                    </td>
                                    <td className="px-6 py-3 whitespace-nowrap">
                                        <span className={`px-2 py-1 text-[10px] font-bold rounded-lg ${conditionColors[item.condition] || 'bg-slate-100 text-slate-600'}`}>
                                            {conditionDisplay[item.condition] || item.condition}
                                        </span>
                                    </td>
                                    <td className="px-6 py-3 text-sm font-bold text-slate-800 whitespace-nowrap">
                                        {item.rental_cost !== undefined && item.rental_cost !== null && item.rental_cost !== ('' as any)
                                            ? `₹${Number(item.rental_cost).toLocaleString()}`
                                            : '—'}
                                    </td>
                                    <td className="px-6 py-3 text-sm text-slate-900 whitespace-nowrap">{item.maintenance_date || '—'}</td>
                                    <td className="px-6 py-3 text-right">
                                        <div className="flex justify-end gap-1">
                                            {item.is_deleted ? (
                                                <button onClick={() => handleRestore(item.id)} className="px-3 py-1.5 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 rounded-lg text-xs font-bold transition-colors flex items-center gap-1" title="Restore">
                                                    <RefreshCw className="w-3 h-3" /> Restore
                                                </button>
                                            ) : (
                                                <>
                                                    <button onClick={() => openViewModal(item)} className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10 rounded" title="View"><Eye className="w-4 h-4" /></button>
                                                    <button onClick={() => { setFormNotification(null); setFormData(item); setIsEquipmentModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded" title="Edit"><Edit2 className="w-4 h-4" /></button>
                                                    <button onClick={() => { setFormNotification(null); openAllocateModal(item); }} className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded" title="Allocate"><Link2 className="w-4 h-4" /></button>
                                                    <button onClick={() => { setFormNotification(null); setSelectedEquipment(item); setFormData({ equipment_id: item.id }); setIsUsageModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-emerald-500 hover:bg-emerald-50 rounded" title="Log Usage"><Activity className="w-4 h-4" /></button>
                                                    <button onClick={() => { setFormNotification(null); setSelectedEquipment(item); setFormData({ equipment_id: item.id }); setIsMaintenanceModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded" title="Maintenance"><Wrench className="w-4 h-4" /></button>
                                                    <button onClick={() => { setFormNotification(null); setSelectedEquipment(item); setFormData({ equipment_id: item.id }); setIsRentalModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-purple-500 hover:bg-purple-50 rounded" title="Rental"><FileText className="w-4 h-4" /></button>
                                                    <button onClick={() => { setSelectedEquipment(item); setIsLogsModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-200 rounded" title="Audit Logs"><History className="w-4 h-4" /></button>
                                                    <button onClick={() => handleGenerateQR(item.id, item.equipment_code)} className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded" title="Download QR"><QrCode className="w-4 h-4" /></button>
                                                    <button onClick={() => {
                                                        if (item.project_id) {
                                                            toast.error("Cannot delete allocated equipment");
                                                            return;
                                                        }
                                                        setItemToDelete(item.id);
                                                        setIsDeleteModalOpen(true);
                                                    }} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-rose-50 rounded" title="Delete"><Trash2 className="w-4 h-4" /></button>
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            )) : (
                                <tr><td colSpan={10} className="px-6 py-20 text-center text-slate-400">🚜 No equipment found</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* ─── Pagination Controls ──────────────────────────────────────────────────────── */}
                <Pagination
                    totalItems={filteredEquipmentList.length}
                    itemsPerPage={itemsPerPage}
                    currentPage={currentPage}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={setItemsPerPage}
                />
            </div>
        </div>
    );

    const renderTransfer = () => (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-slate-800">Transfer Equipment</h2>
                <button onClick={() => { setFormData({}); setIsTransferModalOpen(true); }} className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-lg shadow-indigo-600/20 transition-all flex items-center gap-2 active:scale-95">
                    <ExternalLink className="w-4 h-4" /> Create Transfer
                </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                <div className="lg:col-span-1 bg-white rounded-2xl shadow-sm border border-slate-200 p-2 max-h-[500px] overflow-auto">
                    <h3 className="px-3 py-2 text-xs font-bold text-slate-400 uppercase tracking-widest">Select Equipment</h3>
                    <button onClick={() => setSelectedEquipment(null)} className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${!selectedEquipment ? 'bg-primary/10 text-primary' : 'hover:bg-slate-50 text-slate-900'}`}>
                        All Equipment
                    </button>
                    {equipmentList.map(eq => (
                        <button key={eq.id} onClick={() => setSelectedEquipment(eq)} className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${selectedEquipment?.id === eq.id ? 'bg-primary/10 text-primary' : 'hover:bg-slate-50 text-slate-900'}`}>
                            {eq.equipment_name} <span className="text-xs text-slate-400 block truncate">{eq.equipment_code}</span>
                        </button>
                    ))}
                </div>

                <div className="lg:col-span-3">
                    {(selectedEquipment ? (selectedEquipmentLogs.transfer?.length || 0) > 0 : transferHistory.length > 0) ? (
                        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                            <div className="p-4 border-b border-slate-100 bg-slate-50"><h3 className="font-bold text-sm text-slate-800">Transfer History {selectedEquipment ? `— ${selectedEquipment.equipment_name}` : ''}</h3></div>
                            <div className="overflow-x-auto max-h-[400px]">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-slate-100 sticky top-0 z-10 font-bold text-slate-800 text-xs uppercase tracking-wider border-b border-slate-200">
                                        <tr>
                                            <th className="p-4">Equipment</th>
                                            <th className="p-4">From Project</th>
                                            <th className="p-4">To Project</th>
                                            <th className="p-4">Transferred By</th>
                                            <th className="p-4">Transferred Details</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {(selectedEquipment ? (selectedEquipmentLogs.transfer || []) : transferHistory).map((t: any, i: number) => (
                                            <tr key={i} className="hover:bg-slate-50">
                                                <td className="p-4 font-bold text-slate-800">{t.equipment_name || t.equipment?.equipment_name || selectedEquipment?.equipment_name || '-'}</td>
                                                <td className="p-4 text-slate-600">{t.from_project_name || t.from_project?.project_name || t.from_project?.name || 'Central Yard'}</td>
                                                <td className="p-4 text-slate-600">{t.to_project_name || t.to_project?.project_name || t.to_project?.name || 'Central Yard'}</td>
                                                <td className="p-4 text-slate-600">{t.transferred_by_name || usersMap[t.transferred_by] || '-'}</td>
                                                <td className="p-4 whitespace-nowrap">
                                                    <div className="text-slate-500">{t.transferred_at ? new Date(t.transferred_at).toLocaleString() : (t.transfer_date ? new Date(t.transfer_date).toLocaleDateString() : 'N/A')}</div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ) : (
                        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-12 flex flex-col items-center justify-center min-h-[400px]">
                            <div className="w-20 h-20 bg-indigo-50 text-indigo-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
                                <ExternalLink className="w-10 h-10" />
                            </div>
                            <div className="text-center">
                                <h3 className="text-2xl font-bold text-slate-800 mb-2">{selectedEquipment ? 'No Transfers Found' : 'Initiate Equipment Transfer'}</h3>
                                <p className="text-slate-500 text-sm max-w-sm mx-auto">{selectedEquipment ? 'This equipment has not been transferred yet.' : 'Click the Create Transfer button at the top right to seamlessly transfer equipment between active projects or return it to the central yard.'}</p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );

    const renderUsage = () => {
        const totalHrs = usageReport.reduce((sum, r) => sum + r.total_hours, 0);
        const totalFuel = usageReport.reduce((sum, r) => sum + r.total_fuel, 0);
        const totalCount = usageReport.reduce((sum, r) => sum + r.usage_count, 0);

        return (
            <div className="space-y-6">
                <div className="flex justify-between items-center">
                    <h2 className="text-xl font-black text-slate-900 tracking-tight">Usage Analytics</h2>
                    <button onClick={() => { setFormData({}); setIsUsageModalOpen(true); }} className="px-5 py-2.5 bg-emerald-500 text-white rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20">
                        Log Usage
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {[
                        { title: "Total Hours Logged", value: totalHrs.toString(), sub: "All equipment", accent: "text-blue-500" },
                        { title: "Total Fuel Consumed", value: `${totalFuel} L`, sub: "All equipment", accent: "text-orange-500" },
                        { title: "Usage Entries", value: totalCount.toString(), sub: "Total logs recorded", accent: "text-emerald-500" }
                    ].map((s) => (
                        <div key={s.title} className="bg-white rounded-xl p-5 shadow-sm border border-slate-100 transition-all cursor-default group">
                            <p className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">{s.title}</p>
                            <p className={`text-2xl font-bold ${s.accent}`}>{s.value}</p>
                            <p className="text-[10px] text-slate-400 mt-1.5 font-medium">{s.sub}</p>
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="p-4 border-b border-slate-200 bg-slate-100/70"><h3 className="font-bold text-sm text-slate-900">Usage Report Summary</h3></div>
                        <div className="overflow-auto max-h-[400px]">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-100 sticky top-0 font-bold text-slate-800 text-xs uppercase tracking-wider border-b border-slate-200">
                                    <tr>
                                        <th className="p-4 font-bold text-slate-800">Equipment</th>
                                        <th className="p-4 font-bold text-slate-800">Total Hrs</th>
                                        <th className="p-4 font-bold text-slate-800">Total Fuel</th>
                                        <th className="p-4 font-bold text-slate-800">Avg Hrs</th>
                                        <th className="p-4 font-bold text-slate-800">Entries</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {usageReport.map(r => (
                                        <tr key={r.equipment_id} onClick={() => setSelectedEquipment(equipmentList.find(e => e.id === r.equipment_id) || null)} className="hover:bg-slate-50 cursor-pointer">
                                            <td className="p-4 font-bold text-primary">{(r as any).equipment_name || (r as any).equipment?.equipment_name || equipmentList.find(e => Number(e.id) === Number(r.equipment_id))?.equipment_name || r.equipment_code}</td>
                                            <td className="p-4">{r.total_hours}</td>
                                            <td className="p-4">{r.total_fuel}</td>
                                            <td className="p-4">{r.avg_hours.toFixed(1)}</td>
                                            <td className="p-4">{r.usage_count}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
                        <div className="p-4 border-b border-slate-200 bg-slate-100/70">
                            <h3 className="font-bold text-sm text-slate-900">
                                Logs {selectedEquipment ? `— ${selectedEquipment.equipment_name || selectedEquipment.equipment_code}` : "(Select equipment)"}
                            </h3>
                        </div>
                        <div className="flex-1 overflow-auto p-4 space-y-3 max-h-[400px]">
                            {selectedEquipmentLogs.usage.length > 0 ? selectedEquipmentLogs.usage.map(log => (
                                <div key={log.id} className="p-3 border border-slate-100 rounded-xl bg-slate-50">
                                    <div className="flex justify-between items-center mb-1">
                                        <span className="text-xs font-bold text-slate-600">{log.usage_date}</span>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-bold text-emerald-600">{log.working_hours} hrs</span>
                                            <button onClick={async () => {
                                                const item = await equipmentService.getUsage(log.id);
                                                setViewUsageItem(item);
                                                setIsViewUsageModalOpen(true);
                                            }} className="p-1 text-slate-400 hover:text-indigo-500 rounded"><Eye className="w-3 h-3" /></button>
                                            <button onClick={() => { setFormData({ ...log, usage_id: log.id, equipment_id: log.equipment_id || selectedEquipment?.id }); setIsUsageModalOpen(true); }} className="p-1 text-slate-400 hover:text-blue-500 rounded"><Edit2 className="w-3 h-3" /></button>
                                            <button onClick={() => handleDeleteUsage(log.id, log.equipment_id || selectedEquipment?.id || 0)} className="p-1 text-slate-400 hover:text-red-500 rounded"><Trash2 className="w-3 h-3" /></button>
                                        </div>
                                    </div>
                                    <p className="text-xs text-slate-500">{log.fuel_used} L Fuel</p>
                                    {log.notes && <p className="text-[10px] text-slate-400 mt-1 italic">{log.notes}</p>}
                                </div>
                            )) : <div className="text-center text-slate-400 text-sm mt-10">No logs to display</div>}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const renderMaintenance = () => (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h2 className="text-lg font-bold text-slate-800">Maintenance & Servicing</h2>
                <button onClick={() => { setFormData({}); setIsMaintenanceModalOpen(true); }} className="px-5 py-2.5 bg-amber-500 text-white rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-amber-600 transition-all shadow-lg shadow-amber-500/20">
                    Schedule Maintenance
                </button>
            </div>

            {maintenanceAlerts.length > 0 && (
                <div className="flex gap-4 overflow-x-auto pb-2">
                    {maintenanceAlerts.map((alert, i) => (
                        <div key={i} onClick={() => {
                            const eq = equipmentList.find(e => e.id === alert.equipment_id);
                            if (eq) setSelectedEquipment(eq);
                        }} className={`cursor-pointer hover:scale-[1.02] transition-transform min-w-[250px] p-4 rounded-xl border ${alert.status === 'OVERDUE' ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'}`}>
                            <div className="flex justify-between items-start">
                                <h4 className="font-bold text-sm text-slate-800">{equipmentList.find(e => e.id === alert.equipment_id)?.equipment_name || alert.equipment_code}</h4>
                                <Wrench className={`w-4 h-4 ${alert.status === 'OVERDUE' ? 'text-red-500' : 'text-amber-500'}`} />
                            </div>
                            <p className="text-xs text-slate-600 mt-1">Due: {alert.maintenance_date} ({alert.days_until} days)</p>
                            <span className={`inline-block mt-2 px-2 py-0.5 text-[10px] font-bold uppercase rounded ${alert.status === 'OVERDUE' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>{alert.status}</span>
                        </div>
                    ))}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                <div className="lg:col-span-1 bg-white rounded-2xl shadow-sm border border-slate-200 p-2 max-h-[500px] overflow-auto">
                    <h3 className="px-3 py-2 text-xs font-bold text-slate-400 uppercase tracking-widest">Select Equipment</h3>
                    {equipmentList.map(eq => (
                        <button key={eq.id} onClick={() => setSelectedEquipment(eq)} className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${selectedEquipment?.id === eq.id ? 'bg-primary/10 text-primary' : 'hover:bg-slate-50 text-slate-900'}`}>
                            {eq.equipment_name} <span className="text-xs text-slate-400 block truncate">{eq.equipment_code}</span>
                        </button>
                    ))}
                </div>
                <div className="lg:col-span-3 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50">
                        <h3 className="font-bold text-sm text-slate-800">
                            Maintenance Logs {selectedEquipment ? `— ${selectedEquipment.equipment_name}` : "(Select equipment)"}
                        </h3>
                    </div>
                    <div className="overflow-auto max-h-[440px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-100 sticky top-0 z-10 font-bold text-slate-800 text-xs uppercase tracking-wider border-b border-slate-200 whitespace-nowrap">
                                <tr>
                                    <th className="p-4">Project</th>
                                    <th className="p-4">BOQ Item</th>
                                    <th className="p-4">Equipment</th>
                                    <th className="p-4">Maintenance Date</th>
                                    <th className="p-4">Cost</th>
                                    <th className="p-4">Next Maintenance Date</th>
                                    <th className="p-4">Created / Completed</th>
                                    <th className="p-4">Status</th>
                                    <th className="p-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {selectedEquipmentLogs.maint.length > 0 ? selectedEquipmentLogs.maint.map((logItem: any) => {
                                    const log = logItem as any;
                                    const isCompleted = log.status === 'COMPLETED' || !!log.completed_at;
                                    return (
                                        <tr key={log.id} className="hover:bg-slate-50">
                                            <td className="p-4 whitespace-nowrap">{log.project_id ? (projects.find(p => p.id === log.project_id)?.project_name || projects.find(p => p.id === log.project_id)?.name || `Project #${log.project_id}`) : '-'}</td>
                                            <td className="p-4 whitespace-nowrap font-medium text-slate-800">{log.boq_item_id ? (log.boq_item_name || log.boq_name || log.boq_item?.item_name || log.boq_item?.name || boqNamesMap[Number(log.boq_item_id)] || boqsList.find(b => Number(b.id) === Number(log.boq_item_id))?.item_name || boqsList.find(b => Number(b.id) === Number(log.boq_item_id))?.name || `BOQ Item #${log.boq_item_id}`) : '-'}</td>
                                            <td className="p-4 whitespace-nowrap">{log.equipment_id ? (equipmentList.find(e => e.id === log.equipment_id)?.equipment_name || selectedEquipment?.equipment_name || `Equipment #${log.equipment_id}`) : '-'}</td>
                                            <td className="p-4 whitespace-nowrap">{log.maintenance_date || '-'}</td>
                                            <td className="p-4 font-bold text-slate-800">₹{log.cost?.toLocaleString() || '0'}</td>
                                            <td className="p-4 whitespace-nowrap">{log.next_maintenance_date || '-'}</td>
                                            <td className="p-4 whitespace-nowrap">
                                                <div className="flex flex-col gap-1">
                                                    <span className="text-[10px] text-slate-500">Created: {log.created_at ? new Date(log.created_at).toLocaleDateString() : '-'}</span>
                                                    <span className="text-[10px] text-slate-500">Completed: {log.completed_at ? new Date(log.completed_at).toLocaleDateString() : '-'}</span>
                                                </div>
                                            </td>
                                            <td className="p-4">
                                                <span className={`px-2 py-1 text-[10px] font-bold rounded-lg ${isCompleted ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{log.status || (isCompleted ? 'COMPLETED' : 'ACTIVE')}</span>
                                            </td>
                                            <td className="p-4 text-right">
                                                <div className="flex justify-end gap-1">
                                                    <button onClick={async () => {
                                                        const item = await equipmentService.getMaintenance(log.equipment_id || selectedEquipment?.id || 0, log.id);
                                                        setViewMaintenanceItem(item);
                                                        setIsViewMaintenanceModalOpen(true);
                                                    }} className="p-1.5 text-slate-400 hover:text-indigo-500 rounded hover:bg-slate-50 transition-colors" title="View Details">
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                    {!isCompleted && (
                                                        <button onClick={() => { setMaintenanceToComplete({ id: log.id, equipment_id: log.equipment_id || selectedEquipment?.id || 0 }); setIsMaintenanceCompleteModalOpen(true); }} className="p-1.5 rounded text-emerald-500 hover:text-white hover:bg-emerald-500" title="Complete Maintenance">
                                                            <Check className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    <button onClick={() => { setFormData({ ...log, equipment_id: log.equipment_id || selectedEquipment?.id }); setIsMaintenanceModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded" title="Edit">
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
                                    )
                                }) : <tr><td colSpan={12} className="p-8 text-center text-slate-400">No maintenance records found</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );

    const renderRental = () => {
        const tCost = costReport.reduce((s, r) => s + r.total_cost, 0);
        const tCount = costReport.reduce((s, r) => s + r.rental_count, 0);
        const tDays = costReport.reduce((s, r) => s + r.total_days, 0);

        return (
            <div className="space-y-6">
                <div className="flex justify-between items-center">
                    <h2 className="text-lg font-bold text-slate-800">Rental & Cost Tracking</h2>
                    <button onClick={() => { setFormData({}); setIsRentalModalOpen(true); }} className="px-5 py-2.5 bg-purple-500 text-white rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-purple-600 transition-all shadow-lg shadow-purple-500/20">
                        Add Rental
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {[
                        { title: "Total Rental Cost", value: `₹${tCost.toLocaleString()}`, sub: "All time", accent: "text-purple-600" },
                        { title: "Rental Count", value: tCount.toString(), sub: "Contracts executed", accent: "text-blue-500" },
                        { title: "Total Days", value: tDays.toString(), sub: "Days rented out", accent: "text-emerald-500" },
                        { title: "Avg Rev/Day", value: `₹${tDays > 0 ? Math.round(tCost / tDays).toLocaleString() : 0}`, sub: "Across fleet", accent: "text-amber-500" }
                    ].map((s) => (
                        <div key={s.title} className="bg-white rounded-xl p-5 shadow-sm border border-slate-100 transition-all cursor-default group">
                            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">{s.title}</p>
                            <p className={`text-2xl font-bold ${s.accent}`}>{s.value}</p>
                            <p className="text-[10px] text-slate-400 mt-1.5 font-medium">{s.sub}</p>
                        </div>
                    ))}
                </div>

                <div className="space-y-6">
                    {/* All Rental History Container */}
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col min-h-[400px]">
                        <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-3 relative z-20 rounded-t-2xl">
                            <h3 className="font-bold text-sm text-slate-800">
                                All Rental History
                            </h3>
                            <div className="flex items-center gap-2.5">
                                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap">Select Equipment</span>
                                <div className="w-64 sm:w-72">
                                    <CustomSelect
                                        value={selectedEquipment?.id ? String(selectedEquipment.id) : "all"}
                                        onChange={(val) => {
                                            if (!val || val === "all") {
                                                setSelectedEquipment(null);
                                            } else {
                                                const eq = equipmentList.find(item => item.id === Number(val));
                                                if (eq) setSelectedEquipment(eq);
                                            }
                                            setRentalCurrentPage(1);
                                        }}
                                        options={[
                                            { id: "all", label: "All Equipment", searchKey: "all equipment" },
                                            ...modalEquipmentList.map(eq => ({
                                                id: String(eq.id),
                                                label: `${eq.equipment_code} - ${eq.equipment_name}`,
                                                searchKey: `${eq.equipment_code} ${eq.equipment_name}`
                                            }))
                                        ]}
                                        placeholder="All Equipment"
                                        searchable={true}
                                        placement="bottom"
                                        maxHeight="max-h-64"
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="overflow-auto flex-1">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-slate-100 sticky top-0 z-10 font-bold text-slate-800 text-xs uppercase tracking-wider border-b border-slate-200 shadow-sm">
                                    <tr>
                                        <th className="px-6 py-4 whitespace-nowrap border-b border-slate-200">Equipment</th>
                                        <th className="px-6 py-4 whitespace-nowrap border-b border-slate-200">Start Date</th>
                                        <th className="px-6 py-4 whitespace-nowrap border-b border-slate-200">End Date</th>
                                        <th className="px-6 py-4 whitespace-nowrap border-b border-slate-200">Rental Cost</th>
                                        <th className="px-6 py-4 whitespace-nowrap border-b border-slate-200">Per Day Cost</th>
                                        <th className="px-6 py-4 whitespace-nowrap border-b border-slate-200">Client Name</th>
                                        <th className="px-6 py-4 whitespace-nowrap border-b border-slate-200">Notes</th>
                                        <th className="px-6 py-4 whitespace-nowrap border-b border-slate-200">Status</th>
                                        <th className="px-6 py-4 whitespace-nowrap border-b border-slate-200 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {paginatedAllRentals.length > 0 ? paginatedAllRentals.map(log => {
                                        const eq = equipmentList.find(e => Number(e.id) === Number(log.equipment_id));
                                        return (
                                            <tr key={`${log.equipment_id}-${log.id}`} className="hover:bg-slate-50 transition-colors">
                                                <td className="px-6 py-3 font-bold text-slate-800">{(log as any).equipment_name || (log as any).equipment?.equipment_name || eq?.equipment_name || eq?.equipment_code || `EQ-${log.equipment_id}`}</td>
                                                <td className="px-6 py-3 text-slate-900">{log.start_date}</td>
                                                <td className="px-6 py-3 text-slate-900">{log.end_date}</td>
                                                <td className="px-6 py-3 font-bold text-purple-600">₹{log.rental_cost?.toLocaleString()}</td>
                                                <td className="px-6 py-3 font-bold text-emerald-600">{log.per_day_cost ? `₹${log.per_day_cost.toLocaleString()}` : '-'}</td>
                                                <td className="px-6 py-3 font-bold text-slate-900">{log.client_name}</td>
                                                <td className="px-6 py-3 text-slate-500 max-w-[150px] truncate" title={log.notes}>{log.notes || '-'}</td>
                                                <td className="px-6 py-3">
                                                    <span className={`px-2.5 py-1 text-[10px] font-bold rounded-lg uppercase tracking-wider ${log.status === 'ACTIVE' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>{log.status || 'COMPLETED'}</span>
                                                </td>
                                                <td className="px-6 py-3 whitespace-nowrap text-right">
                                                    <div className="flex items-center justify-end gap-1">
                                                        <button onClick={async () => {
                                                            const rentalDetails = await equipmentService.getRental(log.id);
                                                            setRentalToView(rentalDetails);
                                                            setIsRentalViewModalOpen(true);
                                                        }} className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded" title="View">
                                                            <Eye className="w-4 h-4" />
                                                        </button>
                                                        <button onClick={() => handleCompleteRental(log.id, log.equipment_id || selectedEquipment?.id || 0)} disabled={log.status === 'COMPLETED'} className={`p-1.5 rounded ${log.status === 'COMPLETED' ? 'text-slate-300 cursor-not-allowed' : 'text-emerald-500 hover:text-white hover:bg-emerald-500'}`} title="Mark as Completed">
                                                            <Check className="w-4 h-4" />
                                                        </button>
                                                        <button onClick={() => { setFormData({ ...log, equipment_id: log.equipment_id || selectedEquipment?.id }); setIsRentalModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded" title="Edit">
                                                            <Edit2 className="w-4 h-4" />
                                                        </button>
                                                        <button onClick={() => {
                                                            setRentalToDelete({ id: log.id, equipment_id: log.equipment_id || selectedEquipment?.id || 0 });
                                                            setIsRentalDeleteModalOpen(true);
                                                        }} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded" title="Delete">
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    }) : <tr><td colSpan={7} className="px-6 py-20 text-center text-slate-400">No rental records found in history</td></tr>}
                                </tbody>
                            </table>
                        </div>
                        {/* Pagination for All Rentals */}
                        <Pagination
                            totalItems={filteredAllRentals.length}
                            itemsPerPage={rentalItemsPerPage}
                            currentPage={rentalCurrentPage}
                            onPageChange={setRentalCurrentPage}
                            onItemsPerPageChange={setRentalItemsPerPage}
                        />
                    </div>
                </div>
            </div>
        );
    };

    const renderReports = () => {
        const paginatedUtilization = utilizationReport.slice((utilizationPage - 1) * utilizationItemsPerPage, utilizationPage * utilizationItemsPerPage);
        const paginatedCost = costReport.slice((costPage - 1) * costItemsPerPage, costPage * costItemsPerPage);
        const paginatedUsage = usageReport.slice((usagePage - 1) * usageItemsPerPage, usagePage * usageItemsPerPage);

        return (
            <div className="space-y-6">
                <div className="flex justify-between items-center">
                    <h2 className="text-lg font-bold text-slate-800">Intelligence & Export</h2>
                    <div className="flex gap-3">
                        <button onClick={async () => { toast.loading("Generating PDF...", { id: 'pdf' }); try { await equipmentService.exportPdf(selectedProjectId || undefined); toast.success("PDF downloaded!", { id: 'pdf' }); } catch (e) { toast.error("Failed to generate PDF", { id: 'pdf' }); } }} className="px-4 py-2 bg-white border border-slate-200 text-slate-900 rounded-lg text-sm font-bold flex items-center gap-2 hover:bg-slate-50 shadow-sm">
                            <FileText className="w-4 h-4 text-red-600" /> Export PDF
                        </button>
                        <button onClick={async () => { toast.loading("Generating Excel...", { id: 'xl' }); try { await equipmentService.exportExcel(selectedProjectId || undefined); toast.success("Excel downloaded!", { id: 'xl' }); } catch (e) { toast.error("Failed to generate Excel", { id: 'xl' }); } }} className="px-4 py-2 bg-white border border-slate-200 text-slate-900 rounded-lg text-sm font-bold flex items-center gap-2 hover:bg-slate-50 shadow-sm">
                            <Download className="w-4 h-4 text-emerald-500" /> Export Excel
                        </button>
                    </div>
                </div>

                {/* API Data Tables will follow here (they are already added below this block) */}

                {/* API Data Tables */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                        <h3 className="font-bold text-sm text-slate-800">Utilization Report</h3>
                    </div>
                    <div className="overflow-auto max-h-[300px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-100 sticky top-0 z-10 font-bold text-slate-800 text-xs uppercase tracking-wider border-b border-slate-200">
                                <tr>
                                    <th className="p-4 font-bold text-slate-800">Equipment</th>
                                    <th className="p-4 font-bold text-slate-800">Total Hrs</th>
                                    <th className="p-4 font-bold text-slate-800">Utilization Rate</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedUtilization.length > 0 ? paginatedUtilization.map((r: any) => (
                                    <tr key={r.equipment_id} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-900">{equipmentList.find(e => e.id === r.equipment_id)?.equipment_name || r.equipment_code}</td>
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
                        itemsPerPage={utilizationItemsPerPage}
                        currentPage={utilizationPage}
                        onPageChange={setUtilizationPage}
                        onItemsPerPageChange={setUtilizationItemsPerPage}
                    />
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm text-slate-800">Cost Report</h3>
                        <div className="flex items-center gap-2">
                            <input type="date" value={costDateFrom} onChange={e => setCostDateFrom(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary" title="Start Date" />
                            <span className="text-xs text-slate-500">to</span>
                            <input type="date" value={costDateTo} onChange={e => setCostDateTo(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary" title="End Date" />
                            <button onClick={() => { setAppliedCostDateFrom(costDateFrom); setAppliedCostDateTo(costDateTo); }} className="px-3 py-1.5 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors">Apply</button>
                        </div>
                    </div>
                    <div className="overflow-auto max-h-[300px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-100 sticky top-0 z-10 font-bold text-slate-800 text-xs uppercase tracking-wider border-b border-slate-200">
                                <tr>
                                    <th className="p-4 font-bold text-slate-800">Equipment</th>
                                    <th className="p-4 font-bold text-slate-800">Total Cost</th>
                                    <th className="p-4 font-bold text-slate-800">Rentals</th>
                                    <th className="p-4 font-bold text-slate-800">Avg Cost</th>
                                    <th className="p-4 font-bold text-slate-800">Total Days</th>
                                    <th className="p-4 font-bold text-slate-800">Rev/Day</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedCost.length > 0 ? paginatedCost.map((c: any) => (
                                    <tr key={c.equipment_id} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-900">{equipmentList.find(e => e.id === c.equipment_id)?.equipment_name || c.equipment_code}</td>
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
                        itemsPerPage={costItemsPerPage}
                        currentPage={costPage}
                        onPageChange={setCostPage}
                        onItemsPerPageChange={setCostItemsPerPage}
                    />
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm text-slate-800">Usage Report</h3>
                        <div className="flex items-center gap-2">
                            <input type="date" value={usageDateFrom} onChange={e => setUsageDateFrom(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary" title="Start Date" />
                            <span className="text-xs text-slate-500">to</span>
                            <input type="date" value={usageDateTo} onChange={e => setUsageDateTo(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary" title="End Date" />
                            <button onClick={() => { setAppliedUsageDateFrom(usageDateFrom); setAppliedUsageDateTo(usageDateTo); }} className="px-3 py-1.5 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors">Apply</button>
                        </div>
                    </div>
                    <div className="overflow-auto max-h-[300px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-100 sticky top-0 font-bold text-slate-800 text-xs uppercase tracking-wider border-b border-slate-200">
                                <tr>
                                    <th className="p-4 font-bold text-slate-800">Equipment</th>
                                    <th className="p-4 font-bold text-slate-800">Total Hrs</th>
                                    <th className="p-4 font-bold text-slate-800">Total Fuel</th>
                                    <th className="p-4 font-bold text-slate-800">Avg Hrs</th>
                                    <th className="p-4 font-bold text-slate-800">Entries</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedUsage.length > 0 ? paginatedUsage.map((u: any) => (
                                    <tr key={u.equipment_id} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-900">{equipmentList.find(e => e.id === u.equipment_id)?.equipment_name || u.equipment_code}</td>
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
                        itemsPerPage={usageItemsPerPage}
                        currentPage={usagePage}
                        onPageChange={setUsagePage}
                        onItemsPerPageChange={setUsageItemsPerPage}
                    />
                </div>



            </div>
        );
    };

    const renderProjectReport = () => {
        const paginatedPurchase = purchaseReport.slice((purchasePage - 1) * purchaseItemsPerPage, purchasePage * purchaseItemsPerPage);
        const paginatedAvailability = availabilityReportList.slice((availabilityPage - 1) * availabilityItemsPerPage, availabilityPage * availabilityItemsPerPage);

        return (
            <div className="space-y-6">
                <div className="flex justify-between items-center">
                    <h2 className="text-lg font-bold text-slate-800">Project Specific Reports</h2>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm text-slate-800">Purchase Report</h3>
                        <div className="flex items-center gap-2">
                            <select value={purchaseType} onChange={e => setPurchaseType(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary">
                                <option value="">All Types</option>
                                <option value="NEW">NEW</option>
                                <option value="USED">USED</option>
                            </select>
                            <button onClick={() => { setAppliedPurchaseType(purchaseType); setRefreshTrigger(prev => prev + 1); }} className="px-3 py-1.5 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors">Apply</button>
                        </div>
                    </div>
                    <div className="overflow-auto max-h-[300px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-100 sticky top-0 z-10 font-bold text-slate-800 text-xs uppercase tracking-wider border-b border-slate-200">
                                <tr>
                                    <th className="p-4 font-bold text-slate-800">Equipment</th>
                                    <th className="p-4 font-bold text-slate-800">Purchase Count</th>
                                    <th className="p-4 font-bold text-slate-800 text-center">Quantity</th>
                                    <th className="p-4 font-bold text-slate-800">Cost</th>
                                    <th className="p-4 font-bold text-slate-800">Type</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedPurchase.length > 0 ? paginatedPurchase.map((p: any, i) => {
                                    const pType = String(p.purchase_type || '-').toUpperCase();
                                    const typeBadgeClass =
                                        pType === 'NEW' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' :
                                        pType === 'RENT' ? 'bg-blue-100 text-blue-700 border-blue-200' :
                                        pType === 'USED' ? 'bg-amber-100 text-amber-700 border-amber-200' :
                                        pType === 'SPARE_PART' ? 'bg-purple-100 text-purple-700 border-purple-200' :
                                        'bg-slate-100 text-slate-700 border-slate-200';
                                    return (
                                        <tr key={i} className="hover:bg-slate-50">
                                            <td className="p-4 font-bold text-slate-900">{p.asset_name}</td>
                                            <td className="p-4">{p.purchase_count}</td>
                                            <td className="p-4 text-center">{p.total_quantity}</td>
                                            <td className="p-4">₹{p.total_purchase_amount?.toLocaleString()}</td>
                                            <td className="p-4">
                                                <span className={`inline-block px-2.5 py-1 text-[10px] font-bold rounded-lg uppercase tracking-wider border ${typeBadgeClass}`}>
                                                    {pType}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                }) : <tr><td colSpan={5} className="p-8 text-center text-slate-400">No purchase data</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    <Pagination
                        totalItems={purchaseReport.length}
                        itemsPerPage={purchaseItemsPerPage}
                        currentPage={purchasePage}
                        onPageChange={setPurchasePage}
                        onItemsPerPageChange={setPurchaseItemsPerPage}
                    />
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm text-slate-800">Availability Report</h3>
                        <div className="flex items-center gap-2">
                            <select value={isAvailableFilter} onChange={e => setIsAvailableFilter(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1 outline-none focus:border-primary">
                                <option value="">All</option>
                                <option value="true">Available</option>
                                <option value="false">Not Available</option>
                            </select>
                            <button onClick={() => { setAppliedIsAvailableFilter(isAvailableFilter); setRefreshTrigger(prev => prev + 1); }} className="px-3 py-1.5 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors">Apply</button>
                        </div>
                    </div>
                    <div className="overflow-auto max-h-[300px]">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-slate-100 sticky top-0 z-10 font-bold text-slate-800 text-xs uppercase tracking-wider border-b border-slate-200">
                                <tr>
                                    <th className="p-4 font-bold text-slate-800">Equipment</th>
                                    <th className="p-4 font-bold text-slate-800">Status</th>
                                    <th className="p-4 font-bold text-slate-800">Project Name</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedAvailability.length > 0 ? paginatedAvailability.map((a: any, i) => (
                                    <tr key={i} className="hover:bg-slate-50">
                                        <td className="p-4 font-bold text-slate-900">{a.equipment_name || a.equipment_code}</td>
                                        <td className="p-4">
                                            <span className={`px-2.5 py-1 text-[10px] font-bold rounded-lg uppercase tracking-wider ${a.is_available ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                                {a.is_available ? "AVAILABLE" : "NOT AVAILABLE"}
                                            </span>
                                        </td>
                                        <td className="p-4">{a.project_id ? (projects.find(p => Number(p.id) === Number(a.project_id))?.project_name || projects.find(p => Number(p.id) === Number(a.project_id))?.name || a.project_id) : '-'}</td>
                                    </tr>
                                )) : <tr><td colSpan={3} className="p-8 text-center text-slate-400">No availability data</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    <Pagination
                        totalItems={availabilityReportList.length}
                        itemsPerPage={availabilityItemsPerPage}
                        currentPage={availabilityPage}
                        onPageChange={setAvailabilityPage}
                        onItemsPerPageChange={setAvailabilityItemsPerPage}
                    />
                </div>
            </div>
        );
    };

    const renderPurchase = () => {
        let filteredPurchase = purchaseList;
        if (appliedPurchaseListType) {
            filteredPurchase = filteredPurchase.filter(p => p.purchase_type === appliedPurchaseListType);
        }
        if (appliedPurchaseListDateFrom) {
            filteredPurchase = filteredPurchase.filter(p => new Date(p.purchase_date) >= new Date(appliedPurchaseListDateFrom));
        }
        if (appliedPurchaseListDateTo) {
            filteredPurchase = filteredPurchase.filter(p => new Date(p.purchase_date) <= new Date(appliedPurchaseListDateTo));
        }

        const paginatedPurchase = filteredPurchase.slice((purchasePage - 1) * purchaseItemsPerPage, purchasePage * purchaseItemsPerPage);
        return (
            <div className="space-y-4 h-full flex flex-col">
                <div className="flex justify-between items-center">
                    <h2 className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em]">Equipment Purchase Tracker</h2>
                    <button onClick={() => { setCreatePurchaseForm({}); setIsCreatePurchaseModalOpen(true); }} className="px-5 py-2.5 bg-emerald-500 text-white rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20">
                        Create Purchase
                    </button>
                </div>
                <div className="flex flex-col flex-1 bg-white rounded-2xl shadow-sm border border-slate-200">
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
                        <h3 className="font-bold text-sm text-slate-800">Purchase History</h3>
                        <div className="flex items-center gap-2 flex-wrap">
                            <select value={purchaseListType} onChange={e => {
                                setPurchaseListType(e.target.value);
                                setAppliedPurchaseListType(e.target.value);
                            }} className="border border-slate-200 rounded-lg text-xs px-2 py-1.5 outline-none focus:border-primary">
                                <option value="">All Types</option>
                                <option value="NEW">NEW</option>
                                <option value="USED">USED</option>
                            </select>
                            <input type="date" value={purchaseListDateFrom} onChange={e => setPurchaseListDateFrom(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1.5 outline-none focus:border-primary" title="From Date" />
                            <span className="text-xs text-slate-500">to</span>
                            <input type="date" value={purchaseListDateTo} onChange={e => setPurchaseListDateTo(e.target.value)} className="border border-slate-200 rounded-lg text-xs px-2 py-1.5 outline-none focus:border-primary" title="To Date" />
                            <button onClick={() => {
                                setAppliedPurchaseListType(purchaseListType);
                                setAppliedPurchaseListDateFrom(purchaseListDateFrom);
                                setAppliedPurchaseListDateTo(purchaseListDateTo);
                                setRefreshTrigger(prev => prev + 1);
                            }} className="px-3 py-1.5 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors">Apply</button>
                        </div>
                    </div>
                    <div className="flex-1 overflow-auto">
                        <table className="w-full text-left min-w-[800px]">
                            <thead className="bg-slate-100 sticky top-0 z-10 text-xs uppercase font-bold text-slate-800 tracking-wider border-b border-slate-200">
                                <tr>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Project</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">BOQ Item</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Type</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Asset Name</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Purchase Date</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Vendor</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Invoice Number</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Quantity</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Unit Price</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Total Amount</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Warranty End Date</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Notes</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200">Created At</th>
                                    <th className="px-6 py-4 font-bold text-slate-800 border-b border-slate-200 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {paginatedPurchase.map(item => (
                                    <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                                        <td className="px-6 py-3 text-sm text-slate-900">{item.project_name || projects.find(p => Number(p.id) === Number(item.project_id))?.project_name || projects.find(p => Number(p.id) === Number(item.project_id))?.name || '-'}</td>
                                        <td className="px-6 py-3 text-sm text-slate-900">{item.boq_item_name || (item as any).boq_name || (item as any).boq_item?.item_name || (item as any).boq_item?.name || (item.boq_item_id ? boqNamesMap[Number(item.boq_item_id)] : undefined) || boqsList.find(b => Number(b.id) === Number(item.boq_item_id) || Number((b as any).boq_item_id) === Number(item.boq_item_id))?.item_name || boqsList.find(b => Number(b.id) === Number(item.boq_item_id) || Number((b as any).boq_item_id) === Number(item.boq_item_id))?.name || '-'}</td>
                                        <td className="px-6 py-3 text-xs font-bold text-slate-900">{item.purchase_type}</td>
                                        <td className="px-6 py-3 font-bold text-sm text-slate-800">{item.asset_name}</td>
                                        <td className="px-6 py-3 text-sm text-slate-500">{item.purchase_date}</td>
                                        <td className="px-6 py-3 text-sm text-slate-900">{item.vendor_name}</td>
                                        <td className="px-6 py-3 text-sm text-slate-500">{String(item.invoice_number)}</td>
                                        <td className="px-6 py-3 text-sm text-slate-900">{item.quantity}</td>
                                        <td className="px-6 py-3 text-sm font-bold text-slate-900">₹{item.unit_price?.toLocaleString()}</td>
                                        <td className="px-6 py-3 text-sm font-bold text-slate-900">₹{item.total_amount?.toLocaleString()}</td>
                                        <td className="px-6 py-3 text-sm text-slate-500">{item.warranty_end_date}</td>
                                        <td className="px-6 py-3 text-sm text-slate-500 max-w-[150px] truncate" title={item.notes}>{item.notes}</td>
                                        <td className="px-6 py-3 text-sm text-slate-500 whitespace-nowrap">{item.created_at ? new Date(item.created_at).toLocaleString() : ''}</td>
                                        <td className="px-6 py-3 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                <button
                                                    onClick={async () => {
                                                        try {
                                                            const p = await equipmentService.getPurchase(item.id);
                                                            setViewPurchaseData(p);
                                                            setIsViewPurchaseModalOpen(true);
                                                        } catch (e) {
                                                            toast.error('Failed to load purchase details');
                                                        }
                                                    }}
                                                    className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
                                                    title="View"
                                                >
                                                    <Eye className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={async () => {
                                                        try {
                                                            const p = await equipmentService.getPurchase(item.id);
                                                            setCreatePurchaseForm(p);
                                                            setIsCreatePurchaseModalOpen(true);
                                                        } catch (e) {
                                                            toast.error('Failed to load purchase details');
                                                        }
                                                    }}
                                                    className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition-colors"
                                                    title="Edit"
                                                >
                                                    <Edit2 className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        setPurchaseToDelete(item.id);
                                                        setIsDeletePurchaseModalOpen(true);
                                                    }}
                                                    className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                    title="Delete"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={async () => {
                                                        const eq = equipmentList.find(e => e.id === item.asset_id);
                                                        if (eq) setSelectedEquipment(eq);
                                                        try {
                                                            const hist = await equipmentService.getEquipmentPurchaseHistory(item.asset_id);
                                                            setPurchaseHistoryData(hist);
                                                            setIsPurchaseHistoryModalOpen(true);
                                                        } catch (e) {
                                                            toast.error("Failed to load purchase history");
                                                        }
                                                    }}
                                                    className="p-1.5 text-slate-400 hover:text-emerald-500 hover:bg-emerald-50 rounded-lg transition-colors"
                                                    title="View History"
                                                >
                                                    <History className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {filteredPurchase.length === 0 && (
                                    <tr><td colSpan={14} className="px-6 py-20 text-center text-slate-400">No purchases found</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    <Pagination
                        totalItems={filteredPurchase.length}
                        itemsPerPage={purchaseItemsPerPage}
                        currentPage={purchasePage}
                        onPageChange={setPurchasePage}
                        onItemsPerPageChange={setPurchaseItemsPerPage}
                    />
                </div>
            </div>
        );
    };

    return (
        <>
            
            <Navbar title="Machinery & Equipment" breadcrumb={["Engineer", "Machinery", activeTab]} />

            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
                {/* ─── Main Header ─── */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8 w-full">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                            Machinery & Equipment
                        </h1>
                        <p className="text-slate-500 text-sm">
                            Complete lifecycle tracking — allocation, usage, maintenance, cost
                        </p>
                    </div>
                    {activeTab !== "Reports" && (
                        <div className="flex items-center gap-2 bg-white px-3 py-1.5 border border-slate-200 rounded-xl shadow-sm relative z-30">
                            <span className="text-xs font-bold text-slate-500 uppercase whitespace-nowrap">Active Project:</span>
                            <div className="w-56">
                                <CustomSelect
                                    value={selectedProjectId || ""}
                                    onChange={(val) => {
                                        const newProjectId = val ? Number(val) : null;
                                        setSelectedProjectId(newProjectId);
                                        if (newProjectId) {
                                            try {
                                                const userStr = localStorage.getItem("infrapilot_user");
                                                if (userStr) {
                                                    const parsed = JSON.parse(userStr);
                                                    const selectedProjObj = projects.find(p => Number(p.id) === newProjectId);
                                                    parsed.project_id = newProjectId;
                                                    parsed.project_name = selectedProjObj ? (selectedProjObj.project_name || selectedProjObj.name) : `Project #${newProjectId}`;
                                                    localStorage.setItem("infrapilot_user", JSON.stringify(parsed));
                                                }
                                            } catch (e) {
                                                console.error("Error updating local storage project", e);
                                            }
                                        }
                                        setRefreshTrigger(prev => prev + 1);
                                    }}
                                    options={[
                                        { id: "", label: "All Projects" },
                                        ...projects.map(p => ({
                                            id: p.id,
                                            label: p.project_name || p.name || `Project ${p.id}`
                                        }))
                                    ]}
                                    placeholder="All Projects"
                                    searchable={projects.length > 5}
                                    maxHeight="max-h-48"
                                />
                            </div>
                        </div>
                    )}
                </div>

                {/* ─── Tab Bar ─── */}
                <div className="mb-8 overflow-x-auto scrollbar-none">
                    <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm w-fit">
                        {TABS.map((tab) => (
                            <button
                                key={tab}
                                onClick={() => {
                                    setActiveTab(tab);
                                    if (tab === "Rental") setSelectedEquipment(null);
                                }}
                                className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === tab ? "bg-slate-100 text-slate-800 shadow-sm" : "text-slate-500 hover:bg-slate-50"}`}
                            >
                                {tab}
                            </button>
                        ))}
                    </div>
                </div>

                {/* ─── Main Content ─── */}
                <div className="w-full">
                    {isLoading && equipmentList.length === 0 ? (
                        <div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div></div>
                    ) : (
                        <>
                            {activeTab === "Dashboard" && renderDashboard()}
                            {activeTab === "Machinery & Equipment List" && renderEquipmentList()}
                            {activeTab === "Usage" && renderUsage()}
                            {activeTab === "Transfer Equipment" && renderTransfer()}
                            {activeTab === "Maintenance" && renderMaintenance()}
                            {activeTab === "Rental" && renderRental()}
                            {activeTab === "Purchase" && renderPurchase()}
                            {activeTab === "Reports" && renderReports()}
                            {activeTab === "Project Report" && renderProjectReport()}
                        </>
                    )}
                </div>
            </PageTransition>

            {/* ─── Modals ────────────────────────────────────────────────────────── */}

            {/* 1 & 2. Add/Edit Equipment */}
            <EquipmentFormModal
                isOpen={isEquipmentModalOpen}
                onClose={() => { setFormNotification(null); setFormData({}); setIsEquipmentModalOpen(false); }}
                onSave={handleSaveEquipmentModal}
                initialData={formData}
                selectedProjectId={selectedProjectId}
            />

            {/* 3. View Detail */}
            <Modal isOpen={isViewModalOpen} onClose={() => setIsViewModalOpen(false)} title="Equipment Details" maxWidth="max-w-xl">
                {selectedEquipment && (
                    <div className="p-6 font-inter">
                        <div className={`rounded-2xl p-6 mb-6 text-white shadow-lg relative overflow-hidden ${conditionColors[String(selectedEquipment.condition || '').toUpperCase()]?.split(' ')[0] || 'bg-primary'}`}>
                            <div className="relative z-10">
                                <div className="flex items-center gap-3 mb-1">
                                    <h3 className="text-2xl font-bold tracking-tight">{selectedEquipment.equipment_name}</h3>
                                    <span className="px-2 py-0.5 bg-white/20 rounded text-[10px] font-bold uppercase tracking-widest">{selectedEquipment.equipment_code}</span>
                                </div>
                                <span className="inline-block px-2.5 py-1 bg-white/20 rounded-lg text-[10px] font-bold uppercase tracking-widest mt-2">
                                    Condition: {conditionDisplay[String(selectedEquipment.condition || '').toUpperCase()] || selectedEquipment.condition}
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-6 p-4 bg-slate-50 rounded-xl border border-slate-100 mb-4">
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Operator</p><p className="text-sm font-bold text-slate-800">{selectedEquipment.operator_name}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Project</p><p className="text-sm font-bold text-slate-800 font-mono">
                                {selectedEquipment.project_id ? (projects.find(p => Number(p.id) === Number(selectedEquipment.project_id))?.project_name || projects.find(p => Number(p.id) === Number(selectedEquipment.project_id))?.name || `PRJ-${selectedEquipment.project_id}`) : 'Not Allocated'}
                            </p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Working Hours</p><p className="text-sm font-bold text-slate-800">
                                {viewEquipmentUsage?.working_hours !== undefined && viewEquipmentUsage?.working_hours !== null
                                    ? `${viewEquipmentUsage.working_hours} hrs`
                                    : usageMap[selectedEquipment.id]?.latestHours !== undefined && usageMap[selectedEquipment.id]?.latestHours !== null
                                        ? `${usageMap[selectedEquipment.id].latestHours} hrs`
                                        : (selectedEquipment as any).working_hours !== undefined && (selectedEquipment as any).working_hours !== null
                                            ? `${(selectedEquipment as any).working_hours} hrs`
                                            : 'N/A'}
                            </p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Fuel Used</p><p className="text-sm font-bold text-blue-600">
                                {viewEquipmentUsage?.fuel_used !== undefined && viewEquipmentUsage?.fuel_used !== null
                                    ? `${viewEquipmentUsage.fuel_used} L`
                                    : usageMap[selectedEquipment.id]?.fuelUsed !== undefined && usageMap[selectedEquipment.id]?.fuelUsed !== null
                                        ? `${usageMap[selectedEquipment.id].fuelUsed} L`
                                        : (selectedEquipment as any).fuel_used !== undefined && (selectedEquipment as any).fuel_used !== null
                                            ? `${(selectedEquipment as any).fuel_used} L`
                                            : 'N/A'}
                            </p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Rental Cost</p><p className="text-sm font-bold text-purple-600">₹{selectedEquipment.rental_cost.toLocaleString()} <span className="text-xs text-slate-500 font-normal">{getEquipmentCostUnitLabel(selectedEquipment.cost_unit || (selectedEquipment as any).unit)}</span></p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Maintenance Date</p><p className="text-sm font-bold text-slate-800">{selectedEquipment.maintenance_date}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Created At</p><p className="text-sm font-bold text-slate-800">{selectedEquipment.created_at ? new Date(selectedEquipment.created_at).toLocaleString() : 'N/A'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Updated At</p><p className="text-sm font-bold text-slate-800">{selectedEquipment.updated_at ? new Date(selectedEquipment.updated_at).toLocaleString() : 'N/A'}</p></div>
                        </div>

                        <div className="p-4 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-between mb-6">
                            <div>
                                <p className="text-[10px] font-bold text-blue-400 uppercase tracking-widest mb-0.5">Allocation Status</p>
                                <p className="text-sm font-bold text-blue-900">
                                    {allocationStatus.allocated
                                        ? `Allocated to ${projects.find(p => Number(p.id) === Number(allocationStatus.project_id))?.project_name || projects.find(p => Number(p.id) === Number(allocationStatus.project_id))?.name || `Project ${allocationStatus.project_id}`}`
                                        : 'Available in Yard'}
                                </p>
                            </div>
                            {allocationStatus.allocated ? <Link2 className="w-5 h-5 text-blue-500" /> : <ShieldCheck className="w-5 h-5 text-emerald-500" />}
                        </div>

                        <div>
                            <button
                                onClick={() => setIsViewModalOpen(false)}
                                className={`w-full py-3.5 text-white rounded-xl text-xs font-bold transition-all shadow-xl active:scale-95 font-inter ${conditionCloseColors[String(selectedEquipment.condition || '').toUpperCase()] || 'bg-primary hover:bg-blue-600 shadow-primary/20'}`}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* 4. Allocate Equipment */}
            <Modal isOpen={isAllocateModalOpen} onClose={closeAllocateModal} title="Allocate Equipment" maxWidth="max-w-md">
                <div className="p-6 font-inter">
                    <form onSubmit={handleAllocate} noValidate className="space-y-5">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">EQUIPMENT NAME <span className="text-red-600">*</span></label>
                            <input type="text" readOnly value={selectedEquipment?.equipment_name || ''} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none text-slate-500 font-medium cursor-not-allowed" />
                        </div>
                        <div className="relative z-20">
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">TARGET PROJECT <span className="text-red-600">*</span></label>
                            <CustomSelect
                                value={formData.project_id ? String(formData.project_id) : ""}
                                onChange={(val) => {
                                    setFormData({ ...formData, project_id: val ? Number(val) : undefined });
                                    clearFormErrorField('TARGET PROJECT', !!val);
                                }}
                                options={projects.map(p => ({
                                    id: String(p.id),
                                    label: p.project_name || p.name || `Project #${p.id}`
                                }))}
                                placeholder="-- Select project to allocate --"
                                maxHeight="max-h-48"
                                searchable={projects.length > 5}
                                error={Boolean(getFieldError('TARGET PROJECT', ''))}
                            />
                            {getFieldError('TARGET PROJECT', 'Target Project is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('TARGET PROJECT', 'Target Project is required')}</p>}
                        </div>
                        <div className="flex justify-end gap-3 mt-8">
                            {allocationStatus.allocated ? (
                                <>
                                    <button type="button" onClick={closeAllocateModal} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                                    <button type="button" onClick={handleDeallocate} className="px-8 py-2.5 bg-rose-500 text-white text-sm font-bold rounded-xl shadow-lg shadow-rose-500/20 hover:bg-rose-600 transition-all flex items-center gap-2 active:scale-95">Deallocate</button>
                                </>
                            ) : (
                                <>
                                    <button type="button" onClick={closeAllocateModal} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                                    <button type="submit" className="px-8 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all flex items-center gap-2 active:scale-95">Allocate</button>
                                </>
                            )}
                        </div>
                    </form>
                </div>
            </Modal>

            {/* 5. Log Usage */}
            <Modal isOpen={isUsageModalOpen} onClose={closeUsageModal} title={formData.usage_id ? "Edit Usage" : "Log Equipment Usage"} maxWidth="max-w-md">
                <form onSubmit={handleSaveUsage} noValidate className="p-6 font-inter space-y-4">
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">EQUIPMENT <span className="text-red-600">*</span></label>
                        <CustomSelect
                            value={formData.equipment_id ? String(formData.equipment_id) : ""}
                            onChange={(val) => {
                                const numVal = val ? Number(val) : undefined;
                                setFormData({ ...formData, equipment_id: numVal });
                                clearFormErrorField('EQUIPMENT', !!numVal);
                            }}
                            options={[
                                { id: "", label: "-- Choose equipment --" },
                                ...modalEquipmentList.map(eq => ({
                                    id: String(eq.id),
                                    label: `${eq.equipment_name} (${eq.equipment_code})`
                                }))
                            ]}
                            placeholder="-- Choose equipment --"
                            searchable={modalEquipmentList.length > 5}
                            portal
                            maxHeight="max-h-48"
                            error={Boolean(getFieldError('EQUIPMENT', ''))}
                        />
                        {getFieldError('EQUIPMENT', 'Equipment is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('EQUIPMENT', 'Equipment is required')}</p>}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Working Hours <span className="text-red-600">*</span></label>
                            <input type="number" min="0" required value={formData.working_hours ?? ''} onChange={(e) => { const raw = e.target.value; setFormData({ ...formData, working_hours: raw === '' ? '' : Number(raw) }); clearFormErrorField('WORKING HOURS', raw !== '' && Number(raw) >= 0); }} className={`w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary ${getFieldError('WORKING HOURS', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                            {getFieldError('WORKING HOURS', 'Working Hours is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('WORKING HOURS', 'Working Hours is required')}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Fuel Used (L) <span className="text-red-600">*</span></label>
                            <input type="number" min="0" required value={formData.fuel_used ?? ''} onChange={(e) => { const raw = e.target.value; setFormData({ ...formData, fuel_used: raw === '' ? '' : Number(raw) }); clearFormErrorField('FUEL USED (L)', raw !== '' && Number(raw) >= 0); }} className={`w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary ${getFieldError('FUEL USED (L)', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                            {getFieldError('FUEL USED (L)', 'Fuel Used is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('FUEL USED (L)', 'Fuel Used is required')}</p>}
                        </div>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Usage Date <span className="text-red-600">*</span></label>
                        <input type="date" required max={new Date().toISOString().split('T')[0]} value={formData.usage_date ?? new Date().toISOString().split('T')[0]} onChange={(e) => { const todayStr = new Date().toISOString().split('T')[0]; setFormData({ ...formData, usage_date: e.target.value }); clearFormErrorField('USAGE DATE', !!e.target.value && e.target.value <= todayStr); }} className={`w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary ${getFieldError('USAGE DATE', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                        {getFieldError('USAGE DATE', 'Usage Date is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('USAGE DATE', 'Usage Date is required')}</p>}
                    </div>
                    <div className="relative z-30">
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">BOQ Item (Optional)</label>
                        <CustomSelect
                            value={formData.boq_item_id ? String(formData.boq_item_id) : ""}
                            onChange={(val) => setFormData({ ...formData, boq_item_id: val ? Number(val) : undefined })}
                            options={[
                                { id: "", label: "-- Choose BOQ item --" },
                                ...boqsList.map(boq => ({
                                    id: String(boq.id),
                                    label: boq.item_name || `BOQ Item #${boq.id}`,
                                    searchKey: boq.item_name || `BOQ Item #${boq.id}`
                                }))
                            ]}
                            placeholder="-- Choose BOQ item --"
                            searchable={boqsList.length > 5}
                            portal
                            maxHeight="max-h-44"
                        />
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Notes</label>
                        <textarea rows={2} value={formData.notes || ''} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-primary" />
                    </div>
                    <div className="flex justify-end gap-3 mt-6">
                        <button type="button" onClick={closeUsageModal} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                        <button type="submit" className="px-6 py-2.5 bg-emerald-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-emerald-500/20">{formData.usage_id ? "Save Changes" : "Save Usage"}</button>
                    </div>
                </form>
            </Modal>

            {/* 6. Schedule Maintenance */}
            <Modal isOpen={isMaintenanceModalOpen} onClose={closeMaintenanceModal} title={formData.id ? "Edit Schedule" : "Schedule Maintenance"} maxWidth="max-w-md">
                <form onSubmit={handleSaveMaintenance} noValidate className="p-6 font-inter space-y-4">
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">EQUIPMENT <span className="text-red-600">*</span></label>
                        <CustomSelect
                            value={formData.equipment_id ? String(formData.equipment_id) : ""}
                            onChange={(val) => {
                                const numVal = val ? Number(val) : undefined;
                                setFormData({ ...formData, equipment_id: numVal });
                                clearFormErrorField('EQUIPMENT', !!numVal);
                            }}
                            options={[
                                { id: "", label: "-- Choose equipment --" },
                                ...modalEquipmentList.filter(eq => eq.project_id).map(eq => ({
                                    id: String(eq.id),
                                    label: `${eq.equipment_name} (${eq.equipment_code})`
                                }))
                            ]}
                            placeholder="-- Choose equipment --"
                            searchable={modalEquipmentList.length > 5}
                            portal
                            maxHeight="max-h-48"
                            error={Boolean(getFieldError('EQUIPMENT', ''))}
                        />
                        {getFieldError('EQUIPMENT', 'Equipment is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('EQUIPMENT', 'Equipment is required')}</p>}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">DESCRIPTION <span className="text-red-600">*</span></label>
                        <input
                            type="text"
                            required
                            minLength={3}
                            value={formData.description || ''}
                            onChange={(e) => {
                                const val = e.target.value;
                                setFormData({ ...formData, description: val });
                                clearFormErrorField('DESCRIPTION', val.trim().length >= 3);
                            }}
                            className={`w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${(getFieldError('DESCRIPTION', '') || (formData.description !== undefined && formData.description !== '' && formData.description.trim().length < 3)) ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`}
                            placeholder="Enter maintenance description..."
                        />
                        {(formData.description !== undefined && formData.description !== '' && formData.description.trim().length < 3) ? (
                            <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">Description must be at least 3 characters</p>
                        ) : getFieldError('DESCRIPTION', 'Description is required') ? (
                            <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">
                                {getFieldError('DESCRIPTION', 'Description is required')}
                            </p>
                        ) : null}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">MAINTENANCE DATE <span className="text-red-600">*</span></label>
                            <input
                                type="date"
                                required
                                value={formData.maintenance_date ?? new Date().toISOString().split('T')[0]}
                                onChange={(e) => {
                                    const newDate = e.target.value;
                                    const minNext = getMinNextMaintenanceDate(newDate);
                                    setFormData((prev: any) => ({
                                        ...prev,
                                        maintenance_date: newDate,
                                        next_maintenance_date: (prev.next_maintenance_date && prev.next_maintenance_date <= newDate)
                                            ? minNext
                                            : prev.next_maintenance_date
                                    }));
                                    clearFormErrorField('MAINTENANCE DATE', !!newDate);
                                }}
                                onFocus={(e) => {
                                    if (formData.maintenance_date === undefined) {
                                        const curVal = e.target.value;
                                        setFormData((prev: any) => ({ ...prev, maintenance_date: curVal }));
                                    }
                                }}
                                className={`w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${getFieldError('MAINTENANCE DATE', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`}
                            />
                            {getFieldError('MAINTENANCE DATE', 'Maintenance Date is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('MAINTENANCE DATE', 'Maintenance Date is required')}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">COST (₹)</label>
                            <input type="number" min="0" value={formData.cost || ''} onChange={(e) => setFormData({ ...formData, cost: Number(e.target.value) })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300" />
                        </div>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">NEXT MAINTENANCE DATE <span className="text-red-600">*</span></label>
                        <input
                            type="date"
                            required
                            min={getMinNextMaintenanceDate(formData.maintenance_date || new Date().toISOString().split('T')[0])}
                            value={formData.next_maintenance_date || ''}
                            onChange={(e) => {
                                const val = e.target.value;
                                setFormData({ ...formData, next_maintenance_date: val });
                                const baseMaint = formData.maintenance_date === undefined ? new Date().toISOString().split('T')[0] : formData.maintenance_date;
                                clearFormErrorField('NEXT MAINTENANCE DATE', !!val && (!baseMaint || val > baseMaint));
                            }}
                            className={`w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${getFieldError('NEXT MAINTENANCE DATE', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`}
                        />
                        {getFieldError('NEXT MAINTENANCE DATE', 'Next Maintenance Date is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('NEXT MAINTENANCE DATE', 'Next Maintenance Date is required')}</p>}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">PROJECT <span className="text-red-600">*</span></label>
                        <CustomSelect
                            value={formData.project_id ? String(formData.project_id) : ""}
                            onChange={(val) => {
                                const numVal = val ? Number(val) : undefined;
                                setFormData({ ...formData, project_id: numVal });
                                clearFormErrorField('PROJECT', !!numVal);
                            }}
                            options={[
                                { id: "", label: "-- Select Project --" },
                                ...projects.map(p => ({
                                    id: String(p.id),
                                    label: p.project_name || p.name || `Project #${p.id}`
                                }))
                            ]}
                            placeholder="-- Select Project --"
                            searchable={projects.length > 5}
                            portal
                            maxHeight="max-h-48"
                            error={Boolean(getFieldError('PROJECT', ''))}
                        />
                        {getFieldError('PROJECT', 'Project is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('PROJECT', 'Project is required')}</p>}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">BOQ ITEM (OPTIONAL)</label>
                        <CustomSelect
                            value={formData.boq_item_id ? String(formData.boq_item_id) : ""}
                            onChange={(val) => setFormData({ ...formData, boq_item_id: val ? Number(val) : undefined })}
                            options={[
                                { id: "", label: "-- Choose BOQ item --" },
                                ...boqsList.map(boq => ({
                                    id: String(boq.id),
                                    label: boq.item_name || `BOQ Item #${boq.id}`
                                }))
                            ]}
                            placeholder="-- Choose BOQ item --"
                            searchable={boqsList.length > 5}
                            portal
                            maxHeight="max-h-48"
                        />
                    </div>

                    <div className="flex justify-end gap-3 mt-6">
                        <button type="button" onClick={closeMaintenanceModal} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                        <button type="submit" className="px-6 py-2.5 bg-amber-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-amber-500/20">{formData.id ? "Save Changes" : "Save Schedule"}</button>
                    </div>
                </form>
            </Modal>

            {/* 7. Add Rental */}
            <Modal isOpen={isRentalModalOpen} onClose={closeRentalModal} title={formData.id ? "Edit Rental" : "Add Rental Record"} maxWidth="max-w-md">
                <form onSubmit={handleSaveRental} noValidate className="p-6 font-inter space-y-4">
                    <div className="relative z-30">
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">EQUIPMENT <span className="text-red-600">*</span></label>
                        <CustomSelect
                            value={formData.equipment_id ? String(formData.equipment_id) : ""}
                            onChange={(val) => {
                                setFormData({ ...formData, equipment_id: val ? Number(val) : undefined, billing_mode: undefined, total_hours: undefined });
                                clearFormErrorField('EQUIPMENT', !!val);
                            }}
                            options={modalEquipmentList.filter(eq => {
                                if (Number(eq.id) === Number(formData.equipment_id)) return true;
                                const isRented = allRentals.some(r => Number(r.equipment_id) === Number(eq.id) && r.status !== 'CANCELLED' && r.status !== 'COMPLETED');
                                const isInMaint = (eq as any).status?.toUpperCase() === 'MAINTENANCE';
                                return !isRented && !isInMaint;
                            }).map(eq => ({
                                id: String(eq.id),
                                label: `${eq.equipment_name} (${eq.equipment_code})`
                            }))}
                            placeholder="-- Choose equipment --"
                            maxHeight="max-h-48"
                            searchable={modalEquipmentList.length > 5}
                            portal
                            error={Boolean(getFieldError('EQUIPMENT', ''))}
                        />
                        {getFieldError('EQUIPMENT', 'Equipment is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('EQUIPMENT', 'Equipment is required')}</p>}
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">BILLING MODE <span className="text-red-600">*</span></label>
                        <CustomSelect
                            value={normalizeEquipmentCostUnit(formData.billing_mode || (equipmentList.find(eq => Number(eq.id) === Number(formData.equipment_id)) || selectedEquipment)?.cost_unit)}
                            onChange={(val) => {
                                const billingMode = normalizeEquipmentCostUnit(String(val));
                                setFormData({ ...formData, billing_mode: billingMode, total_hours: billingMode === 'PER_HOUR' ? formData.total_hours : undefined });
                            }}
                            options={[
                                { id: "PER_DAY", label: "Per Day" },
                                { id: "PER_WEEK", label: "Per Week" },
                                { id: "PER_MONTH", label: "Per Month" },
                                { id: "PER_HOUR", label: "Per Hour" },
                                { id: "LUMP_SUM", label: "Lump Sum" },
                            ]}
                            searchable={false}
                            portal
                            maxHeight="max-h-48"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">RENTAL COST (₹) <span className="text-red-600">*</span></label>
                            <input type="number" min="0" required value={formData.rental_cost ?? ''} onWheel={(e) => e.currentTarget.blur()} onChange={(e) => { const raw = e.target.value; setFormData({ ...formData, rental_cost: raw === '' ? '' : Number(raw) }); clearFormErrorField('RENTAL COST (₹)', raw !== '' && Number(raw) >= 0); }} className={`w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${getFieldError('RENTAL COST (₹)', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                            {getFieldError('RENTAL COST (₹)', 'Rental Cost is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('RENTAL COST (₹)', 'Rental Cost is required')}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">START DATE <span className="text-red-600">*</span></label>
                            <input type="date" required value={formData.start_date ?? new Date().toISOString().split('T')[0]} onChange={(e) => { setFormData({ ...formData, start_date: e.target.value }); clearFormErrorField('START DATE', !!e.target.value); }} className={`w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${getFieldError('START DATE', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                            {getFieldError('START DATE', 'Start Date is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('START DATE', 'Start Date is required')}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">END DATE <span className="text-red-600">*</span></label>
                            <input type="date" required value={formData.end_date ?? new Date().toISOString().split('T')[0]} onChange={(e) => { setFormData({ ...formData, end_date: e.target.value }); clearFormErrorField('END DATE', !!e.target.value); }} className={`w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${getFieldError('END DATE', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                            {getFieldError('END DATE', 'End Date is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('END DATE', 'End Date is required')}</p>}
                        </div>
                    </div>
                    {normalizeEquipmentCostUnit(formData.billing_mode || (equipmentList.find(eq => Number(eq.id) === Number(formData.equipment_id)) || selectedEquipment)?.cost_unit) === 'PER_HOUR' && (
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">TOTAL HOURS <span className="text-red-600">*</span></label>
                            <input type="number" min="0.01" step="any" required value={formData.total_hours ?? ''} onChange={(e) => { const raw = e.target.value; setFormData({ ...formData, total_hours: raw === '' ? '' : Number(raw) }); clearFormErrorField('TOTAL HOURS', raw !== '' && Number(raw) > 0); }} className={`w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all ${getFieldError('TOTAL HOURS', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`} />
                            {getFieldError('TOTAL HOURS', 'Total Hours is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('TOTAL HOURS', 'Total Hours is required')}</p>}
                        </div>
                    )}
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">CLIENT NAME <span className="text-red-600">*</span></label>
                        <input
                            type="text"
                            required
                            value={formData.client_name || ''}
                            onChange={(e) => {
                                const val = e.target.value;
                                setFormData({ ...formData, client_name: val });
                                clearFormErrorField('CLIENT NAME', val.trim().length > 0);
                            }}
                            placeholder="Enter client name"
                            className={`w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300 ${getFieldError('CLIENT NAME', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`}
                        />
                        {getFieldError('CLIENT NAME', 'Client Name is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('CLIENT NAME', 'Client Name is required')}</p>}
                    </div>
                    <div className="relative z-20">
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">PROJECT (OPTIONAL)</label>
                        <CustomSelect
                            value={formData.project_id ? String(formData.project_id) : ""}
                            onChange={(val) => setFormData({ ...formData, project_id: val ? Number(val) : undefined })}
                            options={projects.map(p => ({
                                id: String(p.id),
                                label: p.project_name || p.name || `Project #${p.id}`
                            }))}
                            placeholder="-- Select Project --"
                            maxHeight="max-h-48"
                            searchable={projects.length > 5}
                            portal
                        />
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">BOQ ITEM (OPTIONAL)</label>
                        <CustomSelect
                            value={formData.boq_item_id ? String(formData.boq_item_id) : ""}
                            onChange={(val) => setFormData({ ...formData, boq_item_id: val ? Number(val) : undefined })}
                            options={[
                                { id: "", label: "-- Choose BOQ item --" },
                                ...boqsList.map(boq => ({
                                    id: String(boq.id),
                                    label: boq.item_name || `BOQ Item #${boq.id}`
                                }))
                            ]}
                            placeholder="-- Choose BOQ item --"
                            searchable={boqsList.length > 5}
                            portal
                            maxHeight="max-h-48"
                        />
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">NOTES</label>
                        <textarea rows={2} value={formData.notes || ''} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:ring-primary/20 focus:border-primary rounded-xl text-sm outline-none transition-all placeholder:text-slate-300" />
                    </div>
                    <div className="flex justify-end gap-3 mt-6">
                        <button type="button" onClick={closeRentalModal} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                        <button type="submit" className="px-6 py-2.5 bg-purple-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-purple-500/20">{formData.id ? "Save Changes" : "Save Rental"}</button>
                    </div>
                </form>
            </Modal>

            {/* 8. Audit Logs Modal */}
            <Modal isOpen={isLogsModalOpen} onClose={() => setIsLogsModalOpen(false)} title="Audit Logs" maxWidth="max-w-2xl">
                {selectedEquipment && (
                    <div className="p-6 font-inter">
                        <div className="rounded-2xl p-6 mb-6 text-white shadow-lg relative overflow-hidden bg-gradient-to-r from-blue-600 to-indigo-600">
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
                                    return p ? (p.project_name || p.name) : `Project #${id}`;
                                };

                                // Render meaningful summary based on action type
                                const renderDetails = () => {
                                    const ov = log.old_values;
                                    const nv = log.new_values;

                                    if (log.action === 'ALLOCATE') {
                                        return (
                                            <div className="flex items-center gap-3 flex-wrap">
                                                <div className="flex flex-col">
                                                    <span className="text-[10px] text-slate-400 uppercase font-bold">From</span>
                                                    <span className="text-sm font-bold text-slate-600">{getProjectName(ov?.project_id)}</span>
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
                                                    <span className="text-sm font-bold text-slate-600">{getProjectName(ov?.project_id)}</span>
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
                                                {vals.equipment_name && <div><span className="text-slate-400 text-xs">Name: </span><span className="font-bold text-slate-900">{vals.equipment_name}</span></div>}
                                                {vals.equipment_code && <div><span className="text-slate-400 text-xs">Code: </span><span className="font-bold text-slate-900">{vals.equipment_code}</span></div>}
                                                {vals.operator_name && <div><span className="text-slate-400 text-xs">Operator: </span><span className="font-bold text-slate-900">{vals.operator_name}</span></div>}
                                                {vals.condition && <div><span className="text-slate-400 text-xs">Condition: </span><span className="font-bold text-slate-900">{vals.condition}</span></div>}
                                                {vals.project_id && <div><span className="text-slate-400 text-xs">Project: </span><span className="font-bold text-slate-900">{getProjectName(vals.project_id)}</span></div>}
                                                {vals.rental_cost !== undefined && <div><span className="text-slate-400 text-xs">Rental Cost: </span><span className="font-bold text-slate-900">₹{vals.rental_cost} <span className="font-normal text-slate-500 text-[10px]">{getEquipmentCostUnitLabel(vals.cost_unit || vals.unit)}</span></span></div>}
                                            </div>
                                        );
                                    }

                                    if (log.action === 'RENTAL_CREATE') {
                                        const vals = nv || {};
                                        return (
                                            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                                                {vals.client_name && <div><span className="text-slate-400 text-xs">Client: </span><span className="font-bold text-slate-900">{vals.client_name}</span></div>}
                                                {vals.rental_cost !== undefined && <div><span className="text-slate-400 text-xs">Cost: </span><span className="font-bold text-slate-900">₹{vals.rental_cost}</span></div>}
                                                {vals.start_date && <div><span className="text-slate-400 text-xs">Start: </span><span className="font-bold text-slate-900">{vals.start_date}</span></div>}
                                                {vals.end_date && <div><span className="text-slate-400 text-xs">End: </span><span className="font-bold text-slate-900">{vals.end_date}</span></div>}
                                            </div>
                                        );
                                    }

                                    if (log.action === 'MAINTENANCE_CREATE') {
                                        const vals = nv || {};
                                        return (
                                            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                                                {vals.description && <div className="col-span-2"><span className="text-slate-400 text-xs">Description: </span><span className="font-bold text-slate-900">{vals.description}</span></div>}
                                                {vals.maintenance_date && <div><span className="text-slate-400 text-xs">Date: </span><span className="font-bold text-slate-900">{vals.maintenance_date}</span></div>}
                                                {vals.cost !== undefined && <div><span className="text-slate-400 text-xs">Cost: </span><span className="font-bold text-slate-900">₹{vals.cost}</span></div>}
                                            </div>
                                        );
                                    }

                                    if (log.action === 'USAGE_CREATE') {
                                        const vals = nv || {};
                                        return (
                                            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                                                {vals.working_hours !== undefined && <div><span className="text-slate-400 text-xs">Working Hours: </span><span className="font-bold text-slate-900">{vals.working_hours} hrs</span></div>}
                                                {vals.fuel_used !== undefined && <div><span className="text-slate-400 text-xs">Fuel Used: </span><span className="font-bold text-slate-900">{vals.fuel_used} L</span></div>}
                                                {vals.usage_date && <div><span className="text-slate-400 text-xs">Date: </span><span className="font-bold text-slate-900">{vals.usage_date}</span></div>}
                                                {vals.notes && <div className="col-span-2"><span className="text-slate-400 text-xs">Notes: </span><span className="font-bold text-slate-900">{vals.notes}</span></div>}
                                            </div>
                                        );
                                    }

                                    if (log.action === 'UPDATE') {
                                        // Show what changed: old vs new for changed keys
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
                                                        <span className="font-bold text-slate-900 text-xs">{k === 'project_id' ? getProjectName((nv || {})[k]) : String((nv || {})[k] ?? '—')}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        );
                                    }

                                    return <span className="text-xs text-slate-400">Action recorded</span>;
                                };

                                const { date: istDate, time: istTime } = formatISTDateTime(log.created_at);
                                return (
                                    <div key={log.id} className="bg-white border border-slate-200 rounded-xl p-4 flex gap-4 items-start shadow-sm hover:shadow-md transition-shadow">
                                        <div className="shrink-0">
                                            <span className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded-lg ${colorClass}`}>{log.action.replace(/_/g, ' ')}</span>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            {renderDetails()}
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className="text-[10px] text-slate-400">{istDate}</p>
                                            <p className="text-[10px] text-slate-400">{istTime}</p>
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
                            <button onClick={() => setIsLogsModalOpen(false)} className="w-full py-3.5 bg-primary text-white rounded-xl text-xs font-bold transition-all shadow-xl shadow-primary/20 hover:bg-blue-600 active:scale-95 font-inter">Close</button>
                        </div>
                    </div>
                )}
            </Modal>

            <ConfirmModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={handleDelete}
                title="Delete Equipment"
                message="Are you sure? This will permanently delete this equipment record."
                confirmText="Delete"
                type="danger"
            />

            <ConfirmModal
                isOpen={isMaintenanceDeleteModalOpen}
                onClose={() => setIsMaintenanceDeleteModalOpen(false)}
                onConfirm={handleDeleteMaintenance}
                title="Remove Maintenance Entry"
                message="Are you sure you want to delete this maintenance record?"
                confirmText="Confirm Deletion"
                type="danger"
            />

            <ConfirmModal
                isOpen={isMaintenanceCompleteModalOpen}
                onClose={() => { setIsMaintenanceCompleteModalOpen(false); setMaintenanceToComplete(null); }}
                onConfirm={handleConfirmCompleteMaintenance}
                title="Complete Maintenance"
                message="Are you sure you want to mark this maintenance as complete?"
                confirmText="Mark as Complete"
                type="info"
            />

            <ConfirmModal
                isOpen={isRentalDeleteModalOpen}
                onClose={() => setIsRentalDeleteModalOpen(false)}
                onConfirm={handleDeleteRentalConfirm}
                title="Remove Rental Entry"
                message="Are you sure you want to delete this rental record? This action cannot be undone."
                confirmText="Confirm Deletion"
                type="danger"
            />

            {/* Rental View Modal */}
            <Modal isOpen={isRentalViewModalOpen} onClose={() => setIsRentalViewModalOpen(false)} title="Rental Details" maxWidth="max-w-xl">
                {rentalToView && (
                    <div className="p-6 font-inter">
                        <div className={`rounded-2xl p-6 mb-6 text-white shadow-lg relative overflow-hidden ${rentalToView.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-500'}`}>
                            <div className="relative z-10">
                                <div className="flex flex-col mb-1">
                                    <h3 className="text-2xl font-bold tracking-tight">{equipmentList.find(e => e.id === rentalToView.equipment_id)?.equipment_name || `Equipment ID: ${rentalToView.equipment_id}`}</h3>
                                    <p className="text-sm opacity-90 mt-1">Client: {rentalToView.client_name || 'N/A'}</p>
                                </div>
                                <span className="inline-block px-2.5 py-1 bg-white/20 rounded-lg text-[10px] font-bold uppercase tracking-widest mt-2">
                                    Status: {rentalToView.status || 'COMPLETED'}
                                </span>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-6 p-4 bg-slate-50 rounded-xl border border-slate-100 mb-4">
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Start Date</p><p className="text-sm font-bold text-slate-800">{rentalToView.start_date}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">End Date</p><p className="text-sm font-bold text-slate-800">{rentalToView.end_date}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Duration</p><p className="text-sm font-bold text-slate-800">{rentalToView.duration} days</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Client Name</p><p className="text-sm font-bold text-slate-800">{rentalToView.client_name || 'N/A'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Project</p><p className="text-sm font-bold text-slate-800 font-mono">{rentalToView.project_id ? (projects.find(p => p.id === rentalToView.project_id)?.project_name || `Project #${rentalToView.project_id}`) : 'N/A'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">BOQ Item</p><p className="text-sm font-bold text-slate-800 font-mono">{rentalToView.boq_item_id ? (rentalToView.boq_item_name || rentalToView.boq_name || rentalToView.boq_item?.item_name || rentalToView.boq_item?.name || boqsList.find(b => Number(b.id) === Number(rentalToView.boq_item_id))?.item_name || `BOQ Item #${rentalToView.boq_item_id}`) : 'N/A'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Rental Cost</p><p className="text-sm font-bold text-purple-600">₹{rentalToView.rental_cost?.toLocaleString()}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Billing Mode</p><p className="text-sm font-bold text-slate-800">{rentalToView.billing_mode || 'N/A'}</p></div>
                            {rentalToView.total_hours != null && <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Total Hours</p><p className="text-sm font-bold text-slate-800">{rentalToView.total_hours} hrs</p></div>}
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Per Day Cost</p><p className="text-sm font-bold text-blue-600">₹{rentalToView.per_day_cost?.toLocaleString()}</p></div>
                            <div className="col-span-2">
                                <p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Notes</p>
                                <p className="text-sm font-medium text-slate-900 whitespace-pre-wrap bg-white p-3 rounded-lg border border-slate-200">{rentalToView.notes || 'No notes provided.'}</p>
                            </div>
                        </div>

                        <div className="flex gap-3">
                            <button onClick={() => setIsRentalViewModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 text-slate-900 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-slate-50 transition-colors">Close</button>
                            <button onClick={() => { setIsRentalViewModalOpen(false); setFormData({ ...rentalToView, equipment_id: rentalToView.equipment_id || selectedEquipment?.id }); setIsRentalModalOpen(true); }} className="flex-1 py-3 bg-purple-600 hover:bg-purple-700 transition-colors text-white rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-purple-500/20">Edit Details</button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Transfer Modal */}
            <Modal isOpen={isTransferModalOpen} onClose={closeTransferModal} title="Transfer Equipment" maxWidth="max-w-md">
                <form onSubmit={handleTransfer} noValidate className="p-6 font-inter space-y-5 min-h-[380px] flex flex-col justify-between">
                    <div>
                        <div className="relative z-30 focus-within:z-40 mb-5">
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">SELECT EQUIPMENT <span className="text-red-600">*</span></label>
                            <CustomSelect
                                value={formData.equipment_id ? String(formData.equipment_id) : ""}
                                onChange={(val) => {
                                    setFormData({ ...formData, equipment_id: val ? Number(val) : undefined });
                                    clearFormErrorField('SELECT EQUIPMENT', !!val);
                                }}
                                options={equipmentList.filter(eq => eq.project_id).map(eq => ({
                                    id: String(eq.id),
                                    label: `${eq.equipment_name} - ${eq.equipment_code}`
                                }))}
                                placeholder="-- Choose equipment --"
                                maxHeight="max-h-48"
                                placement="bottom"
                                searchable={equipmentList.length > 5}
                                error={Boolean(getFieldError('SELECT EQUIPMENT', ''))}
                            />
                            {getFieldError('SELECT EQUIPMENT', 'Equipment is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('SELECT EQUIPMENT', 'Equipment is required')}</p>}
                        </div>
                        <div className="relative z-20 focus-within:z-40">
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">TARGET PROJECT <span className="text-red-600">*</span></label>
                            <CustomSelect
                                value={formData.project_id ? String(formData.project_id) : ""}
                                onChange={(val) => {
                                    setFormData({ ...formData, project_id: val ? Number(val) : undefined });
                                    clearFormErrorField('TARGET PROJECT', !!val);
                                }}
                                options={projects
                                    .filter(p => !formData.equipment_id || Number(p.id) !== Number(equipmentList.find(eq => eq.id === formData.equipment_id)?.project_id))
                                    .map(p => ({
                                        id: String(p.id),
                                        label: p.project_name || p.name || `Project #${p.id}`
                                    }))}
                                placeholder="-- Select target project --"
                                maxHeight="max-h-48"
                                placement="bottom"
                                searchable={projects.length > 5}
                                error={Boolean(getFieldError('TARGET PROJECT', ''))}
                            />
                            {getFieldError('TARGET PROJECT', 'Target Project is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('TARGET PROJECT', 'Target Project is required')}</p>}
                            <p className="text-[10px] text-slate-400 mt-2 ml-1">Equipment will be moved to the selected project.</p>
                        </div>
                    </div>
                    <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-slate-100">
                        <button type="button" onClick={closeTransferModal} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                        <button type="submit" disabled={isTransferring} className="px-8 py-2.5 bg-indigo-600 text-white text-sm font-bold rounded-xl shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 transition-all flex items-center gap-2 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed">{isTransferring ? "Transferring..." : "Transfer Equipment"}</button>
                    </div>
                </form>
            </Modal>

            {/* Purchase History Modal */}
            <Modal isOpen={isPurchaseHistoryModalOpen} onClose={() => setIsPurchaseHistoryModalOpen(false)} title="Purchase History" maxWidth="max-w-3xl">
                <div className="p-6 font-inter">
                    <div className="rounded-2xl p-6 mb-6 text-white shadow-lg relative overflow-hidden bg-gradient-to-r from-blue-600 to-indigo-600">
                        <div className="relative z-10">
                            <div className="flex items-center justify-between gap-3 mb-1">
                                <h3 className="text-2xl font-bold tracking-tight">Purchase History</h3>
                                <span className="px-2.5 py-1 bg-white/20 rounded-lg text-[10px] font-bold uppercase tracking-widest">
                                    {purchaseHistoryData && Array.isArray(purchaseHistoryData) ? `${purchaseHistoryData.length} Records` : 'Audit Records'}
                                </span>
                            </div>
                            <p className="text-xs text-blue-100 font-medium">Historical purchase records and vendor invoices</p>
                        </div>
                    </div>

                    {purchaseHistoryData && (Array.isArray(purchaseHistoryData) ? purchaseHistoryData.length > 0 : true) ? (
                        <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2 mb-6">
                            {(Array.isArray(purchaseHistoryData) ? purchaseHistoryData : [purchaseHistoryData]).map((hist: any, index: number) => (
                                <div key={index} className="grid grid-cols-2 gap-6 p-5 bg-slate-50 rounded-2xl border border-slate-100">
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Project</p><p className="text-sm font-bold text-slate-800">{hist.project_name || projects.find(p => Number(p.id) === Number(hist.project_id))?.project_name || projects.find(p => Number(p.id) === Number(hist.project_id))?.name || '-'}</p></div>
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">BOQ Item</p><p className="text-sm font-bold text-slate-800">{hist.boq_item_name || boqsList.find(b => Number(b.id) === Number(hist.boq_item_id))?.item_name || boqsList.find(b => Number(b.id) === Number(hist.boq_item_id))?.name || '-'}</p></div>
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Purchase Type</p><p className="text-sm font-bold text-slate-800">{hist.purchase_type || '-'}</p></div>
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Asset Name</p><p className="text-sm font-bold text-slate-800">{hist.asset_name || '-'}</p></div>
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Purchase Date</p><p className="text-sm font-bold text-slate-800">{hist.purchase_date || '-'}</p></div>
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Vendor Name</p><p className="text-sm font-bold text-slate-800">{hist.vendor_name || '-'}</p></div>
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Invoice Number</p><p className="text-sm font-bold text-slate-800 font-mono">{String(hist.invoice_number || '-')}</p></div>
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Quantity</p><p className="text-sm font-bold text-slate-800">{hist.quantity ?? '-'}</p></div>
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Unit Price</p><p className="text-sm font-bold text-slate-800">₹{hist.unit_price?.toLocaleString() || '0'}</p></div>
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Total Amount</p><p className="text-sm font-bold text-emerald-600">₹{hist.total_amount?.toLocaleString() || '0'}</p></div>
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Warranty End Date</p><p className="text-sm font-bold text-slate-800">{hist.warranty_end_date || '-'}</p></div>
                                    <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Created At</p><p className="text-sm font-bold text-slate-800">{hist.created_at ? new Date(hist.created_at).toLocaleString() : '-'}</p></div>
                                    <div className="col-span-2">
                                        <p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Notes</p>
                                        <p className="text-sm font-medium text-slate-900 whitespace-pre-wrap bg-white p-3 rounded-lg border border-slate-200">{hist.notes || 'No notes provided.'}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="py-8 text-center text-slate-400 text-sm mb-6">No purchase data available</div>
                    )}

                    <div>
                        <button onClick={() => setIsPurchaseHistoryModalOpen(false)} className="w-full py-3.5 bg-primary text-white rounded-xl text-xs font-bold transition-all shadow-xl shadow-primary/20 hover:bg-blue-600 active:scale-95 font-inter">Close</button>
                    </div>
                </div>
            </Modal>

            {/* Create Purchase Modal */}
            <Modal isOpen={isCreatePurchaseModalOpen} onClose={closeCreatePurchaseModal} title={createPurchaseForm.id ? "Edit Purchase" : "Create Purchase"} maxWidth="max-w-2xl">
                <form onSubmit={handleSavePurchase} noValidate className="p-6 font-inter bg-slate-50 flex flex-col gap-6">
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">Purchase Type <span className="text-red-600">*</span></label>
                            <CustomSelect
                                value={createPurchaseForm.purchase_type || ""}
                                onChange={(val) => {
                                    const nextVal = String(val ?? "");
                                    setCreatePurchaseForm({ ...createPurchaseForm, purchase_type: nextVal });
                                    clearFormErrorField('PURCHASE TYPE', !!nextVal);
                                }}
                                options={[
                                    { id: "", label: "Select Type" },
                                    { id: "NEW", label: "NEW" },
                                    { id: "USED", label: "USED" },
                                    { id: "RENT", label: "RENT" },
                                    { id: "SPARE_PART", label: "SPARE_PART" },
                                ]}
                                placeholder="Select Type"
                                searchable={false}
                                portal
                                maxHeight="max-h-48"
                                error={Boolean(getFieldError('PURCHASE TYPE', ''))}
                            />
                            {getFieldError('PURCHASE TYPE', 'Purchase Type is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('PURCHASE TYPE', 'Purchase Type is required')}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">Equipment (Asset)</label>
                            <CustomSelect
                                value={createPurchaseForm.asset_id ? String(createPurchaseForm.asset_id) : ""}
                                onChange={(val) => setCreatePurchaseForm({ ...createPurchaseForm, asset_id: val ? parseInt(String(val), 10) : undefined })}
                                options={[
                                    { id: "", label: "Select Equipment" },
                                    ...equipmentList.map(eq => ({ id: String(eq.id), label: eq.equipment_name }))
                                ]}
                                placeholder="Select Equipment"
                                searchable={equipmentList.length > 5}
                                portal
                                maxHeight="max-h-48"
                            />
                        </div>
                        <div className="z-20 relative">
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">Project <span className="text-red-600">*</span></label>
                            <CustomSelect
                                value={createPurchaseForm.project_id ? String(createPurchaseForm.project_id) : ""}
                                onChange={(val) => {
                                    const numVal = Number(val) || undefined;
                                    setCreatePurchaseForm({ ...createPurchaseForm, project_id: numVal, boq_item_id: undefined });
                                    clearFormErrorField('PROJECT', !!numVal);
                                }}
                                options={projects.map(p => ({
                                    id: String(p.id),
                                    label: p.project_name || p.name || `Project #${p.id}`
                                }))}
                                placeholder="Select Project"
                                maxHeight="max-h-48"
                                searchable={projects.length > 5}
                                portal
                                error={Boolean(getFieldError('PROJECT', ''))}
                            />
                            {getFieldError('PROJECT', 'Project is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('PROJECT', 'Project is required')}</p>}
                        </div>
                        <div className="z-20 relative">
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">BOQ Item</label>
                            <CustomSelect
                                value={createPurchaseForm.boq_item_id ? String(createPurchaseForm.boq_item_id) : ""}
                                onChange={(val) => setCreatePurchaseForm({ ...createPurchaseForm, boq_item_id: val ? Number(val) : undefined })}
                                disabled={isFetchingPurchaseBoqs}
                                options={[
                                    {
                                        id: "",
                                        label: isFetchingPurchaseBoqs
                                            ? "Fetching BOQ items..."
                                            : (!createPurchaseForm.project_id
                                                ? "Select a project first"
                                                : (purchaseBoqItems.length === 0 ? "No BOQ items for this project" : "Select BOQ Item"))
                                    },
                                    ...purchaseBoqItems.map((b, idx) => {
                                        const idVal = b.id ?? b.boq_item_id ?? b.item_id ?? idx;
                                        const name = b.item_name || b.name || b.description || b.title || b.item_code || b.work_description || `BOQ Item #${idVal}`;
                                        const unit = b.unit || b.unit_name ? ` (${b.unit || b.unit_name})` : "";
                                        return {
                                            id: String(idVal),
                                            label: `${name}${unit}`,
                                            searchKey: `${name} ${unit}`
                                        };
                                    })
                                ]}
                                placeholder={isFetchingPurchaseBoqs ? "Fetching BOQ items..." : (!createPurchaseForm.project_id ? "Select a project first" : (purchaseBoqItems.length === 0 ? "No BOQ items for this project" : "Select BOQ Item"))}
                                placement="bottom"
                                maxHeight="max-h-48"
                                searchable={purchaseBoqItems.length > 5}
                                portal
                            />
                            {isFetchingPurchaseBoqs && (
                                <p className="text-[10px] font-bold text-primary animate-pulse mt-1 uppercase tracking-wider">Fetching project BOQ items...</p>
                            )}
                        </div>

                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">Warranty End Date <span className="text-red-600">*</span></label>
                            <input
                                required
                                type="date"
                                value={createPurchaseForm.warranty_end_date || ""}
                                onChange={e => { setCreatePurchaseForm({ ...createPurchaseForm, warranty_end_date: e.target.value }); clearFormErrorField('WARRANTY END DATE', !!e.target.value); }}
                                className={`w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all font-medium text-slate-800 ${getFieldError('WARRANTY END DATE', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`}
                            />
                            {getFieldError('WARRANTY END DATE', 'Warranty End Date is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('WARRANTY END DATE', 'Warranty End Date is required')}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">Purchase Date <span className="text-red-600">*</span></label>
                            <input
                                required
                                type="date"
                                value={createPurchaseForm.purchase_date || ""}
                                onChange={e => { setCreatePurchaseForm({ ...createPurchaseForm, purchase_date: e.target.value }); clearFormErrorField('PURCHASE DATE', !!e.target.value); }}
                                className={`w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all font-medium text-slate-800 ${getFieldError('PURCHASE DATE', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`}
                            />
                            {getFieldError('PURCHASE DATE', 'Purchase Date is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('PURCHASE DATE', 'Purchase Date is required')}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">Vendor Name <span className="text-red-600">*</span></label>
                            <input
                                required
                                type="text"
                                placeholder="Enter vendor name (e.g. ABC Suppliers)"
                                value={createPurchaseForm.vendor_name || ""}
                                onChange={e => { setCreatePurchaseForm({ ...createPurchaseForm, vendor_name: e.target.value }); clearFormErrorField('VENDOR NAME', e.target.value.trim().length > 0); }}
                                className={`w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all font-medium text-slate-800 ${getFieldError('VENDOR NAME', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`}
                            />
                            {getFieldError('VENDOR NAME', 'Vendor Name is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('VENDOR NAME', 'Vendor Name is required')}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">Invoice Number <span className="text-red-600">*</span></label>
                            <input
                                required
                                type="text"
                                placeholder="e.g. INV-0020"
                                value={createPurchaseForm.invoice_number || ""}
                                onChange={e => { setCreatePurchaseForm({ ...createPurchaseForm, invoice_number: e.target.value }); clearFormErrorField('INVOICE NUMBER', e.target.value.trim().length > 0); }}
                                className={`w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all font-medium text-slate-800 ${getFieldError('INVOICE NUMBER', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`}
                            />
                            {getFieldError('INVOICE NUMBER', 'Invoice Number is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('INVOICE NUMBER', 'Invoice Number is required')}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">Quantity <span className="text-red-600">*</span></label>
                            <input
                                required
                                type="text"
                                inputMode="numeric"
                                maxLength={12}
                                placeholder="0"
                                value={createPurchaseForm.quantity ?? ""}
                                onKeyDown={e => { if (['-', '+', 'e', 'E', '.'].includes(e.key)) e.preventDefault(); }}
                                onChange={e => {
                                    const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, 12);
                                    const qty = raw === "" ? "" : Number(raw);
                                    const up = Number(createPurchaseForm.unit_price || 0);
                                    const total = raw === "" ? 0 : Number(qty) * up;
                                    setCreatePurchaseForm({
                                        ...createPurchaseForm,
                                        quantity: qty,
                                        total_amount: Number.isFinite(total) ? Number(total.toFixed(2)) : 0
                                    });
                                    clearFormErrorField('QUANTITY', raw !== "" && Number(qty) > 0);
                                }}
                                className={`w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all font-medium text-slate-800 ${getFieldError('QUANTITY', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`}
                            />
                            {getFieldError('QUANTITY', 'Quantity is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('QUANTITY', 'Quantity is required')}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">Unit Price <span className="text-red-600">*</span></label>
                            <input
                                required
                                type="text"
                                inputMode="decimal"
                                maxLength={13}
                                placeholder="0.00"
                                value={createPurchaseForm.unit_price ?? ""}
                                onKeyDown={e => { if (['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault(); }}
                                onChange={e => {
                                    let raw = e.target.value.replace(/[^0-9.]/g, '');
                                    const dotIdx = raw.indexOf('.');
                                    if (dotIdx !== -1) {
                                        raw = raw.slice(0, dotIdx + 1) + raw.slice(dotIdx + 1).replace(/\./g, '').slice(0, 2);
                                    }
                                    if (raw.replace('.', '').length > 12) return;
                                    const numUp = raw === "" || raw === "." ? 0 : parseFloat(raw);
                                    const qty = Number(createPurchaseForm.quantity || 0);
                                    const total = qty * numUp;
                                    setCreatePurchaseForm({
                                        ...createPurchaseForm,
                                        unit_price: raw,
                                        total_amount: Number.isFinite(total) ? Number(total.toFixed(2)) : 0
                                    });
                                    clearFormErrorField('UNIT PRICE', raw !== "" && raw !== "." && !isNaN(numUp) && numUp >= 0);
                                }}
                                className={`w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all font-medium text-slate-800 ${getFieldError('UNIT PRICE', '') ? "!border-rose-500 ring-2 ring-rose-500/20" : ""}`}
                            />
                            {getFieldError('UNIT PRICE', 'Unit Price is required') && <p className="text-[11px] font-semibold text-rose-600 mt-1 ml-1">{getFieldError('UNIT PRICE', 'Unit Price is required')}</p>}
                        </div>
                        <div>
                            <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">Total Amount</label>
                            <input
                                readOnly
                                type="number"
                                placeholder="0.00"
                                value={createPurchaseForm.total_amount || ""}
                                className="w-full px-4 py-3 bg-slate-100 border border-slate-200 rounded-xl text-sm outline-none font-medium text-slate-500 cursor-not-allowed"
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-2">Notes</label>
                        <textarea
                            value={createPurchaseForm.notes || ""}
                            onChange={e => setCreatePurchaseForm({ ...createPurchaseForm, notes: e.target.value })}
                            placeholder="Enter any additional notes or purchase terms..."
                            className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all font-medium text-slate-800 min-h-[80px]"
                        ></textarea>
                    </div>
                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                        <button type="button" onClick={closeCreatePurchaseModal} className="px-6 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50">Cancel</button>
                        <button type="submit" className="px-6 py-3 bg-primary text-white rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20">{createPurchaseForm.id ? "Save Changes" : "Save Purchase"}</button>
                    </div>
                </form>
            </Modal>

            {/* View Usage Modal */}
            <Modal isOpen={isViewUsageModalOpen} onClose={() => setIsViewUsageModalOpen(false)} title="Usage Log Details" maxWidth="max-w-md">
                <div className="p-6 font-inter bg-slate-50">
                    <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-4 space-y-3 text-sm">
                        {viewUsageItem ? (
                            <>
                                <div className="flex justify-between border-b border-slate-100 pb-3 mb-3"><span className="text-slate-500 font-medium">Date</span><span className="font-bold text-slate-800">{viewUsageItem.usage_date}</span></div>
                                <div className="flex justify-between border-b border-slate-100 pb-3 mb-3"><span className="text-slate-500 font-medium">BOQ Item</span><span className="font-bold text-slate-800">{boqsList.find(b => b.id === viewUsageItem.boq_item_id)?.item_name || viewUsageItem.boq_item_name || '-'}</span></div>
                                <div className="flex justify-between border-b border-slate-100 pb-3 mb-3"><span className="text-slate-500 font-medium">Equipment</span><span className="font-bold text-slate-800">{equipmentList.find(e => e.id === viewUsageItem.equipment_id)?.equipment_name || viewUsageItem.equipment_name || `ID: ${viewUsageItem.equipment_id}`}</span></div>
                                <div className="flex justify-between border-b border-slate-100 pb-3 mb-3"><span className="text-slate-500 font-medium">Working Hours</span><span className="font-bold text-emerald-600">{viewUsageItem.working_hours} hrs</span></div>
                                <div className="flex justify-between border-b border-slate-100 pb-3 mb-3"><span className="text-slate-500 font-medium">Fuel Used</span><span className="font-bold text-orange-600">{viewUsageItem.fuel_used} L</span></div>
                                <div><span className="text-slate-500 font-medium block mb-2">Notes</span><p className="text-slate-900 bg-slate-50 p-3 rounded-lg text-xs">{viewUsageItem.notes || 'No notes provided.'}</p></div>
                                <div className="text-xs text-slate-400 mt-5 text-center">
                                    <p>Created: {viewUsageItem.created_at ? new Date(viewUsageItem.created_at).toLocaleString() : 'N/A'}</p>
                                    <p>Updated: {viewUsageItem.updated_at ? new Date(viewUsageItem.updated_at).toLocaleString() : 'N/A'}</p>
                                </div>
                            </>
                        ) : (
                            <div className="text-center text-slate-400 py-4">Loading details...</div>
                        )}
                    </div>
                    <button onClick={() => setIsViewUsageModalOpen(false)} className="w-full py-3.5 bg-primary text-white rounded-xl text-xs font-bold transition-all shadow-xl shadow-primary/20 hover:bg-blue-600 active:scale-95 font-inter">Close</button>
                </div>
            </Modal>

            {/* View Maintenance Modal */}
            <Modal isOpen={isViewMaintenanceModalOpen} onClose={() => setIsViewMaintenanceModalOpen(false)} title="Maintenance Details" maxWidth="max-w-lg">
                <div className="p-6 font-inter space-y-6">
                    {viewMaintenanceItem ? (
                        <>
                            {/* Header Status & Equipment Banner */}
                            <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-xl relative overflow-hidden">
                                <div className="absolute right-0 top-0 w-48 h-48 bg-white/10 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />
                                <div className="relative z-10 flex items-start justify-between gap-4">
                                    <div className="space-y-1.5">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-black tracking-widest uppercase text-blue-100">Equipment</span>
                                            {equipmentList.find(e => e.id === viewMaintenanceItem.equipment_id)?.equipment_code && (
                                                <span className="px-2 py-0.5 rounded bg-white/20 text-white text-[10px] font-mono font-bold">
                                                    {equipmentList.find(e => e.id === viewMaintenanceItem.equipment_id)?.equipment_code}
                                                </span>
                                            )}
                                        </div>
                                        <h3 className="text-2xl font-black tracking-tight text-white">
                                            {equipmentList.find(e => e.id === viewMaintenanceItem.equipment_id)?.equipment_name || viewMaintenanceItem.equipment_name || `ID: ${viewMaintenanceItem.equipment_id}`}
                                        </h3>
                                        <p className="text-xs font-medium text-blue-100 flex items-center gap-1.5">
                                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                                            {projects.find(p => p.id === viewMaintenanceItem.project_id)?.project_name || projects.find(p => p.id === viewMaintenanceItem.project_id)?.name || viewMaintenanceItem.project_name || 'Project Unassigned'}
                                        </p>
                                    </div>
                                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-sm shrink-0 ${
                                        viewMaintenanceItem.is_completed 
                                            ? 'bg-emerald-500/25 text-white border border-emerald-400/40' 
                                            : 'bg-amber-500/25 text-white border border-amber-400/40'
                                    }`}>
                                        <span className={`w-2 h-2 rounded-full ${viewMaintenanceItem.is_completed ? 'bg-emerald-300' : 'bg-amber-300 animate-pulse'}`} />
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

            {/* QR Code Modal */}
            <Modal isOpen={isQrModalOpen} onClose={() => setIsQrModalOpen(false)} title="Equipment QR Code" maxWidth="max-w-xs">
                <div className="p-6 font-inter bg-slate-50 flex flex-col items-center">
                    <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 mb-6 flex flex-col items-center">
                        <img src={qrCodeUrl} alt={`QR for ${qrEquipmentCode}`} className="w-48 h-48 object-contain mb-3" />
                        <span className="text-sm font-bold text-slate-800 tracking-widest">{qrEquipmentCode}</span>
                    </div>
                    <div className="flex gap-3 w-full">
                        <button onClick={() => setIsQrModalOpen(false)} className="flex-1 py-3 bg-white border border-slate-200 text-slate-900 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-slate-50 transition-colors">Close</button>
                        <a href={qrCodeUrl} download={`QR_${qrEquipmentCode}.png`} className="flex-1 py-3 bg-indigo-600 text-white rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-indigo-700 transition-colors flex items-center justify-center text-center">
                            Download
                        </a>
                    </div>
                </div>
            </Modal>
            {/* View Purchase Modal */}
            <Modal isOpen={isViewPurchaseModalOpen} onClose={() => setIsViewPurchaseModalOpen(false)} title="View Purchase" maxWidth="max-w-2xl">
                {viewPurchaseData ? (
                    <div className="p-6 font-inter">
                        <div className="rounded-2xl p-6 mb-6 text-white shadow-lg relative overflow-hidden bg-gradient-to-r from-blue-600 to-indigo-600">
                            <div className="relative z-10">
                                <div className="flex items-center justify-between gap-3 mb-1">
                                    <h3 className="text-2xl font-bold tracking-tight">{viewPurchaseData.asset_name || viewPurchaseData.vendor_name || 'Purchase Details'}</h3>
                                    <span className="px-2.5 py-1 bg-white/20 rounded-lg text-[10px] font-bold uppercase tracking-widest">{viewPurchaseData.purchase_type || 'PURCHASE'}</span>
                                </div>
                                <p className="text-xs text-blue-100 font-medium">Invoice Number: {String(viewPurchaseData.invoice_number || 'N/A')}</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-6 p-5 bg-slate-50 rounded-2xl border border-slate-100 mb-6">
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Project</p><p className="text-sm font-bold text-slate-800">{viewPurchaseData.project_name || projects.find(p => Number(p.id) === Number(viewPurchaseData.project_id))?.project_name || projects.find(p => Number(p.id) === Number(viewPurchaseData.project_id))?.name || '-'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">BOQ Item</p><p className="text-sm font-bold text-slate-800">{viewPurchaseData.boq_item_name || viewPurchaseData.boq_name || viewPurchaseData.boq_item?.item_name || viewPurchaseData.boq_item?.name || (viewPurchaseData.boq_item_id ? boqNamesMap[Number(viewPurchaseData.boq_item_id)] : undefined) || boqsList.find(b => Number(b.id) === Number(viewPurchaseData.boq_item_id) || Number((b as any).boq_item_id) === Number(viewPurchaseData.boq_item_id))?.item_name || boqsList.find(b => Number(b.id) === Number(viewPurchaseData.boq_item_id) || Number((b as any).boq_item_id) === Number(viewPurchaseData.boq_item_id))?.name || '-'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Purchase Type</p><p className="text-sm font-bold text-slate-800">{viewPurchaseData.purchase_type || '-'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Asset Name</p><p className="text-sm font-bold text-slate-800">{viewPurchaseData.asset_name || '-'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Purchase Date</p><p className="text-sm font-bold text-slate-800">{viewPurchaseData.purchase_date || '-'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Vendor Name</p><p className="text-sm font-bold text-slate-800">{viewPurchaseData.vendor_name || '-'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Invoice Number</p><p className="text-sm font-bold text-slate-800 font-mono">{String(viewPurchaseData.invoice_number || '-')}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Quantity</p><p className="text-sm font-bold text-slate-800">{viewPurchaseData.quantity ?? '-'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Unit Price</p><p className="text-sm font-bold text-slate-800">₹{viewPurchaseData.unit_price?.toLocaleString() || '0'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Total Amount</p><p className="text-sm font-bold text-emerald-600">₹{viewPurchaseData.total_amount?.toLocaleString() || '0'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Warranty End Date</p><p className="text-sm font-bold text-slate-800">{viewPurchaseData.warranty_end_date || '-'}</p></div>
                            <div><p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Created At</p><p className="text-sm font-bold text-slate-800">{viewPurchaseData.created_at ? new Date(viewPurchaseData.created_at).toLocaleString() : '-'}</p></div>
                            <div className="col-span-2">
                                <p className="text-[11px] font-bold text-slate-900 uppercase tracking-wider mb-1">Notes</p>
                                <p className="text-sm font-medium text-slate-900 whitespace-pre-wrap bg-white p-3 rounded-lg border border-slate-200">{viewPurchaseData.notes || 'No notes provided.'}</p>
                            </div>
                        </div>

                        <div>
                            <button onClick={() => setIsViewPurchaseModalOpen(false)} className="w-full py-3.5 bg-primary text-white rounded-xl text-xs font-bold transition-all shadow-xl shadow-primary/20 hover:bg-blue-600 active:scale-95 font-inter">Close</button>
                        </div>
                    </div>
                ) : (
                    <div className="p-8 text-center text-slate-400 text-sm">No details available</div>
                )}
            </Modal>

            {/* Delete Purchase Modal */}
            <ConfirmModal
                isOpen={isDeletePurchaseModalOpen}
                onClose={() => setIsDeletePurchaseModalOpen(false)}
                onConfirm={handleDeletePurchase}
                title="Delete Purchase"
                message="Are you sure you want to delete this purchase? This action cannot be undone."
                confirmText="Delete"
                cancelText="Cancel"
            />
        </>
    );
};

export default MachineryPage;
