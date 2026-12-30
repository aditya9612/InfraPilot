import React, { useState, useMemo, useEffect, useCallback } from "react";
import PageTransition from "../../../components/common/PageTransition";
import Navbar from "../../../components/common/Navbar";
import Modal from "../../../components/common/Modal";
import { CustomSelect } from "../../../components/common/CustomDropdown";
import toast from "react-hot-toast";
import {
    Search,
    Eye,
    Loader2,
    Check,
    X,
    RotateCcw,
    FileText,
    Box,
    ShoppingCart,
    PackageCheck
} from "lucide-react";
import Pagination from "../../../components/common/Pagination";
import {
    siteRequestService,
    buildFulfillStoreDraftLines,
    validateFulfillStoreLines,
    buildFulfillStorePayload,
} from "../../../services/siteRequestService";
import { projectService } from "../../../services/projectService";
import { masterService } from "../../../services/masterService";
import { boqService } from "../../../services/boqService";
import { workOrderService } from "../../../services/workOrderService";
import { materialService } from "../../../services/materialService";
import { userService } from "../../../services/userService";
import { broadcastSync, useRealtimeSync } from "../../../utils/realtimeSync";
import type {
    CreateSiteRequest,
    SiteRequestItemPayload,
    FulfillStoreDraftLine,
    StoreMaterialOption,
} from "../../../services/siteRequestService";
import { useProject } from "../../../context/ProjectContext";

// â”€â”€â”€ Types â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
interface MaterialRequestRecord {
    id: string | number;
    project_id?: string | number;
    request_type: string;
    description: string;
    quantity: number | string;
    unit?: string | null;
    material_master_id?: number | null;
    material_master_name?: string | null;
    boq_item_id?: number | null;
    required_date?: string | null;
    remarks?: string | null;
    fulfillment_mode?: string | null;
    work_order_id?: number | null;
    fulfilled_quantity?: number | null;
    items?: SiteRequestItemPayload[] | null;
    requested_by: string | number;
    requested_by_name?: string | null;
    approved_by: string | number | null;
    approved_by_name?: string | null;
    status: "Pending" | "Approved" | "Rejected" | "Converted" | "Fulfilled" | string;
}

