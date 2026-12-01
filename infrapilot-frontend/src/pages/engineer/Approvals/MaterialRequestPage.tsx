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
    Box
    ,
    ChevronLeft,
    ChevronRight,
    ShoppingCart,
    PackageCheck
} from "lucide-react";
import { siteRequestService } from "../../../services/siteRequestService";
import { projectService } from "../../../services/projectService";
import { masterService } from "../../../services/masterService";
import { boqService } from "../../../services/boqService";
import { workOrderService } from "../../../services/workOrderService";
import { materialService } from "../../../services/materialService";
import type { CreateSiteRequest, SiteRequestItemPayload } from "../../../services/siteRequestService";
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
    boq_item_id?: number | null;
    required_date?: string | null;
    remarks?: string | null;
    fulfillment_mode?: string | null;
    work_order_id?: number | null;
    items?: SiteRequestItemPayload[] | null;
    requested_by: string | number;
    approved_by: string | number | null;
    status: "Pending" | "Approved" | "Rejected" | "Converted" | "Fulfilled" | string;
}

const MaterialRequestPage = () => {
    const [isFormModalOpen, setIsFormModalOpen] = useState(false);
    const [requestData, setRequestData] = useState<MaterialRequestRecord[]>([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const { selectedProjectId } = useProject();
    const projectId = selectedProjectId || 0;
    const [currentPage, setCurrentPage] = useState(1);
    const [currentUserName, setCurrentUserName] = useState("Site Engineer");
    const [currentUserId, setCurrentUserId] = useState<number | null>(null);
    const [projects, setProjects] = useState<any[]>([]);
    const [itemsPerPage, setItemsPerPage] = useState(10);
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


    const [activeFilter, setActiveFilter] = useState<"Select" | "Approved" | "Pending" | "Reject">("Select");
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
    const [isConvertingPO, setIsConvertingPO] = useState(false);

    // Fulfill-from-Store Modal (POST /api/v1/site-requests/{id}/fulfill-from-store)
    const [fulfillTarget, setFulfillTarget] = useState<MaterialRequestRecord | null>(null);
    const [isFulfillingStore, setIsFulfillingStore] = useState(false);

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

    const fetchRequests = useCallback(async () => {
        if (!projectId) return;
        setIsLoading(true);
        try {
            const results = await siteRequestService.getRequests(projectId);
            const combinedData = Array.isArray(results) ? results : (results as any).items || [];
            const sortedData = combinedData.sort((a: any, b: any) => Number(b.id) - Number(a.id));
            setRequestData(sortedData);
        } catch (error) {
            console.error("Failed to fetch requests:", error);
            toast.error("Failed to fetch requisition list.");
        } finally {
            setIsLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        fetchRequests();
    }, [fetchRequests]);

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
            if (projectId === payload.project_id) {
                setRequestData(prev => [{ ...newRecord, requested_by: currentUserId || 36 }, ...prev]);
            }
            setIsFormModalOpen(false);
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

    const resolveUserName = (id: string | number | null) => {
        if (!id) return null;
        if (Number(id) === 1) return "Admin";
        // Fallback to the current user's name for any other ID since this is the engineer's dashboard
        return currentUserName !== "Engineer" ? currentUserName : "Site Engineer";
    };

    const handleApprove = async (id: string | number) => {
        const toastId = toast.loading("Approving requisition...");
        try {
            await siteRequestService.approveRequest(id);
            toast.success("Requisition Approved!", { id: toastId });

            // Update local state immediately for real-time UI feedback
            setRequestData(prev => prev.map(req =>
                req.id === id ? { ...req, status: "Approved" as const } : req
            ));
        } catch (error) {
            toast.error("Failed to approve requisition", { id: toastId });
        }
    };

    const handleReject = async (id: string | number) => {
        const toastId = toast.loading("Rejecting requisition...");
        try {
            await siteRequestService.rejectRequest(id);
            toast.success("Requisition Rejected", { id: toastId });

            // Update local state immediately for real-time UI feedback
            setRequestData(prev => prev.map(req =>
                req.id === id ? { ...req, status: "Rejected" as const } : req
            ));
        } catch (error) {
            toast.error("Failed to reject requisition", { id: toastId });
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
        if (!convertTarget || !convertSupplierId) {
            toast.error("Please select a Supplier.");
            return;
        }
        const hasItems = convertItems.length > 0;
        if (!hasItems && (convertRate === "" || Number(convertRate) <= 0)) {
            toast.error("Please enter Rate greater than 0.");
            return;
        }
        if (convertOverrunRequired && !convertOverrunReason.trim()) {
            setConvertOverrunError("BOQ budget / BOM limit exceeded. Please enter Overrun Reason.");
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
                    rate: Number(it.rate || convertRate || 0),
                    quantity: Number(it.quantity || convertQuantity || 0),
                }));
            }
            await siteRequestService.convertToPO(convertTarget.id, payload);
            toast.success("Site Request converted to Purchase Order!");
            setRequestData(prev => prev.map(r => r.id === convertTarget.id ? { ...r, status: "Converted" } : r));
            setConvertTarget(null);
            fetchRequests();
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

    const handleFulfillFromStore = async () => {
        if (!fulfillTarget) return;
        setIsFulfillingStore(true);
        try {
            await siteRequestService.fulfillFromStore(fulfillTarget.id, {});
            toast.success("Site Request fulfilled from Store Stock (MIN created)!");
            setRequestData(prev => prev.map(r => r.id === fulfillTarget.id ? { ...r, status: "Fulfilled" } : r));
            setFulfillTarget(null);
            fetchRequests();
        } catch (err: any) {
            const detail = err?.response?.data?.detail;
            toast.error(typeof detail === "string" ? detail : "Failed to fulfill from store inventory.");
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
            (r.id && String(r.id).toLowerCase().includes(term))
        );
    }, [requestData, searchTerm]);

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

    const labelClasses = "block text-[10px] font-bold text-slate-700 uppercase tracking-widest mb-1.5 ml-1 font-inter";
    const inputClasses = (error?: string) => `
        w-full px-4 py-2.5 bg-slate-50 border 
        ${error ? 'border-rose-300 focus:ring-rose-200' : 'border-slate-200 focus:ring-primary/20 focus:border-primary'} 
        rounded-xl text-sm font-bold outline-none transition-all placeholder:text-slate-400 font-inter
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
                            onClick={fetchRequests}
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
                            New Entry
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
                        <table className="w-full text-left font-inter min-w-[820px]">
                            <thead>
                                <tr className="bg-slate-50/50 text-slate-400 text-[10px] font-bold uppercase tracking-widest border-b border-slate-50 font-inter">
                                    <th className="px-6 py-4 font-inter min-w-[140px]">Type</th>
                                    <th className="px-6 py-4 font-inter min-w-[240px]">Description</th>
                                    <th className="px-6 py-4 font-inter">Operational Status</th>
                                    <th className="px-6 py-4 font-inter">Volume / Quantity</th>
                                    <th className="px-6 py-4 text-right font-inter">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50 font-inter">
                                {isLoading ? (
                                    <tr>
                                        <td colSpan={5} className="px-6 py-20 text-center font-inter">
                                            <div className="flex flex-col items-center gap-3 font-inter">
                                                <Loader2 className="w-8 h-8 text-primary animate-spin" />
                                                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 font-inter">Syncing requisition intelligence...</p>
                                            </div>
                                        </td>
                                    </tr>
                                ) : paginatedRequests.length > 0 ? (
                                    paginatedRequests.map((request) => (
                                        <tr key={request.id} className="hover:bg-slate-50/50 transition-colors group font-inter border-b border-slate-50/50">
                                            <td className="px-6 py-4 font-inter">
                                                <span className="text-sm font-bold text-slate-800 font-inter uppercase tracking-tight">
                                                    {request.request_type || "—"}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 font-inter">
                                                <span className="text-xs text-slate-600 font-medium font-inter line-clamp-2 max-w-md">
                                                    {request.description && String(request.description).toLowerCase() !== "null" ? request.description : "—"}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 font-inter">
                                                <span className={`px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest border font-inter shadow-sm ${getStatusStyle(request.status)}`}>
                                                    {request.status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 font-inter">
                                                <div className="flex items-center gap-2 font-inter">
                                                    <div className="p-1.5 bg-blue-50 rounded-lg shrink-0">
                                                        <Box className="w-3 h-3 text-blue-500" />
                                                    </div>
                                                    <span className="text-sm font-bold text-slate-800 tabular-nums font-inter">{request.quantity} {request.unit || "Units"}</span>
                                                    {request.fulfillment_mode && (
                                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[9px] font-bold text-slate-600 uppercase">{request.fulfillment_mode.replace("_", " ")}</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-right font-inter">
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
                                                                onClick={() => setFulfillTarget(request)}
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
                                        <td colSpan={5} className="px-6 py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px] font-inter">
                                            No procurement requisitions discovered in the project vault.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* ── Pagination Controls ──────────────────────────── */}
                    {!isLoading && filteredRequests.length > 0 && (
                        <div className="px-6 py-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/50 sticky left-0 font-inter rounded-b-2xl">
                            {/* Left: Items per page */}
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] font-medium text-slate-500">Records per page:</span>
                                <select
                                    value={itemsPerPage}
                                    onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                                    className="border border-slate-200 rounded-lg text-[11px] font-medium text-slate-700 px-2 py-1 outline-none focus:border-primary bg-white shadow-sm"
                                >
                                    <option value={10}>10</option>
                                    <option value={20}>20</option>
                                    <option value={50}>50</option>
                                    <option value={100}>100</option>
                                </select>
                            </div>

                            {/* Center: Showing info */}
                            <div className="text-[11px] font-medium text-slate-500 hidden md:block">
                                Showing {(currentPage - 1) * itemsPerPage + 1} - {Math.min(currentPage * itemsPerPage, filteredRequests.length)} of {filteredRequests.length} records
                            </div>

                            {/* Right: Pagination */}
                            <div className="flex flex-wrap justify-center items-center gap-1.5">
                                <button
                                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                    disabled={currentPage === 1}
                                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-primary disabled:opacity-50 disabled:cursor-not-allowed transition-colors bg-white shadow-sm"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>

                                {(() => {
                                    const totalItems = filteredRequests.length;
                                    const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
                                    const pages = [];
                                    if (totalPages <= 5) {
                                        for (let i = 1; i <= totalPages; i++) pages.push(i);
                                    } else {
                                        if (currentPage <= 3) {
                                            pages.push(1, 2, 3, 4, '...', totalPages);
                                        } else if (currentPage >= totalPages - 2) {
                                            pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
                                        } else {
                                            pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages);
                                        }
                                    }

                                    return pages.map((page, index) => {
                                        if (page === '...') {
                                            return <span key={`ellipsis-${index}`} className="text-slate-400 mx-1 text-[11px] font-medium tracking-widest">...</span>;
                                        }
                                        const pageNum = page as number;
                                        const isActive = currentPage === pageNum;
                                        return (
                                            <button
                                                key={`page-${pageNum}`}
                                                onClick={() => setCurrentPage(pageNum)}
                                                className={`min-w-[28px] h-[28px] flex items-center justify-center rounded-lg text-[11px] font-bold transition-colors ${isActive
                                                        ? 'bg-primary text-white shadow-sm shadow-primary/20 border border-primary'
                                                        : 'bg-white text-slate-500 border border-slate-200 hover:text-primary shadow-sm'
                                                    }`}
                                            >
                                                {pageNum}
                                            </button>
                                        );
                                    });
                                })()}

                                <button
                                    onClick={() => setCurrentPage(prev => Math.min(Math.ceil(filteredRequests.length / itemsPerPage), prev + 1))}
                                    disabled={currentPage === Math.max(1, Math.ceil(filteredRequests.length / itemsPerPage)) || filteredRequests.length === 0}
                                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-primary disabled:opacity-50 disabled:cursor-not-allowed transition-colors bg-white shadow-sm"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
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
                        <div className={`rounded-2xl p-10 mb-8 text-white shadow-2xl relative overflow-hidden font-inter ${selectedRequest.status === 'Approved' ? 'bg-emerald-600' : selectedRequest.status === 'Pending' ? 'bg-amber-600' : 'bg-rose-600'}`}>
                            <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -mr-32 -mt-32 blur-3xl" />
                            <div className="relative z-10 font-inter">
                                <p className="text-[10px] font-bold uppercase tracking-[0.3em] opacity-60 mb-3 font-inter">Procurement Artifact Record</p>
                                <h3 className="text-2xl font-bold tracking-tight leading-tight mb-8 font-inter">{selectedRequest.request_type}</h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 font-inter">
                                    <div className="bg-white/15 backdrop-blur-xl rounded-2xl p-5 border border-white/10 font-inter">
                                        <p className="text-[9px] font-bold uppercase tracking-widest opacity-60 mb-1.5 font-inter">Operational Status</p>
                                        <p className="text-xl font-bold font-inter tracking-widest">{selectedRequest.status.toUpperCase()}</p>
                                    </div>
                                    <div className="bg-white/15 backdrop-blur-xl rounded-2xl p-5 border border-white/10 font-inter">
                                        <p className="text-[9px] font-bold uppercase tracking-widest opacity-60 mb-1.5 font-inter">Quantum Required</p>
                                        <p className="text-xl font-bold font-inter">{selectedRequest.quantity} UNITS</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-8 px-2 mb-10 font-inter">
                            <div className="font-inter">
                                <p className={labelClasses.replace('mb-1.5 ml-1', 'mb-3')}>Requirement Narrative</p>
                                <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 text-[13px] font-bold text-slate-600 leading-relaxed font-inter uppercase tracking-tight shadow-inner">
                                    "{selectedRequest.description}"
                                </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase">Fulfillment Mode</p>
                                    <p className="font-bold text-slate-800 mt-0.5">{selectedRequest.fulfillment_mode || "PURCHASE"}</p>
                                </div>
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase">Required Date</p>
                                    <p className="font-bold text-slate-800 mt-0.5">{selectedRequest.required_date || "—"}</p>
                                </div>
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase">Unit</p>
                                    <p className="font-bold text-slate-800 mt-0.5">{selectedRequest.unit || "Units"}</p>
                                </div>
                                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase">Work Order</p>
                                    <p className="font-bold text-slate-800 mt-0.5">{selectedRequest.work_order_id ? `WO #${selectedRequest.work_order_id}` : "—"}</p>
                                </div>
                            </div>
                            {Array.isArray(selectedRequest.items) && selectedRequest.items.length > 0 && (
                                <div className="space-y-2">
                                    <p className={labelClasses.replace('mb-1.5 ml-1', 'mb-1')}>Line Items ({selectedRequest.items.length})</p>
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
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-8 font-inter">
                                <div className="font-inter">
                                    <p className={labelClasses.replace('mb-1.5 ml-1', 'mb-1.5')}>Originating Engineer</p>
                                    <p className="text-sm font-bold text-slate-800 font-inter uppercase tracking-widest">{resolveUserName(selectedRequest.requested_by) || "SYST"}</p>
                                </div>
                                <div className="font-inter">
                                    <p className={labelClasses.replace('mb-1.5 ml-1', 'mb-1.5')}>Approving Authority</p>
                                    <p className="text-sm font-bold text-blue-600 font-inter uppercase tracking-widest">{resolveUserName(selectedRequest.approved_by) || "Pending Review"}</p>
                                </div>
                            </div>
                        </div>

                        <button
                            onClick={() => setSelectedRequest(null)}
                            className={`w-full py-5 text-white rounded-xl text-[10px] font-bold uppercase tracking-[0.4em] transition-all shadow-2xl active:scale-95 font-inter mb-2 ${selectedRequest.status === 'Approved' ? 'bg-emerald-600 shadow-emerald-600/30 hover:bg-emerald-700' :
                                selectedRequest.status === 'Pending' ? 'bg-amber-600 shadow-amber-600/30 hover:bg-amber-700' :
                                    'bg-rose-600 shadow-rose-600/30 hover:bg-rose-700'
                                }`}
                        >
                            Dismiss Artifact Analysis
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
                                    placeholder={multiItemMode ? "Auto-summed from items" : "Qty"}
                                    className={inputClasses(errors.quantity)}
                                />
                                {errors.quantity && <p className="mt-1.5 text-xs text-rose-500 font-medium ml-1">{errors.quantity}</p>}
                            </div>
                            <div>
                                <label className={labelClasses}>Material Master</label>
                                <select
                                    name="material_master_id"
                                    value={formData.material_master_id}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        const mat = masterMaterials.find((m: any) => String(m.id) === val);
                                        setFormData(prev => ({
                                            ...prev,
                                            material_master_id: val,
                                            unit: mat?.unit || mat?.unit_name || prev.unit,
                                            description: prev.description || mat?.name || mat?.material_name || ""
                                        }));
                                    }}
                                    className={inputClasses()}
                                >
                                    <option value="">-- Select Material --</option>
                                    {masterMaterials.map((m: any) => (
                                        <option key={m.id} value={m.id}>{m.name || m.material_name} ({m.unit || m.unit_name || "Unit"})</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className={labelClasses}>BOQ Item</label>
                                <select
                                    name="boq_item_id"
                                    value={formData.boq_item_id}
                                    onChange={handleInputChange}
                                    className={inputClasses()}
                                >
                                    <option value="">-- Select BOQ --</option>
                                    {boqItems.map((b: any) => (
                                        <option key={b.id} value={b.id}>{b.item_name || b.name}</option>
                                    ))}
                                </select>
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
                            <div>
                                <label className={labelClasses}>Fulfillment Mode</label>
                                <select
                                    name="fulfillment_mode"
                                    value={formData.fulfillment_mode}
                                    onChange={handleInputChange}
                                    className={inputClasses()}
                                >
                                    <option value="PURCHASE">PURCHASE (PO)</option>
                                    <option value="STORE_ISSUE">STORE ISSUE (MIN)</option>
                                    <option value="MIXED">MIXED</option>
                                </select>
                            </div>
                            <div>
                                <label className={labelClasses}>Work Order</label>
                                <select
                                    name="work_order_id"
                                    value={formData.work_order_id}
                                    onChange={handleInputChange}
                                    className={inputClasses()}
                                >
                                    <option value="">-- None --</option>
                                    {workOrders.map((wo: any) => (
                                        <option key={wo.id} value={wo.id}>
                                            {wo.work_order_number || "WO"} - {wo.work_description?.slice(0, 28) || "Work Order"}
                                        </option>
                                    ))}
                                </select>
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
                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Material Master</label>
                                            <select
                                                value={row.material_master_id || ""}
                                                onChange={(e) => {
                                                    const mid = e.target.value ? Number(e.target.value) : null;
                                                    const mat = masterMaterials.find((m: any) => m.id === mid);
                                                    setDraftItems(prev => prev.map((it, i) => i === idx ? {
                                                        ...it,
                                                        material_master_id: mid,
                                                        unit: mat?.unit || mat?.unit_name || it.unit,
                                                        description: it.description || mat?.name || mat?.material_name || ""
                                                    } : it));
                                                }}
                                                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs font-semibold"
                                            >
                                                <option value="">-- Material --</option>
                                                {masterMaterials.map((m: any) => (
                                                    <option key={m.id} value={m.id}>{m.name || m.material_name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">BOQ Item</label>
                                            <select
                                                value={row.boq_item_id || ""}
                                                onChange={(e) => setDraftItems(prev => prev.map((it, i) => i === idx ? { ...it, boq_item_id: e.target.value ? Number(e.target.value) : null } : it))}
                                                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs font-semibold"
                                            >
                                                <option value="">-- BOQ --</option>
                                                {boqItems.map((b: any) => (
                                                    <option key={b.id} value={b.id}>{b.item_name || b.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="md:col-span-3">
                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Description <span className="text-rose-500">*</span></label>
                                            <input
                                                type="text"
                                                value={row.description}
                                                onChange={(e) => setDraftItems(prev => prev.map((it, i) => i === idx ? { ...it, description: e.target.value } : it))}
                                                placeholder="Item description"
                                                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs font-semibold"
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Quantity <span className="text-rose-500">*</span></label>
                                            <input
                                                type="number"
                                                min="0.01"
                                                step="any"
                                                value={row.quantity}
                                                onChange={(e) => setDraftItems(prev => prev.map((it, i) => i === idx ? { ...it, quantity: Number(e.target.value) } : it))}
                                                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs font-semibold"
                                            />
                                        </div>
                                        <div className="md:col-span-1">
                                            <label className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Unit</label>
                                            <input
                                                type="text"
                                                value={row.unit || ""}
                                                onChange={(e) => setDraftItems(prev => prev.map((it, i) => i === idx ? { ...it, unit: e.target.value } : it))}
                                                placeholder="Unit"
                                                className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs font-semibold"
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
                                <select
                                    required
                                    value={convertSupplierId}
                                    onChange={(e) => setConvertSupplierId(e.target.value ? Number(e.target.value) : "")}
                                    className={inputClasses()}
                                >
                                    <option value="">-- Select Supplier --</option>
                                    {suppliers.map((s: any) => (
                                        <option key={s.id} value={s.id}>{s.name || s.supplier_name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className={labelClasses}>
                                    Rate (₹) {convertItems.length === 0 && <span className="text-rose-500">*</span>}
                                </label>
                                <input
                                    type="number"
                                    min="0.01"
                                    step="any"
                                    required={convertItems.length === 0}
                                    value={convertRate}
                                    onChange={(e) => setConvertRate(e.target.value === "" ? "" : Number(e.target.value))}
                                    placeholder="e.g. 410"
                                    className={inputClasses()}
                                />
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
                                        <thead className="bg-slate-100 text-slate-700 font-bold uppercase border-b border-slate-200">
                                            <tr>
                                                <th className="px-3 py-2">Site Request Item</th>
                                                <th className="px-3 py-2">Material Master</th>
                                                <th className="px-3 py-2 w-28">Rate (₹)</th>
                                                <th className="px-3 py-2 w-28">Quantity</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {convertItems.map((it, idx) => (
                                                <tr key={idx}>
                                                    <td className="px-3 py-2 font-bold text-slate-800">{it.label}</td>
                                                    <td className="px-3 py-2">
                                                        <select
                                                            value={it.material_master_id}
                                                            onChange={(e) =>
                                                                setConvertItems((prev) =>
                                                                    prev.map((row, rIdx) =>
                                                                        rIdx === idx ? { ...row, material_master_id: e.target.value ? Number(e.target.value) : "" } : row
                                                                    )
                                                                )
                                                            }
                                                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-slate-50 font-bold text-slate-800"
                                                        >
                                                            <option value="">-- Material --</option>
                                                            {masterMaterials.map((m: any) => (
                                                                <option key={m.id} value={m.id}>{m.name || m.material_name}</option>
                                                            ))}
                                                        </select>
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <input
                                                            type="number"
                                                            min="0.01"
                                                            step="any"
                                                            placeholder="Rate ₹"
                                                            value={it.rate}
                                                            onChange={(e) =>
                                                                setConvertItems((prev) =>
                                                                    prev.map((row, rIdx) =>
                                                                        rIdx === idx ? { ...row, rate: e.target.value === "" ? "" : Number(e.target.value) } : row
                                                                    )
                                                                )
                                                            }
                                                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white font-bold"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <input
                                                            type="number"
                                                            min="0.01"
                                                            step="any"
                                                            placeholder="Qty"
                                                            value={it.quantity}
                                                            onChange={(e) =>
                                                                setConvertItems((prev) =>
                                                                    prev.map((row, rIdx) =>
                                                                        rIdx === idx ? { ...row, quantity: e.target.value === "" ? "" : Number(e.target.value) } : row
                                                                    )
                                                                )
                                                            }
                                                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white font-bold"
                                                        />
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
                maxWidth="max-w-md"
                footer={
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
                            disabled={isFulfillingStore}
                            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl shadow-md transition-all disabled:opacity-50"
                        >
                            {isFulfillingStore ? "Issuing from Store..." : "Confirm Store Issue (MIN)"}
                        </button>
                    </>
                }
            >
                {fulfillTarget && (
                    <div className="p-6 space-y-4 font-inter text-xs">
                        <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-100 space-y-1.5">
                            <p className="font-bold text-indigo-900 text-sm">{fulfillTarget.description}</p>
                            <p className="text-indigo-700">
                                Quantity: <strong>{fulfillTarget.quantity} {fulfillTarget.unit || "Units"}</strong>
                            </p>
                            <p className="text-slate-600 pt-1">
                                Fulfills this Approved Material Site Request directly from existing site inventory (Store Issue / MIN) without creating a Purchase Order.
                            </p>
                        </div>
                        {Array.isArray(fulfillTarget.items) && fulfillTarget.items.length > 0 && (
                            <div className="space-y-1.5">
                                <p className={labelClasses}>Line Items to Issue ({fulfillTarget.items.length})</p>
                                <div className="space-y-1 max-h-40 overflow-y-auto">
                                    {fulfillTarget.items.map((it, idx) => (
                                        <div key={idx} className="flex items-center justify-between px-3 py-2 bg-slate-50 rounded-lg border border-slate-100">
                                            <span className="font-bold text-slate-800">{it.description}</span>
                                            <span className="font-semibold text-indigo-700">{it.quantity} {it.unit || ""}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </Modal>
        </>
    );
};

export default MaterialRequestPage;
