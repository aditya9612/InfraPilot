import React, { useState, useMemo, useEffect, useCallback } from "react";
import PageTransition from "../../../components/common/PageTransition";
import Navbar from "../../../components/common/Navbar";

import Modal from "../../../components/common/Modal";
import { CustomSelect } from "../../../components/common/CustomDropdown";
import ConfirmModal from "../../../components/common/ConfirmModal";
import toast from "react-hot-toast";
import {
    Search,
    Eye,
    FileText,
    Loader2,
    Check,
    X,
    Mail,
    Briefcase,
    Phone,
    RotateCcw
} from "lucide-react";
import Pagination from "../../../components/common/Pagination";
import { approvalService } from "../../../services/approvalService";
import type { CreateApprovalRequest } from "../../../services/approvalService";
import { materialService } from "../../../services/materialService";
import { labourService } from "../../../services/labourService";
import { equipmentService } from "../../../services/equipmentService";
import { drawingService } from "../../../services/drawingService";
import { documentService } from "../../../services/documentService";
import { qcService } from "../../../services/qcService";
import { safetyService } from "../../../services/safetyService";
import { projectService } from "../../../services/projectService";
import { boqService } from "../../../services/boqService";
import { financeService } from "../../../services/financeService";
import { measurementService } from "../../../services/measurementService";
import { userService } from "../../../services/userService";
import { useProject } from "../../../context/ProjectContext";
import { broadcastSync, useRealtimeSync } from "../../../utils/realtimeSync";

const statusColors: Record<string, string> = {
    'Approved': 'bg-emerald-600',
    'approved': 'bg-emerald-600',
    'Pending': 'bg-amber-600',
    'pending': 'bg-amber-600',
    'Hold': 'bg-rose-600',
    'hold': 'bg-rose-600',
    'Rejected': 'bg-red-600',
    'rejected': 'bg-red-600',
};

// ─── Types ───────────────────────────────────────────────────────────────────
interface WorkApprovalRecord {
    id: number | string;
    entity_type: string;
    entity_id: number | string;
    status: "Pending" | "Approved" | "Rejected" | "Hold" | string;
    requested_by: number | string;
    requested_by_name?: string | null;
    approved_by?: number | string | null;
    approved_by_name?: string | null;
    reviewer_name?: string | null;
    entity_name?: string | null;
    detail?: string | null;
    project_id?: number | null;
    project_name?: string | null;
    remarks: string | null;
}