const MaterialRequestPage = () => {
    const [isFormModalOpen, setIsFormModalOpen] = useState(false);
    const [requestData, setRequestData] = useState<MaterialRequestRecord[]>([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const { selectedProjectId, assignedProjects } = useProject();
    const projectId = selectedProjectId || 0;
    const [currentPage, setCurrentPage] = useState(1);
    const [currentUserName, setCurrentUserName] = useState("Site Engineer");
    const [currentUserId, setCurrentUserId] = useState<number | null>(null);
    const [usersMap, setUsersMap] = useState<Record<number, string>>({});
    const [projects, setProjects] = useState<any[]>([]);
    const [itemsPerPage] = useState(10);
    const [formNotification, setFormNotification] = useState<{ type: 'success' | 'error', message: string, missingFields?: string[] } | null>(null);

    // Auto-hide form notification after 3 seconds
    useEffect(() => {
        if (formNotification) {
            const timer = setTimeout(() => {
                setFormNotification(null);
            }, 2000);
            return () => clearTimeout(timer);
        }
    }, [formNotification]);


    const [activeFilter, setActiveFilter] = useState<"Select" | "Approved" | "Pending" | "Converted" | "Fulfilled" | "Reject">("Select");
    const [resourceTypeFilter, setResourceTypeFilter] = useState<"All" | "Material" | "Equipment" | "Labour">("All");
    const [sortOrder, setSortOrder] = useState<"latest" | "oldest">("latest");

    const [masterMaterials, setMasterMaterials] = useState<any[]>([]);
    const [boqItems, setBoqItems] = useState<any[]>([]);
    const [workOrders, setWorkOrders] = useState<any[]>([]);
    const [multiItemMode, setMultiItemMode] = useState(false);
    const [draftItems, setDraftItems] = useState<SiteRequestItemPayload[]>([
        { material_master_id: null, boq_item_id: null, description: "", quantity: 1, unit: "" }
    ]);
    const [suppliers, setSuppliers] = useState<any[]>([]);

    // Convert-to-PO Modal (POST /api/v1/site-requests/{id}/convert-to-po)
    const [convertTarget, setConvertTarget] = useState<MaterialRequestRecord | null>(null);
    const [convertSupplierId, setConvertSupplierId] = useState<number | "">("");
    const [convertRate, setConvertRate] = useState<number | "">("");
    const [convertQuantity, setConvertQuantity] = useState<number | "">("");
    const [convertPoNumber, setConvertPoNumber] = useState<string>("");
    const [convertOverrunReason, setConvertOverrunReason] = useState<string>("");
    const [convertOverrunRequired, setConvertOverrunRequired] = useState<boolean>(false);
    const [convertOverrunError, setConvertOverrunError] = useState<string>("");
    const [convertItems, setConvertItems] = useState<Array<{ site_request_item_id?: number; label: string; material_master_id: number | ""; rate: number | ""; quantity: number | "" }>>([]);
    const [convertErrors, setConvertErrors] = useState<Record<string, string>>({});
    const [isConvertingPO, setIsConvertingPO] = useState(false);

    // Fulfill-from-Store Modal (POST /api/v1/site-requests/{id}/fulfill-from-store)
    const [fulfillTarget, setFulfillTarget] = useState<MaterialRequestRecord | null>(null);
    const [isFulfillingStore, setIsFulfillingStore] = useState(false);
    const [fulfillStoreMaterials, setFulfillStoreMaterials] = useState<StoreMaterialOption[]>([]);
    const [fulfillDraftLines, setFulfillDraftLines] = useState<FulfillStoreDraftLine[]>([]);
    const [isLoadingFulfillStore, setIsLoadingFulfillStore] = useState(false);
    const [fulfillErrorMsg, setFulfillErrorMsg] = useState("");

    const [formData, setFormData] = useState({
        project_id: "" as string | number,
        request_type: "Material",
        description: "",
        quantity: "" as string | number,
        material_master_id: "" as string | number,
        boq_item_id: "" as string | number,
        unit: "",
        required_date: "",
        remarks: "",
        fulfillment_mode: "PURCHASE" as "PURCHASE" | "STORE_ISSUE" | "MIXED",
        work_order_id: "" as string | number
    });

    useEffect(() => {
        const userStr = localStorage.getItem("infrapilot_user");
        if (userStr) {
            try {
                const user = JSON.parse(userStr);
                setCurrentUserName(user?.name || user?.user?.name || "Engineer");
                setCurrentUserId(Number(user?.id || user?.user?.id || 36));
            } catch (e) {
                console.error("Failed to resolve user data", e);
            }
        }
    }, []);

    useEffect(() => {
        const fetchProjects = async () => {
            try {
                const res = await projectService.getProjects(100, 0);
                const list = Array.isArray(res) ? res : (res.items || res.data || []);
                setProjects(list);
            } catch (error) {
                console.error("Failed to fetch projects", error);
            }
        };
        fetchProjects();
        masterService.getEntities("materials")
            .then((res) => setMasterMaterials(Array.isArray(res) ? res : []))
            .catch(() => setMasterMaterials([]));
        materialService.getSuppliers()
            .then((res) => setSuppliers(Array.isArray(res) ? res : []))
            .catch(() => setSuppliers([]));
    }, []);

    useEffect(() => {
        const pid = Number(formData.project_id || projectId);
        if (!pid) return;
        boqService.getBoqsByProject(pid).then((r) => setBoqItems(Array.isArray(r) ? r : [])).catch(() => setBoqItems([]));
        workOrderService.getWorkOrders({ project_id: pid }).then((r) => setWorkOrders(Array.isArray(r) ? r : [])).catch(() => setWorkOrders([]));
    }, [formData.project_id, projectId]);

    const [errors, setErrors] = useState<Record<string, string>>({});

    useEffect(() => {
        let active = true;
        const loadUsers = async () => {
            const nextMap: Record<number, string> = {};
            const [usersRes, membersRes] = await Promise.allSettled([
                userService.getAllUsers(100, 0),
                projectId ? projectService.getProjectMembers(projectId) : Promise.resolve([]),
            ]);

            if (usersRes.status === "fulfilled" && usersRes.value) {
                const raw = usersRes.value;
                const list = Array.isArray(raw) ? raw : (raw?.items || raw?.data || raw?.users || []);
                list.forEach((u: any) => {
                    const uid = u?.user_id ?? u?.id;
                    const uName = u?.full_name || u?.name || (u?.first_name ? `${u.first_name} ${u.last_name || ""}`.trim() : "") || u?.username;
                    if (uid != null && uName) nextMap[Number(uid)] = String(uName);
                });
            }

            if (membersRes.status === "fulfilled" && membersRes.value) {
                const raw = membersRes.value;
                const list = Array.isArray(raw) ? raw : (raw?.items || raw?.data || []);
                list.forEach((m: any) => {
                    const u = m?.user || m || {};
                    const uid = u?.id ?? m?.user_id ?? m?.userId;
                    const uName = u?.full_name || m?.full_name || u?.name || m?.name || u?.username || m?.username;
                    if (uid != null && uName && !nextMap[Number(uid)]) nextMap[Number(uid)] = String(uName);
                });
            }

            if (active && Object.keys(nextMap).length > 0) {
                setUsersMap(prev => ({ ...prev, ...nextMap }));
            }
        };
        loadUsers();
        return () => { active = false; };
    }, [projectId]);

    useEffect(() => {
        const missingIds = new Set<number>();
        requestData.forEach((r) => {
            const reqId = Number(r.requested_by);
            if (reqId && !isNaN(reqId) && !usersMap[reqId]) missingIds.add(reqId);
            const appId = Number(r.approved_by);
            if (appId && !isNaN(appId) && !usersMap[appId]) missingIds.add(appId);
        });
        if (missingIds.size === 0) return;

        let active = true;
        Promise.all(
            Array.from(missingIds).map(async (uid) => {
                try {
                    const u = await userService.getUserById(uid);
                    const uName = u?.full_name || u?.name || u?.username || u?.user?.full_name || u?.user?.name;
                    return uName ? [uid, String(uName)] as const : null;
                } catch {
                    return null;
                }
            })
        ).then((pairs) => {
            if (!active) return;
            const resolved: Record<number, string> = {};
            pairs.forEach((p) => { if (p) resolved[p[0]] = p[1]; });
            if (Object.keys(resolved).length > 0) {
                setUsersMap(prev => ({ ...prev, ...resolved }));
            }
        });
        return () => { active = false; };
    }, [requestData, usersMap]);

    const fetchRequests = useCallback(async (silent: any = false) => {
        const isSilent = silent === true;
        if (!isSilent) setIsLoading(true);
        try {
            let results: any[] = [];
            if (projectId) {
                results = await siteRequestService.getRequests(projectId);
            } else if (assignedProjects.length > 0) {
                const lists = await Promise.all(
                    assignedProjects.map((p: any) => siteRequestService.getRequests(p.id).catch(() => []))
                );
                results = lists.flat();
            }
            const combinedData = Array.isArray(results) ? results : ((results as any)?.items || []);
            const sortedData = [...combinedData].sort((a: any, b: any) => Number(b.id) - Number(a.id));
            setRequestData(sortedData);
        } catch (error) {
            console.error("Failed to fetch requests:", error);
            if (!isSilent) toast.error("Failed to fetch requisition list.");
        } finally {
            if (!isSilent) setIsLoading(false);
        }
    }, [projectId, assignedProjects]);

    useEffect(() => {
        fetchRequests();
    }, [fetchRequests]);

    useRealtimeSync("site-requests", () => fetchRequests(true), { intervalMs: 8000 });

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
        if (errors[name]) setErrors(prev => ({ ...prev, [name]: "" }));
        if (formNotification) setFormNotification(null);
    };

    const validate = () => {
        const newErrors: Record<string, string> = {};
        const missingFields: string[] = [];

        if (!formData.project_id) {
            newErrors.project_id = "Project is required";
            missingFields.push("Project");
        }
        if (!formData.request_type) {
            newErrors.request_type = "Resource classification is required";
            missingFields.push("Resource Classification");
        }
        if (!formData.description.trim()) {
            newErrors.description = "Descriptive Narrative is required";
            missingFields.push("Descriptive Narrative");
        }
        if (multiItemMode) {
            const validLines = draftItems.filter(it => it.description?.trim() && Number(it.quantity) > 0);
            if (validLines.length === 0) {
                newErrors.quantity = "Add at least one line item with description and quantity > 0";
                missingFields.push("Line Items");
            }
        } else if (formData.request_type === "Material" && (!formData.quantity || Number(formData.quantity) <= 0)) {
            newErrors.quantity = "Required Quantum (Units) > 0 is required for Material requests";
            missingFields.push("Required Quantum (Units)");
        } else if (!formData.quantity || Number(formData.quantity) <= 0) {
            newErrors.quantity = "Required Quantum (Units) * is required";
            missingFields.push("Required Quantum (Units)");
        }

        setErrors(newErrors);
        
        if (missingFields.length > 0) {
            const errorMsg = `Please fill all mandatory fields: ${missingFields.join(", ")}`;
            setFormNotification({ type: 'error', message: errorMsg, missingFields });
            toast.error(errorMsg);
            return false;
        }
        
        setFormNotification(null);
        return true;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!validate()) return;

        setIsSubmitting(true);
        const toastId = toast.loading("Syncing with Procurement API...");
        try {
            const validItems = multiItemMode
                ? draftItems
                    .filter(it => it.description?.trim() && Number(it.quantity) > 0)
                    .map(it => ({
                        material_master_id: it.material_master_id ? Number(it.material_master_id) : null,
                        boq_item_id: it.boq_item_id ? Number(it.boq_item_id) : null,
                        description: it.description.trim(),
                        quantity: Number(it.quantity),
                        unit: it.unit?.trim() || null,
                    }))
                : [];
            const payload: CreateSiteRequest = {
                project_id: Number(formData.project_id),
                request_type: formData.request_type,
                description: formData.description.trim(),
                quantity: validItems.length > 0
                    ? (formData.quantity ? Number(formData.quantity) : validItems.reduce((s, it) => s + Number(it.quantity || 0), 0))
                    : Number(formData.quantity || 0),
                material_master_id: formData.material_master_id ? Number(formData.material_master_id) : null,
                boq_item_id: formData.boq_item_id ? Number(formData.boq_item_id) : null,
                unit: formData.unit?.trim() || null,
                required_date: formData.required_date || null,
                remarks: formData.remarks?.trim() || null,
                fulfillment_mode: formData.fulfillment_mode || "PURCHASE",
                work_order_id: formData.work_order_id ? Number(formData.work_order_id) : null,
                ...(validItems.length > 0 ? { items: validItems } : {}),
            };

            const newRecord = await siteRequestService.createRequest(payload);
            toast.success("Requisition Created Successfully!", { id: toastId });

            // Only add to the list if the request was created for the current globally selected project
            if (!projectId || projectId === payload.project_id) {
                setRequestData(prev => [{ ...newRecord, requested_by: currentUserId || newRecord?.requested_by || 36 }, ...prev]);
            }
            setIsFormModalOpen(false);
            await fetchRequests(true);
            broadcastSync("site-requests");
        } catch (error: any) {
            console.error("Submission Error:", error);
            const data = error.response?.data;
            let errMsg = "Failed to commit requisition. Please try again.";
            if (typeof data === "string") {
                errMsg = data;
            } else if (data?.detail) {
                if (typeof data.detail === "string") {
                    errMsg = data.detail;
                } else if (Array.isArray(data.detail)) {
                    errMsg = data.detail.map((d: any) => d.msg || (d.loc ? d.loc.join('.') + ': ' + d.msg : JSON.stringify(d))).join(", ");
                } else {
                    errMsg = JSON.stringify(data.detail);
                }
            } else if (data?.message) {
                errMsg = data.message;
            } else if (data?.error) {
                errMsg = data.error;
            } else if (error.message) {
                errMsg = error.message;
            }

            setFormNotification({ type: 'error', message: errMsg });
            toast.error(errMsg, { id: toastId });
        } finally {
            setIsSubmitting(false);
        }
    };

    const resolveUserName = useCallback((id?: string | number | null, explicitName?: string | null, emptyFallback = "—"): string => {
        if (explicitName && explicitName.trim() && !/^\d+$/.test(explicitName.trim())) {
            return explicitName.trim();
        }
        if (id != null && String(id).trim() !== "") {
            const rawStr = String(id).trim();
            if (!/^\d+$/.test(rawStr)) return rawStr;
            const numId = Number(rawStr);
            if (usersMap[numId]) return usersMap[numId];
            if (currentUserId && numId === currentUserId) return currentUserName;
            return `User #${numId}`;
        }
        return emptyFallback;
    }, [usersMap, currentUserId, currentUserName]);

    const handleApprove = async (id: string | number) => {
        const toastId = toast.loading("Approving requisition...");
        try {
            const updated = await siteRequestService.approveRequest(id);
            toast.success("Requisition Approved!", { id: toastId });

            setRequestData(prev => prev.map(req =>
                req.id === id ? { ...req, ...(updated || {}), status: updated?.status || "Approved", approved_by: updated?.approved_by ?? currentUserId ?? req.approved_by } : req
            ));
            await fetchRequests(true);
            broadcastSync("site-requests");
        } catch (error: any) {
            const detail = error?.response?.data?.detail;
            toast.error(typeof detail === "string" ? detail : "Failed to approve requisition", { id: toastId });
        }
    };

    const handleReject = async (id: string | number) => {
        const toastId = toast.loading("Rejecting requisition...");
        try {
            const updated = await siteRequestService.rejectRequest(id);
            toast.success("Requisition Rejected", { id: toastId });

            setRequestData(prev => prev.map(req =>
                req.id === id ? { ...req, ...(updated || {}), status: updated?.status || "Rejected", approved_by: updated?.approved_by ?? currentUserId ?? req.approved_by } : req
            ));
            await fetchRequests(true);
            broadcastSync("site-requests");
        } catch (error: any) {
            const detail = error?.response?.data?.detail;
            toast.error(typeof detail === "string" ? detail : "Failed to reject requisition", { id: toastId });
        }
    };

    const openConvertToPO = (req: MaterialRequestRecord) => {
        setConvertTarget(req);
        setConvertSupplierId("");
        setConvertRate("");
        setConvertQuantity(req.quantity !== undefined && req.quantity !== "" ? Number(req.quantity) : "");
        setConvertPoNumber(`PO-${String(req.id).padStart(5, "0")}`);
        setConvertOverrunReason("");
        setConvertOverrunRequired(false);
        setConvertOverrunError("");
        setConvertErrors({});
        const reqItems = Array.isArray(req.items) && req.items.length > 0 ? req.items : [];
        setConvertItems(
            reqItems.map((it) => ({
                site_request_item_id: it.id,
                label: it.description || `Item #${it.id}`,
                material_master_id: it.material_master_id || req.material_master_id || "",
                rate: "",
                quantity: it.quantity ?? (req.quantity ? Number(req.quantity) : ""),
            }))
        );
    };

    const handleConvertToPO = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!convertTarget) return;

        const nextErrors: Record<string, string> = {};
        if (!convertSupplierId) {
            nextErrors.supplier = "Supplier is required.";
        }
        const hasItems = convertItems.length > 0;
        if (!hasItems) {
            if (convertRate === "" || isNaN(Number(convertRate)) || Number(convertRate) <= 0) {
                nextErrors.rate = "Rate is required and must be greater than 0.";
            }
            if (convertQuantity !== "" && (isNaN(Number(convertQuantity)) || Number(convertQuantity) <= 0)) {
                nextErrors.quantity = "Quantity must be greater than 0.";
            }
        } else {
            convertItems.forEach((it, idx) => {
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
                payload.items = convertItems.map((it) => ({
                    site_request_item_id: it.site_request_item_id,
                    material_master_id: it.material_master_id ? Number(it.material_master_id) : undefined,
                    rate: Number(it.rate !== "" ? it.rate : convertRate),
                    quantity: Number(it.quantity !== "" ? it.quantity : convertQuantity),
                }));
            }
            await siteRequestService.convertToPO(convertTarget.id, payload);
            toast.success("Site Request converted to Purchase Order!");
            setRequestData(prev => prev.map(r => r.id === convertTarget.id ? { ...r, status: "Converted" } : r));
            setConvertTarget(null);
            await fetchRequests(true);
            broadcastSync("site-requests");
        } catch (err: any) {
            const detail = err?.response?.data?.detail;
            const msg = typeof detail === "string" ? detail : detail?.message || "Failed to convert site request to PO.";
            if (/exceeds remaining boq|boq budget|boq bom|overrun_reason|overrun reason/i.test(msg)) {
                setConvertOverrunRequired(true);
            }
            setConvertOverrunError(msg);
            toast.error(msg);
        } finally {
            setIsConvertingPO(false);
        }
    };

    const seMasterMap = useMemo(() => {
        const m: Record<number, string> = {};
        masterMaterials.forEach((mat: any) => {
            if (mat?.id) m[Number(mat.id)] = mat.name || mat.material_name || `Material #${mat.id}`;
        });
        return m;
    }, [masterMaterials]);

    const getMaterialMasterName = useCallback((req: MaterialRequestRecord): string => {
        if (!req) return "—";
        if (req.material_master_name) return String(req.material_master_name);
        if (req.material_master_id && seMasterMap[Number(req.material_master_id)]) {
            return seMasterMap[Number(req.material_master_id)];
        }
        if (Array.isArray(req.items) && req.items.length > 0) {
            const names = req.items
                .map((it: any) => it.material_master_name || (it.material_master_id ? seMasterMap[Number(it.material_master_id)] : "") || "")
                .filter(Boolean);
            if (names.length > 0) return Array.from(new Set(names)).join(", ");
            const descs = req.items.map((it: any) => it.description).filter(Boolean);
            if (descs.length > 0) return Array.from(new Set(descs)).join(", ");
        }
        return req.material_master_id ? `Material #${req.material_master_id}` : "—";
    }, [seMasterMap]);

    const getFulfilledQtyDisplay = useCallback((req: MaterialRequestRecord): string => {
        const unitLabel = req.unit || req.items?.[0]?.unit || "Units";
        if (Array.isArray(req.items) && req.items.length > 0) {
            const sum = req.items.reduce((acc, it) => acc + Number(it.fulfilled_quantity ?? 0), 0);
            return `${sum} ${unitLabel}`;
        }
        if (req.fulfilled_quantity !== undefined && req.fulfilled_quantity !== null) {
            return `${req.fulfilled_quantity} ${unitLabel}`;
        }
        if (String(req.status || "").toLowerCase() === "fulfilled") {
            return `${req.quantity} ${unitLabel}`;
        }
        return "—";
    }, []);

    const getFulfillmentModeBadge = (mode?: string | null) => {
        const m = String(mode || "PURCHASE").toUpperCase();
        if (m === "STORE_ISSUE") return "bg-indigo-50 text-indigo-700 border-indigo-200";
        if (m === "MIXED") return "bg-amber-50 text-amber-700 border-amber-200";
        return "bg-blue-50 text-blue-700 border-blue-200";
    };

    const openFulfillModal = useCallback(async (request: MaterialRequestRecord) => {
        setFulfillTarget(request);
        setFulfillErrorMsg("");
        setFulfillStoreMaterials([]);
        setFulfillDraftLines(buildFulfillStoreDraftLines(request, [], seMasterMap));
        setIsLoadingFulfillStore(true);
        try {
            const projIdNum = Number(request.project_id || selectedProjectId || 0);
            const mats = projIdNum ? await materialService.listMaterials(projIdNum, 0, 500) : [];
            const storeList: StoreMaterialOption[] = Array.isArray(mats) ? mats : [];
            setFulfillStoreMaterials(storeList);
            setFulfillDraftLines(buildFulfillStoreDraftLines(request, storeList, seMasterMap));
        } catch {
            setFulfillStoreMaterials([]);
            setFulfillErrorMsg("Could not load project store inventory. Please verify stock before issuing.");
        } finally {
            setIsLoadingFulfillStore(false);
        }
    }, [seMasterMap, selectedProjectId]);

    const handleFulfillFromStore = async () => {
        if (!fulfillTarget || isLoadingFulfillStore) return;
        const proj = projects.find((p: any) => Number(p.id || p.project_id) === Number(fulfillTarget.project_id));
        const projLabel = proj?.name || proj?.project_name || `Project #${fulfillTarget.project_id}`;
        const validationErr = validateFulfillStoreLines(fulfillDraftLines, fulfillStoreMaterials, projLabel);
        if (validationErr) {
            setFulfillErrorMsg(validationErr);
            return;
        }
        setFulfillErrorMsg("");
        setIsFulfillingStore(true);
        try {
            const payload = buildFulfillStorePayload(fulfillDraftLines, fulfillStoreMaterials, {
                work_order_id: fulfillTarget.work_order_id || null,
            });
            await siteRequestService.fulfillFromStore(fulfillTarget.id, payload);
            toast.success("Site Request fulfilled from Store Stock (MIN created)!");
            setRequestData(prev => prev.map(r => r.id === fulfillTarget.id ? { ...r, status: "Fulfilled" } : r));
            setFulfillTarget(null);
            await fetchRequests(true);
            broadcastSync("site-requests");
        } catch (err: any) {
            const detail = err?.response?.data?.detail;
            const msg = typeof detail === "string" ? detail : detail?.message || "Failed to fulfill from store inventory.";
            setFulfillErrorMsg(msg);
            toast.error(msg);
        } finally {
            setIsFulfillingStore(false);
        }
    };

    const [selectedRequest, setSelectedRequest] = useState<MaterialRequestRecord | null>(null);

    const baseFilteredRequests = useMemo(() => {
        if (!searchTerm.trim()) return requestData;
        const term = searchTerm.toLowerCase().trim();
        return requestData.filter(r =>
            (r.request_type && r.request_type.toLowerCase().includes(term)) ||
            (r.description && r.description.toLowerCase().includes(term)) ||
            getMaterialMasterName(r).toLowerCase().includes(term) ||
            (r.fulfillment_mode && r.fulfillment_mode.toLowerCase().includes(term)) ||
            resolveUserName(r.requested_by, r.requested_by_name, "").toLowerCase().includes(term) ||
            resolveUserName(r.approved_by, r.approved_by_name, "").toLowerCase().includes(term) ||
            (r.id && String(r.id).toLowerCase().includes(term))
        );
    }, [requestData, searchTerm, getMaterialMasterName, resolveUserName]);

    const filteredRequests = useMemo(() => {
        let data = [...baseFilteredRequests];

        // Apply Status Filter
        if (activeFilter === "Approved") {
            data = data.filter(r => (r.status || "").toLowerCase() === "approved");
        } else if (activeFilter === "Pending") {
            data = data.filter(r => (r.status || "").toLowerCase() === "pending");
        } else if (activeFilter === "Reject") {
            data = data.filter(r => (r.status || "").toLowerCase() === "rejected" || (r.status || "").toLowerCase() === "reject");
        } else if ((activeFilter as string) === "Converted") {
            data = data.filter(r => (r.status || "").toLowerCase() === "converted");
        } else if ((activeFilter as string) === "Fulfilled") {
            data = data.filter(r => (r.status || "").toLowerCase() === "fulfilled");
        }

        // Apply Resource Type Filter
        if (resourceTypeFilter !== "All") {
            data = data.filter(r => r.request_type && r.request_type.toLowerCase() === resourceTypeFilter.toLowerCase());
        }

        // Apply Sort Order
        data.sort((a, b) => {
            if (sortOrder === "latest") {
                return Number(b.id) - Number(a.id);
            } else {
                return Number(a.id) - Number(b.id);
            }
        });

        return data;
    }, [baseFilteredRequests, activeFilter, resourceTypeFilter, sortOrder]);

    const paginatedRequests = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        return filteredRequests.slice(startIndex, startIndex + itemsPerPage);
    }, [filteredRequests, currentPage, itemsPerPage]);

    // Reset page on filter change
    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, activeFilter, resourceTypeFilter]);

    const stats = {
        total: baseFilteredRequests.length,
        approved: baseFilteredRequests.filter(r => (r.status || "").toLowerCase() === "approved").length,
        pending: baseFilteredRequests.filter(r => (r.status || "").toLowerCase() === "pending").length,
        rejected: baseFilteredRequests.filter(r => (r.status || "").toLowerCase() === "rejected" || (r.status || "").toLowerCase() === "reject").length,
        fulfillment: Math.round((baseFilteredRequests.filter(r => (r.status || "").toLowerCase() === "approved").length / (baseFilteredRequests.length || 1)) * 100) || 0
    };

    const labelClasses = "block text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 ml-1 font-inter";
    const inputClasses = (error?: string) => `
        w-full px-4 py-2.5 bg-slate-50 border 
        ${error ? 'border-rose-300 focus:ring-rose-200' : 'border-slate-200 focus:ring-primary/20 focus:border-primary'} 
        rounded-xl text-sm font-normal text-slate-700 outline-none transition-all placeholder:text-slate-400 font-inter
    `;

    const getStatusStyle = (status: string) => {
        const norm = (status || "").toLowerCase();
        if (norm === "approved") return 'bg-emerald-50 text-emerald-600 border-emerald-100 shadow-emerald-50';
        if (norm === "converted") return 'bg-blue-50 text-blue-600 border-blue-100 shadow-blue-50';
        if (norm === "fulfilled") return 'bg-indigo-50 text-indigo-600 border-indigo-100 shadow-indigo-50';
        if (norm === "pending") return 'bg-amber-50 text-amber-600 border-amber-100 shadow-amber-50';
        return 'bg-rose-50 text-rose-600 border-rose-100 shadow-rose-50';
    };

    return (
        <>
            <Navbar title="Resources Requests" breadcrumb={["Engineer", "Approvals", "Material Requisition"]} />

            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
                {/* â”€â”€ Header â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                            Resources Request
                        </h1>
                        <p className="text-slate-500 text-sm">
                            Formal procurement requests for structural and consumable site resources.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            onClick={() => fetchRequests(false)}
                            className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 shadow-sm transition-all"
                            title="Refetch Intelligence"
                        >
                            <RotateCcw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                            Refresh
                        </button>
                        <button
                            onClick={() => {
                                setFormData({
                                    project_id: projectId ? String(projectId) : "",
                                    request_type: "Material",
                                    description: "",
                                    quantity: "",
                                    material_master_id: "",
                                    boq_item_id: "",
                                    unit: "",
                                    required_date: new Date().toISOString().split("T")[0],
                                    remarks: "",
                                    fulfillment_mode: "PURCHASE",
                                    work_order_id: ""
                                });
                                setMultiItemMode(false);
                                setDraftItems([{ material_master_id: null, boq_item_id: null, description: "", quantity: 1, unit: "" }]);
                                setErrors({});
                                setIsFormModalOpen(true);
                            }}
                            className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all"
                        >
                            Add Resource Request
                        </button>
                    </div>
                </div>

                {/* ── Interactive Stats ────────────────────────────── */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
                    {[
                        {
                            title: "Total Logs",
                            value: stats.total.toString(),
                            sub: "All Requests",
                            accent: "text-slate-800",
                            status: "Select",
                        },
                        {
                            title: "Approved",
                            value: stats.approved.toString(),
                            sub: "Released for Site",
                            accent: "text-emerald-500",
                            status: "Approved",
                        },
                        {
                            title: "Pending Review",
                            value: stats.pending.toString(),
                            sub: "PM Validation",
                            accent: "text-amber-500",
                            status: "Pending",
                        },
                        {
                            title: "Rejected",
                            value: stats.rejected.toString(),
                            sub: "Declined Requests",
                            accent: "text-rose-500",
                            status: "Reject",
                        },
                        {
                            title: "Fulfillment",
                            value: `${stats.fulfillment}%`,
                            sub: "Procurement Yield",
                            accent: "text-blue-500",
                            status: null,
                        },
                    ].map((s) => (
                        <div
                            key={s.title}
                            onClick={() => s.status && setActiveFilter(s.status as any)}
                            className={`bg-white rounded-xl p-5 shadow-sm border border-slate-100 transition-all ${s.status ? 'hover:shadow-md cursor-pointer active:scale-95 hover:border-primary/20' : 'cursor-default'} group`}
                        >
                            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1 group-hover:text-primary transition-colors">
                                {s.title}
                            </p>
                            <p className={`text-2xl font-bold ${s.accent}`}>{s.value}</p>
                            {s.sub && (
                                <p className="text-[10px] text-slate-400 mt-1.5 font-medium">
                                    {s.sub}
                                </p>
                            )}
                        </div>
                    ))}
                </div>

                {/* â”€â”€ Registry Container â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6 font-inter flex-1 flex flex-col min-h-0">
                    <div className="p-4 border-b border-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white font-inter w-full">
                        <div className="relative flex-1 max-w-md font-inter">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                                <Search className="w-4 h-4" />
                            </span>
                            <input
                                type="text"
                                placeholder="Search by material type..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 font-inter"
                            />
                        </div>
                        <div className="flex flex-wrap items-center gap-3 font-inter">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest whitespace-nowrap">Active Filter:</span>
                            <select
                                value={activeFilter}
                                onChange={(e) => setActiveFilter(e.target.value as any)}
                                className="bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-primary uppercase tracking-widest shadow-sm px-3 py-1 outline-none cursor-pointer"
                            >
                                <option value="Select">Select</option>
                                <option value="Approved">Approved</option>
                                <option value="Pending">Pending</option>
                                <option value="Converted">Converted</option>
                                <option value="Fulfilled">Fulfilled</option>
                                <option value="Reject">Reject</option>
                            </select>

                            {/* Resource Type Filter */}
                            <select
                                value={resourceTypeFilter}
                                onChange={(e) => setResourceTypeFilter(e.target.value as any)}
                                className="bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-primary uppercase tracking-widest shadow-sm px-3 py-1 outline-none cursor-pointer"
                            >
                                <option value="All">All Resources</option>
                                <option value="Material">Material</option>
                                <option value="Equipment">Equipment</option>
                                <option value="Labour">Labour</option>
                            </select>

                            {/* Sort Filter */}
                            <select
                                value={sortOrder}
                                onChange={(e) => setSortOrder(e.target.value as "latest" | "oldest")}
                                className="bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-primary uppercase tracking-widest shadow-sm px-3 py-1 outline-none cursor-pointer"
                            >
                                <option value="latest">Latest First</option>
                                <option value="oldest">Oldest First</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex-1 overflow-auto scrollbar-thin scrollbar-thumb-slate-200 font-inter">
                        <table className="w-full text-left font-inter min-w-[1250px]">
                            <thead>
                                <tr className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200 font-inter">
                                    <th className="px-5 py-4 font-extrabold font-inter whitespace-nowrap">Request Type</th>
                                    <th className="px-5 py-4 font-extrabold font-inter whitespace-nowrap">Material Master Name</th>
                                    <th className="px-5 py-4 font-extrabold font-inter min-w-[200px]">Description</th>
                                    <th className="px-5 py-4 font-extrabold font-inter whitespace-nowrap">Qty</th>
                                    <th className="px-5 py-4 font-extrabold font-inter whitespace-nowrap">Fulfilled Qty</th>
                                    <th className="px-5 py-4 font-extrabold font-inter whitespace-nowrap">Fulfillment Mode</th>
                                    <th className="px-5 py-4 font-extrabold font-inter whitespace-nowrap">Required Date</th>
                                    <th className="px-5 py-4 font-extrabold font-inter whitespace-nowrap">Requested By</th>
                                    <th className="px-5 py-4 font-extrabold font-inter whitespace-nowrap">Approved By</th>
                                    <th className="px-5 py-4 font-extrabold font-inter whitespace-nowrap">Status</th>
                                    <th className="px-5 py-4 text-right font-extrabold font-inter whitespace-nowrap">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50 font-inter">
                                {isLoading ? (
                                    <tr>
                                        <td colSpan={11} className="px-6 py-20 text-center font-inter">
                                            <div className="flex flex-col items-center gap-3 font-inter">
                                                <Loader2 className="w-8 h-8 text-primary animate-spin" />
                                                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 font-inter">Syncing requisition intelligence...</p>
                                            </div>
                                        </td>
                                    </tr>
                                ) : paginatedRequests.length > 0 ? (
                                    paginatedRequests.map((request) => (
                                        <tr key={request.id} className="hover:bg-slate-50/50 transition-colors group font-inter border-b border-slate-50/50">
                                            <td className="px-5 py-4 font-inter whitespace-nowrap">
                                                <span className="text-sm font-bold text-slate-800 font-inter uppercase tracking-tight">
                                                    {request.request_type || "—"}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 font-inter whitespace-nowrap">
                                                <span className="text-sm font-semibold text-slate-700 font-inter">
                                                    {getMaterialMasterName(request)}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 font-inter">
                                                <span className="text-xs text-slate-600 font-medium font-inter line-clamp-2 max-w-xs" title={request.description || ""}>
                                                    {request.description && String(request.description).toLowerCase() !== "null" ? request.description : "—"}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 font-inter whitespace-nowrap">
                                                <div className="flex items-center gap-2 font-inter">
                                                    <div className="p-1.5 bg-blue-50 rounded-lg shrink-0">
                                                        <Box className="w-3 h-3 text-blue-500" />
                                                    </div>
                                                    <span className="text-sm font-bold text-slate-800 tabular-nums font-inter">{request.quantity} {request.unit || "Units"}</span>
                                                </div>
                                            </td>
                                            <td className="px-5 py-4 font-inter whitespace-nowrap">
                                                <span className="text-xs font-bold text-slate-700 tabular-nums font-inter">
                                                    {getFulfilledQtyDisplay(request)}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 font-inter whitespace-nowrap">
                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border ${getFulfillmentModeBadge(request.fulfillment_mode)}`}>
                                                    {(request.fulfillment_mode || "PURCHASE").replace(/_/g, " ")}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 font-inter whitespace-nowrap">
                                                <span className="text-xs font-semibold text-slate-600 tabular-nums font-inter">
                                                    {request.required_date || "—"}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 font-inter whitespace-nowrap">
                                                <span className="text-xs font-semibold text-slate-700 font-inter">
                                                    {resolveUserName(request.requested_by, request.requested_by_name)}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 font-inter whitespace-nowrap">
                                                <span className="text-xs font-semibold text-slate-700 font-inter">
                                                    {resolveUserName(request.approved_by, request.approved_by_name)}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 font-inter whitespace-nowrap">
                                                <span className={`px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest border font-inter shadow-sm ${getStatusStyle(request.status)}`}>
                                                    {request.status}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 text-right font-inter whitespace-nowrap">
                                                <div className="flex items-center justify-end gap-2 font-inter">
                                                    <button
                                                        onClick={() => setSelectedRequest(request)}
                                                        className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter"
                                                        title="View Details"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>

                                                    {(request.status || "").toLowerCase() === "pending" && (
                                                        <div className="flex items-center gap-1 border-l border-slate-100 pl-2 font-inter">
                                                            <button
                                                                onClick={() => handleApprove(request.id)}
                                                                className="p-2 text-emerald-500 hover:bg-emerald-50 rounded-xl transition-all font-inter"
                                                                title="Authorize"
                                                            >
                                                                <Check className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                onClick={() => handleReject(request.id)}
                                                                className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-all font-inter"
                                                                title="Invalidate"
                                                            >
                                                                <X className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    )}
                                                    {(request.status || "").toLowerCase() === "approved" && (request.request_type || "").toLowerCase() === "material" && (
                                                        <div className="flex items-center gap-1.5 border-l border-slate-100 pl-2 font-inter">
                                                            <button
                                                                type="button"
                                                                onClick={() => openConvertToPO(request)}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl transition-all"
                                                                title="POST /api/v1/site-requests/{id}/convert-to-po"
                                                            >
                                                                <ShoppingCart className="w-3.5 h-3.5" />
                                                                Convert to PO
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openFulfillModal(request)}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-all"
                                                                title="POST /api/v1/site-requests/{id}/fulfill-from-store"
                                                            >
                                                                <PackageCheck className="w-3.5 h-3.5" />
                                                                Fulfill from Store
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={11} className="px-6 py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px] font-inter">
                                            No procurement requisitions discovered in the project vault.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* ── Pagination Controls ──────────────────────────── */}
                    {!isLoading && (
                        <Pagination
                            currentPage={Math.max(0, currentPage - 1)}
                            totalItems={filteredRequests.length}
                            pageSize={itemsPerPage}
                            onPageChange={(page) => setCurrentPage(page + 1)}
                            label="Requests"
                        />
                    )}
                </div>
            </PageTransition>

            {/* â”€â”€ Detail Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
            <Modal
                isOpen={!!selectedRequest}
                onClose={() => setSelectedRequest(null)}
                title="Requisition Intelligence Analysis"
                maxWidth="max-w-xl"
            >
                {selectedRequest && (
                    <div className="p-6 font-inter">
                        <div className={`rounded-2xl p-10 mb-8 text-white shadow-2xl relative overflow-hidden font-inter ${["approved", "converted", "fulfilled"].includes((selectedRequest.status || "").toLowerCase()) ? 'bg-emerald-600' : (selectedRequest.status || "").toLowerCase() === 'pending' ? 'bg-amber-600' : 'bg-rose-600'}`}>
                            <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -mr-32 -mt-32 blur-3xl" />
                            <div className="relative z-10 font-inter">
                                <p className="text-[10px] font-bold uppercase tracking-[0.3em] opacity-60 mb-3 font-inter">Procurement Artifact Record</p>
                                <h3 className="text-2xl font-bold tracking-tight leading-tight mb-8 font-inter">{selectedRequest.request_type}</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 font-inter">
                                    <div className="bg-white/15 backdrop-blur-xl rounded-2xl p-5 border border-white/10 font-inter">
                                        <p className="text-[9px] font-bold uppercase tracking-widest opacity-60 mb-1.5 font-inter">Status</p>
                                        <p className="text-xl font-bold font-inter tracking-widest">{selectedRequest.status.toUpperCase()}</p>
                                    </div>
                                    <div className="bg-white/15 backdrop-blur-xl rounded-2xl p-5 border border-white/10 font-inter">
                                        <p className="text-[9px] font-bold uppercase tracking-widest opacity-60 mb-1.5 font-inter">Qty Required</p>
                                        <p className="text-xl font-bold font-inter">{selectedRequest.quantity} {selectedRequest.unit || "Units"}</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-8 px-2 mb-10 font-inter">
                            <div className="font-inter">
                                <p className={labelClasses.replace('mb-1.5 ml-1', 'mb-3')}>Requirement Narrative</p>
                                <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 text-[13px] font-normal text-slate-700 leading-relaxed font-inter tracking-tight shadow-inner">
                                    "{selectedRequest.description}"
                                </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-[10px] font-extrabold text-slate-900 uppercase tracking-wider">Material Master</p>
                                    <p className="font-semibold text-slate-700 mt-1">{getMaterialMasterName(selectedRequest)}</p>
                                </div>
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-[10px] font-extrabold text-slate-900 uppercase tracking-wider">Fulfillment Mode</p>
                                    <p className="font-normal text-slate-700 mt-1">{selectedRequest.fulfillment_mode || "PURCHASE"}</p>
                                </div>
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-[10px] font-extrabold text-slate-900 uppercase tracking-wider">Fulfilled Qty</p>
                                    <p className="font-normal text-slate-700 mt-1">{getFulfilledQtyDisplay(selectedRequest)}</p>
                                </div>
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-[10px] font-extrabold text-slate-900 uppercase tracking-wider">Required Date</p>
                                    <p className="font-normal text-slate-700 mt-1">{selectedRequest.required_date || "—"}</p>
                                </div>
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-[10px] font-extrabold text-slate-900 uppercase tracking-wider">Unit</p>
                                    <p className="font-normal text-slate-700 mt-1">{selectedRequest.unit || "Units"}</p>
                                </div>
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-[10px] font-extrabold text-slate-900 uppercase tracking-wider">Work Order</p>
                                    <p className="font-normal text-slate-700 mt-1">{selectedRequest.work_order_id ? `WO #${selectedRequest.work_order_id}` : "—"}</p>
                                </div>
                            </div>
                            {Array.isArray(selectedRequest.items) && selectedRequest.items.length > 0 && (
                                <div className="space-y-2">
                                    <p className={labelClasses.replace('mb-1.5 ml-1', 'mb-1')}>Line Items ({selectedRequest.items.length})</p>
                                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                                        {selectedRequest.items.map((it, idx) => (
                                            <div key={idx} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                                                <div>
                                                    <p className="font-normal text-slate-700">{it.description}</p>
                                                    <p className="text-[10px] text-slate-500">Qty: {it.quantity} {it.unit || ""} {it.fulfilled_quantity !== undefined ? `| Fulfilled: ${it.fulfilled_quantity}` : ""}</p>
                                                </div>
                                                {it.status && <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold uppercase">{it.status}</span>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8 font-inter">
                                <div className="font-inter">
                                    <p className={labelClasses.replace('mb-1.5 ml-1', 'mb-1.5')}>Requested By</p>
                                    <p className="text-sm font-normal text-slate-700 font-inter uppercase tracking-wider">{resolveUserName(selectedRequest.requested_by, selectedRequest.requested_by_name)}</p>
                                </div>
                                <div className="font-inter">
                                    <p className={labelClasses.replace('mb-1.5 ml-1', 'mb-1.5')}>Approved By</p>
                                    <p className="text-sm font-normal text-blue-700 font-inter uppercase tracking-wider">{resolveUserName(selectedRequest.approved_by, selectedRequest.approved_by_name, "Pending Review")}</p>
                                </div>
                            </div>
                        </div>

                        <button
                            onClick={() => setSelectedRequest(null)}
                            className={`w-full py-5 text-white rounded-xl text-[10px] font-bold uppercase tracking-[0.4em] transition-all shadow-2xl active:scale-95 font-inter mb-2 ${["approved", "converted", "fulfilled"].includes((selectedRequest.status || "").toLowerCase()) ? 'bg-emerald-600 shadow-emerald-600/30 hover:bg-emerald-700' :
                                (selectedRequest.status || "").toLowerCase() === 'pending' ? 'bg-amber-600 shadow-amber-600/30 hover:bg-amber-700' :
                                    'bg-rose-600 shadow-rose-600/30 hover:bg-rose-700'
                                }`}
                        >
                            Close
                        </button>
                    </div>
                )}
            </Modal>

            {/* ── Form Modal ────────────────────────────── */}
            <Modal
                isOpen={isFormModalOpen}
                onClose={() => {
                    setIsFormModalOpen(false);
                    setFormNotification(null);
                }}
                title="Save Resources Request"
                maxWidth="max-w-4xl"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => {
                                setIsFormModalOpen(false);
                                setFormNotification(null);
                            }}
                            className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors font-inter"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleSubmit}
                            disabled={isSubmitting}
                            className="px-6 py-2.5 bg-primary hover:bg-blue-600 text-white text-sm font-semibold rounded-xl shadow-md shadow-primary/20 transition-all flex items-center justify-center gap-2 whitespace-nowrap active:scale-95 disabled:opacity-50 font-inter cursor-pointer"
                        >
                            {isSubmitting ? "Syncing..." : "Save Resource Request"}
                        </button>
                    </>
                }
            >
                <form id="request-form" onSubmit={handleSubmit} className="p-6 space-y-8 font-inter">
                    {formNotification && (
                        <div className={`p-4 rounded-xl border ${formNotification.type === 'error' ? 'bg-rose-50 border-rose-100' : 'bg-emerald-50 border-emerald-100'} font-inter`}>
                            <div className="flex items-start gap-3">
                                <div className={`p-2 rounded-lg ${formNotification.type === 'error' ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                    {formNotification.type === 'error' ? <X className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                                </div>
                                <div>
                                    <h4 className={`text-sm font-bold ${formNotification.type === 'error' ? 'text-rose-800' : 'text-emerald-800'}`}>
                                        {formNotification.type === 'error' ? 'Validation Error' : 'Success'}
                                    </h4>
                                    <p className={`text-xs mt-1 ${formNotification.type === 'error' ? 'text-rose-600' : 'text-emerald-600'}`}>
                                        {formNotification.message}
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}
                    {/* 1-2. project_id & request_type */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm font-inter space-y-5">
                        <h3 className="text-[11px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-50 pb-3 flex items-center gap-2">
                            <Box className="w-4 h-4 text-primary" />
                            Site Request Details
                        </h3>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="z-[66] relative">
                                <CustomSelect
                                    label="Project"
                                    required
                                    value={formData.project_id?.toString() || ""}
                                    onChange={(val) => handleInputChange({ target: { name: 'project_id', value: val } } as any)}
                                    options={projects.map((p: any) => ({
                                        id: (p.id || p.project_id).toString(),
                                        label: p.name || p.project_name || "Project"
                                    }))}
                                    placeholder="-- Select Project --"
                                    error={!!errors.project_id}
                                />
                                {errors.project_id && <p className="mt-1.5 text-xs text-rose-500 font-medium ml-1">{errors.project_id}</p>}
                            </div>
                            <div className="z-[65] relative">
                                <CustomSelect
                                    label="Request Type"
                                    required
                                    value={formData.request_type}
                                    onChange={(val) => handleInputChange({ target: { name: 'request_type', value: val } } as any)}
                                    options={[
                                        { id: 'Material', label: 'Material' },
                                        { id: 'Equipment', label: 'Equipment' },
                                        { id: 'Labour', label: 'Labour' },
                                        { id: 'Work', label: 'Work' }
                                    ]}
                                    error={!!errors.request_type}
                                />
                                {errors.request_type && <p className="mt-1.5 text-xs text-rose-500 font-medium ml-1">{errors.request_type}</p>}
                            </div>
                        </div>

                        {/* 3. description */}
                        <div>
                            <label className={labelClasses}>Description <span className="text-rose-500">*</span></label>
                            <textarea
                                name="description"
                                rows={2}
                                value={formData.description}
                                onChange={handleInputChange}
                                placeholder="Describe requirement..."
                                className={`${inputClasses(errors.description)} resize-none font-bold shadow-inner`}
                            />
                            {errors.description && <p className="mt-1.5 text-xs text-rose-500 font-medium ml-1">{errors.description}</p>}
                        </div>

                        {/* 4-7. quantity, material_master_id, boq_item_id, unit */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div>
                                <label className={labelClasses}>
                                    Quantity {!multiItemMode && <span className="text-rose-500">*</span>}
                                </label>
                                <input
                                    name="quantity"
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={formData.quantity}
                                    onChange={handleInputChange}
                                    placeholder={multiItemMode ? "Auto-summed from items" : "Enter Quantity"}
                                    className={inputClasses(errors.quantity)}
                                />
                                {errors.quantity && <p className="mt-1.5 text-xs text-rose-500 font-medium ml-1">{errors.quantity}</p>}
                            </div>
                            <div className="relative">
                                <CustomSelect
                                    label="Material Master"
                                    portal
                                    placement="auto"
                                    maxHeight="max-h-48"
                                    searchable={false}
                                    value={formData.material_master_id?.toString() || ""}
                                    onChange={(val) => {
                                        const valStr = val ? String(val) : "";
                                        const mat = masterMaterials.find((m: any) => String(m.id) === valStr);
                                        setFormData(prev => ({
                                            ...prev,
                                            material_master_id: valStr,
                                            unit: mat?.unit || mat?.unit_name || prev.unit,
                                            description: prev.description || mat?.name || mat?.material_name || ""
                                        }));
                                    }}
                                    options={[
                                        { id: "", label: "-- Select Material --" },
                                        ...masterMaterials.map((m: any) => ({
                                            id: String(m.id),
                                            label: `${m.name || m.material_name} (${m.unit || m.unit_name || "Unit"})`,
                                        })),
                                    ]}
                                    placeholder="-- Select Material --"
                                    triggerClassName="px-4 py-2.5 h-[42px] bg-white border-slate-200 rounded-xl text-sm font-normal text-slate-700"
                                />
                            </div>
                            <div className="relative">
                                <CustomSelect
                                    label="BOQ Item"
                                    portal
                                    placement="auto"
                                    maxHeight="max-h-48"
                                    searchable={false}
                                    value={formData.boq_item_id?.toString() || ""}
                                    onChange={(val) => handleInputChange({ target: { name: "boq_item_id", value: val ? String(val) : "" } } as any)}
                                    options={[
                                        { id: "", label: "-- Select BOQ --" },
                                        ...boqItems.map((b: any) => ({
                                            id: String(b.id),
                                            label: b.item_name || b.name || `BOQ #${b.id}`,
                                        })),
                                    ]}
                                    placeholder="-- Select BOQ --"
                                    triggerClassName="px-4 py-2.5 h-[42px] bg-white border-slate-200 rounded-xl text-sm font-normal text-slate-700"
                                />
                            </div>
                            <div>
                                <label className={labelClasses}>Unit</label>
                                <input
                                    name="unit"
                                    type="text"
                                    value={formData.unit}
                                    onChange={handleInputChange}
                                    placeholder="Bags / Kg / Units"
                                    className={inputClasses()}
                                />
                            </div>
                        </div>

                        {/* 8-11. required_date, remarks, fulfillment_mode, work_order_id */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div>
                                <label className={labelClasses}>Required Date</label>
                                <input
                                    name="required_date"
                                    type="date"
                                    value={formData.required_date}
                                    onChange={handleInputChange}
                                    className={inputClasses()}
                                />
                            </div>
                            <div>
                                <label className={labelClasses}>Remarks</label>
                                <input
                                    name="remarks"
                                    type="text"
                                    value={formData.remarks}
                                    onChange={handleInputChange}
                                    placeholder="Additional site notes..."
                                    className={inputClasses()}
                                />
                            </div>
                            <div className="relative">
                                <CustomSelect
                                    label="Fulfillment Mode"
                                    portal
                                    placement="auto"
                                    maxHeight="max-h-48"
                                    searchable={false}
                                    value={formData.fulfillment_mode}
                                    onChange={(val) => handleInputChange({ target: { name: "fulfillment_mode", value: val } } as any)}
                                    options={[
                                        { id: "PURCHASE", label: "PURCHASE (PO)" },
                                        { id: "STORE_ISSUE", label: "STORE ISSUE (MIN)" },
                                        { id: "MIXED", label: "MIXED" },
                                    ]}
                                    triggerClassName="px-4 py-2.5 h-[42px] bg-white border-slate-200 rounded-xl text-sm font-normal text-slate-700"
                                />
                            </div>
                            <div className="relative">
                                <CustomSelect
                                    label="Work Order"
                                    portal
                                    placement="auto"
                                    maxHeight="max-h-48"
                                    searchable={false}
                                    value={formData.work_order_id?.toString() || ""}
                                    onChange={(val) => handleInputChange({ target: { name: "work_order_id", value: val ? String(val) : "" } } as any)}
                                    options={[
                                        { id: "", label: "-- None --" },
                                        ...workOrders.map((wo: any) => ({
                                            id: String(wo.id),
                                            label: `${wo.work_order_number || "WO"} - ${wo.work_description?.slice(0, 28) || "Work Order"}`,
                                        })),
                                    ]}
                                    placeholder="-- None --"
                                    triggerClassName="px-4 py-2.5 h-[42px] bg-white border-slate-200 rounded-xl text-sm font-normal text-slate-700"
                                />
                            </div>
                        </div>
                    </div>

                    {/* 12. items[] (Exact Sequence: material_master_id, boq_item_id, description, quantity, unit) */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm font-inter space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-50 pb-3">
                            <div>
                                <h3 className="text-[11px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                                    <FileText className="w-4 h-4 text-primary" />
                                    Items (Multi-Item Indent)
                                </h3>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                    Enable to add multiple materials; header Quantity auto-calculates on server.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setMultiItemMode(prev => !prev)}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                                    multiItemMode
                                        ? "bg-indigo-600 text-white"
                                        : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                                }`}
                            >
                                {multiItemMode ? "Disable Multi-Item Indent" : "+ Add Multi-Item Indent"}
                            </button>
                        </div>

                        {multiItemMode && (
                            <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                                {draftItems.map((row, idx) => (
                                    <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end bg-white p-3 rounded-xl border border-slate-100">
                                        <div className="md:col-span-3">
                                            <label className="text-[11px] font-extrabold text-slate-900 uppercase block mb-1">Material Master</label>
                                            <CustomSelect
                                                portal
                                                placement="auto"
                                                maxHeight="max-h-48"
                                                searchable={false}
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
                                                    { id: "", label: "-- Material --" },
                                                    ...masterMaterials.map((m: any) => ({
                                                        id: String(m.id),
                                                        label: m.name || m.material_name || `Material #${m.id}`,
                                                    })),
                                                ]}
                                                placeholder="-- Material --"
                                                triggerClassName="px-2.5 py-2 h-9 border-slate-200 rounded-lg text-xs font-normal text-slate-700"
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="text-[11px] font-extrabold text-slate-900 uppercase block mb-1">BOQ Item</label>
                                            <CustomSelect
                                                portal
                                                placement="auto"
                                                maxHeight="max-h-48"
                                                searchable={false}
                                                value={row.boq_item_id ? String(row.boq_item_id) : ""}
                                                onChange={(val) => setDraftItems(prev => prev.map((it, i) => i === idx ? { ...it, boq_item_id: val ? Number(val) : null } : it))}
                                                options={[
                                                    { id: "", label: "-- BOQ --" },
                                                    ...boqItems.map((b: any) => ({
                                                        id: String(b.id),
                                                        label: b.item_name || b.name || `BOQ #${b.id}`,
                                                    })),
                                                ]}
                                                placeholder="-- BOQ --"
                                                triggerClassName="px-2.5 py-2 h-9 border-slate-200 rounded-lg text-xs font-normal text-slate-700"
                                            />
                                        </div>
                                        <div className="md:col-span-3">
                                            <label className="text-[11px] font-extrabold text-slate-900 uppercase block mb-1">Description <span className="text-rose-500">*</span></label>
                                            <input
                                                type="text"
                                                value={row.description}
                                                onChange={(e) => setDraftItems(prev => prev.map((it, i) => i === idx ? { ...it, description: e.target.value } : it))}
                                                placeholder="Item description"
                                                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs font-normal text-slate-700"
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="text-[11px] font-extrabold text-slate-900 uppercase block mb-1">Quantity <span className="text-rose-500">*</span></label>
                                            <input
                                                type="number"
                                                min="0.01"
                                                step="any"
                                                value={row.quantity}
                                                onChange={(e) => setDraftItems(prev => prev.map((it, i) => i === idx ? { ...it, quantity: Number(e.target.value) } : it))}
                                                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs font-normal text-slate-700"
                                            />
                                        </div>
                                        <div className="md:col-span-1">
                                            <label className="text-[11px] font-extrabold text-slate-900 uppercase block mb-1">Unit</label>
                                            <input
                                                type="text"
                                                value={row.unit || ""}
                                                onChange={(e) => setDraftItems(prev => prev.map((it, i) => i === idx ? { ...it, unit: e.target.value } : it))}
                                                placeholder="Unit"
                                                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs font-normal text-slate-700"
                                            />
                                        </div>
                                        <div className="md:col-span-1 flex justify-end">
                                            {draftItems.length > 1 && (
                                                <button type="button" onClick={() => setDraftItems(prev => prev.filter((_, i) => i !== idx))} className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg text-xs font-bold">✕</button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    onClick={() => setDraftItems(prev => [...prev, { material_master_id: null, boq_item_id: null, description: "", quantity: 1, unit: "" }])}
                                    className="text-xs font-bold text-primary hover:underline"
                                >
                                    + Add Line Item
                                </button>
                            </div>
                        )}
                    </div>
                </form>
            </Modal>

            {/* ── Convert Site Request To PO Modal (POST /api/v1/site-requests/{id}/convert-to-po) ── */}
            <Modal
                isOpen={!!convertTarget}
                onClose={() => setConvertTarget(null)}
                title="Convert Approved Site Request to PO"
                maxWidth="max-w-2xl"
                footer={
                    <>
                        <button
                            type="button"
                            onClick={() => setConvertTarget(null)}
                            className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            form="convert-sr-to-po-form"
                            disabled={isConvertingPO}
                            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-md transition-all disabled:opacity-50"
                        >
                            {isConvertingPO ? "Converting..." : "Convert to Purchase Order"}
                        </button>
                    </>
                }
            >
                {convertTarget && (
                    <form id="convert-sr-to-po-form" onSubmit={handleConvertToPO} className="p-6 space-y-5 font-inter">
                        <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-100 text-xs text-slate-700">
                            Converting Approved Request: <strong>{convertTarget.description}</strong>
                        </div>
                        {convertOverrunError && (
                            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                                {convertOverrunError}
                            </div>
                        )}

                        {/* Exact Sequence of POST /site-requests/{id}/convert-to-po: supplier_id, rate, quantity, po_number */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className={labelClasses}>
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
                                    triggerClassName="h-10 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
                                />
                                {convertErrors.supplier && (
                                    <p className="mt-1 text-[11px] font-bold text-rose-500">{convertErrors.supplier}</p>
                                )}
                            </div>
                            <div>
                                <label className={labelClasses}>
                                    Rate (₹) <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    type="number"
                                    min="0.01"
                                    step="any"
                                    value={convertRate}
                                    onChange={(e) => {
                                        const val = e.target.value === "" ? "" : Number(e.target.value);
                                        setConvertRate(val);
                                        if (val !== "" && Number(val) > 0) {
                                            setConvertErrors((prev) => {
                                                const next: Record<string, string> = { ...prev, rate: "" };
                                                convertItems.forEach((it, idx) => {
                                                    if (it.rate === "") next[`item_rate_${idx}`] = "";
                                                });
                                                return next;
                                            });
                                        }
                                    }}
                                    placeholder="e.g. 410"
                                    className={`${inputClasses(convertErrors.rate)}`}
                                />
                                {convertErrors.rate && (
                                    <p className="mt-1 text-[11px] font-bold text-rose-500">{convertErrors.rate}</p>
                                )}
                            </div>
                            <div>
                                <label className={labelClasses}>Quantity</label>
                                <input
                                    type="number"
                                    min="0.01"
                                    step="any"
                                    value={convertQuantity}
                                    onChange={(e) => setConvertQuantity(e.target.value === "" ? "" : Number(e.target.value))}
                                    placeholder="e.g. 200"
                                    className={inputClasses()}
                                />
                            </div>
                            <div>
                                <label className={labelClasses}>PO Number</label>
                                <input
                                    type="text"
                                    value={convertPoNumber}
                                    onChange={(e) => setConvertPoNumber(e.target.value)}
                                    placeholder="e.g. PO-00025"
                                    className={inputClasses()}
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label className={labelClasses}>
                                    Overrun Reason {convertOverrunRequired ? <span className="text-rose-500">* (Required for BOQ Overrun)</span> : <span className="text-slate-400 font-normal">(Optional)</span>}
                                </label>
                                <input
                                    type="text"
                                    maxLength={500}
                                    required={convertOverrunRequired}
                                    value={convertOverrunReason}
                                    onChange={(e) => setConvertOverrunReason(e.target.value)}
                                    placeholder={convertOverrunRequired ? "Enter reason for exceeding BOQ budget / BOM limit (max 500 chars)..." : "Optional reason if exceeding BOQ budget / BOM limit"}
                                    className={`${inputClasses()} ${convertOverrunRequired ? "!bg-amber-50 !border-amber-400 ring-2 ring-amber-200" : ""}`}
                                />
                            </div>
                        </div>

                        {/* items[] exact sequence: site_request_item_id (Description/Name), material_master_id (Material Name), rate, quantity */}
                        {convertItems.length > 0 && (
                            <div className="space-y-2">
                                <label className={labelClasses}>Items ({convertItems.length})</label>
                                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                        <thead className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase border-b border-slate-200">
                                            <tr>
                                                <th className="px-3 py-2.5 min-w-[140px] font-extrabold">Site Request Item</th>
                                                <th className="px-3 py-2.5 min-w-[200px] font-extrabold">Material Master</th>
                                                <th className="px-3 py-2.5 w-32 font-extrabold">Rate (₹) <span className="text-rose-500">*</span></th>
                                                <th className="px-3 py-2.5 w-24 font-extrabold">Quantity <span className="text-rose-500">*</span></th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {convertItems.map((it, idx) => (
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
                                                                setConvertItems((prev) =>
                                                                    prev.map((row, rIdx) =>
                                                                        rIdx === idx ? { ...row, material_master_id: val ? Number(val) : "" } : row
                                                                    )
                                                                )
                                                            }
                                                            options={[
                                                                { id: "", label: "-- Material --" },
                                                                ...masterMaterials.map((m: any) => ({
                                                                    id: String(m.id),
                                                                    label: m.name || m.material_name || `Material #${m.id}`,
                                                                })),
                                                            ]}
                                                            placeholder="-- Material --"
                                                            triggerClassName="h-9 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-slate-50 text-xs font-bold text-slate-800"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2.5 align-top">
                                                        <input
                                                            type="number"
                                                            min="0.01"
                                                            step="any"
                                                            placeholder="Rate ₹"
                                                            value={it.rate}
                                                            onChange={(e) => {
                                                                const val = e.target.value === "" ? "" : Number(e.target.value);
                                                                setConvertItems((prev) =>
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
                                                            placeholder="Qty"
                                                            value={it.quantity}
                                                            onChange={(e) => {
                                                                const val = e.target.value === "" ? "" : Number(e.target.value);
                                                                setConvertItems((prev) =>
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
                    </form>
                )}
            </Modal>

            {/* ── Fulfill Site Request From Store Modal (POST /api/v1/site-requests/{id}/fulfill-from-store) ── */}
            <Modal
                isOpen={!!fulfillTarget}
                onClose={() => setFulfillTarget(null)}
                title="Fulfill Site Request From Store"
                maxWidth="max-w-lg"
                footer={
                    (() => {
                        const proj = fulfillTarget ? projects.find((p: any) => Number(p.id || p.project_id) === Number(fulfillTarget.project_id)) : null;
                        const projLabel = proj?.name || proj?.project_name || (fulfillTarget ? `Project #${fulfillTarget.project_id}` : "Project");
                        const precheckError = fulfillTarget && !isLoadingFulfillStore
                            ? validateFulfillStoreLines(fulfillDraftLines, fulfillStoreMaterials, projLabel)
                            : null;
                        return (
                            <>
                                <button
                                    type="button"
                                    onClick={() => setFulfillTarget(null)}
                                    className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleFulfillFromStore}
                                    disabled={isFulfillingStore || isLoadingFulfillStore || !!precheckError}
                                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-md transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {isFulfillingStore ? "Issuing from Store..." : "Confirm Store Issue (MIN)"}
                                </button>
                            </>
                        );
                    })()
                }
            >
                {fulfillTarget && (() => {
                    const proj = projects.find((p: any) => Number(p.id || p.project_id) === Number(fulfillTarget.project_id));
                    const projLabel = proj?.name || proj?.project_name || `Project #${fulfillTarget.project_id}`;
                    const precheckError = !isLoadingFulfillStore
                        ? validateFulfillStoreLines(fulfillDraftLines, fulfillStoreMaterials, projLabel)
                        : null;
                    const inStockMaterials = fulfillStoreMaterials.filter(m => Number(m.remaining_stock ?? 0) > 0);

                    return (
                        <div className="p-6 space-y-4 font-inter text-xs">
                            <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-100 space-y-1.5">
                                <p className="font-bold text-indigo-900 text-sm">{fulfillTarget.description}</p>
                                <p className="text-indigo-700">
                                    Project: <strong>{projLabel}</strong> • Quantity: <strong>{fulfillTarget.quantity} {fulfillTarget.unit || "Units"}</strong>
                                </p>
                                <p className="text-slate-600 pt-1">
                                    Fulfills this Approved Material Site Request directly from existing site inventory (Store Issue / MIN) without creating a Purchase Order.
                                </p>
                            </div>

                            {isLoadingFulfillStore ? (
                                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3 font-semibold text-slate-600">
                                    <div className="w-4 h-4 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin shrink-0" />
                                    Checking {projLabel} store inventory...
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    <div className="flex items-center justify-between">
                                        <p className={labelClasses}>Store Inventory Check ({fulfillDraftLines.length})</p>
                                        <span className="text-[11px] font-semibold text-slate-500">
                                            {inStockMaterials.length} in-stock item(s)
                                        </span>
                                    </div>
                                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                        {fulfillDraftLines.map((line, idx) => {
                                            const selectedStoreMat = fulfillStoreMaterials.find(m => Number(m.id) === Number(line.selected_material_id));
                                            const avail = Number(selectedStoreMat?.remaining_stock ?? 0);
                                            const hasValidStock = !!selectedStoreMat && avail > 0 && Number(line.quantity) > 0 && Number(line.quantity) <= avail;
                                            return (
                                                <div key={idx} className={`p-3 rounded-xl border space-y-2 ${hasValidStock ? "bg-emerald-50/40 border-emerald-200" : "bg-amber-50/50 border-amber-200"}`}>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-bold text-slate-800">{line.expected_master_name || line.description}</span>
                                                        <span className="font-semibold text-indigo-700 whitespace-nowrap">Req: {line.requested_quantity} {line.unit}</span>
                                                    </div>
                                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                                                        <div className="sm:col-span-2">
                                                            <CustomSelect
                                                                value={line.selected_material_id === "" ? "" : Number(line.selected_material_id)}
                                                                onChange={(val) => {
                                                                    const nextMatId = val === "" || val === null || val === undefined ? "" : Number(val);
                                                                    setFulfillErrorMsg("");
                                                                    setFulfillDraftLines(prev => prev.map((row, rIdx) => rIdx === idx ? { ...row, selected_material_id: nextMatId } : row));
                                                                }}
                                                                options={fulfillStoreMaterials.map(m => ({
                                                                    id: m.id,
                                                                    label: `${m.material_name} (Avail: ${m.remaining_stock ?? 0} ${m.unit || "Units"})`,
                                                                    disabled: Number(m.remaining_stock ?? 0) <= 0,
                                                                }))}
                                                                placeholder="-- Select Store Material --"
                                                                searchable={false}
                                                                placement="auto"
                                                                maxHeight="max-h-48"
                                                                portal
                                                                triggerClassName="!h-9 !py-0 !px-2.5 !text-xs !font-semibold !rounded-lg"
                                                            />
                                                        </div>
                                                        <input
                                                            type="number"
                                                            min="0.01"
                                                            step="any"
                                                            value={line.quantity}
                                                            onChange={(e) => {
                                                                const nextQty = e.target.value === "" ? "" : Number(e.target.value);
                                                                setFulfillErrorMsg("");
                                                                setFulfillDraftLines(prev => prev.map((row, rIdx) => rIdx === idx ? { ...row, quantity: nextQty } : row));
                                                            }}
                                                            className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-primary"
                                                            placeholder="Qty"
                                                        />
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
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const req = fulfillTarget;
                                            setFulfillTarget(null);
                                            openConvertToPO(req);
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-blue-700 hover:bg-blue-50 text-[11px] font-bold transition-colors"
                                    >
                                        Convert to Purchase Order Instead
                                    </button>
                                </div>
                            )}
                        </div>
                    );
                })()}
            </Modal>
        </>
    );
};

export default MaterialRequestPage;
