import { useState, useMemo, useEffect, useCallback } from "react";
import PageTransition from "../../components/common/PageTransition";
import Navbar from "../../components/common/Navbar";
import Modal from "../../components/common/Modal";
import Pagination from "../../components/common/Pagination";
import toast from "react-hot-toast";
import { useProject } from "../../context/ProjectContext";
import {
    Search, AlertTriangle,
    FileText, Eye, Check, X, RotateCcw, ShoppingCart
} from "lucide-react";
import {
    siteRequestService,
    buildFulfillStoreDraftLines,
    validateFulfillStoreLines,
    buildFulfillStorePayload,
} from "../../services/siteRequestService";
import type {
    CreateSiteRequest,
    SiteRequestResponse,
    SiteRequestItemPayload,
    FulfillStoreDraftLine,
    StoreMaterialOption,
} from "../../services/siteRequestService";
import { projectService } from "../../services/projectService";
import { materialService } from "../../services/materialService";
import { masterService } from "../../services/masterService";
import { boqService } from "../../services/boqService";
import { workOrderService } from "../../services/workOrderService";
import ProjectSelector from "../../components/common/ProjectSelector";
import { broadcastSync, useRealtimeSync } from "../../utils/realtimeSync";
import { CustomSelect } from "../../components/common/CustomDropdown";
import CreatePurchaseModal from "../../components/forms/CreatePurchaseModal";
import ViewPurchaseModal from "../../components/forms/ViewPurchaseModal";
import EditPurchaseModal from "../../components/forms/EditPurchaseModal";
import { equipmentService } from "../../services/equipmentService";
import { Trash2, Edit2 } from "lucide-react";
import { userService } from "../../services/userService";