const normalizeEntityTypeKey = (raw?: string | null): string => {
    const key = String(raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (key === "drawings") return "drawing";
    if (key === "documents" || key === "doc") return "document";
    if (key === "ra_bill" || key === "bills") return "bill";
    if (key === "final_measurement" || key === "measurements") return "measurement";
    if (key === "materials") return "material";
    if (key === "purchase_orders" || key === "po") return "purchase_order";
    if (key === "equipments") return "equipment";
    if (key === "labours" || key === "labor") return "labour";
    if (key === "qc_inspection" || key === "quality_control") return "qc";
    if (key === "safety_incident" || key === "safety_checklist") return "safety";
    return key;
};

const formatEntityTypeLabel = (raw?: string | null): string => {
    return String(raw || "").replace(/[_-]+/g, " ").trim().toUpperCase();
};

const extractEntityNameFromRemarks = (remarks?: string | null): string => {
    if (!remarks) return "";
    const trimmed = remarks.trim();
    const match = trimmed.match(/(?:approval\s+request(?:ed)?\s+for|request(?:ing)?\s+approval\s+for)\s+[^:]+:\s*(.+)$/i);
    return match?.[1]?.trim() || "";
};

const WorkApprovalPage = () => {
    const getStatusStyle = (status: string) => {
        switch (status) {
            case 'Approved': return 'bg-emerald-50 text-emerald-600 border-emerald-100';
            case 'Pending': return 'bg-amber-50 text-amber-600 border-amber-100';
            case 'Hold': return 'bg-rose-50 text-rose-600 border-rose-100';
            default: return 'bg-rose-50 text-rose-600 border-rose-100';
        }
    };

    const [isFormModalOpen, setIsFormModalOpen] = useState(false);
    const [selectedApproval, setSelectedApproval] = useState<WorkApprovalRecord | null>(null);
    const [approvalData, setApprovalData] = useState<WorkApprovalRecord[]>([]);
    const [isEditMode, setIsEditMode] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [requestToDelete, setRequestToDelete] = useState<number | string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [loading, setLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(10);
    const [currentUserId, setCurrentUserId] = useState<number | null>(null);
    const [currentUserName, setCurrentUserName] = useState("Site Engineer");
    const [usersMap, setUsersMap] = useState<Record<number, string>>({});
    const [entityMetaMap, setEntityMetaMap] = useState<Record<string, { name: string; reference?: string }>>({});
    const [selectedEntityDetail, setSelectedEntityDetail] = useState<{ name: string; reference?: string } | null>(null);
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

    const { selectedProjectId, assignedProjects } = useProject();
    const [drawingProjectMap, setDrawingProjectMap] = useState<Record<number, number>>({});
    const [documentProjectMap, setDocumentProjectMap] = useState<Record<number, number>>({});
    const [unassignedProjectNames, setUnassignedProjectNames] = useState<string[]>([]);

    useEffect(() => {
        const fetchMetadata = async () => {
            try {
                // 1. Fetch all projects to find which ones are unassigned to this engineer
                const allProjsData = await projectService.getProjects(100, 0);
                const allProjs = Array.isArray(allProjsData) ? allProjsData : (allProjsData?.items || allProjsData?.data || []);

                // Collect allowed project IDs and names
                const allowedIds = new Set<number>();
                (assignedProjects || []).forEach(p => {
                    if (p.id) allowedIds.add(Number(p.id));
                });
                if (selectedProjectId) allowedIds.add(Number(selectedProjectId));

                try {
                    const userStr = localStorage.getItem("infrapilot_user");
                    if (userStr) {
                        const parsed = JSON.parse(userStr);
                        if (parsed.project_id) allowedIds.add(Number(parsed.project_id));
                        if (parsed.user?.project_id) allowedIds.add(Number(parsed.user.project_id));
                        (parsed.assigned_projects || parsed.user?.assigned_projects || []).forEach((p: any) => {
                            if (p.id) allowedIds.add(Number(p.id));
                        });
                    }
                } catch { }

                // Find unassigned project names
                const unassigned: string[] = [];
                allProjs.forEach((p: any) => {
                    const pid = Number(p.id || p.project_id);
                    const pname = p.project_name || p.name || "";
                    if (pid && !allowedIds.has(pid) && pname) {
                        unassigned.push(pname);
                    }
                });
                setUnassignedProjectNames(unassigned);

                // 2. Fetch drawings per allowed project to map drawingId -> projectId and names
                const projectIdsForDrawings = Array.from(allowedIds);
                const drawingLists = projectIdsForDrawings.length > 0
                    ? await Promise.all(projectIdsForDrawings.slice(0, 5).map(pid => drawingService.getList({ project_id: pid, limit: 100 }).catch(() => [])))
                    : [];
                const drawings = drawingLists.flat();
                const dMap: Record<number, number> = {};
                const nextEntityMeta: Record<string, { name: string; reference?: string }> = {};
                (drawings || []).forEach((d: any) => {
                    if (d.id && d.project_id) {
                        dMap[Number(d.id)] = Number(d.project_id);
                    }
                    if (d.id) {
                        const name = d.drawing_name || d.title || d.name;
                        if (name) {
                            nextEntityMeta[`drawing:${d.id}`] = {
                                name: String(name),
                                reference: d.version ? String(d.version) : undefined,
                            };
                        }
                    }
                });
                setDrawingProjectMap(dMap);

                // 3. Fetch documents to map documentId -> projectId and names
                const docsRes: any = await documentService.listDocuments({ limit: 200 });
                const docs = Array.isArray(docsRes) ? docsRes : (docsRes?.data || docsRes?.items || []);
                const docMap: Record<number, number> = {};
                (docs || []).forEach((doc: any) => {
                    if (doc.id && doc.project_id) {
                        docMap[Number(doc.id)] = Number(doc.project_id);
                    }
                    if (doc.id) {
                        const name = doc.title || doc.name || doc.file_name;
                        if (name) {
                            nextEntityMeta[`document:${doc.id}`] = {
                                name: String(name),
                                reference: [doc.document_type, doc.version].filter(Boolean).join(" • ") || undefined,
                            };
                        }
                    }
                });
                setDocumentProjectMap(docMap);

                // 4. Resolve remaining entities & users safely in parallel
                const scopedProjectIds = projectIdsForDrawings.slice(0, 5);
                const [boqRes, poRes, invRes, eqRes, labRes, usersRes, ...projScopedRes] = await Promise.allSettled([
                    boqService.getBoqs({ limit: 200 }),
                    materialService.listPurchaseOrders(undefined, 0, 200),
                    financeService.getInvoices(200, 0),
                    equipmentService.listEquipment({ limit: 200 }),
                    labourService.getLabours(),
                    userService.getAllUsers(100, 0),
                    ...scopedProjectIds.flatMap((pid) => [
                        measurementService.getMeasurementsByProject(pid).then(list => ({ kind: "measurement", list })),
                        materialService.listMaterials(pid).then(list => ({ kind: "material", list })),
                        qcService.listQc(pid).then(res => ({ kind: "qc", list: res?.items || (Array.isArray(res) ? res : []) })),
                        safetyService.listIncidents(pid).then(res => ({ kind: "safety", list: (res as any)?.items || (Array.isArray(res) ? res : []) })),
                    ]),
                ]);

                if (boqRes.status === "fulfilled") {
                    const bList = Array.isArray(boqRes.value) ? boqRes.value : (boqRes.value?.items || []);
                    bList.forEach((b: any) => {
                        if (b?.id) {
                            const name = b.item_name || b.name || b.description;
                            if (name) nextEntityMeta[`boq:${b.id}`] = { name: String(name), reference: b.item_code || b.category };
                        }
                    });
                }

                if (poRes.status === "fulfilled") {
                    const pList = Array.isArray(poRes.value) ? poRes.value : ((poRes.value as any)?.items || []);
                    pList.forEach((po: any) => {
                        if (po?.id) {
                            const firstMat = Array.isArray(po.items) && po.items.length > 0 ? po.items[0]?.material_name : "";
                            const name = po.po_number || firstMat || po.supplier_name || "";
                            if (name) nextEntityMeta[`purchase_order:${po.id}`] = { name: String(name), reference: po.supplier_name || po.po_number };
                        }
                    });
                }

                if (invRes.status === "fulfilled") {
                    const iList = Array.isArray(invRes.value) ? invRes.value : ((invRes.value as any)?.items || []);
                    iList.forEach((inv: any) => {
                        if (inv?.id) {
                            const name = inv.invoice_number || inv.bill_number || inv.title || inv.description || inv.client_name;
                            if (name) nextEntityMeta[`bill:${inv.id}`] = { name: String(name), reference: inv.type || inv.client_name };
                        }
                    });
                }

                if (eqRes.status === "fulfilled") {
                    const eList = Array.isArray(eqRes.value) ? eqRes.value : (eqRes.value?.items || []);
                    eList.forEach((eq: any) => {
                        if (eq?.id) {
                            const name = eq.name || eq.equipment_name;
                            if (name) nextEntityMeta[`equipment:${eq.id}`] = { name: String(name), reference: eq.code || eq.category };
                        }
                    });
                }

                if (labRes.status === "fulfilled") {
                    const rawLab: any = labRes.value;
                    const lList = Array.isArray(rawLab) ? rawLab : (rawLab?.items || rawLab?.data || []);
                    lList.forEach((l: any) => {
                        const lid = l?.id ?? l?.labour_id;
                        const name = l?.full_name || l?.name || l?.labour_name || l?.user_name;
                        if (lid && name) nextEntityMeta[`labour:${lid}`] = { name: String(name), reference: l.skill_category || l.labour_type };
                    });
                }

                if (usersRes.status === "fulfilled" && usersRes.value) {
                    const uRaw: any = usersRes.value;
                    const uList = Array.isArray(uRaw) ? uRaw : (uRaw?.items || uRaw?.data || uRaw?.users || []);
                    const uMap: Record<number, string> = {};
                    uList.forEach((u: any) => {
                        const uid = u?.user_id ?? u?.id;
                        const uName = u?.full_name || u?.name || (u?.first_name ? `${u.first_name} ${u.last_name || ""}`.trim() : "") || u?.username;
                        if (uid != null && uName) uMap[Number(uid)] = String(uName);
                    });
                    if (Object.keys(uMap).length > 0) setUsersMap(uMap);
                }

                projScopedRes.forEach((res) => {
                    if (res.status !== "fulfilled" || !res.value) return;
                    const { kind, list } = res.value as { kind: string; list: any[] };
                    (list || []).forEach((item: any) => {
                        const itemId = item?.id ?? item?.material_id;
                        if (!itemId) return;
                        if (kind === "measurement") {
                            const name = item.activity_name || item.title || item.description || item.item_name;
                            if (name) nextEntityMeta[`measurement:${itemId}`] = { name: String(name), reference: item.unit || undefined };
                        } else if (kind === "material") {
                            const name = item.material_name || item.name;
                            if (name) nextEntityMeta[`material:${itemId}`] = { name: String(name), reference: item.unit || undefined };
                        } else if (kind === "qc") {
                            const name = item.inspection_type || item.test_type;
                            if (name) nextEntityMeta[`qc:${itemId}`] = { name: String(name), reference: item.test_type };
                        } else if (kind === "safety") {
                            const name = item.incident_type || item.description || item.title;
                            if (name) nextEntityMeta[`safety:${itemId}`] = { name: String(name), reference: item.severity };
                        }
                    });
                });

                setEntityMetaMap(nextEntityMeta);
            } catch (err) {
                console.warn("Failed to load approval scoping metadata", err);
            }
        };

        fetchMetadata();
    }, [assignedProjects, selectedProjectId]);

    useEffect(() => {
        const userStr = localStorage.getItem("infrapilot_user");
        if (userStr) {
            try {
                const parsed = JSON.parse(userStr);
                const resolvedName = parsed?.user?.full_name || parsed?.user?.name || parsed?.full_name || parsed?.name || "Site Engineer";
                const resolvedId = parsed?.user?.id ?? parsed?.user?.user_id ?? parsed?.id ?? parsed?.user_id ?? null;
                setCurrentUserName(resolvedName);
                if (resolvedId != null && !isNaN(Number(resolvedId))) {
                    setCurrentUserId(Number(resolvedId));
                }
            } catch (e) {
                console.error("Failed to resolve user name", e);
            }
        }
    }, []);

    // Filter state for StatCards
    const [activeFilter, setActiveFilter] = useState<"Select" | "Approved" | "Pending" | "Reject" | "Pending/Reject" | "Rate">("Select");
    const [sortOrder, setSortOrder] = useState<"latest" | "oldest">("latest");
    const [categoryFilter, setCategoryFilter] = useState("All");

    const resolveUserDisplay = useCallback((id?: string | number | null, explicitName?: string | null, emptyFallback = "—"): string => {
        if (explicitName && explicitName.trim() && !/^\d+$/.test(explicitName.trim())) {
            return explicitName.trim();
        }
        if (id != null && String(id).trim() !== "") {
            const rawStr = String(id).trim();
            if (!/^\d+$/.test(rawStr)) return rawStr;
            const numId = Number(rawStr);
            if (usersMap[numId]) return usersMap[numId];
            if (currentUserId !== null && numId === currentUserId) return currentUserName;
            return `User #${numId}`;
        }
        return emptyFallback;
    }, [usersMap, currentUserId, currentUserName]);

    const resolveEntityInfo = useCallback((approval: WorkApprovalRecord): { name: string; reference?: string } => {
        const explicitName = approval.entity_name || approval.detail;
        if (explicitName && String(explicitName).trim() && !/^#?(?:LOG-)?\d+$/i.test(String(explicitName).trim())) {
            return { name: String(explicitName).trim() };
        }
        const normType = normalizeEntityTypeKey(approval.entity_type);
        const key = `${normType}:${approval.entity_id}`;
        if (entityMetaMap[key]) {
            return entityMetaMap[key];
        }
        if (normType === "purchase_order" && entityMetaMap[`material:${approval.entity_id}`]) {
            return entityMetaMap[`material:${approval.entity_id}`];
        }
        const fromRemarks = extractEntityNameFromRemarks(approval.remarks);
        if (fromRemarks) {
            return { name: fromRemarks };
        }
        return { name: `${formatEntityTypeLabel(approval.entity_type) || "Record"}` };
    }, [entityMetaMap]);

    // Resolve detailed metadata if user opens View Modal for an entity not yet cached
    useEffect(() => {
        if (!selectedApproval) {
            setSelectedEntityDetail(null);
            return;
        }
        const cached = resolveEntityInfo(selectedApproval);
        setSelectedEntityDetail(cached);

        const normType = normalizeEntityTypeKey(selectedApproval.entity_type);
        const idNum = Number(selectedApproval.entity_id);
        if (!idNum || isNaN(idNum)) return;

        let active = true;
        const fetchDetail = async () => {
            try {
                let resolved: { name: string; reference?: string } | null = null;
                if (normType === "document") {
                    const doc: any = await documentService.getDocument(idNum);
                    if (doc) {
                        resolved = {
                            name: doc.title || doc.name || cached.name,
                            reference: [doc.document_type, doc.version].filter(Boolean).join(" • ") || undefined,
                        };
                    }
                } else if (normType === "drawing") {
                    const drw: any = await drawingService.viewDocument(idNum);
                    if (drw) {
                        resolved = {
                            name: drw.drawing_name || drw.title || cached.name,
                            reference: drw.version || undefined,
                        };
                    }
                } else if (normType === "boq") {
                    const boq: any = await boqService.getBoqById(idNum);
                    if (boq) {
                        resolved = {
                            name: boq.item_name || cached.name,
                            reference: boq.category || boq.unit || undefined,
                        };
                    }
                } else if (normType === "purchase_order") {
                    const po: any = await materialService.getPurchaseOrder(idNum);
                    if (po) {
                        resolved = {
                            name: po.po_number || cached.name,
                            reference: po.supplier_name || undefined,
                        };
                    }
                } else if (normType === "bill") {
                    const inv: any = await financeService.getInvoiceById(idNum);
                    if (inv) {
                        resolved = {
                            name: inv.invoice_number || inv.bill_number || inv.title || cached.name,
                            reference: inv.client_name || inv.type || undefined,
                        };
                    }
                } else if (normType === "measurement") {
                    const ms: any = await measurementService.getMeasurementById(idNum);
                    if (ms) {
                        resolved = {
                            name: ms.activity_name || ms.title || ms.description || cached.name,
                            reference: ms.unit || undefined,
                        };
                    }
                } else if (normType === "equipment") {
                    const eq: any = await equipmentService.getEquipment(idNum);
                    if (eq) {
                        resolved = {
                            name: eq.name || eq.equipment_name || cached.name,
                            reference: eq.code || eq.category || undefined,
                        };
                    }
                }
                if (active && resolved) {
                    setSelectedEntityDetail(resolved);
                    setEntityMetaMap((prev) => ({
                        ...prev,
                        [`${normType}:${idNum}`]: resolved!,
                    }));
                }
            } catch {
                // Keep cached display gracefully
            }
        };
        fetchDetail();
        return () => { active = false; };
    }, [selectedApproval, resolveEntityInfo]);

    const [formData, setFormData] = useState({
        id: "" as number | string,
        entity_type: "material",
        entity_id: "" as number | string,
        remarks: "",
        status: "Pending" as "Pending" | "Approved" | "Rejected" | string,
    });

    const [availableEntities, setAvailableEntities] = useState<any[]>([]);
    const [isFetchingEntities, setIsFetchingEntities] = useState(false);

    // Fetch entity list when entity_type changes
    useEffect(() => {
        const fetchEntities = async () => {
            if (!isFormModalOpen) return;

            const pId = selectedProjectId || assignedProjects?.[0]?.id || 0;

            setIsFetchingEntities(true);
            try {
                let items: any[] = [];
                if (formData.entity_type === 'material') {
                    items = await materialService.listMaterials(pId);
                } else if (formData.entity_type === 'labour') {
                    const res: any = await labourService.getLabours();
                    items = res.items || res.data || res || [];
                } else if (formData.entity_type === 'equipment') {
                    const res: any = await equipmentService.listEquipment({ project_id: pId });
                    items = res.items || res || [];
                } else if (formData.entity_type === 'drawing') {
                    const res: any = await drawingService.getList({ project_id: pId, limit: 100 });
                    items = Array.isArray(res) && res.length > 0 ? res : (await drawingService.getVersions(pId).catch(() => []));
                    if (!Array.isArray(items)) items = [];
                } else if (formData.entity_type === 'document') {
                    const res: any = await documentService.listDocuments({ project_id: pId, limit: 100 });
                    items = res.data || res.items || res || [];
                } else if (formData.entity_type === 'qc') {
                    const res: any = await qcService.listQc(pId);
                    items = res.items || res || [];
                } else if (formData.entity_type === 'safety') {
                    const res: any = await safetyService.listIncidents(pId);
                    items = res.items || res || [];
                }

                if (!Array.isArray(items)) items = [];

                const pendingItems = items.filter((item: any) => {
                    if (!item) return false;
                    const status = (item.status || "").toLowerCase();
                    if (status === 'approved' || status === 'rejected' || status === 'hold') return false;
                    return true;
                });

                setAvailableEntities(pendingItems);

                // If there are pending items and no entity_id is selected or the selected is not in the list, auto-select the first one
                if (pendingItems.length > 0) {
                    const firstId = pendingItems[0].id ?? pendingItems[0].labour_id ?? pendingItems[0].material_id ?? "";
                    setFormData(prev => ({ ...prev, entity_id: firstId }));
                } else {
                    setFormData(prev => ({ ...prev, entity_id: "" }));
                }
            } catch (err) {
                console.error("Failed to fetch entities", err);
                setAvailableEntities([]);
                setFormData(prev => ({ ...prev, entity_id: "" }));
            } finally {
                setIsFetchingEntities(false);
            }
        };

        fetchEntities();
    }, [formData.entity_type, isFormModalOpen, selectedProjectId, assignedProjects]);

    const [errors, setErrors] = useState<Record<string, string>>({});

    const fetchApprovals = useCallback(async (silent: any = false) => {
        const isSilent = silent === true;
        try {
            if (!isSilent) setLoading(true);
            const serverData = await approvalService.getApprovals();
            setApprovalData(serverData);
        } catch (error) {
            console.error("Failed to fetch approvals", error);
            if (!isSilent) toast.error("Failed to sync work authorizations");
        } finally {
            if (!isSilent) setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchApprovals();
    }, [fetchApprovals]);

    useRealtimeSync("approvals", () => fetchApprovals(true), { intervalMs: 8000 });

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
        if (errors[name]) setErrors(prev => ({ ...prev, [name]: "" }));
        if (formNotification) setFormNotification(null);
    };

    const validate = () => {
        const newErrors: Record<string, string> = {};
        const missingFields: string[] = [];

        if (!formData.entity_type.trim()) {
            newErrors.entity_type = "Required";
            missingFields.push("Entity Type");
        }
        
        if (!formData.entity_id) {
            newErrors.entity_id = "Required";
            missingFields.push("Entity Name");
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
        const toastId = toast.loading(isEditMode ? "Updating request..." : "Submitting request...");
        try {
            const payload: CreateApprovalRequest = {
                entity_type: formData.entity_type,
                entity_id: Number(formData.entity_id),
                remarks: formData.remarks
            };

            if (isEditMode) {
                toast.error("Update not implemented in service", { id: toastId });
            } else {
                const newRecord = await approvalService.createApproval(payload);
                toast.success("Work Approval Request Submitted!", { id: toastId });
                setApprovalData(prev => [newRecord, ...prev]);
                await fetchApprovals(true);
                broadcastSync("approvals");
            }
            setIsFormModalOpen(false);
        } catch (error: any) {
            console.error("Submit Error:", error);
            const data = error.response?.data;
            let errMsg = "Failed to process request";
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

    const handleApprove = async (id: number | string) => {
        const remarks = prompt("Enter approval remarks:", "Approved after site review");
        if (remarks === null) return;

        const toastId = toast.loading("Processing approval...");
        try {
            const updated = await approvalService.approve(id, remarks);
            toast.success("Work Authorized!", { id: toastId });

            setApprovalData(prev => prev.map(a =>
                a.id === id ? { ...a, ...(updated || {}), status: updated?.status || "Approved", approved_by: updated?.approved_by ?? currentUserId ?? a.approved_by, approved_by_name: updated?.approved_by_name || currentUserName, remarks: remarks || a.remarks } : a
            ));
            await fetchApprovals(true);
            broadcastSync("approvals");
        } catch (error: any) {
            const detail = error?.response?.data?.detail;
            toast.error(typeof detail === "string" ? detail : "Approval failed", { id: toastId });
        }
    };

    const handleReject = async (id: number | string) => {
        const remarks = prompt("Enter rejection remarks:", "Rejected due to technical non-compliance");
        if (remarks === null) return;

        const toastId = toast.loading("Processing rejection...");
        try {
            const updated = await approvalService.reject(id, remarks);
            toast.success("Work Authorization Rejected", { id: toastId });

            setApprovalData(prev => prev.map(a =>
                a.id === id ? { ...a, ...(updated || {}), status: updated?.status || "Rejected", approved_by: updated?.approved_by ?? currentUserId ?? a.approved_by, approved_by_name: updated?.approved_by_name || currentUserName, remarks: remarks || a.remarks } : a
            ));
            await fetchApprovals(true);
            broadcastSync("approvals");
        } catch (error: any) {
            const detail = error?.response?.data?.detail;
            toast.error(typeof detail === "string" ? detail : "Rejection failed", { id: toastId });
        }
    };

    const handleDeleteConfirm = () => {
        if (!requestToDelete) return;
        setApprovalData(prev => prev.filter(a => a.id !== requestToDelete));
        toast.success("Request deleted");
        setIsDeleteModalOpen(false);
        setRequestToDelete(null);
    };

    const baseFilteredApprovals = useMemo(() => {
        // Collect allowed project IDs for the engineer
        const allowedIds = new Set<number>();
        (assignedProjects || []).forEach(p => {
            if (p.id) allowedIds.add(Number(p.id));
        });
        if (selectedProjectId) allowedIds.add(Number(selectedProjectId));
        try {
            const userStr = localStorage.getItem("infrapilot_user");
            if (userStr) {
                const parsed = JSON.parse(userStr);
                if (parsed.project_id) allowedIds.add(Number(parsed.project_id));
                if (parsed.user?.project_id) allowedIds.add(Number(parsed.user.project_id));
                (parsed.assigned_projects || parsed.user?.assigned_projects || []).forEach((p: any) => {
                    if (p.id) allowedIds.add(Number(p.id));
                });
            }
        } catch { }

        return approvalData.filter(a => {
            // Project scoping for Site Engineer: only show approvals belonging to assigned projects
            if (allowedIds.size > 0) {
                // 1. Direct project_id on approval
                if ((a as any).project_id != null) {
                    if (!allowedIds.has(Number((a as any).project_id))) return false;
                }

                // 2. Drawing entity lookup
                const entityType = (a.entity_type || "").toLowerCase();
                if (entityType === "drawing" && a.entity_id != null) {
                    const pId = drawingProjectMap[Number(a.entity_id)];
                    if (pId != null && !allowedIds.has(Number(pId))) return false;
                }

                // 3. Document entity lookup
                if (entityType === "document" && a.entity_id != null) {
                    const pId = documentProjectMap[Number(a.entity_id)];
                    if (pId != null && !allowedIds.has(Number(pId))) return false;
                }

                // 4. Check if remarks mention an unassigned project name (e.g. Sinhagad Hill)
                if (a.remarks && unassignedProjectNames.length > 0) {
                    const remLower = a.remarks.toLowerCase();
                    for (const unassignedName of unassignedProjectNames) {
                        if (unassignedName.trim().length > 3 && remLower.includes(unassignedName.toLowerCase().trim())) {
                            return false;
                        }
                    }
                }
            }

            const term = searchTerm.trim().toLowerCase();
            if (!term) return true;

            const entityTypeText = formatEntityTypeLabel(a.entity_type).toLowerCase();
            const entityNameText = resolveEntityInfo(a).name.toLowerCase();
            return (
                (a.entity_type || "").toLowerCase().includes(term) ||
                entityTypeText.includes(term) ||
                entityNameText.includes(term)
            );
        });
    }, [approvalData, searchTerm, assignedProjects, selectedProjectId, drawingProjectMap, documentProjectMap, unassignedProjectNames, resolveEntityInfo]);

    const categoryOptions = useMemo(() => {
        const defaults: { value: string; label: string }[] = [
            { value: "labour", label: "Labour" },
            { value: "material", label: "Material" },
            { value: "equipment", label: "Equipment" },
            { value: "drawing", label: "Drawing" },
            { value: "document", label: "Documents" },
            { value: "boq", label: "BOQ" },
            { value: "measurement", label: "Measurement" },
            { value: "bill", label: "Bills" },
            { value: "purchase_order", label: "Purchase Order" },
            { value: "qc", label: "QC" },
            { value: "safety", label: "Safety" },
        ];
        const map = new Map<string, string>(defaults.map((d) => [d.value, d.label]));
        baseFilteredApprovals.forEach((a) => {
            const norm = normalizeEntityTypeKey(a.entity_type);
            if (norm && !map.has(norm)) {
                map.set(norm, formatEntityTypeLabel(norm));
            }
        });
        return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
    }, [baseFilteredApprovals]);

    const filteredApprovals = useMemo(() => {
        let data = [...baseFilteredApprovals];

        // Apply StatCard Filter
        if (activeFilter === "Approved") {
            data = data.filter(a => (a.status || "").toLowerCase() === "approved");
        } else if (activeFilter === "Pending") {
            data = data.filter(a => { const s = (a.status || "").toLowerCase(); return s === "pending" || s === "hold"; });
        } else if (activeFilter === "Reject") {
            data = data.filter(a => (a.status || "").toLowerCase() === "rejected");
        } else if (activeFilter === "Pending/Reject") {
            data = data.filter(a => (a.status || "").toLowerCase() !== "approved");
        }

        // Apply Category Filter
        if (categoryFilter !== "All") {
            const normFilter = normalizeEntityTypeKey(categoryFilter);
            data = data.filter(a => normalizeEntityTypeKey(a.entity_type) === normFilter);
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
    }, [baseFilteredApprovals, activeFilter, sortOrder, categoryFilter]);

    const paginatedApprovals = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        return filteredApprovals.slice(startIndex, startIndex + itemsPerPage);
    }, [filteredApprovals, currentPage, itemsPerPage]);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, activeFilter, categoryFilter]);

    const stats = {
        total: baseFilteredApprovals.length,
        cleared: baseFilteredApprovals.filter(a => (a.status || "").toLowerCase() === "approved").length,
        pending: baseFilteredApprovals.filter(a => { const s = (a.status || "").toLowerCase(); return s === "pending" || s === "hold"; }).length,
        rejected: baseFilteredApprovals.filter(a => (a.status || "").toLowerCase() === "rejected").length,
        clearanceRate: `${baseFilteredApprovals.length > 0 ? Math.round((baseFilteredApprovals.filter(a => (a.status || "").toLowerCase() === "approved").length / baseFilteredApprovals.length) * 100) : 0}%`
    };

    const labelClasses = "block text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 ml-1 font-inter";
    const inputClasses = (error?: string) => `
        w-full px-4 py-2.5 bg-white border 
        ${error ? 'border-rose-300 focus:ring-rose-200' : 'border-slate-200 focus:ring-primary/20 focus:border-primary'} 
        rounded-xl text-sm font-normal text-slate-700 outline-none transition-all placeholder:text-slate-300 font-inter
    `;

    return (
        <>
            <Navbar title="Work Approvals" breadcrumb={["Engineer", "Approvals", "Technical Clearance"]} />

            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
                {/* ── Header ──────────────────────────────────────────────── */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                            Approvals
                        </h1>
                        <p className="text-slate-500 text-sm">
                            Technical clearance portal for critical site activities and execution milestones.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            onClick={fetchApprovals}
                            className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 shadow-sm transition-all"
                            title="Refetch Authorizations"
                        >
                            <RotateCcw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                            Refresh
                        </button>
                        <button
                            onClick={() => {
                                setIsEditMode(false);
                                setFormData({
                                    id: "",
                                    entity_type: "material",
                                    entity_id: "",
                                    remarks: "",
                                    status: "Pending"
                                });
                                setErrors({});
                                setIsFormModalOpen(true);
                            }}
                            className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all"
                        >
                            Approval
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
                    {[
                        {
                            title: "Total Logs",
                            value: stats.total.toString(),
                            sub: "Activity Baseline",
                            accent: "text-slate-800",
                            status: "Select",
                        },
                        {
                            title: "Approved",
                            value: stats.cleared.toString(),
                            sub: "Work Authorized",
                            accent: "text-emerald-500",
                            status: "Approved",
                        },
                        {
                            title: "Pending",
                            value: stats.pending.toString(),
                            sub: "Awaiting Clearance",
                            accent: "text-amber-500",
                            status: "Pending",
                        },
                        {
                            title: "Rejected",
                            value: stats.rejected.toString(),
                            sub: "Declined Logs",
                            accent: "text-rose-500",
                            status: "Reject",




                        },
                        {
                            title: "Clearance Rate",
                            value: stats.clearanceRate,
                            sub: "Avg Site Precision",
                            accent: "text-blue-500",
                            status: "Rate",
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

                {/* ── Filter Bar & Table Container ───────────────────────────────────────────── */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6 font-inter flex flex-col">
                    <div className="p-4 border-b border-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white font-inter w-full">
                        <div className="relative w-full md:max-w-md font-inter">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                                <Search className="w-4 h-4" />
                            </span>
                            <input
                                type="text"
                                placeholder="Search by entity type or entity name..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 font-inter font-bold"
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
                                <option value="Reject">Reject</option>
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

                            {/* Category Filter */}
                            <select
                                value={categoryFilter}
                                onChange={(e) => {
                                    setCategoryFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className="bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-primary uppercase tracking-widest shadow-sm px-3 py-1 outline-none cursor-pointer"
                            >
                                <option value="All">All Categories</option>
                                {categoryOptions.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-slate-200 font-inter">
                        <table className="w-full text-left font-inter min-w-[1000px]">
                            <thead>
                                <tr className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200 font-inter">
                                    <th className="px-6 py-4 font-extrabold">Entity Type</th>
                                    <th className="px-6 py-4 font-extrabold">Entity Name</th>
                                    <th className="px-6 py-4 font-extrabold">Status</th>
                                    <th className="px-6 py-4 font-extrabold">Remarks</th>
                                    <th className="px-6 py-4 font-extrabold">Requested By</th>
                                    <th className="px-6 py-4 font-extrabold">Approved By</th>
                                    <th className="px-6 py-4 text-right font-extrabold">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50 font-inter">
                                {loading ? (
                                    <tr>
                                        <td colSpan={7} className="px-6 py-20 text-center font-inter">
                                            <div className="inline-block w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4" />
                                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Syncing Authorizations...</p>
                                        </td>
                                    </tr>
                                ) : paginatedApprovals.length > 0 ? (
                                    paginatedApprovals.map((approval) => (
                                        <tr key={approval.id} className="hover:bg-slate-50/50 transition-colors group font-inter">
                                            <td className="px-6 py-4">
                                                <div className="flex flex-col font-inter">
                                                    <span className="text-sm font-bold text-slate-800 uppercase font-inter">{approval.entity_type}</span>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest border ${getStatusStyle(approval.status)} font-inter`}>
                                                    {approval.status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <p className="text-[10px] font-bold text-slate-400 truncate max-w-[250px] font-inter">
                                                    {approval.remarks || "No technical narrative narrated"}
                                                </p>
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <div className="flex items-center justify-end gap-2 font-inter">
                                                    <button
                                                        onClick={() => setSelectedApproval(approval)}
                                                        className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter"
                                                        title="View Details"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                    {approval.status === "Pending" && (
                                                        <div className="flex items-center gap-1 border-l border-slate-100 pl-2 font-inter">
                                                            <button
                                                                onClick={() => handleApprove(Number(approval.id))}
                                                                className="p-2 text-emerald-500 hover:bg-emerald-50 rounded-xl transition-all"
                                                                title="Approve"
                                                            >
                                                                <Check className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                onClick={() => handleReject(Number(approval.id))}
                                                                className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                                                                title="Reject"
                                                            >
                                                                <X className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest border ${getStatusStyle(approval.status)} font-inter`}>
                                                        {approval.status}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <p className="text-[10px] font-bold text-slate-400 truncate max-w-[250px] font-inter">
                                                        {approval.remarks || "No technical narrative narrated"}
                                                    </p>
                                                </td>
                                                <td className="px-6 py-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                                                    {requestedByDisplay}
                                                </td>
                                                <td className="px-6 py-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                                                    {approvedByDisplay}
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <div className="flex items-center justify-end gap-2 font-inter">
                                                        <button
                                                            onClick={() => setSelectedApproval(approval)}
                                                            className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter"
                                                            title="View Details"
                                                        >
                                                            <Eye className="w-4 h-4" />
                                                        </button>
                                                        {(approval.status || "").toLowerCase() === "pending" && (
                                                            <div className="flex items-center gap-1 border-l border-slate-100 pl-2 font-inter">
                                                                <button
                                                                    onClick={() => handleApprove(Number(approval.id))}
                                                                    className="p-2 text-emerald-500 hover:bg-emerald-50 rounded-xl transition-all"
                                                                    title="Approve"
                                                                >
                                                                    <Check className="w-4 h-4" />
                                                                </button>
                                                                <button
                                                                    onClick={() => handleReject(Number(approval.id))}
                                                                    className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                                                                    title="Reject"
                                                                >
                                                                    <X className="w-4 h-4" />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan={7} className="px-6 py-20 text-center text-slate-400 font-inter">
                                            No authorization requests discovered in the project vault.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* ── Pagination Controls ──────────────────────────── */}
                    {!loading && (
                        <Pagination
                            currentPage={Math.max(0, currentPage - 1)}
                            totalItems={filteredApprovals.length}
                            pageSize={itemsPerPage}
                            onPageChange={(page) => setCurrentPage(page + 1)}
                            label="Approvals"
                        />
                    )}
                </div>
            </PageTransition>

            {/* ── Detail Modal ────────────────────────────────── */}
            <Modal
                isOpen={!!selectedApproval}
                onClose={() => setSelectedApproval(null)}
                title="Work Authorization Insight"
                maxWidth="max-w-xl"
            >
                {selectedApproval && (() => {
                    const detailInfo = selectedEntityDetail || resolveEntityInfo(selectedApproval);
                    const entityReferenceText = detailInfo.reference
                        ? `${detailInfo.name} (${detailInfo.reference})`
                        : detailInfo.name;
                    return (
                    <div className="p-6 font-inter">
                        {/* ── Profile Style Header ────────────────── */}
                        <div className={`${statusColors[selectedApproval.status as keyof typeof statusColors] || 'bg-primary'} rounded-2xl p-8 mb-8 text-white shadow-xl relative overflow-hidden font-inter`}>
                            <div className="relative z-10 flex items-center gap-6 font-inter text-white">
                                <div className="w-24 h-24 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/20 relative font-inter">
                                    <span className="text-4xl font-bold font-inter">{selectedApproval.entity_type.charAt(0).toUpperCase()}</span>
                                    <div className={`absolute -bottom-1 -right-1 w-6 h-6 ${selectedApproval.status === 'Approved' ? 'bg-emerald-400' : 'bg-amber-400'} border-4 border-white/20 rounded-full animate-pulse`} />
                                </div>
                                <div className="font-inter">
                                    <div className="flex items-center gap-3 mb-2 font-inter">
                                        <h3 className="text-2xl font-bold tracking-tight font-inter uppercase">{formatEntityTypeLabel(selectedApproval.entity_type)} CLEARANCE</h3>
                                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-widest ${selectedApproval.status === 'Approved' ? 'bg-emerald-500/20 text-emerald-100' : 'bg-amber-500/20 text-amber-100'}`}>
                                            {selectedApproval.status}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-white/60 mb-4 font-inter">
                                        <Mail className="w-3 h-3" />
                                        <span className="text-[10px] font-bold font-inter">approval.ref-{String(selectedApproval.id).toLowerCase()}@infrapilot.com</span>
                                    </div>
                                    <div className="px-3 py-1 bg-white/20 rounded-full inline-block font-inter">
                                        <span className="text-[10px] font-bold uppercase tracking-widest font-inter">{detailInfo.name}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-8 px-2 mb-10 font-inter">
                            {/* Operational Intelligence style section */}
                            <div className="font-inter">
                                <div className="flex items-center gap-2 mb-6 font-inter">
                                    <div className="p-2 bg-blue-50 rounded-lg font-inter">
                                        <Briefcase className="w-4 h-4 text-primary" />
                                    </div>
                                    <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider font-inter">Operational Intelligence</p>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 sm:gap-x-12 gap-y-6 font-inter">
                                    <div className="font-inter">
                                        <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 font-inter">Entity Category</p>
                                        <p className="text-sm font-normal text-slate-700 font-inter uppercase">{formatEntityTypeLabel(selectedApproval.entity_type)}</p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 font-inter">Entity Reference</p>
                                        <p className="text-sm font-normal text-slate-700 font-inter break-words">{entityReferenceText}</p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 font-inter">Authorization Status</p>
                                        <p className={`text-sm font-normal font-inter ${selectedApproval.status === 'Approved' ? 'text-emerald-600' : 'text-amber-600'}`}>{selectedApproval.status.toUpperCase()}</p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 font-inter">System Ref</p>
                                        <p className="text-sm font-normal text-slate-700 font-inter">AUT-{selectedApproval.id}X</p>
                                    </div>
                                </div>
                            </div>

                            {/* Technical Narrative Section */}
                            <div className="font-inter">
                                <div className="flex items-center gap-2 mb-6 font-inter">
                                    <div className="p-2 bg-blue-50 rounded-lg font-inter">
                                        <Phone className="w-4 h-4 text-primary" />
                                    </div>
                                    <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider font-inter">Technical Narrative</p>
                                </div>
                                <div className="grid grid-cols-1 gap-6 font-inter">
                                    <div className="font-inter">
                                        <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 font-inter">Audit Trail & Remarks</p>
                                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 text-sm font-normal text-slate-700 leading-relaxed font-inter">
                                            "{selectedApproval.remarks || "No additional technical scope narrated for this authorization request."}"
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Audit Integrity Section */}
                            <div className="font-inter">
                                <div className="flex items-center gap-2 mb-6 font-inter">
                                    <div className="p-2 bg-blue-50 rounded-lg font-inter">
                                        <FileText className="w-4 h-4 text-primary" />
                                    </div>
                                    <p className="text-xs font-extrabold text-slate-900 uppercase tracking-wider font-inter">Audit Integrity</p>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 sm:gap-x-12 gap-y-6 font-inter">
                                    <div className="font-inter">
                                        <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 font-inter">Requested By</p>
                                        <p className="text-sm font-normal text-blue-700 font-inter">{resolveUserDisplay(selectedApproval.requested_by, selectedApproval.requested_by_name)}</p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 font-inter">Approved By</p>
                                        <p className="text-sm font-normal text-slate-700 font-inter">{resolveUserDisplay(selectedApproval.approved_by, selectedApproval.approved_by_name || selectedApproval.reviewer_name)}</p>
                                    </div>
                                    <div className="font-inter">
                                        <p className="text-[11px] font-extrabold text-slate-900 uppercase tracking-wider mb-1.5 font-inter">System Sync</p>
                                        <p className="text-sm font-normal text-emerald-700 font-inter">Verified Request</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <button
                            onClick={() => setSelectedApproval(null)}
                            className={`w-full py-4 ${statusColors[selectedApproval.status as keyof typeof statusColors] || 'bg-primary'} text-white rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all shadow-lg active:scale-95 shadow-primary/20 font-inter`}
                        >
                            Dismiss Authorization Insight
                        </button>
                    </div>
                    );
                })()}
            </Modal>

            {/* ── Form Modal ────────────────────────────────── */}
            <Modal
                isOpen={isFormModalOpen}
                onClose={() => {
                    setIsFormModalOpen(false);
                    setFormNotification(null);
                }}
                title={isEditMode ? "Update Approval" : "Request Approval"}
                maxWidth="max-w-4xl"
                footer={
                    <div className="flex justify-end gap-3 px-6 pb-6">
                        <button type="button" onClick={() => {
                            setIsFormModalOpen(false);
                            setFormNotification(null);
                        }} className="h-10 px-6 bg-white text-slate-700 border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap inline-flex items-center justify-center">
                            Cancel
                        </button>
                        <button
                            form="approval-form"
                            type="button"
                            onClick={handleSubmit}
                            disabled={isSubmitting}
                            className="h-10 inline-flex items-center justify-center gap-2 px-8 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 font-inter whitespace-nowrap"
                        >
                            {isSubmitting ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : null}
                            {isEditMode ? "Update Approval" : "Request Approval"}
                        </button>
                    </div>
                }
            >
                <form id="approval-form" onSubmit={handleSubmit} className="p-6 space-y-6">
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
                    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm font-inter">
                        <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2">Authorization Identity</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 font-inter">
                            <div className="z-[66] relative">
                                <CustomSelect
                                    label="Entity Type"
                                    required
                                    value={formData.entity_type}
                                    onChange={(val) => handleInputChange({ target: { name: 'entity_type', value: val } } as any)}
                                    options={[
                                        { id: 'material', label: 'Material' },
                                        { id: 'labour', label: 'Labour' },
                                        { id: 'equipment', label: 'Equipment' },
                                        { id: 'drawing', label: 'Drawing' },
                                        { id: 'document', label: 'Document' },
                                        { id: 'qc', label: 'QC' },
                                        { id: 'safety', label: 'Safety' }
                                    ]}
                                    error={!!errors.entity_type}
                                />
                                {errors.entity_type && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1 font-inter">{errors.entity_type}</p>}
                            </div>
                            <div className="z-[65] relative">
                                <CustomSelect
                                    label="Entity Name"
                                    required
                                    value={formData.entity_id?.toString() || ""}
                                    onChange={(val) => handleInputChange({ target: { name: 'entity_id', value: val } } as any)}
                                    options={availableEntities.map((item, idx) => {
                                        const id = item.id ?? item.labour_id ?? item.material_id ?? item.equipment_id ?? item.drawing_id ?? item.document_id ?? item.qc_id ?? item.safety_id ?? item.incident_id ?? idx;
                                        let name = item.name || item.full_name || item.user_name || item.title || item.drawing_name || item.material_name || item.labour_name || item.equipment_name || item.item_name || item.description || "";
                                        if (formData.entity_type === 'qc') name = item.inspection_type || item.test_type || name;
                                        if (formData.entity_type === 'safety') name = item.incident_type || item.description || name;
                                        return {
                                            id: id.toString(),
                                            label: name ? String(name) : `${formatEntityTypeLabel(formData.entity_type)} Record`
                                        };
                                    })}
                                    placeholder={isFetchingEntities ? "Loading..." : (availableEntities.length === 0 ? "No pending items" : "Select an item")}
                                    error={!!errors.entity_id}
                                    disabled={isFetchingEntities || availableEntities.length === 0}
                                />
                                {errors.entity_id && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1 font-inter">{errors.entity_id}</p>}
                                {isFetchingEntities && (
                                    <div className="absolute right-10 top-[28px] -translate-y-1/2 z-[70]">
                                        <Loader2 className="w-4 h-4 text-slate-400 animate-spin" />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm font-inter">
                        <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2">Technical Narrative</h3>
                        <div className="font-inter">
                            <label className={labelClasses}>Remarks</label>
                            <textarea name="remarks" rows={4} value={formData.remarks} onChange={handleInputChange} placeholder="" className={`${inputClasses(errors.remarks)} resize-none font-inter font-normal`} />
                            {errors.remarks && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1 font-inter">{errors.remarks}</p>}
                        </div>
                    </div>

                </form>
            </Modal>

            <ConfirmModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={handleDeleteConfirm}
                title="Delete Work Request"
                message="Are you sure you want to delete this work approval request? This action cannot be undone."
                confirmText="Delete"
                type="danger"
            />
        </>
    );
};

export default WorkApprovalPage;