const ManagerProcurementPage = () => {
    const { selectedProjectId, selectedProject, assignedProjects } = useProject();
    const [activeTab, setActiveTab] = useState<"material" | "purchase-order">("material");

    // ── Data States ───────────────────────────────────────────────
    const [materialRequests, setMaterialRequests] = useState<SiteRequestResponse[]>([]);
    const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [usersMap, setUsersMap] = useState<Record<number, string>>({});
    const [projectsMap, setProjectsMap] = useState<Record<number, string>>({});

    // ── UI States ─────────────────────────────────────────────────
    const [searchTerm, setSearchTerm] = useState("");
    const [filterStatus, setFilterStatus] = useState("All");
    const [requestTypeFilter, setRequestTypeFilter] = useState("All");
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(10);
    const [totalItems, setTotalItems] = useState(0);
    const [activeStatFilter, setActiveStatFilter] = useState("All");

    // ── Purchase Filters ──────────────────────────────────────────
    const [purchaseType, setPurchaseType] = useState("");
    const [assetId, setAssetId] = useState("");
    const [purchaseDateFrom, setPurchaseDateFrom] = useState("");
    const [purchaseDateTo, setPurchaseDateTo] = useState("");
    const [boqItemId, setBoqItemId] = useState("");

    // ── Modal States ──────────────────────────────────────────────
    const [selectedRequest, setSelectedRequest] = useState<SiteRequestResponse | null>(null);
    const [isEditRequestOpen, setIsEditRequestOpen] = useState(false);
    const [requestToEdit, setRequestToEdit] = useState<SiteRequestResponse | null>(null);
    const [editRequestType, setEditRequestType] = useState<string>("Material");
    const [editRequestDescription, setEditRequestDescription] = useState("");
    const [editRequestQuantity, setEditRequestQuantity] = useState<number | "">("");
    const [isDeleteRequestOpen, setIsDeleteRequestOpen] = useState(false);
    const [requestToDelete, setRequestToDelete] = useState<number | null>(null);
    const [selectedPO, setSelectedPO] = useState<any | null>(null);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isCreatePurchaseModalOpen, setIsCreatePurchaseModalOpen] = useState(false);
    const [isViewPurchaseOpen, setIsViewPurchaseOpen] = useState(false);
    const [isEditPurchaseOpen, setIsEditPurchaseOpen] = useState(false);
    const [selectedPurchaseId, setSelectedPurchaseId] = useState<number | null>(null);
    const [isDeletePurchaseOpen, setIsDeletePurchaseOpen] = useState(false);
    const [purchaseToDelete, setPurchaseToDelete] = useState<number | null>(null);
    const [requestType, setRequestType] = useState<CreateSiteRequest["request_type"]>("Material");
    const [requestDescription, setRequestDescription] = useState("");
    const [requestQuantity, setRequestQuantity] = useState<number | "">("");
    const [requestUnit, setRequestUnit] = useState("");
    const [requestMaterialMasterId, setRequestMaterialMasterId] = useState<number | "">("");
    const [requestBoqItemId, setRequestBoqItemId] = useState<number | "">("");
    const [requestRequiredDate, setRequestRequiredDate] = useState("");
    const [requestRemarks, setRequestRemarks] = useState("");
    const [requestFulfillmentMode, setRequestFulfillmentMode] = useState<"PURCHASE" | "STORE_ISSUE" | "MIXED">("PURCHASE");
    const [requestWorkOrderId, setRequestWorkOrderId] = useState<number | "">("");
    const [multiItemMode, setMultiItemMode] = useState(false);
    const [draftItems, setDraftItems] = useState<SiteRequestItemPayload[]>([{ material_master_id: null, boq_item_id: null, description: "", quantity: 1, unit: "" }]);
    const [isCreatingRequest, setIsCreatingRequest] = useState(false);

    const [suppliers, setSuppliers] = useState<any[]>([]);
    const [masterMaterials, setMasterMaterials] = useState<any[]>([]);
    const [boqItems, setBoqItems] = useState<any[]>([]);
    const [workOrders, setWorkOrders] = useState<any[]>([]);

    // Convert-to-PO Modal (POST /api/v1/site-requests/{id}/convert-to-po)
    const [convertRequestTarget, setConvertRequestTarget] = useState<SiteRequestResponse | null>(null);
    const [convertSupplierId, setConvertSupplierId] = useState<number | "">("");
    const [convertRate, setConvertRate] = useState<number | "">("");
    const [convertQuantity, setConvertQuantity] = useState<number | "">("");
    const [convertPoNumber, setConvertPoNumber] = useState<string>("");
    const [convertOverrunReason, setConvertOverrunReason] = useState<string>("");
    const [convertOverrunRequired, setConvertOverrunRequired] = useState<boolean>(false);
    const [convertOverrunError, setConvertOverrunError] = useState<string>("");
    const [convertDraftItems, setConvertDraftItems] = useState<Array<{ site_request_item_id?: number; label: string; material_master_id: number | ""; rate: number | ""; quantity: number | "" }>>([]);
    const [convertErrors, setConvertErrors] = useState<Record<string, string>>({});
    const [isConvertingPO, setIsConvertingPO] = useState(false);

    // Fulfill-from-Store Modal
    const [fulfillRequestTarget, setFulfillRequestTarget] = useState<SiteRequestResponse | null>(null);
    const [fulfillIssuedTo, setFulfillIssuedTo] = useState("Site Team");
    const [fulfillWorkOrderId, setFulfillWorkOrderId] = useState<number | "">("");
    const [fulfillRemarks, setFulfillRemarks] = useState("");
    const [fulfillRemarksRequired, setFulfillRemarksRequired] = useState(false);
    const [fulfillErrorMsg, setFulfillErrorMsg] = useState("");
    const [isFulfillingStore, setIsFulfillingStore] = useState(false);
    const [fulfillStoreMaterials, setFulfillStoreMaterials] = useState<StoreMaterialOption[]>([]);
    const [fulfillDraftLines, setFulfillDraftLines] = useState<FulfillStoreDraftLine[]>([]);
    const [isLoadingFulfillStore, setIsLoadingFulfillStore] = useState(false);

    // ── DATA FETCH ────────────────────────────────────────────────
    const fetchData = useCallback(async (silent: any = false) => {
        const isSilent = silent === true;
        if (!isSilent) setIsLoading(true);
        try {
            const skip = (currentPage - 1) * itemsPerPage;
            const reqPromise = selectedProjectId
                ? siteRequestService.getRequests(selectedProjectId)
                : (assignedProjects.length > 0
                    ? Promise.all(assignedProjects.map(p => siteRequestService.getRequests(p.id).catch(() => []))).then(res => res.flat())
                    : Promise.resolve([]));

            const [reqResult, posResult, usersResult, projectsResult] = await Promise.allSettled([
                reqPromise,
                equipmentService.listPurchase({
                    ...(selectedProjectId ? { project_id: selectedProjectId } : {}),
                    limit: selectedProjectId ? 100 : itemsPerPage,
                    offset: selectedProjectId ? 0 : skip,
                    ...(purchaseType && { purchase_type: purchaseType }),
                    ...(assetId && { asset_id: Number(assetId) }),
                    ...(boqItemId && { boq_item_id: Number(boqItemId) }),
                    ...(purchaseDateFrom && { purchase_date_from: purchaseDateFrom }),
                    ...(purchaseDateTo && { purchase_date_to: purchaseDateTo })
                }),
                userService.getAllUsers(100),
                projectService.getProjects(100)
            ]);

            // Handle site requests result
            if (reqResult.status === "fulfilled") {
                const raw = reqResult.value;
                const reqList = Array.isArray(raw) ? raw : ((raw as any)?.items || (raw as any)?.data || []);
                const scopedRequests = selectedProjectId
                    ? reqList.filter((r: any) => Number(r.project_id) === Number(selectedProjectId))
                    : reqList;
                setMaterialRequests(scopedRequests);
            } else {
                console.error("Site requests fetch failed:", reqResult.reason);
                setMaterialRequests([]);
            }

            // Handle purchase orders result
            if (posResult.status === "fulfilled") {
                const raw = posResult.value;
                const pos: any[] = Array.isArray(raw)
                    ? raw
                    : ((raw as any)?.items || (raw as any)?.data || []);
                const scopedPos = selectedProjectId
                    ? pos.filter((po: any) => Number(po.project_id) === Number(selectedProjectId))
                    : pos;
                const total = selectedProjectId
                    ? scopedPos.length
                    : (Array.isArray(raw) ? raw.length : ((raw as any)?.total ?? (raw as any)?.count ?? scopedPos.length));
                setPurchaseOrders(scopedPos);
                setTotalItems(total);
            } else {
                setPurchaseOrders([]);
                setTotalItems(0);
            }

            // Handle users result
            if (usersResult.status === "fulfilled") {
                const raw = usersResult.value;
                const usrList = Array.isArray(raw) ? raw : (raw?.items || raw?.data || []);
                const uMap: Record<number, string> = {};
                usrList.forEach((u: any) => {
                    const uid = u?.user_id || u?.id;
                    if (uid) {
                        uMap[uid] = u.full_name || u.name || u.username || `User ${uid}`;
                    }
                });
                setUsersMap(uMap);
            }

            // Handle projects result
            const pMap: Record<number, string> = {};
            assignedProjects.forEach(p => {
                if (p.id) pMap[p.id] = p.project_name;
            });
            if (projectsResult.status === "fulfilled") {
                const rawP = projectsResult.value;
                const pList = Array.isArray(rawP) ? rawP : (rawP?.items || rawP?.data || []);
                pList.forEach((p: any) => {
                    const pid = p?.id || p?.project_id;
                    if (pid && p?.project_name) {
                        pMap[pid] = p.project_name;
                    }
                });
            }
            setProjectsMap(pMap);
        } catch (err) {
            console.error("Failed to fetch procurement data", err);
            toast.error("Failed to sync supply chain data");
        } finally {
            setIsLoading(false);
        }
    }, [selectedProjectId, assignedProjects, currentPage, itemsPerPage, activeTab, purchaseType, assetId, boqItemId, purchaseDateFrom, purchaseDateTo]);

    const getProjectName = useCallback((pId?: number | null) => {
        if (!pId) return selectedProject?.project_name || "Unknown Project";
        if (selectedProjectId && selectedProjectId === pId && selectedProject?.project_name) {
            return selectedProject.project_name;
        }
        if (projectsMap[pId]) return projectsMap[pId];
        const assigned = assignedProjects.find(p => p.id === pId);
        if (assigned?.project_name) return assigned.project_name;
        return `Project #${pId}`;
    }, [selectedProjectId, selectedProject, projectsMap, assignedProjects]);

    const selectedPurchaseItem = useMemo(() => {
        return purchaseOrders.find(po => po.id === selectedPurchaseId);
    }, [purchaseOrders, selectedPurchaseId]);

    const masterMaterialMap = useMemo(() => {
        const map: Record<number, string> = {};
        masterMaterials.forEach((m: any) => {
            const id = Number(m?.id);
            const name = m?.name || m?.material_name || m?.title || "";
            if (id > 0 && name) map[id] = name;
        });
        return map;
    }, [masterMaterials]);

    const getMaterialMasterName = useCallback((item: any): string => {
        if (!item) return "—";
        if (item.material_master_name) return String(item.material_master_name);
        if (item.material_master?.name || item.material_master?.material_name) {
            return String(item.material_master.name || item.material_master.material_name);
        }
        if (item.material_master_id && masterMaterialMap[Number(item.material_master_id)]) {
            return masterMaterialMap[Number(item.material_master_id)];
        }
        if (Array.isArray(item.items) && item.items.length > 0) {
            const names = item.items
                .map((it: any) => it.material_master_name || masterMaterialMap[Number(it.material_master_id || 0)] || "")
                .filter(Boolean);
            if (names.length > 0) return Array.from(new Set(names)).join(", ");
        }
        return item.material_master_id ? `Material #${item.material_master_id}` : "—";
    }, [masterMaterialMap]);

    useEffect(() => { fetchData(); }, [fetchData]);

    useRealtimeSync("site-requests", () => fetchData(true), { intervalMs: 8000 });

    useEffect(() => {
        materialService.getSuppliers().then(s => setSuppliers(Array.isArray(s) ? s : [])).catch(() => setSuppliers([]));
        masterService.getEntities("materials").then(m => setMasterMaterials(Array.isArray(m) ? m : [])).catch(() => setMasterMaterials([]));
    }, []);

    useEffect(() => {
        if (!selectedProjectId) return;
        boqService.getBoqsByProject(selectedProjectId).then(b => setBoqItems(Array.isArray(b) ? b : [])).catch(() => setBoqItems([]));
        workOrderService.getWorkOrders({ project_id: selectedProjectId }).then(w => setWorkOrders(Array.isArray(w) ? w : [])).catch(() => setWorkOrders([]));
    }, [selectedProjectId]);
    useEffect(() => { setCurrentPage(1); }, [selectedProjectId, searchTerm, filterStatus, activeTab, activeStatFilter, requestTypeFilter, purchaseType, purchaseDateFrom, purchaseDateTo]);

    // ── Computed Stats ────────────────────────────────────────────
    const stats = useMemo(() => {
        const totalReq = materialRequests.length;
        const approvedReq = materialRequests.filter(r => String(r.status || "").toLowerCase() === "approved").length;
        const pendingReq = materialRequests.filter(r => String(r.status || "").toLowerCase() === "pending").length;
        const fulfillment = totalReq > 0 ? Math.round((approvedReq / totalReq) * 100) : 0;

        return {
            totalReq,
            approvedReq,
            pendingReq,
            fulfillment
        };
    }, [materialRequests]);

    // ── ACTIONS ───────────────────────────────────────────────────
    const handleApprove = async (id: number) => {
        setIsSubmitting(true);
        try {
            const updated = await siteRequestService.approveRequest(id);
            toast.success("Requisition approved!");
            setMaterialRequests(prev => prev.map(r => r.id === id ? { ...r, ...(updated || {}), status: updated?.status || "Approved" } : r));
            await fetchData(true);
            broadcastSync("site-requests");
        } catch (err: any) {
            const detail = err?.response?.data?.detail;
            toast.error(typeof detail === "string" ? detail : "Approval failed");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleReject = async (id: number) => {
        setIsSubmitting(true);
        try {
            const updated = await siteRequestService.rejectRequest(id);
            toast.success("Requisition rejected");
            setMaterialRequests(prev => prev.map(r => r.id === id ? { ...r, ...(updated || {}), status: updated?.status || "Rejected" } : r));
            await fetchData(true);
            broadcastSync("site-requests");
        } catch (err: any) {
            const detail = err?.response?.data?.detail;
            toast.error(typeof detail === "string" ? detail : "Rejection failed");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeletePurchase = async () => {
        if (!purchaseToDelete) return;
        setIsSubmitting(true);
        try {
            await equipmentService.deletePurchase(purchaseToDelete);
            toast.success("Purchase deleted successfully");
            setIsDeletePurchaseOpen(false);
            setPurchaseToDelete(null);
            fetchData();
        } catch {
            toast.error("Failed to delete purchase");
        } finally {
            setIsSubmitting(false);
        }
    };

    const openEditRequest = (item: SiteRequestResponse) => {
        setRequestToEdit(item);
        setEditRequestType(item.request_type || "Material");
        setEditRequestDescription(item.description || "");
        setEditRequestQuantity(item.quantity || 1);
        setIsEditRequestOpen(true);
    };

    const handleSaveEditRequest = async () => {
        if (!requestToEdit) return;
        if (!editRequestDescription.trim()) {
            toast.error("Please enter a description for the request.");
            return;
        }
        if (editRequestQuantity === "" || Number(editRequestQuantity) <= 0) {
            toast.error("Quantity must be greater than zero.");
            return;
        }

        setIsSubmitting(true);
        try {
            const updatedData = {
                request_type: editRequestType,
                description: editRequestDescription.trim(),
                quantity: Number(editRequestQuantity),
            };
            await siteRequestService.updateRequest(requestToEdit.id, updatedData);
            setMaterialRequests(prev => prev.map(r => r.id === requestToEdit.id ? { ...r, ...updatedData } : r));
            toast.success("Site request updated successfully");
            setIsEditRequestOpen(false);
            setRequestToEdit(null);
            await fetchData(true);
            broadcastSync("site-requests");
        } catch {
            toast.error("Failed to update request");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteRequest = async () => {
        if (!requestToDelete) return;
        setIsSubmitting(true);
        try {
            await siteRequestService.deleteRequest(requestToDelete);
            toast.success("Site request deleted successfully");
            setMaterialRequests(prev => prev.filter(r => r.id !== requestToDelete));
            setIsDeleteRequestOpen(false);
            setRequestToDelete(null);
            await fetchData(true);
            broadcastSync("site-requests");
        } catch {
            toast.error("Failed to delete request");
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCreateRequest = async () => {
        if (!selectedProjectId) {
            toast.error("Please select a project before creating a request.");
            return;
        }
        if (requestDescription.trim() === "") {
            toast.error("Please enter a description for the request.");
            return;
        }
        if (!multiItemMode && (requestQuantity === "" || requestQuantity <= 0)) {
            toast.error("Quantity must be greater than zero.");
            return;
        }

        setIsCreatingRequest(true);
        try {
            const payload: CreateSiteRequest = {
                project_id: selectedProjectId,
                request_type: requestType,
                description: requestDescription.trim(),
                fulfillment_mode: requestFulfillmentMode,
                work_order_id: requestWorkOrderId ? Number(requestWorkOrderId) : null,
                required_date: requestRequiredDate || null,
                remarks: requestRemarks.trim() || null,
            };
            if (multiItemMode) {
                const validLines = draftItems.filter(it => it.description?.trim() && Number(it.quantity) > 0);
                if (validLines.length === 0) {
                    toast.error("Add at least one valid line item.");
                    setIsCreatingRequest(false);
                    return;
                }
                payload.items = validLines.map(it => ({
                    material_master_id: it.material_master_id ? Number(it.material_master_id) : null,
                    boq_item_id: it.boq_item_id ? Number(it.boq_item_id) : null,
                    description: it.description.trim(),
                    quantity: Number(it.quantity),
                    unit: it.unit?.trim() || null,
                }));
            } else {
                payload.quantity = Number(requestQuantity);
                payload.material_master_id = requestMaterialMasterId ? Number(requestMaterialMasterId) : null;
                payload.boq_item_id = requestBoqItemId ? Number(requestBoqItemId) : null;
                payload.unit = requestUnit.trim() || null;
            }
            const created = await siteRequestService.createRequest(payload);
            setMaterialRequests(prev => [created, ...prev]);
            toast.success("Request created successfully.");
            setIsCreateModalOpen(false);
            setRequestType("Material");
            setRequestDescription("");
            setRequestQuantity("");
            setRequestUnit("");
            setRequestMaterialMasterId("");
            setRequestBoqItemId("");
            setRequestRequiredDate("");
            setRequestRemarks("");
            setMultiItemMode(false);
            setDraftItems([{ material_master_id: null, boq_item_id: null, description: "", quantity: 1, unit: "" }]);
            await fetchData(true);
            broadcastSync("site-requests");
        } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Failed to create request.");
        } finally {
            setIsCreatingRequest(false);
        }
    };

    const handleConvertToPO = async () => {
        if (!convertRequestTarget) return;

        const nextErrors: Record<string, string> = {};
        if (!convertSupplierId) {
            nextErrors.supplier = "Supplier is required.";
        }

        const hasItems = convertDraftItems.length > 0;
        if (!hasItems) {
            if (convertRate === "" || isNaN(Number(convertRate)) || Number(convertRate) <= 0) {
                nextErrors.rate = "Rate is required and must be greater than 0.";
            }
            if (convertQuantity !== "" && (isNaN(Number(convertQuantity)) || Number(convertQuantity) <= 0)) {
                nextErrors.quantity = "Quantity must be greater than 0.";
            }
        } else {
            convertDraftItems.forEach((it, idx) => {
                const effectiveRate = it.rate !== "" ? Number(it.rate) : (convertRate !== "" ? Number(convertRate) : 0);
                if (!effectiveRate || isNaN(effectiveRate) || effectiveRate <= 0) {
                    nextErrors[`item_rate_${idx}`] = "Rate > 0 required";
                }
                const effectiveQty = it.quantity !== "" ? Number(it.quantity) : (convertQuantity !== "" ? Number(convertQuantity) : 0);
                if (!effectiveQty || isNaN(effectiveQty) || effectiveQty <= 0) {
                    nextErrors[`item_qty_${idx}`] = "Qty > 0 required";
                }
            });
            if (Object.keys(nextErrors).some((k) => k.startsWith("item_rate_")) && convertRate === "") {
                nextErrors.rate = "Enter a valid Rate (> 0) above or for each item.";
            }
        }

        if (convertOverrunRequired && !convertOverrunReason.trim()) {
            nextErrors.overrun = "BOQ budget / BOM limit exceeded. Please enter Overrun Reason.";
        }

        setConvertErrors(nextErrors);

        if (Object.keys(nextErrors).length > 0) {
            const firstMsg = Object.values(nextErrors)[0];
            if (nextErrors.overrun) setConvertOverrunError(nextErrors.overrun);
            toast.error(firstMsg);
            return;
        }

        setConvertOverrunError("");
        setIsConvertingPO(true);
        try {
            const payload: any = {
                supplier_id: Number(convertSupplierId),
                rate: convertRate !== "" ? Number(convertRate) : undefined,
                quantity: convertQuantity !== "" ? Number(convertQuantity) : undefined,
                po_number: convertPoNumber.trim() || undefined,
                overrun_reason: convertOverrunReason.trim() || null,
            };
            if (hasItems) {
                payload.items = convertDraftItems.map((it) => ({
                    site_request_item_id: it.site_request_item_id,
                    material_master_id: it.material_master_id ? Number(it.material_master_id) : undefined,
                    rate: Number(it.rate !== "" ? it.rate : convertRate),
                    quantity: Number(it.quantity !== "" ? it.quantity : convertQuantity),
                }));
            }
            await siteRequestService.convertToPO(convertRequestTarget.id, payload);
            toast.success("Site Request converted to Purchase Order!");
            setMaterialRequests(prev => prev.map(r => r.id === convertRequestTarget.id ? { ...r, status: "Converted" } : r));
            setConvertRequestTarget(null);
            await fetchData(true);
            broadcastSync("site-requests");
        } catch (err: any) {
            const detail = err?.response?.data?.detail;
            const msg = typeof detail === "string" ? detail : detail?.message || "Failed to convert site request to PO";
            if (/exceeds remaining boq|boq budget|boq bom|overrun_reason|overrun reason/i.test(msg)) {
                setConvertOverrunRequired(true);
            }
            setConvertOverrunError(msg);
            toast.error(msg);
        } finally {
            setIsConvertingPO(false);
        }
    };

    const openConvertToPOModal = useCallback((item: SiteRequestResponse) => {
        setConvertRequestTarget(item);
        setConvertSupplierId("");
        setConvertRate("");
        setConvertQuantity(item.quantity ?? "");
        setConvertPoNumber(`PO-${String(item.id).padStart(5, "0")}`);
        setConvertOverrunReason("");
        setConvertOverrunRequired(false);
        setConvertOverrunError("");
        setConvertErrors({});
        const reqItems = Array.isArray(item.items) && item.items.length > 0 ? item.items : [];
        setConvertDraftItems(
            reqItems.map((it) => ({
                site_request_item_id: it.id,
                label: it.description || `Item #${it.id}`,
                material_master_id: it.material_master_id || item.material_master_id || "",
                rate: "",
                quantity: it.quantity ?? item.quantity ?? "",
            }))
        );
    }, []);

    const openFulfillFromStoreModal = useCallback(async (item: SiteRequestResponse) => {
        setFulfillRequestTarget(item);
        setFulfillWorkOrderId(item.work_order_id || "");
        setFulfillIssuedTo("Site Team");
        setFulfillRemarks("");
        setFulfillRemarksRequired(false);
        setFulfillErrorMsg("");
        setFulfillStoreMaterials([]);
        setFulfillDraftLines(buildFulfillStoreDraftLines(item, [], masterMaterialMap));
        setIsLoadingFulfillStore(true);
        try {
            const mats = await materialService.listMaterials(item.project_id, 0, 500);
            const storeList: StoreMaterialOption[] = Array.isArray(mats) ? mats : [];
            setFulfillStoreMaterials(storeList);
            setFulfillDraftLines(buildFulfillStoreDraftLines(item, storeList, masterMaterialMap));
        } catch {
            setFulfillStoreMaterials([]);
            setFulfillErrorMsg("Could not load project store inventory. Please verify stock before issuing.");
        } finally {
            setIsLoadingFulfillStore(false);
        }
    }, [masterMaterialMap]);

    const handleFulfillFromStore = async () => {
        if (!fulfillRequestTarget || isLoadingFulfillStore) return;
        const projLabel = getProjectName(fulfillRequestTarget.project_id);
        const validationErr = validateFulfillStoreLines(fulfillDraftLines, fulfillStoreMaterials, projLabel);
        if (validationErr) {
            setFulfillErrorMsg(validationErr);
            return;
        }
        if (fulfillRemarksRequired && !fulfillRemarks.trim()) {
            setFulfillErrorMsg("BOQ BOM limit exceeded. Please provide Remarks before issuing stock.");
            return;
        }
        setFulfillErrorMsg("");
        setIsFulfillingStore(true);
        try {
            const payload = buildFulfillStorePayload(fulfillDraftLines, fulfillStoreMaterials, {
                work_order_id: fulfillWorkOrderId ? Number(fulfillWorkOrderId) : (fulfillRequestTarget.work_order_id || null),
                issued_to: fulfillIssuedTo.trim() || "Site Team",
                remarks: fulfillRemarks.trim() || null,
            });
            await siteRequestService.fulfillFromStore(fulfillRequestTarget.id, payload);
            toast.success("Site Request fulfilled from Store Stock (MIN created)!");
            setMaterialRequests(prev => prev.map(r => r.id === fulfillRequestTarget.id ? { ...r, status: "Fulfilled" } : r));
            setFulfillRequestTarget(null);
            await fetchData(true);
            broadcastSync("site-requests");
        } catch (err: any) {
            const detail = err?.response?.data?.detail;
            const msg = typeof detail === "string" ? detail : detail?.message || "Failed to fulfill from store";
            if (/exceeds boq bom|bom limit|provide 'remarks'|remarks/i.test(msg)) {
                setFulfillRemarksRequired(true);
            }
            setFulfillErrorMsg(msg);
            toast.error(msg);
        } finally {
            setIsFulfillingStore(false);
        }
    };


    const activeTabData = useMemo(() => {
        if (activeTab === "material") {
            let data = materialRequests;
            if (selectedProjectId) data = data.filter(r => Number(r.project_id) === Number(selectedProjectId));
            if (activeStatFilter === "Pending") data = data.filter(r => String(r.status || "").toLowerCase() === "pending");
            if (filterStatus !== "All") data = data.filter(r => String(r.status || "").toLowerCase() === filterStatus.toLowerCase());
            if (requestTypeFilter !== "All") data = data.filter(r => String(r.request_type || "").toLowerCase() === requestTypeFilter.toLowerCase());
            if (searchTerm) {
                const s = searchTerm.toLowerCase();
                data = data.filter(r =>
                    (r.description || "").toLowerCase().includes(s) ||
                    (r.request_type || "").toLowerCase().includes(s) ||
                    (r.fulfillment_mode || "").toLowerCase().includes(s) ||
                    getMaterialMasterName(r).toLowerCase().includes(s) ||
                    String(r.id).includes(s)
                );
            }
            return [...data].sort((a, b) => b.id - a.id);
        } else {
            let data = purchaseOrders;
            if (selectedProjectId) data = data.filter(po => Number(po.project_id) === Number(selectedProjectId));
            if (activeStatFilter === "Open") data = data.filter(po => po.status !== "COMPLETED" && po.status !== "CANCELLED");
            if (filterStatus !== "All") data = data.filter(po => po.status === filterStatus);
            if (purchaseType) {
                data = data.filter(po => (po.purchase_type || "").toUpperCase() === purchaseType.toUpperCase());
            }
            if (purchaseDateFrom) {
                data = data.filter(po => po.purchase_date >= purchaseDateFrom);
            }
            if (purchaseDateTo) {
                data = data.filter(po => po.purchase_date <= purchaseDateTo);
            }
            if (searchTerm) {
                const s = searchTerm.toLowerCase();
                data = data.filter(po =>
                    (po.asset_name || "").toLowerCase().includes(s) ||
                    (po.vendor_name || "").toLowerCase().includes(s) ||
                    (po.invoice_number || "").toLowerCase().includes(s) ||
                    (po.purchase_type || "").toLowerCase().includes(s) ||
                    String(po.id).includes(s)
                );
            }
            return [...data].sort((a, b) => b.id - a.id);
        }
    }, [activeTab, selectedProjectId, materialRequests, purchaseOrders, searchTerm, filterStatus, activeStatFilter, requestTypeFilter, purchaseType, purchaseDateFrom, purchaseDateTo, getMaterialMasterName]);

    const paginatedData = useMemo(() => {
        if (activeTab === "purchase-order" && !selectedProjectId && activeStatFilter === "All" && filterStatus === "All" && !searchTerm && purchaseOrders.length <= itemsPerPage) {
            return activeTabData;
        }
        const start = (currentPage - 1) * itemsPerPage;
        return activeTabData.slice(start, start + itemsPerPage);
    }, [activeTab, activeTabData, currentPage, itemsPerPage, selectedProjectId, activeStatFilter, filterStatus, searchTerm, purchaseOrders.length]);

    const getFulfillmentModeBadge = (mode?: string | null) => {
        const m = String(mode || "PURCHASE").toUpperCase();
        if (m === "STORE_ISSUE") return "bg-indigo-50 text-indigo-700 border-indigo-200";
        if (m === "MIXED") return "bg-amber-50 text-amber-700 border-amber-200";
        return "bg-blue-50 text-blue-700 border-blue-200";
    };

    const getStatusBadge = (status: string) => {
        const s = status.toUpperCase();
        if (s === "APPROVED" || s === "COMPLETED") return "bg-emerald-100 text-emerald-600";
        if (s === "CONVERTED") return "bg-blue-100 text-blue-600";
        if (s === "FULFILLED") return "bg-indigo-100 text-indigo-600";
        if (s === "PENDING" || s === "CREATED" || s === "PROCESSING") return "bg-amber-100 text-amber-600";
        if (s === "REJECTED" || s === "CANCELLED") return "bg-rose-100 text-rose-600";
        return "bg-slate-100 text-slate-500";
    };

    return (
        <div className="min-h-screen bg-slate-50 font-inter">
            <Navbar
                title="Supply Chain Hub"
                breadcrumb={["Manager", "Procurement", activeTab === "material" ? "Material Requests" : "Purchase Orders"]}
            />

            <PageTransition className="p-3 sm:p-6 pb-28 sm:pb-12 max-w-full overflow-x-hidden">
                {/* ── Header ── */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 mb-6 sm:mb-8">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Supply Chain Orchestrator</h1>
                        <p className="text-slate-500 text-xs sm:text-sm mt-1">Directing site requisitions and procurement pipelines.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        <ProjectSelector variant="page" />
                        <button
                            onClick={() => fetchData(false)}
                            disabled={isLoading}
                            className="p-2 bg-white border border-slate-200 rounded-xl text-slate-500 hover:text-primary hover:border-primary/30 transition-all shadow-sm disabled:opacity-40"
                            title="Refresh data"
                        >
                            <RotateCcw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                        </button>
                        {activeTab === "material" && (
                            <button onClick={() => setIsCreateModalOpen(true)} className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-primary text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95">
                                <FileText className="w-4 h-4" /> Create Request
                            </button>
                        )}
                        {activeTab === "purchase-order" && (
                            <button onClick={() => setIsCreatePurchaseModalOpen(true)} className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-primary text-white rounded-xl text-xs sm:text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95">
                                <ShoppingCart className="w-4 h-4" /> Create Purchase
                            </button>
                        )}
                    </div>
                </div>

                {/* ── Tab Switcher ── */}
                <div className="flex items-center gap-1.5 sm:gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm w-full sm:w-fit mb-6 overflow-x-auto">
                    <button
                        onClick={() => { setActiveTab("material"); setCurrentPage(1); setSearchTerm(""); setFilterStatus("All"); }}
                        className={`flex-1 sm:flex-initial text-center px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${activeTab === "material" ? "bg-slate-100 text-slate-800 shadow-sm" : "text-slate-500 hover:bg-slate-50"
                            }`}
                    >
                        Site Requisitions
                    </button>
                    <button
                        onClick={() => { setActiveTab("purchase-order"); setCurrentPage(1); setSearchTerm(""); setFilterStatus("All"); setPurchaseType(""); setAssetId(""); setPurchaseDateFrom(""); setPurchaseDateTo(""); setBoqItemId(""); }}
                        className={`flex-1 sm:flex-initial text-center px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${activeTab === "purchase-order" ? "bg-slate-100 text-slate-800 shadow-sm" : "text-slate-500 hover:bg-slate-50"
                            }`}
                    >
                        Purchase Orders
                    </button>
                </div>

                {/* ── Stat Cards ── */}
                {activeTab === "material" && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6 mb-6 sm:mb-8">
                        {[
                            { title: "TOTAL LOGS", value: stats.totalReq.toString(), sub: "All Requests", accent: "text-slate-800", filter: "All" },
                            { title: "APPROVED", value: stats.approvedReq.toString(), sub: "Released for Site", accent: "text-emerald-500", filter: "Approved" },
                            { title: "PENDING REVIEW", value: stats.pendingReq.toString(), sub: "PM Validation", accent: "text-amber-500", filter: "Pending" },
                            { title: "FULFILLMENT", value: `${stats.fulfillment}%`, sub: "Procurement Yield", accent: "text-blue-500", filter: "All" },
                        ].map(s => (
                            <div key={s.title} onClick={() => s.filter && setActiveStatFilter(s.filter)}
                                className="bg-white rounded-xl p-4 sm:p-6 shadow-sm border border-slate-100 hover:shadow-md cursor-pointer transition-all group">
                                <p className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 sm:mb-3 group-hover:text-primary transition-colors">{s.title}</p>
                                <p className={`text-2xl sm:text-3xl font-bold mb-1 ${s.accent}`}>{s.value}</p>
                                <p className="text-[10px] text-slate-400 font-medium">{s.sub}</p>
                            </div>
                        ))}
                    </div>
                )}


                {/* ── Main List Container ── */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden mb-6">
                    <div className="p-4 sm:p-5 border-b border-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 bg-slate-50/20">
                        <div className="flex flex-1 items-center gap-4 max-w-md w-full">
                            <div className="relative w-full">
                                <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input type="text" placeholder={`Search ${activeTab === "material" ? "requests" : "orders"}...`} value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                                    className="w-full pl-11 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-bold" />
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            {activeTab === "material" && (
                                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                                    className="bg-white border border-slate-200 rounded-xl px-3 sm:px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-600 outline-none shadow-sm cursor-pointer hover:border-primary/50 transition-colors">
                                    <option value="All">All Status</option>
                                    <option value="Pending">Pending</option>
                                    <option value="Approved">Approved</option>
                                    <option value="Fulfilled">Fulfilled</option>
                                    <option value="Rejected">Rejected</option>
                                </select>
                            )}
                            {activeTab === "material" && (
                                <select value={requestTypeFilter} onChange={e => setRequestTypeFilter(e.target.value)}
                                    className="bg-white border border-slate-200 rounded-xl px-3 sm:px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-slate-600 outline-none shadow-sm cursor-pointer hover:border-primary/50 transition-colors">
                                    <option value="All">All Types</option>
                                    <option value="Material">Material</option>
                                    <option value="Equipment">Equipment</option>
                                    <option value="Labour">Labour</option>
                                    <option value="Work">Work</option>
                                </select>
                            )}
                            {activeTab === "purchase-order" && (
                                <>
                                    <select value={purchaseType} onChange={e => setPurchaseType(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-[10px] font-bold text-slate-600 outline-none shadow-sm cursor-pointer">
                                        <option value="">Type</option>
                                        <option value="NEW">New</option>
                                        <option value="USED">Used</option>
                                        <option value="RENT">Rental</option>
                                        <option value="SPARE_PART">Spare Part</option>
                                    </select>
                                    <input type="date" value={purchaseDateFrom} onChange={e => setPurchaseDateFrom(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-[10px] font-bold text-slate-600 outline-none shadow-sm" title="Date From" />
                                    <input type="date" value={purchaseDateTo} onChange={e => setPurchaseDateTo(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-[10px] font-bold text-slate-600 outline-none shadow-sm" title="Date To" />
                                </>
                            )}
                            {activeStatFilter !== "All" && (
                                <button onClick={() => setActiveStatFilter("All")} className="p-2 text-slate-400 hover:text-rose-500 bg-white border border-slate-200 rounded-xl shadow-sm transition-all hover:bg-rose-50">
                                    <RotateCcw className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Desktop Table View */}
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full min-w-[900px] text-left">
                            <thead>
                                {activeTab === "material" ? (
                                    <tr className="bg-slate-100 text-slate-700 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                                        <th className="px-6 py-4">Project Name</th>
                                        <th className="px-6 py-4">Request Type</th>
                                        <th className="px-6 py-4">Description</th>
                                        <th className="px-6 py-4">Material Master Name</th>
                                        <th className="px-6 py-4 whitespace-nowrap">Fulfillment Mode</th>
                                        <th className="px-6 py-4">Quantity</th>
                                        <th className="px-6 py-4">Requested By</th>
                                        <th className="px-6 py-4">Approved By</th>
                                        <th className="px-6 py-4">Status</th>
                                        <th className="px-6 py-4 text-right">Actions</th>
                                    </tr>
                                ) : (
                                    <tr className="bg-slate-100 text-slate-800 text-xs font-black uppercase tracking-wider border-b border-slate-200">
                                        <th className="px-6 py-4 font-bold text-slate-800">Project Name</th>
                                        <th className="px-6 py-4 font-bold text-slate-800">Type</th>
                                        <th className="px-6 py-4 font-bold text-slate-800">Asset Name</th>
                                        <th className="px-6 py-4 font-bold text-slate-800">Purchase Date</th>
                                        <th className="px-6 py-4 font-bold text-slate-800">Vendor</th>
                                        <th className="px-6 py-4 font-bold text-slate-800">Quantity</th>
                                        <th className="px-6 py-4 font-bold text-slate-800">Unit Price</th>
                                        <th className="px-6 py-4 font-bold text-slate-800">Total Price</th>
                                        <th className="px-6 py-4 text-right font-bold text-slate-800">Actions</th>
                                    </tr>
                                )}
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                                {isLoading ? (
                                    <tr>
                                        <td colSpan={activeTab === "material" ? 10 : 9} className="px-6 py-20 text-center">
                                            <div className="inline-block w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4" />
                                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Syncing ledger...</p>
                                        </td>
                                    </tr>
                                ) : paginatedData.length > 0 ? paginatedData.map((item: any) => (
                                    activeTab === "material" ? (
                                        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors group">
                                            <td className="px-6 py-4 text-sm font-bold text-slate-800">{getProjectName(item.project_id)}</td>
                                            <td className="px-6 py-4 text-sm font-bold text-slate-800">{item.request_type}</td>
                                            <td className="px-6 py-4 text-sm text-slate-600 truncate max-w-[200px]" title={item.description}>{item.description}</td>
                                            <td className="px-6 py-4 text-sm font-semibold text-slate-700 whitespace-nowrap">{getMaterialMasterName(item)}</td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border ${getFulfillmentModeBadge(item.fulfillment_mode)}`}>
                                                    {(item.fulfillment_mode || "PURCHASE").replace(/_/g, " ")}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-sm font-bold text-slate-800">{item.quantity}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-slate-700 whitespace-nowrap">
                                                {usersMap[item.requested_by] || (item.requested_by ? `User #${item.requested_by}` : "—")}
                                            </td>
                                            <td className="px-6 py-4 text-sm font-medium text-slate-700 whitespace-nowrap">
                                                {usersMap[item.approved_by] || (item.approved_by ? `User #${item.approved_by}` : "—")}
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest border shadow-sm ${getStatusBadge(item.status)}`}>
                                                    {item.status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <button
                                                        onClick={() => setSelectedRequest(item)}
                                                        className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all shadow-sm bg-white border border-slate-100"
                                                        title="View Details"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => openEditRequest(item)}
                                                        className="p-2 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded-xl transition-all shadow-sm bg-white border border-slate-100"
                                                        title="Edit Request"
                                                    >
                                                        <Edit2 className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        onClick={() => { setRequestToDelete(item.id); setIsDeleteRequestOpen(true); }}
                                                        className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all shadow-sm bg-white border border-slate-100"
                                                        title="Delete Request"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                    {String(item.status || "").toLowerCase() === "pending" && (
                                                        <div className="flex items-center gap-1.5 border-l border-slate-200 pl-1.5 ml-1">
                                                            <button onClick={() => handleApprove(item.id)} disabled={isSubmitting}
                                                                className="p-2 text-emerald-500 hover:bg-emerald-50 rounded-xl transition-all shadow-sm bg-white border border-slate-100" title="Approve">
                                                                <Check className="w-4 h-4" />
                                                            </button>
                                                            <button onClick={() => handleReject(item.id)} disabled={isSubmitting}
                                                                className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-all shadow-sm bg-white border border-slate-100" title="Reject">
                                                                <X className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    )}
                                                    {String(item.status || "").toLowerCase() === "approved" && String(item.request_type || "").toLowerCase() === "material" && (
                                                        <div className="flex items-center gap-1.5 border-l border-slate-200 pl-1.5 ml-1">
                                                            <button
                                                                onClick={() => openConvertToPOModal(item)}
                                                                className="px-2.5 py-1.5 text-[11px] font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl transition-all"
                                                                title="Convert to PO"
                                                            >
                                                                To PO
                                                            </button>
                                                            <button
                                                                onClick={() => openFulfillFromStoreModal(item)}
                                                                className="px-2.5 py-1.5 text-[11px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-all"
                                                                title="Fulfill directly from Store"
                                                            >
                                                                From Store
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors group">
                                            <td className="px-6 py-4">
                                                <span className="text-xs font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-lg uppercase tracking-wider shadow-sm">
                                                    {getProjectName(item.project_id)}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md uppercase tracking-wider font-mono border border-slate-200">
                                                    {({ NEW: 'New', USED: 'Used', RENT: 'Rental', SPARE_PART: 'Spare Part' } as Record<string, string>)[item.purchase_type] || item.purchase_type || "—"}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className="text-sm font-bold text-slate-800 leading-tight">
                                                    {item.asset_name || (item.asset_id ? `Asset #${item.asset_id}` : "N/A")}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className="text-sm font-medium text-slate-600">
                                                    {item.purchase_date || "N/A"}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-bold text-slate-800 leading-tight">
                                                        {item.vendor_name || "N/A"}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className="text-sm font-bold text-slate-800 tabular-nums">
                                                    {item.quantity || 1}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className="text-sm font-bold text-slate-800 tabular-nums">
                                                    ₹{(item.unit_price || 0).toLocaleString()}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className="text-sm font-bold text-slate-800 tabular-nums">
                                                    ₹{((item.total_amount !== undefined && item.total_amount !== null)
                                                        ? item.total_amount
                                                        : ((item.quantity || 1) * (item.unit_price || 0))
                                                    ).toLocaleString()}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button onClick={() => { setSelectedPurchaseId(item.id); setIsViewPurchaseOpen(true); }}
                                                        className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all shadow-sm bg-white border border-slate-100" title="View">
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                    <button onClick={() => { setSelectedPurchaseId(item.id); setIsEditPurchaseOpen(true); }}
                                                        className="p-2 text-slate-400 hover:text-blue-500 hover:bg-blue-500/10 rounded-xl transition-all shadow-sm bg-white border border-slate-100" title="Edit">
                                                        <Edit2 className="w-4 h-4" />
                                                    </button>
                                                    <button onClick={() => { setPurchaseToDelete(item.id); setIsDeletePurchaseOpen(true); }} disabled={isSubmitting}
                                                        className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-all shadow-sm bg-white border border-slate-100" title="Delete">
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                )) : (
                                    <tr>
                                        <td colSpan={activeTab === "material" ? 10 : 9} className="px-6 py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                                            No {activeTab === "material" ? "requisitions" : "purchase orders"} archived for this project.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile Cards View */}
                    <div className="md:hidden divide-y divide-slate-100">
                        {isLoading ? (
                            <div className="px-6 py-16 text-center">
                                <div className="inline-block w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4" />
                                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Syncing ledger...</p>
                            </div>
                        ) : paginatedData.length > 0 ? (
                            paginatedData.map((item: any) => (
                                activeTab === "material" ? (
                                    <div key={item.id} className="p-4 space-y-3 bg-white hover:bg-slate-50/50 transition-colors">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-[10px] font-black text-primary bg-primary/5 px-2 py-0.5 rounded uppercase tracking-wider">
                                                    {getProjectName(item.project_id)}
                                                </span>
                                                <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                                    {item.request_type}
                                                </span>
                                            </div>
                                            <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider border shadow-sm ${getStatusBadge(item.status)}`}>
                                                {item.status}
                                            </span>
                                        </div>

                                        <div>
                                            <p className="text-sm font-semibold text-slate-800 break-words">{item.description}</p>
                                            <p className="text-xs text-slate-600 font-semibold mt-0.5">Material Master: <span className="text-slate-800">{getMaterialMasterName(item)}</span></p>
                                            <div className="flex flex-wrap items-center gap-2 mt-1">
                                                <p className="text-xs text-slate-500 font-bold">Quantity: <span className="text-slate-800">{item.quantity}</span></p>
                                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${getFulfillmentModeBadge(item.fulfillment_mode)}`}>
                                                    {(item.fulfillment_mode || "PURCHASE").replace(/_/g, " ")}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between pt-2 border-t border-slate-50 text-xs text-slate-500">
                                            <div className="flex flex-col text-[11px]">
                                                <span><strong className="text-slate-400 uppercase text-[9px]">Requested By:</strong> {usersMap[item.requested_by] || (item.requested_by ? `User #${item.requested_by}` : "—")}</span>
                                                <span><strong className="text-slate-400 uppercase text-[9px]">Approved By:</strong> {usersMap[item.approved_by] || (item.approved_by ? `User #${item.approved_by}` : "—")}</span>
                                            </div>
                                            <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-50 flex-wrap">
                                                <button
                                                    onClick={() => setSelectedRequest(item)}
                                                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-slate-600 bg-slate-50 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
                                                    title="View"
                                                >
                                                    <Eye className="w-3.5 h-3.5" /> View
                                                </button>
                                                <button
                                                    onClick={() => openEditRequest(item)}
                                                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-amber-600 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors border border-amber-200"
                                                    title="Edit"
                                                >
                                                    <Edit2 className="w-3.5 h-3.5" /> Edit
                                                </button>
                                                <button
                                                    onClick={() => { setRequestToDelete(item.id); setIsDeleteRequestOpen(true); }}
                                                    className="flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors border border-rose-200"
                                                    title="Delete"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" /> Delete
                                                </button>
                                                {String(item.status || "").toLowerCase() === "pending" && (
                                                    <div className="flex items-center gap-1 pl-1">
                                                        <button onClick={() => handleApprove(item.id)} disabled={isSubmitting}
                                                            className="p-1.5 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-all border border-emerald-200" title="Approve">
                                                            <Check className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button onClick={() => handleReject(item.id)} disabled={isSubmitting}
                                                            className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-all border border-rose-200" title="Reject">
                                                            <X className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div key={item.id} className="p-4 space-y-3 bg-white hover:bg-slate-50/50 transition-colors">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-[10px] font-black text-primary bg-primary/5 px-2 py-0.5 rounded-md uppercase tracking-wider">
                                                    {getProjectName(item.project_id)}
                                                </span>
                                                <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md uppercase">
                                                    {({ NEW: 'New', USED: 'Used', RENT: 'Rental', SPARE_PART: 'Spare Part' } as Record<string, string>)[item.purchase_type] || item.purchase_type}
                                                </span>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-sm font-black text-slate-900 tabular-nums">
                                                    ₹{((item.total_amount !== undefined && item.total_amount !== null) ? item.total_amount : ((item.quantity || 1) * (item.unit_price || 0))).toLocaleString()}
                                                </div>
                                                <div className="text-[10px] text-slate-400 font-semibold">
                                                    {item.quantity || 1} Qty @ ₹{(item.unit_price || 0).toLocaleString()}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 text-xs">
                                            <div>
                                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Asset Name</span>
                                                <span className="font-bold text-slate-800 break-words">{item.asset_name || (item.asset_id ? `Asset #${item.asset_id}` : "N/A")}</span>
                                            </div>
                                            <div>
                                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Purchase Date</span>
                                                <span className="text-sm font-medium text-slate-700 block">{item.purchase_date || "N/A"}</span>
                                            </div>
                                            <div>
                                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Unit Price</span>
                                                <span className="font-bold text-slate-800 tabular-nums">₹{(item.unit_price || 0).toLocaleString()}</span>
                                                <span className="text-[10px] text-slate-400 block">{item.quantity || 1} Qty</span>
                                            </div>
                                            <div>
                                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Price</span>
                                                <span className="font-bold text-slate-800 tabular-nums">₹{((item.total_amount !== undefined && item.total_amount !== null) ? item.total_amount : ((item.quantity || 1) * (item.unit_price || 0))).toLocaleString()}</span>
                                            </div>
                                            <div className="col-span-2 pt-1 border-t border-slate-50">
                                                <span className="text-[10px] uppercase font-bold text-slate-400 block">Vendor</span>
                                                <span className="font-bold text-slate-800 break-words">{item.vendor_name || "N/A"}</span>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-50">
                                            <button
                                                onClick={() => { setSelectedPurchaseId(item.id); setIsViewPurchaseOpen(true); }}
                                                className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-primary bg-slate-50 hover:bg-primary/10 rounded-xl transition-all border border-slate-200"
                                            >
                                                <Eye className="w-3.5 h-3.5" /> View
                                            </button>
                                            <button
                                                onClick={() => { setSelectedPurchaseId(item.id); setIsEditPurchaseOpen(true); }}
                                                className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-all border border-blue-200"
                                            >
                                                <Edit2 className="w-3.5 h-3.5" /> Edit
                                            </button>
                                            <button
                                                onClick={() => { setPurchaseToDelete(item.id); setIsDeletePurchaseOpen(true); }}
                                                disabled={isSubmitting}
                                                className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition-all border border-rose-200"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" /> Delete
                                            </button>
                                        </div>
                                    </div>
                                )
                            ))
                        ) : (
                            <div className="px-6 py-16 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                                No {activeTab === "material" ? "requisitions" : "purchase orders"} archived for this project.
                            </div>
                        )}
                    </div>

                    {/* Pagination */}
                    {!isLoading && (
                        <Pagination
                            currentPage={Math.max(0, currentPage - 1)}
                            totalItems={activeTab === "purchase-order"
                                ? (selectedProjectId || activeStatFilter !== "All" || filterStatus !== "All" || searchTerm || purchaseOrders.length > totalItems ? activeTabData.length : totalItems)
                                : activeTabData.length}
                            pageSize={itemsPerPage}
                            onPageChange={(page) => setCurrentPage(page + 1)}
                            label={activeTab === "purchase-order" ? "Purchase Orders" : "Requisitions"}
                        />
                    )}
                </div>
            </PageTransition>

            {/* ── Detail Modals ── */}
            <Modal isOpen={!!selectedRequest} onClose={() => setSelectedRequest(null)} title="Requisition Details" maxWidth="max-w-xl" footer={<button type="button" onClick={() => setSelectedRequest(null)} className="px-6 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95">Close</button>}>
                {selectedRequest && (
                    <div className="p-6 space-y-6">
                        <div className={`rounded-2xl p-6 text-white shadow-lg ${selectedRequest.status === 'Approved' ? 'bg-emerald-600' : selectedRequest.status === 'Pending' ? 'bg-amber-600' : 'bg-rose-600'}`}>
                            <p className="text-[10px] font-bold uppercase tracking-widest opacity-70 mb-1">Procurement Record</p>
                            <h3 className="text-xl font-bold mb-3">{selectedRequest.request_type} Request</h3>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-white/10 rounded-xl p-3 border border-white/10">
                                    <p className="text-[9px] font-bold uppercase opacity-70">Status</p>
                                    <p className="font-bold text-base">{selectedRequest.status.toUpperCase()}</p>
                                </div>
                                <div className="bg-white/10 rounded-xl p-3 border border-white/10">
                                    <p className="text-[9px] font-bold uppercase opacity-70">Quantity</p>
                                    <p className="font-bold text-base">{selectedRequest.quantity} UNITS</p>
                                </div>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Project</p>
                                <p className="font-bold text-slate-800 mt-0.5">{getProjectName(selectedRequest.project_id)}</p>
                            </div>
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Requested By</p>
                                <p className="font-bold text-slate-800 mt-0.5">{usersMap[selectedRequest.requested_by] || (selectedRequest.requested_by ? `User #${selectedRequest.requested_by}` : "—")}</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                                <p className="text-[9px] font-bold text-slate-400 uppercase">Mode</p>
                                <p className="font-bold text-slate-800">{selectedRequest.fulfillment_mode || "PURCHASE"}</p>
                            </div>
                            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                                <p className="text-[9px] font-bold text-slate-400 uppercase">Unit</p>
                                <p className="font-bold text-slate-800">{selectedRequest.unit || "Units"}</p>
                            </div>
                            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                                <p className="text-[9px] font-bold text-slate-400 uppercase">Required Date</p>
                                <p className="font-bold text-slate-800">{selectedRequest.required_date || "—"}</p>
                            </div>
                            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                                <p className="text-[9px] font-bold text-slate-400 uppercase">Work Order</p>
                                <p className="font-bold text-slate-800">{selectedRequest.work_order_id ? `WO #${selectedRequest.work_order_id}` : "—"}</p>
                            </div>
                        </div>
                        {Array.isArray(selectedRequest.items) && selectedRequest.items.length > 0 && (
                            <div className="space-y-2">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Multi-Item Breakdown ({selectedRequest.items.length})</p>
                                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                                    {selectedRequest.items.map((it, idx) => (
                                        <div key={idx} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                                            <div>
                                                <p className="font-bold text-slate-800">{it.description}</p>
                                                <p className="text-[10px] text-slate-400">Qty: {it.quantity} {it.unit || ""} {it.fulfilled_quantity !== undefined ? `| Fulfilled: ${it.fulfilled_quantity}` : ""}</p>
                                            </div>
                                            {it.status && <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold uppercase">{it.status}</span>}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                        <div className="space-y-1.5">
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Description / Narrative</p>
                            <div className="p-4 bg-slate-50 rounded-xl text-sm font-semibold text-slate-700 leading-relaxed border border-slate-100">
                                {selectedRequest.description || "—"}
                            </div>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Edit Site Request Modal */}
            <Modal isOpen={isEditRequestOpen} onClose={() => { setIsEditRequestOpen(false); setRequestToEdit(null); }} title="Edit Site Request" maxWidth="max-w-lg">
                <div className="p-6 space-y-6">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Project</p>
                        <p className="text-sm font-bold text-slate-900 mt-1">{getProjectName(requestToEdit?.project_id)}</p>
                    </div>

                    <div className="grid gap-4">
                        <div className="space-y-2">
                            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block">Request Type <span className="text-rose-500">*</span></label>
                            <select value={editRequestType} onChange={e => setEditRequestType(e.target.value)}
                                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20">
                                <option value="Material">Material</option>
                                <option value="Labour">Labour</option>
                                <option value="Equipment">Equipment</option>
                                <option value="Work">Work</option>
                            </select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block">Description <span className="text-rose-500">*</span></label>
                            <textarea required value={editRequestDescription} onChange={e => setEditRequestDescription(e.target.value)} rows={4}
                                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" placeholder="Describe the request" />
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block">Quantity <span className="text-rose-500">*</span></label>
                            <input type="number" min={1} value={editRequestQuantity} onChange={e => setEditRequestQuantity(e.target.value === "" ? "" : Number(e.target.value))}
                                className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
                        <button type="button" onClick={() => { setIsEditRequestOpen(false); setRequestToEdit(null); }}
                            className="rounded-2xl border border-slate-200 bg-slate-100 hover:bg-slate-200 px-5 py-3 text-sm font-bold text-slate-700 transition-all">
                            Cancel
                        </button>
                        <button type="button" onClick={handleSaveEditRequest} disabled={isSubmitting}
                            className="rounded-2xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all disabled:opacity-50">
                            {isSubmitting ? "Saving..." : "Save Changes"}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Delete Site Request Modal */}
            <Modal isOpen={isDeleteRequestOpen} onClose={() => { setIsDeleteRequestOpen(false); setRequestToDelete(null); }} title="Confirm Deletion" maxWidth="max-w-md">
                <div className="p-6 space-y-4">
                    <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
                        <Trash2 className="w-6 h-6" />
                    </div>
                    <p className="text-center text-sm font-bold text-slate-800">Are you sure you want to delete this site request?</p>
                    <p className="text-center text-xs text-slate-500">This action cannot be undone.</p>
                    <div className="flex justify-center gap-3 pt-4">
                        <button type="button" onClick={() => { setIsDeleteRequestOpen(false); setRequestToDelete(null); }}
                            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-bold transition-all">
                            Cancel
                        </button>
                        <button type="button" onClick={handleDeleteRequest} disabled={isSubmitting}
                            className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-bold transition-all disabled:opacity-50">
                            {isSubmitting ? "Deleting..." : "Delete"}
                        </button>
                    </div>
                </div>
            </Modal>

            <Modal isOpen={!!selectedPO} onClose={() => setSelectedPO(null)} title="Purchase Order Analysis" maxWidth="max-w-xl">
                {selectedPO && (
                    <div className="p-6 space-y-6">
                        <div className="bg-slate-900 rounded-2xl p-8 text-white shadow-xl">
                            <p className="text-[10px] font-bold uppercase tracking-widest opacity-60 mb-1">Electronic Order Sheet</p>
                            <h3 className="text-xl font-bold mb-4">{selectedPO.material_name}</h3>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                                    <p className="text-[9px] font-bold uppercase opacity-60">Total Value</p>
                                    <p className="font-bold text-lg">₹{(selectedPO.total_amount || 0).toLocaleString()}</p>
                                </div>
                                <div className="bg-white/5 rounded-xl p-3 border border-white/5">
                                    <p className="text-[9px] font-bold uppercase opacity-60">Order Status</p>
                                    <p className="font-bold text-lg tracking-widest text-primary">{selectedPO.status}</p>
                                </div>
                            </div>
                        </div>
                        {(selectedPO as any).overrun_reason && (
                            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200">
                                <p className="text-[10px] font-black text-amber-900 uppercase tracking-wider">BOQ Budget / BOM Overrun Reason</p>
                                <p className="text-sm font-semibold text-amber-950 mt-1">{(selectedPO as any).overrun_reason}</p>
                            </div>
                        )}
                        <div className="grid grid-cols-2 gap-4">
                            {[
                                ["Quantity", `${selectedPO.quantity} Units`],
                                ["Rate", `₹${selectedPO.rate}/unit`],
                                ["Supplier Ref", `#SUP-${selectedPO.supplier_id}`],
                                ["Project Ref", `#PRJ-${selectedPO.project_id}`],
                            ].map(([l, v]) => (
                                <div key={l} className="p-4 border border-slate-100 rounded-2xl bg-slate-50/50">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">{l}</p>
                                    <p className="text-sm font-bold text-slate-800 uppercase tabular-nums">{v}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </Modal>

            <Modal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title="Create Site Request" maxWidth="max-w-3xl">
                <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto font-inter">
                    {/* Project & Overview Section */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                            <div>
                                <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">Request Details</h3>
                                <p className="text-xs text-slate-500 mt-0.5">Specify project, requisition type, fulfillment mode, and summary.</p>
                            </div>
                            <div className="rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2 shrink-0">
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600 block">Assigned Project <span className="text-rose-500">*</span></span>
                                <span className="text-sm font-bold text-slate-900">{selectedProject?.project_name || "No project selected"}</span>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">
                                    Request Type <span className="text-rose-500">*</span>
                                </label>
                                <select
                                    value={requestType}
                                    onChange={e => setRequestType(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                                >
                                    <option value="Material">Material</option>
                                    <option value="Labour">Labour</option>
                                    <option value="Equipment">Equipment</option>
                                    <option value="Work">Work</option>
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">
                                    Fulfillment Mode
                                </label>
                                <select
                                    value={requestFulfillmentMode}
                                    onChange={e => setRequestFulfillmentMode(e.target.value as any)}
                                    className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                                >
                                    <option value="PURCHASE">PURCHASE (PO)</option>
                                    <option value="STORE_ISSUE">STORE ISSUE</option>
                                    <option value="MIXED">MIXED</option>
                                </select>
                            </div>

                            <div className="space-y-1.5">
                                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">
                                    Work Order <span className="text-slate-400 font-semibold normal-case text-[11px]">(Optional)</span>
                                </label>
                                <select
                                    value={requestWorkOrderId}
                                    onChange={e => setRequestWorkOrderId(e.target.value ? Number(e.target.value) : "")}
                                    className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                                >
                                    <option value="">-- None --</option>
                                    {workOrders.map((wo: any) => (
                                        <option key={wo.id} value={wo.id}>{wo.work_order_number || `WO-${wo.id}`}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">
                                Description <span className="text-rose-500">*</span>
                            </label>
                            <textarea
                                required
                                value={requestDescription}
                                onChange={e => setRequestDescription(e.target.value)}
                                rows={2}
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-slate-400"
                                placeholder="Describe the request requirements in detail..."
                            />
                        </div>
                    </div>

                    {/* Indent Items Section */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div>
                                <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">Indent Specifications</h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    {multiItemMode ? "Add one or more material line items to this requisition." : "Select material, BOQ link, quantity, and unit."}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setMultiItemMode(prev => !prev)}
                                className="px-3.5 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-primary hover:bg-blue-100 transition-colors cursor-pointer"
                            >
                                {multiItemMode ? "Switch to Single Item" : "+ Multi-Item Mode"}
                            </button>
                        </div>

                        {!multiItemMode ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">Material</label>
                                    <CustomSelect
                                        value={requestMaterialMasterId ? String(requestMaterialMasterId) : ""}
                                        onChange={(val) => {
                                            const mid = val ? Number(val) : "";
                                            const mat = masterMaterials.find((m: any) => m.id === mid);
                                            setRequestMaterialMasterId(mid);
                                            if (mat) setRequestUnit(mat.unit || mat.unit_name || "");
                                        }}
                                        options={[
                                            { id: "", label: "-- Select Material --" },
                                            ...masterMaterials.map((m: any) => ({
                                                id: String(m.id),
                                                label: m.name || m.material_name,
                                            })),
                                        ]}
                                        placeholder="-- Select Material --"
                                        searchable={false}
                                        portal
                                        placement="bottom"
                                        maxHeight="max-h-48"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">BOQ Item <span className="text-slate-400 font-semibold normal-case text-[11px]">(Optional)</span></label>
                                    <select
                                        value={requestBoqItemId}
                                        onChange={e => setRequestBoqItemId(e.target.value ? Number(e.target.value) : "")}
                                        className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                                    >
                                        <option value="">-- Select BOQ --</option>
                                        {boqItems.map((b: any) => (
                                            <option key={b.id} value={b.id}>{b.item_name || b.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">Quantity <span className="text-rose-500">*</span></label>
                                    <input
                                        type="number"
                                        min={0.01}
                                        step="any"
                                        placeholder="Enter quantity"
                                        value={requestQuantity}
                                        onChange={e => setRequestQuantity(e.target.value === "" ? "" : Number(e.target.value))}
                                        className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">Unit</label>
                                    <input
                                        type="text"
                                        value={requestUnit}
                                        onChange={e => setRequestUnit(e.target.value)}
                                        placeholder="Auto from Material"
                                        className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-3 bg-slate-50/70 p-3.5 rounded-xl border border-slate-200">
                                {draftItems.map((row, idx) => (
                                    <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
                                        <div className="md:col-span-4 space-y-1">
                                            <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 block">Material</label>
                                            <CustomSelect
                                                value={row.material_master_id ? String(row.material_master_id) : ""}
                                                onChange={(val) => {
                                                    const mid = val ? Number(val) : null;
                                                    const mat = masterMaterials.find((m: any) => m.id === mid);
                                                    setDraftItems(prev => prev.map((it, i) => i === idx ? {
                                                        ...it,
                                                        material_master_id: mid,
                                                        unit: mat?.unit || mat?.unit_name || it.unit,
                                                        description: it.description || mat?.name || mat?.material_name || ""
                                                    } : it));
                                                }}
                                                options={[
                                                    { id: "", label: "-- Select Material --" },
                                                    ...masterMaterials.map((m: any) => ({
                                                        id: String(m.id),
                                                        label: m.name || m.material_name,
                                                    })),
                                                ]}
                                                placeholder="-- Select Material --"
                                                searchable={false}
                                                portal
                                                placement="bottom"
                                                maxHeight="max-h-48"
                                            />
                                        </div>
                                        <div className="md:col-span-4 space-y-1">
                                            <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 block">Item Description <span className="text-rose-500">*</span></label>
                                            <input
                                                type="text"
                                                placeholder="Enter description"
                                                className="w-full h-11 px-3 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                                value={row.description}
                                                onChange={e => setDraftItems(prev => prev.map((it, i) => i === idx ? { ...it, description: e.target.value } : it))}
                                            />
                                        </div>
                                        <div className="md:col-span-2 space-y-1">
                                            <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 block">Qty <span className="text-rose-500">*</span></label>
                                            <input
                                                type="number"
                                                min="0.01"
                                                step="any"
                                                placeholder="0"
                                                className="w-full h-11 px-3 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                                value={row.quantity}
                                                onChange={e => setDraftItems(prev => prev.map((it, i) => i === idx ? { ...it, quantity: Number(e.target.value) } : it))}
                                            />
                                        </div>
                                        <div className="md:col-span-2 flex items-end gap-1.5">
                                            <div className="flex-1 space-y-1">
                                                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 block">Unit</label>
                                                <input
                                                    type="text"
                                                    placeholder="Unit"
                                                    className="w-full h-11 px-3 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                                    value={row.unit || ""}
                                                    onChange={e => setDraftItems(prev => prev.map((it, i) => i === idx ? { ...it, unit: e.target.value } : it))}
                                                />
                                            </div>
                                            {draftItems.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setDraftItems(prev => prev.filter((_, i) => i !== idx))}
                                                    className="h-11 px-2.5 text-rose-500 hover:bg-rose-50 border border-rose-200 rounded-xl transition-colors"
                                                    title="Remove item"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    onClick={() => setDraftItems(prev => [...prev, { material_master_id: null, boq_item_id: null, description: "", quantity: 1, unit: "" }])}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-primary hover:bg-blue-50 transition-colors cursor-pointer"
                                >
                                    + Add Item
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Schedule & Remarks Section */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
                        <h3 className="text-sm font-extrabold text-slate-900 tracking-tight border-b border-slate-100 pb-3 mb-4">Schedule & Additional Notes</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">Required Date</label>
                                <input
                                    type="date"
                                    value={requestRequiredDate}
                                    onChange={e => setRequestRequiredDate(e.target.value)}
                                    className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-extrabold uppercase tracking-wider text-slate-800 block">Remarks</label>
                                <input
                                    type="text"
                                    value={requestRemarks}
                                    onChange={e => setRequestRemarks(e.target.value)}
                                    placeholder="Optional remarks or instructions"
                                    className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-800 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-slate-400"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                        <button
                            type="button"
                            onClick={() => setIsCreateModalOpen(false)}
                            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all cursor-pointer"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleCreateRequest}
                            disabled={isCreatingRequest}
                            className="rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all disabled:opacity-50 cursor-pointer"
                        >
                            {isCreatingRequest ? "Saving..." : "Save Request"}
                        </button>
                    </div>
                </div>
            </Modal>

            <CreatePurchaseModal
                isOpen={isCreatePurchaseModalOpen}
                onClose={() => setIsCreatePurchaseModalOpen(false)}
                projectId={selectedProjectId || 0}
                projectName={selectedProject?.project_name || "Unknown Project"}
                projects={assignedProjects}
                onSuccess={fetchData}
            />

            <ViewPurchaseModal
                isOpen={isViewPurchaseOpen}
                onClose={() => { setIsViewPurchaseOpen(false); setSelectedPurchaseId(null); }}
                purchaseId={selectedPurchaseId}
                projectName={getProjectName(selectedPurchaseItem?.project_id)}
            />

            <EditPurchaseModal
                isOpen={isEditPurchaseOpen}
                onClose={() => { setIsEditPurchaseOpen(false); setSelectedPurchaseId(null); }}
                purchaseId={selectedPurchaseId}
                projectId={selectedPurchaseItem?.project_id || selectedProjectId || 0}
                projectName={getProjectName(selectedPurchaseItem?.project_id)}
                onSuccess={fetchData}
            />

            {/* Delete Purchase Modal */}
            <Modal isOpen={isDeletePurchaseOpen} onClose={() => { setIsDeletePurchaseOpen(false); setPurchaseToDelete(null); }} title="Delete Purchase Order" maxWidth="max-w-md">
                <div className="flex flex-col items-center justify-center py-6 text-center">
                    <div className="w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center mb-4">
                        <AlertTriangle className="w-6 h-6 text-rose-500" />
                    </div>
                    <p className="text-sm font-medium text-slate-600 px-4">
                        Are you sure you want to delete this purchase order? This will remove the purchase record for this specific item.
                    </p>
                </div>
                <div className="flex items-center justify-end gap-3 mt-4 pt-4 border-t border-slate-100">
                    <button onClick={() => { setIsDeletePurchaseOpen(false); setPurchaseToDelete(null); }} disabled={isSubmitting} className="px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 rounded-xl transition-all">
                        Cancel
                    </button>
                    <button onClick={handleDeletePurchase} disabled={isSubmitting} className="px-5 py-2.5 text-sm font-bold bg-rose-500 hover:bg-rose-600 text-white rounded-xl transition-all flex items-center gap-2">
                        {isSubmitting ? "Deleting..." : "Delete"}
                    </button>
                </div>
            </Modal>
            {/* Convert Site Request to PO Modal (POST /api/v1/site-requests/{id}/convert-to-po) */}
            <Modal isOpen={!!convertRequestTarget} onClose={() => { setConvertRequestTarget(null); setConvertErrors({}); }} title="Convert Approved Indent to Purchase Order" maxWidth="max-w-2xl">
                {convertRequestTarget && (
                    <div className="p-6 space-y-4">
                        <p className="text-xs text-slate-600">
                            Converting Approved Indent <strong>{convertRequestTarget.description}</strong> into a formal Purchase Order.
                        </p>
                        {convertOverrunError && (
                            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                                {convertOverrunError}
                            </div>
                        )}

                        {/* Exact Sequence of Request Body: supplier_id, rate, quantity, po_number */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                                <label className="text-xs font-bold uppercase text-slate-700 block mb-1">
                                    Supplier <span className="text-rose-500">*</span>
                                </label>
                                <CustomSelect
                                    portal={true}
                                    placement="auto"
                                    maxHeight="max-h-48"
                                    searchable={false}
                                    value={convertSupplierId ? String(convertSupplierId) : ""}
                                    onChange={(val) => {
                                        setConvertSupplierId(val ? Number(val) : "");
                                        if (val && convertErrors.supplier) {
                                            setConvertErrors((prev) => ({ ...prev, supplier: "" }));
                                        }
                                    }}
                                    options={[
                                        { id: "", label: "-- Select Supplier --" },
                                        ...suppliers.map((s: any) => ({
                                            id: String(s.id),
                                            label: s.name || s.supplier_name || `Supplier #${s.id}`,
                                        })),
                                    ]}
                                    placeholder="-- Select Supplier --"
                                    error={!!convertErrors.supplier}
                                    triggerClassName="h-10 px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold bg-slate-50"
                                />
                                {convertErrors.supplier && (
                                    <p className="mt-1 text-[11px] font-bold text-rose-500">{convertErrors.supplier}</p>
                                )}
                            </div>
                            <div>
                                <label className="text-xs font-bold uppercase text-slate-700 block mb-1">
                                    Rate (₹) <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    type="number"
                                    min="0.01"
                                    step="any"
                                    required
                                    value={convertRate}
                                    onChange={(e) => {
                                        const val = e.target.value === "" ? "" : Number(e.target.value);
                                        setConvertRate(val);
                                        if (val !== "" && Number(val) > 0) {
                                            setConvertErrors((prev) => {
                                                const next: Record<string, string> = { ...prev, rate: "" };
                                                convertDraftItems.forEach((it, idx) => {
                                                    if (it.rate === "") next[`item_rate_${idx}`] = "";
                                                });
                                                return next;
                                            });
                                        }
                                    }}
                                    placeholder="e.g. 410"
                                    className={`w-full h-10 rounded-xl border px-3 py-2 text-sm font-semibold bg-slate-50 outline-none ${convertErrors.rate ? "border-rose-400 ring-2 ring-rose-100" : "border-slate-200"}`}
                                />
                                {convertErrors.rate && (
                                    <p className="mt-1 text-[11px] font-bold text-rose-500">{convertErrors.rate}</p>
                                )}
                            </div>
                            <div>
                                <label className="text-xs font-bold uppercase text-slate-700 block mb-1">
                                    Quantity
                                </label>
                                <input
                                    type="number"
                                    min="0.01"
                                    step="any"
                                    value={convertQuantity}
                                    onChange={(e) => {
                                        const val = e.target.value === "" ? "" : Number(e.target.value);
                                        setConvertQuantity(val);
                                        if (val !== "" && Number(val) > 0 && convertErrors.quantity) {
                                            setConvertErrors((prev) => ({ ...prev, quantity: "" }));
                                        }
                                    }}
                                    placeholder="e.g. 200"
                                    className={`w-full h-10 rounded-xl border px-3 py-2 text-sm font-semibold bg-slate-50 outline-none ${convertErrors.quantity ? "border-rose-400 ring-2 ring-rose-100" : "border-slate-200"}`}
                                />
                                {convertErrors.quantity && (
                                    <p className="mt-1 text-[11px] font-bold text-rose-500">{convertErrors.quantity}</p>
                                )}
                            </div>
                            <div>
                                <label className="text-xs font-bold uppercase text-slate-700 block mb-1">
                                    PO Number
                                </label>
                                <input
                                    type="text"
                                    value={convertPoNumber}
                                    onChange={(e) => setConvertPoNumber(e.target.value)}
                                    placeholder="e.g. PO-00025"
                                    className="w-full h-10 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold bg-slate-50"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className="text-xs font-bold uppercase text-slate-700 block mb-1">
                                    Overrun Reason {convertOverrunRequired ? <span className="text-rose-500">* (Required for BOQ Overrun)</span> : <span className="text-slate-400 font-normal normal-case">(Optional)</span>}
                                </label>
                                <input
                                    type="text"
                                    maxLength={500}
                                    required={convertOverrunRequired}
                                    value={convertOverrunReason}
                                    onChange={(e) => {
                                        setConvertOverrunReason(e.target.value);
                                        if (e.target.value.trim() && convertErrors.overrun) {
                                            setConvertErrors((prev) => ({ ...prev, overrun: "" }));
                                        }
                                    }}
                                    placeholder={convertOverrunRequired ? "Enter reason for exceeding BOQ budget / BOM limit..." : "Optional reason if exceeding BOQ budget / BOM limit"}
                                    className={`w-full h-10 rounded-xl border px-3 py-2 text-sm font-semibold ${convertOverrunRequired ? "bg-amber-50 border-amber-400 ring-2 ring-amber-200" : "border-slate-200 bg-slate-50"}`}
                                />
                            </div>
                        </div>

                        {/* Items[] Sequence: site_request_item_id (Name), material_master_id (Material Name), rate, quantity */}
                        {convertDraftItems.length > 0 && (
                            <div className="space-y-2.5">
                                <label className="text-xs font-bold uppercase text-slate-700 block">
                                    Items ({convertDraftItems.length})
                                </label>
                                <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-slate-100 text-slate-700 font-bold uppercase border-b border-slate-200">
                                            <tr>
                                                <th className="px-3 py-2.5 min-w-[140px]">Site Request Item</th>
                                                <th className="px-3 py-2.5 min-w-[200px]">Material Master</th>
                                                <th className="px-3 py-2.5 w-32">Rate (₹) <span className="text-rose-500">*</span></th>
                                                <th className="px-3 py-2.5 w-24">Quantity <span className="text-rose-500">*</span></th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {convertDraftItems.map((it, idx) => (
                                                <tr key={idx}>
                                                    <td className="px-3 py-2.5 font-bold text-slate-800 align-top">{it.label}</td>
                                                    <td className="px-3 py-2.5 align-top min-w-[200px]">
                                                        <CustomSelect
                                                            portal={true}
                                                            placement="auto"
                                                            maxHeight="max-h-48"
                                                            searchable={false}
                                                            value={it.material_master_id ? String(it.material_master_id) : ""}
                                                            onChange={(val) =>
                                                                setConvertDraftItems((prev) =>
                                                                    prev.map((row, rIdx) =>
                                                                        rIdx === idx ? { ...row, material_master_id: val ? Number(val) : "" } : row
                                                                    )
                                                                )
                                                            }
                                                            options={[
                                                                { id: "", label: "Select Material..." },
                                                                ...masterMaterials.map((m: any) => ({
                                                                    id: String(m.id),
                                                                    label: m.name || m.material_name || `Material #${m.id}`,
                                                                })),
                                                            ]}
                                                            placeholder="Select Material..."
                                                            triggerClassName="h-9 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-slate-50 text-xs font-bold text-slate-800"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2.5 align-top">
                                                        <input
                                                            type="number"
                                                            min="0.01"
                                                            step="any"
                                                            required
                                                            placeholder="Rate ₹"
                                                            value={it.rate}
                                                            onChange={(e) => {
                                                                const val = e.target.value === "" ? "" : Number(e.target.value);
                                                                setConvertDraftItems((prev) =>
                                                                    prev.map((row, rIdx) =>
                                                                        rIdx === idx ? { ...row, rate: val } : row
                                                                    )
                                                                );
                                                                if (val !== "" && Number(val) > 0 && convertErrors[`item_rate_${idx}`]) {
                                                                    setConvertErrors((prev) => ({ ...prev, [`item_rate_${idx}`]: "", rate: "" }));
                                                                }
                                                            }}
                                                            className={`w-full h-9 px-2.5 py-1.5 border rounded-lg bg-white font-bold outline-none ${convertErrors[`item_rate_${idx}`] ? "border-rose-400 ring-2 ring-rose-100" : "border-slate-200"}`}
                                                        />
                                                        {convertErrors[`item_rate_${idx}`] && (
                                                            <p className="mt-1 text-[10px] font-bold text-rose-500">{convertErrors[`item_rate_${idx}`]}</p>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2.5 align-top">
                                                        <input
                                                            type="number"
                                                            min="0.01"
                                                            step="any"
                                                            required
                                                            placeholder="Qty"
                                                            value={it.quantity}
                                                            onChange={(e) => {
                                                                const val = e.target.value === "" ? "" : Number(e.target.value);
                                                                setConvertDraftItems((prev) =>
                                                                    prev.map((row, rIdx) =>
                                                                        rIdx === idx ? { ...row, quantity: val } : row
                                                                    )
                                                                );
                                                                if (val !== "" && Number(val) > 0 && convertErrors[`item_qty_${idx}`]) {
                                                                    setConvertErrors((prev) => ({ ...prev, [`item_qty_${idx}`]: "" }));
                                                                }
                                                            }}
                                                            className={`w-full h-9 px-2.5 py-1.5 border rounded-lg bg-white font-bold outline-none ${convertErrors[`item_qty_${idx}`] ? "border-rose-400 ring-2 ring-rose-100" : "border-slate-200"}`}
                                                        />
                                                        {convertErrors[`item_qty_${idx}`] && (
                                                            <p className="mt-1 text-[10px] font-bold text-rose-500">{convertErrors[`item_qty_${idx}`]}</p>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                            <button type="button" onClick={() => setConvertRequestTarget(null)} className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl">
                                Cancel
                            </button>
                            <button type="button" onClick={handleConvertToPO} disabled={isConvertingPO} className="px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-50">
                                {isConvertingPO ? "Converting..." : "Create Purchase Order"}
                            </button>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Fulfill from Store Modal */}
            <Modal isOpen={!!fulfillRequestTarget} onClose={() => setFulfillRequestTarget(null)} title="Fulfill Indent from Store Stock" maxWidth="max-w-lg">
                {fulfillRequestTarget && (() => {
                    const projectLabel = getProjectName(fulfillRequestTarget.project_id);
                    const precheckError = !isLoadingFulfillStore
                        ? validateFulfillStoreLines(fulfillDraftLines, fulfillStoreMaterials, projectLabel)
                        : null;
                    const inStockMaterials = fulfillStoreMaterials.filter(m => Number(m.remaining_stock ?? 0) > 0);

                    return (
                        <div className="p-6 space-y-4">
                            <p className="text-xs text-slate-600">
                                Issue stock directly via Outward/MIN for Indent <strong>#{fulfillRequestTarget.id}</strong> ({fulfillRequestTarget.description}) in <strong>{projectLabel}</strong>.
                            </p>

                            {isLoadingFulfillStore ? (
                                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3 text-xs font-semibold text-slate-600">
                                    <div className="w-4 h-4 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin shrink-0" />
                                    Checking {projectLabel} store inventory...
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-bold uppercase text-slate-700">Store Inventory Check &amp; Mapping</label>
                                        <span className="text-[11px] font-semibold text-slate-500">
                                            {inStockMaterials.length} in-stock item(s) in {projectLabel}
                                        </span>
                                    </div>
                                    <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                                        {fulfillDraftLines.map((line, idx) => {
                                            const selectedStoreMat = fulfillStoreMaterials.find(m => Number(m.id) === Number(line.selected_material_id));
                                            const avail = Number(selectedStoreMat?.remaining_stock ?? 0);
                                            const hasValidStock = !!selectedStoreMat && avail > 0 && Number(line.quantity) > 0 && Number(line.quantity) <= avail;

                                            return (
                                                <div key={idx} className={`p-3 rounded-xl border space-y-2 ${hasValidStock ? "bg-emerald-50/40 border-emerald-200" : "bg-amber-50/50 border-amber-200"}`}>
                                                    <div className="flex items-center justify-between gap-2 text-xs">
                                                        <span className="font-bold text-slate-800">{line.expected_master_name || line.description}</span>
                                                        <span className="font-bold text-slate-600 whitespace-nowrap">
                                                            Req: {line.requested_quantity} {line.unit}
                                                        </span>
                                                    </div>
                                                    {!selectedStoreMat && (
                                                        <p className="text-[11px] font-semibold text-amber-800">
                                                            Requested material not found in {projectLabel} store inventory. {inStockMaterials.length > 0 ? "Select an available store material below or convert to PO." : "Store has no stocked materials for this project."}
                                                        </p>
                                                    )}
                                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                                        <div className="sm:col-span-2">
                                                            <select
                                                                value={line.selected_material_id}
                                                                onChange={e => {
                                                                    const nextMatId = e.target.value ? Number(e.target.value) : "";
                                                                    setFulfillErrorMsg("");
                                                                    setFulfillDraftLines(prev => prev.map((row, rIdx) => rIdx === idx ? { ...row, selected_material_id: nextMatId } : row));
                                                                }}
                                                                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-primary"
                                                            >
                                                                <option value="">-- Select Store Material --</option>
                                                                {fulfillStoreMaterials.map(m => (
                                                                    <option key={m.id} value={m.id} disabled={Number(m.remaining_stock ?? 0) <= 0}>
                                                                        {m.material_name} (Avail: {m.remaining_stock ?? 0} {m.unit || "Units"})
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                        <div>
                                                            <input
                                                                type="number"
                                                                min="0.01"
                                                                step="any"
                                                                value={line.quantity}
                                                                onChange={e => {
                                                                    const nextQty = e.target.value === "" ? "" : Number(e.target.value);
                                                                    setFulfillErrorMsg("");
                                                                    setFulfillDraftLines(prev => prev.map((row, rIdx) => rIdx === idx ? { ...row, quantity: nextQty } : row));
                                                                }}
                                                                placeholder="Issue Qty"
                                                                className="w-full h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-primary"
                                                            />
                                                        </div>
                                                    </div>
                                                    {selectedStoreMat && (
                                                        <p className={`text-[11px] font-bold ${avail <= 0 || Number(line.quantity) > avail ? "text-rose-600" : "text-emerald-700"}`}>
                                                            Available in Store: {avail} {selectedStoreMat.unit || line.unit}
                                                        </p>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {(fulfillErrorMsg || precheckError) && (
                                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold space-y-2">
                                    <p>{fulfillErrorMsg || precheckError}</p>
                                    {fulfillRequestTarget.status === "Approved" && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const target = fulfillRequestTarget;
                                                setFulfillRequestTarget(null);
                                                openConvertToPOModal(target);
                                            }}
                                            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-blue-700 hover:bg-blue-50 text-[11px] font-bold transition-colors"
                                        >
                                            Convert to Purchase Order Instead
                                        </button>
                                    )}
                                </div>
                            )}
                            <div>
                                <label className="text-xs font-bold uppercase text-slate-700 block mb-1">Issued To</label>
                                <input type="text" value={fulfillIssuedTo} onChange={e => setFulfillIssuedTo(e.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold" />
                            </div>
                            <div>
                                <label className="text-xs font-bold uppercase text-slate-700 block mb-1">Work Order (Optional)</label>
                                <select value={fulfillWorkOrderId} onChange={e => setFulfillWorkOrderId(e.target.value ? Number(e.target.value) : "")} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold">
                                    <option value="">-- None --</option>
                                    {workOrders.map((wo: any) => <option key={wo.id} value={wo.id}>{wo.work_order_number || `WO-${wo.id}`}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="text-xs font-bold uppercase text-slate-700 block mb-1">
                                    Remarks {fulfillRemarksRequired && <span className="text-rose-500">* (Required for BOM Overrun)</span>}
                                </label>
                                <input type="text" required={fulfillRemarksRequired} value={fulfillRemarks} onChange={e => setFulfillRemarks(e.target.value)} placeholder={fulfillRemarksRequired ? "Mandatory reason for exceeding BOQ BOM limit..." : "Store issue remarks"} className={`w-full rounded-xl border px-3 py-2.5 text-sm font-semibold ${fulfillRemarksRequired ? "bg-amber-50 border-amber-400 ring-2 ring-amber-200" : "border-slate-200"}`} />
                            </div>
                            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                <button type="button" onClick={() => setFulfillRequestTarget(null)} className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl">Cancel</button>
                                <button
                                    type="button"
                                    onClick={handleFulfillFromStore}
                                    disabled={isFulfillingStore || isLoadingFulfillStore || !!precheckError}
                                    className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {isFulfillingStore ? "Issuing..." : "Fulfill from Store"}
                                </button>
                            </div>
                        </div>
                    );
                })()}
            </Modal>
        </div>
    );
};

export default ManagerProcurementPage;
