import { useState, useMemo, useEffect, useCallback } from "react";
import PageTransition from "../../../components/common/PageTransition";
import Navbar from "../../../components/common/Navbar";
import Modal from "../../../components/common/Modal";
import { CustomSelect } from "../../../components/common/CustomDropdown";
import ConfirmModal from "../../../components/common/ConfirmModal";
import toast from "react-hot-toast";
import {

    Trash2,
    CheckCircle2,
    ClipboardList,
    Search,
    Activity,
    FileText,
    RotateCcw,
    Layout,
    Edit3,
    Save,
    X,
    Eye,
    AlertTriangle
} from "lucide-react";
import Pagination from "../../../components/common/Pagination";

import { checklistService } from "../../../services/checklistService";
import type { ChecklistItem, ChecklistItemEntry, ChecklistItemStatus, ChecklistLog } from "../../../services/checklistService";
import { projectService } from "../../../services/projectService";
import { useProject } from "../../../context/ProjectContext";
import { formatApiError } from "../../../utils/apiError";

const typeColors: Record<string, string> = {
    "daily checklist": "bg-blue-50 text-blue-600 border-blue-100",
    "safety": "bg-rose-50 text-rose-600 border-rose-100",
    "quality": "bg-emerald-50 text-emerald-600 border-emerald-100",
    "activity checklist": "bg-purple-50 text-purple-600 border-purple-100",
};

const ChecklistsPage = () => {
    // Core Data States
    const [checklists, setChecklists] = useState<ChecklistItem[]>([]);
    const [logs, setLogs] = useState<ChecklistLog[]>([]);
    const [activeTab, setActiveTab] = useState<"All" | "Daily Checklist" | "Activity Checklist">("All");
    const { selectedProjectId, setSelectedProjectId } = useProject();
    const projectId = selectedProjectId || 0;

    // UI States
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [logDateFilter, setLogDateFilter] = useState("");

    // Interactive StatCard Filter
    const [activeStatFilter, setActiveStatFilter] = useState<"All" | "Pending" | "Done" | "Active" | "Inactive">("All");
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(10);

    // Modal Visibility States
    const [isNewModalOpen, setIsNewModalOpen] = useState(false);
    const [isEditChecklistModalOpen, setIsEditChecklistModalOpen] = useState(false);
    const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
    const [isExecuteModalOpen, setIsExecuteModalOpen] = useState(false);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isViewItemsModalOpen, setIsViewItemsModalOpen] = useState(false);

    // Selection / Form States
    const [selectedChecklist, setSelectedChecklist] = useState<ChecklistItem | null>(null);
    const [createdChecklistId, setCreatedChecklistId] = useState<number | null>(null);
    const [newChecklistName, setNewChecklistName] = useState("");
    const [newChecklistType, setNewChecklistType] = useState("");
    const [newChecklistProjectId, setNewChecklistProjectId] = useState("");
    const [editChecklistName, setEditChecklistName] = useState("");
    const [editChecklistDescription, setEditChecklistDescription] = useState("");
    const [editChecklistProjectId, setEditChecklistProjectId] = useState("");
    const [editChecklistIsActive, setEditChecklistIsActive] = useState(true);
    const [projects, setProjects] = useState<any[]>([]);

    const getProjectName = useCallback((pId?: number | string) => {
        if (!pId) return "—";
        const found = projects.find(p => Number(p.id || p.project_id) === Number(pId));
        return found ? (found.project_name || found.name) : `Project #${pId}`;
    }, [projects]);
    const [newChecklistItems, setNewChecklistItems] = useState<string[]>([]);
    const [tempItemText, setTempItemText] = useState("");
    const [addItemText, setAddItemText] = useState("");
    const [executeStatus, setExecuteStatus] = useState<"Done" | "Pending">("Done");
    const [executeRemarks, setExecuteRemarks] = useState("");
    const [executeLogDate, setExecuteLogDate] = useState(() => new Date().toISOString().split("T")[0]);
    const [executeItemId, setExecuteItemId] = useState("");
    const [executeItems, setExecuteItems] = useState<ChecklistItemEntry[]>([]);
    const [isLoadingExecuteItems, setIsLoadingExecuteItems] = useState(false);
    const [executeItemStatuses, setExecuteItemStatuses] = useState<ChecklistItemStatus[]>([]);

    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [currentChecklistItems, setCurrentChecklistItems] = useState<ChecklistItemEntry[]>([]);
    const [isFetchingItems, setIsFetchingItems] = useState(false);
    const [editingItemId, setEditingItemId] = useState<number | null>(null);
    const [editItemText, setEditItemText] = useState("");
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [formNotification, setFormNotification] = useState<{ type: 'success' | 'error', message: string | React.ReactNode } | null>(null);

    // Auto-hide form notification after 3 seconds
    useEffect(() => {
        if (formNotification) {
            const timer = setTimeout(() => {
                setFormNotification(null);
            }, 2000);
            return () => clearTimeout(timer);
        }
    }, [formNotification]);


    // Resolve Project ID and fetch assigned projects list
    useEffect(() => {

        // Fetch all assigned projects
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
    }, []);

    const fetchData = useCallback(async () => {
        if (!projectId) return;
        try {
            const [clRes, logsRes] = await Promise.all([
                checklistService.listChecklists(projectId),
                checklistService.listLogs(projectId, logDateFilter || undefined)
            ]);

            // Merge with local storage created checklists to support mock/virtual fallback persistence
            const localSaved = localStorage.getItem("created_checklists");
            const localChecklists = localSaved ? JSON.parse(localSaved) : [];
            const combined = [...clRes];
            const existingIds = new Set(combined.map(c => Number(c.id)));
            localChecklists.forEach((c: any) => {
                if (!existingIds.has(Number(c.id))) {
                    const isDuplicate = combined.some(existing => 
                        Number(existing.project_id) === Number(c.project_id) && 
                        existing.name?.trim().toLowerCase() === c.name?.trim().toLowerCase()
                    );
                    if (!isDuplicate) {
                        combined.unshift(c);
                    }
                }
            });

            // Fallback strict filter to ensure ONLY current project checklists show up
            const projectSpecificCombined = projectId ? combined.filter(c => !c.project_id || Number(c.project_id) === Number(projectId)) : combined;

            const sortedCombined = projectSpecificCombined.sort((a: any, b: any) => Number(b.id) - Number(a.id));
            setChecklists(sortedCombined);
            setLogs(Array.isArray(logsRes) ? logsRes : (logsRes.items || []));
        } catch (err) {
            toast.error("Failed to sync checklist vault");
        }
    }, [projectId, logDateFilter]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

        const resetNewChecklistForm = () => {
        setNewChecklistName("");
        setNewChecklistProjectId(projectId ? projectId.toString() : "");
        setNewChecklistType("Daily Checklist");
        setNewChecklistItems([]);
        setTempItemText("");
        setErrors({});
        setFormNotification(null);
        setCreatedChecklistId(null);
    };

    const handleOpenNewModal = () => {
        resetNewChecklistForm();
        setIsNewModalOpen(true);
    };

    const handleCloseNewModal = () => {
        resetNewChecklistForm();
        setIsNewModalOpen(false);
    };

    const handleCreateChecklist = async (e: React.FormEvent) => {
        e.preventDefault();
        const newErrors: Record<string, string> = {};
        if (!newChecklistProjectId || !newChecklistProjectId.toString().trim()) {
            newErrors.project_id = "Project Context is required";
        }
        if (!newChecklistName || !newChecklistName.trim()) {
            newErrors.name = "Descriptive Title is required";
        }
        if (!newChecklistType || !newChecklistType.trim() || newChecklistType === "Select Category") {
            newErrors.type = "Domain Category is required";
        }
        if (newChecklistItems.length === 0) {
            newErrors.items = "At least one verification point is required";
        }

        setErrors(newErrors);

        if (Object.keys(newErrors).length > 0) {
            const missingFields = [];
            if (newErrors.project_id) missingFields.push("Project Context");
            if (newErrors.name) missingFields.push("Descriptive Title");
            if (newErrors.type) missingFields.push("Domain Category");
            if (newErrors.items) missingFields.push("Verification Points");
            
            const errorMsg = `Mandatory fields required: ${missingFields.join(", ")}`;
            setFormNotification({ type: 'error', message: errorMsg });
            toast.error(errorMsg, { id: 'validation' });
            return;
        }
        setFormNotification(null);

        if (isSubmitting) return;
        setIsSubmitting(true);
        try {
            let targetChecklist: ChecklistItem | null = null;
            if (createdChecklistId) {
                targetChecklist = checklists.find(c => c.id === createdChecklistId) || null;
            }
            if (!targetChecklist) {
                // Avoid creating duplicate checklist if already exists for this project
                const existing = checklists.find(c => 
                    Number(c.project_id) === Number(newChecklistProjectId) && 
                    c.name?.trim().toLowerCase() === newChecklistName.trim().toLowerCase() &&
                    c.type?.trim().toLowerCase() === newChecklistType.trim().toLowerCase()
                );
                if (existing) {
                    targetChecklist = existing;
                    setCreatedChecklistId(existing.id);
                } else {
                    const created = await checklistService.createChecklist({
                        project_id: Number(newChecklistProjectId),
                        name: newChecklistName.trim(),
                        type: newChecklistType.trim()
                    });
                    targetChecklist = created;
                    setCreatedChecklistId(created.id);
                }
            }

            // Fetch existing items if reusing checklist to avoid adding duplicate items
            let existingItemNames: string[] = [];
            try {
                const existingItems = await checklistService.getItems(targetChecklist.id);
                existingItemNames = (existingItems || []).map(i => ((i as any).item_name || i.item || '').trim().toLowerCase());
            } catch {
                // ignore
            }

            for (const item of newChecklistItems) {
                const itemText = item.trim().length > 255 ? item.trim().slice(0, 255) : item.trim();
                if (!existingItemNames.includes(itemText.toLowerCase())) {
                    await checklistService.addItem({
                        checklist_id: targetChecklist.id,
                        item: itemText
                    });
                }
            }

            // Save to localStorage for robust virtual/fallback persistence without duplicates
            try {
                const localSaved = localStorage.getItem("created_checklists");
                const localChecklists = localSaved ? JSON.parse(localSaved) : [];
                const filteredLocal = localChecklists.filter((c: any) => 
                    c.id !== targetChecklist!.id && 
                    !(Number(c.project_id) === Number(newChecklistProjectId) && c.name?.trim().toLowerCase() === newChecklistName.trim().toLowerCase())
                );
                filteredLocal.unshift(targetChecklist);
                localStorage.setItem("created_checklists", JSON.stringify(filteredLocal));
            } catch (err) {
                console.error("Failed to save created checklist to localStorage", err);
            }

            toast.success("Checklist created successfully!");
            if (projectId !== Number(newChecklistProjectId)) {
                if (setSelectedProjectId) {
                    setSelectedProjectId(Number(newChecklistProjectId));
                }
            }
            setActiveTab(newChecklistType as any);
            setCreatedChecklistId(null);
            await fetchData();
            handleCloseNewModal();
        } catch (err: any) {
            let errorMsg = "Failed to create checklist";
            if (err?.response?.status === 500) {
                errorMsg = "Database error: Checklist item text may be too long (max 255 characters).";
            } else if (err?.response?.data?.detail) {
                const detail = err.response.data.detail;
                if (typeof detail === "string") {
                    errorMsg = detail.replace(/^Value error,\s*/i, "");
                } else if (Array.isArray(detail)) {
                    const backendFieldErrors: Record<string, string> = {};
                    const messages = detail.map((d: any) => {
                        if (typeof d === "string") return d;
                        const rawField = Array.isArray(d?.loc) ? d.loc[d.loc.length - 1] : (d?.loc || "");
                        const cleanField = rawField === "type" 
                            ? "Domain Category" 
                            : rawField === "name" 
                                ? "Descriptive Title" 
                                : rawField === "project_id" 
                                    ? "Project Context" 
                                    : rawField === "item" 
                                        ? "Verification Point" 
                                        : rawField;
                        let msg = d?.msg || "Field cannot be empty";
                        msg = msg.replace(/^Value error,\s*/i, "");
                        if (rawField === "type") backendFieldErrors.type = `Domain Category: ${msg}`;
                        else if (rawField === "name") backendFieldErrors.name = `Descriptive Title: ${msg}`;
                        else if (rawField === "project_id") backendFieldErrors.project_id = `Project: ${msg}`;
                        else if (rawField) backendFieldErrors[rawField] = msg;
                        return cleanField ? `${cleanField}: ${msg}` : msg;
                    });
                    errorMsg = messages.join(". ");
                    if (Object.keys(backendFieldErrors).length > 0) {
                        setErrors(prev => ({ ...prev, ...backendFieldErrors }));
                    }
                } else if (typeof detail === "object") {
                    errorMsg = Object.entries(detail).map(([k, v]) => `${k}: ${v}`).join(", ");
                }
            } else if (err?.response?.data?.message) {
                errorMsg = err.response.data.message;
            } else if (err?.message) {
                errorMsg = err.message;
            }
            toast.error(errorMsg);
            setFormNotification({ type: 'error', message: errorMsg });
        } finally {
            setIsSubmitting(false);
        }
    };

    const openEditModal = (cl: any) => {
        setSelectedChecklist(cl);
        setEditChecklistName(cl.name);
        setEditChecklistDescription(cl.description || "");
        setEditChecklistProjectId(cl.project_id?.toString() || projectId.toString());
        setEditChecklistIsActive(cl.is_active !== undefined ? cl.is_active : true);
        setIsEditChecklistModalOpen(true);
    };

    const handleUpdateChecklist = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormNotification(null);
        if (!selectedChecklist) return;
        if (!editChecklistName.trim()) {
            const errorMsg = `Mandatory fields required: Descriptive Title`;
            setFormNotification({ type: 'error', message: errorMsg });
            toast.error(errorMsg, { id: 'validation' });
            return;
        }

        setIsSubmitting(true);
        try {
            await checklistService.updateChecklist(selectedChecklist.id, {
                name: editChecklistName,
                description: editChecklistDescription,
                project_id: Number(editChecklistProjectId),
                is_active: editChecklistIsActive
            });

            // Update in localStorage if exists
            try {
                const localSaved = localStorage.getItem("created_checklists");
                if (localSaved) {
                    const localChecklists = JSON.parse(localSaved);
                    const index = localChecklists.findIndex((c: any) => c.id === selectedChecklist.id);
                    if (index !== -1) {
                        localChecklists[index] = {
                            ...localChecklists[index],
                            name: editChecklistName,
                            description: editChecklistDescription,
                            project_id: Number(editChecklistProjectId),
                            is_active: editChecklistIsActive
                        };
                        localStorage.setItem("created_checklists", JSON.stringify(localChecklists));
                    }
                }
            } catch (err) {
                console.error("Failed to update localStorage", err);
            }

            toast.success("Checklist updated successfully!");
            await fetchData();
            setIsEditChecklistModalOpen(false);
            setSelectedChecklist(null);
            setFormNotification(null);
        } catch (err) {
            toast.error("Failed to update checklist");
        } finally {
            setIsSubmitting(false);
        }
    };

    const fetchChecklistItems = async (checklistId: number) => {
        setIsFetchingItems(true);
        try {
            const items = await checklistService.getItems(checklistId);
            setCurrentChecklistItems(items);
        } catch (error) {
            toast.error("Failed to fetch items");
            setCurrentChecklistItems([]);
        } finally {
            setIsFetchingItems(false);
        }
    };

    const openManageItemsModal = (cl: ChecklistItem) => {
        setSelectedChecklist(cl);
        setIsAddItemModalOpen(true);
        fetchChecklistItems(cl.id);
    };

    const openViewItemsModal = (cl: ChecklistItem) => {
        setSelectedChecklist(cl);
        setIsViewItemsModalOpen(true);
        fetchChecklistItems(cl.id);
    };

    const handleAddItem = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!addItemText.trim() || !selectedChecklist) return;
        if (addItemText.trim().length > 255) {
            toast.error("Checklist item text cannot exceed 255 characters");
            return;
        }

        setIsSubmitting(true);
        try {
            await checklistService.addItem({
                checklist_id: selectedChecklist.id,
                item: addItemText.trim()
            });
            toast.success("Item added successfully!");
            setAddItemText("");
            await fetchChecklistItems(selectedChecklist.id);
        } catch (err: any) {
            console.error("Failed to add checklist item", err);
            let errorMsg = "Failed to add item";
            if (err.response?.status === 500) {
                errorMsg = "Database error: Checklist item text may be too long (max 255 characters).";
            } else if (err.response?.data?.detail) {
                errorMsg = typeof err.response.data.detail === "string" 
                    ? err.response.data.detail 
                    : (Array.isArray(err.response.data.detail) ? err.response.data.detail.map((d: any) => d.msg || JSON.stringify(d)).join(", ") : JSON.stringify(err.response.data.detail));
            } else if (err.response?.data?.message) {
                errorMsg = err.response.data.message;
            } else if (err.message) {
                errorMsg = err.message;
            }
            toast.error(errorMsg);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleUpdateItem = async (itemId: number) => {
        if (!editItemText.trim() || !selectedChecklist) return;
        setIsSubmitting(true);
        try {
            await checklistService.updateItem(itemId, {
                item_name: editItemText.trim(),
                item: editItemText.trim()
            });
            toast.success("Item updated successfully!");
            setCurrentChecklistItems(prev => prev.map(it => it.id === itemId ? { ...it, item: editItemText.trim(), item_name: editItemText.trim() } as any : it));
            setEditingItemId(null);
            setEditItemText("");
            await fetchChecklistItems(selectedChecklist.id);
        } catch (err: any) {
            console.error("Failed to update checklist item", err);
            let errorMsg = "Failed to update item";
            if (err.response?.data?.detail) {
                errorMsg = typeof err.response.data.detail === "string" 
                    ? err.response.data.detail 
                    : (Array.isArray(err.response.data.detail) ? err.response.data.detail.map((d: any) => d.msg || JSON.stringify(d)).join(", ") : JSON.stringify(err.response.data.detail));
            } else if (err.response?.data?.message) {
                errorMsg = err.response.data.message;
            } else if (err.message) {
                errorMsg = err.message;
            }
            toast.error(errorMsg);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteItem = async (itemId: number) => {
        setIsSubmitting(true);
        try {
            await checklistService.deleteItem(itemId);
            toast.success("Item deleted successfully!");
            if (selectedChecklist) {
                await fetchChecklistItems(selectedChecklist.id);
            }
        } catch (err) {
            toast.error("Failed to delete item");
        } finally {
            setIsSubmitting(false);
        }
    };

    const openExecuteModal = async (cl: ChecklistItem) => {
        setSelectedChecklist(cl);
        const defaultDate = logDateFilter || new Date().toISOString().split("T")[0];
        setExecuteLogDate(defaultDate);
        setExecuteItemId("");
        setExecuteStatus("Done");
        setExecuteRemarks("");
        setExecuteItems([]);
        setExecuteItemStatuses([]);
        setIsExecuteModalOpen(true);
        setIsLoadingExecuteItems(true);
        try {
            const items = await checklistService.getItems(cl.id).catch(() => []);
            const safeItems = Array.isArray(items) ? items : [];
            setExecuteItems(safeItems);

            const matchingLog = [...logs]
                .sort((a, b) => b.id - a.id)
                .find((l) => l.checklist_id === cl.id && (!defaultDate || (l.log_date || l.created_at?.slice(0, 10)) === defaultDate));

            if (matchingLog?.remarks) setExecuteRemarks(matchingLog.remarks);
            if (matchingLog?.status) {
                const s = matchingLog.status.toUpperCase();
                setExecuteStatus(s === "DONE" || s === "PASSED" ? "Done" : "Pending");
            }

            if (safeItems.length > 0) {
                const existingMap = new Map<string, ChecklistItemStatus>();
                (matchingLog?.item_statuses || []).forEach((st) => {
                    if (st.item) existingMap.set(st.item.toLowerCase(), st);
                });
                setExecuteItemStatuses(
                    safeItems.map((it) => {
                        const existing = existingMap.get(it.item.toLowerCase());
                        const normalizedStatus =
                            existing?.status === false || String(existing?.status || "").toLowerCase() === "fail"
                                ? false
                                : true;
                        return {
                            item: it.item,
                            status: normalizedStatus,
                            remarks: existing?.remarks || "",
                            source: existing?.source || cl.name,
                        };
                    })
                );
            } else if (matchingLog?.item_statuses?.length) {
                setExecuteItemStatuses(
                    matchingLog.item_statuses.map((st) => ({
                        ...st,
                        status:
                            st.status === false || String(st.status || "").toLowerCase() === "fail"
                                ? false
                                : true,
                    }))
                );
            }
        } finally {
            setIsLoadingExecuteItems(false);
        }
    };

    const handleExecuteChecklist = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedChecklist) {
            return;
        }
        const newErrors: Record<string, string> = {};
        if (!executeStatus) newErrors.executeStatus = "Status is required";
        setErrors(newErrors);

        if (Object.keys(newErrors).length > 0) {
            toast.error("Please fill in all mandatory fields");
            return;
        }
        setIsSubmitting(true);
        try {
            const cleanedStatuses = executeItemStatuses
                .filter((row) => row.item?.trim())
                .map((row) => ({
                    item: row.item.trim(),
                    status: row.status === false || String(row.status || "").toLowerCase() === "fail" ? false : true,
                    remarks: row.remarks?.trim() || undefined,
                    source: row.source || selectedChecklist.name,
                }));

            await checklistService.executeChecklist({
                project_id: Number(projectId),
                checklist_id: Number(selectedChecklist.id),
                checklist_item_id: executeItemId ? Number(executeItemId) : undefined,
                log_date: executeLogDate || undefined,
                status: executeStatus.toUpperCase(),
                remarks: executeRemarks,
                item_statuses: cleanedStatuses.length > 0 ? cleanedStatuses : undefined,
            });
            toast.success("Checklist executed successfully!");
            await fetchData();
            setIsExecuteModalOpen(false);
            setExecuteRemarks("");
        } catch (err) {
            toast.error(formatApiError(err, "Failed to execute checklist"));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deleteId) return;
        setIsSubmitting(true);
        try {
            await checklistService.deleteChecklist(deleteId);

            // Remove from localStorage
            try {
                const localSaved = localStorage.getItem("created_checklists");
                if (localSaved) {
                    const localChecklists = JSON.parse(localSaved);
                    const filtered = localChecklists.filter((c: any) => c.id !== deleteId);
                    localStorage.setItem("created_checklists", JSON.stringify(filtered));
                }
            } catch (err) {
                console.error("Failed to update localStorage", err);
            }

            toast.success("Checklist deleted successfully!");
            setChecklists(prev => prev.filter(c => c.id !== deleteId));
            setLogs(prev => prev.filter(l => l.checklist_id !== deleteId));
            await fetchData();
            setIsDeleteModalOpen(false);
            setDeleteId(null);
        } catch (err) {
            toast.error("Failed to delete checklist");
        } finally {
            setIsSubmitting(false);
        }
    };

    const stats = useMemo(() => {
        const activeChecklists = activeTab === "All" ? checklists : checklists.filter(c => c.type?.toLowerCase() === activeTab.toLowerCase());
        const total = activeChecklists.length;

        const latestLogsMap = new Map();
        const sortedLogs = [...logs].sort((a, b) => b.id - a.id);

        sortedLogs.forEach(log => {
            if (!latestLogsMap.has(log.checklist_id)) {
                latestLogsMap.set(log.checklist_id, log);
            }
        });

        let done = 0;
        activeChecklists.forEach(c => {
            const latestLog = latestLogsMap.get(c.id);
            if (latestLog && (latestLog.status === "Done" || latestLog.status === "DONE" || latestLog.status === "Passed")) {
                done++;
            }
        });

        let globalDone = 0;
        checklists.forEach(c => {
            const latestLog = latestLogsMap.get(c.id);
            if (latestLog && (latestLog.status === "Done" || latestLog.status === "DONE" || latestLog.status === "Passed")) {
                globalDone++;
            }
        });

        const pending = total - done;
        const compliance = total > 0 ? Math.round((done / total) * 100) : 0;
        const globalHealth = checklists.length > 0 ? Math.round((globalDone / checklists.length) * 100) : 0;

        return {
            total,
            executed: logs.filter(l => activeChecklists.some(c => c.id === l.checklist_id)).length,
            done,
            pending,
            compliance,
            globalHealth,
            globalDone,
            globalTotal: checklists.length
        };
    }, [checklists, logs, activeTab]);

    const filteredChecklists = useMemo(() => {
        let cls = activeTab === "All" ? checklists : checklists.filter(c => c.type?.toLowerCase() === activeTab.toLowerCase());

        return cls.filter(cl => {
            const latestLog = [...logs].sort((a, b) => b.id - a.id).find(l => l.checklist_id === cl.id);
            const isDone = latestLog?.status === 'Done' || latestLog?.status === 'DONE' || latestLog?.status === 'Passed';
            const isActive = (cl as any).is_active !== false;

            if (searchTerm) {
                const term = searchTerm.toLowerCase();
                const statusText = isDone ? 'done' : 'pending';
                const activeText = isActive ? 'active' : 'inactive';
                const remarksText = (latestLog?.remarks || '').toLowerCase();
                const projName = getProjectName(cl.project_id).toLowerCase();

                const matchesName = (cl.name || '').toLowerCase().includes(term);
                const matchesStatus = statusText.includes(term);
                const matchesActive = activeText.includes(term);
                const matchesRemarks = remarksText.includes(term);
                const matchesProj = projName.includes(term);

                if (!matchesName && !matchesStatus && !matchesActive && !matchesRemarks && !matchesProj) {
                    return false;
                }
            }

            if (activeStatFilter !== "All") {
                if (activeStatFilter === "Done" && !isDone) return false;
                if (activeStatFilter === "Pending" && isDone) return false;
                if (activeStatFilter === "Active" && !isActive) return false;
                if (activeStatFilter === "Inactive" && isActive) return false;
            }

            return true;
        });
    }, [checklists, logs, activeTab, activeStatFilter, searchTerm]);

    const paginatedChecklists = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        return filteredChecklists.slice(startIndex, startIndex + itemsPerPage);
    }, [filteredChecklists, currentPage, itemsPerPage]);

    // Reset page on filter change
    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, activeStatFilter]);

    const addTempItem = () => {
        if (!tempItemText.trim()) return;
        if (tempItemText.trim().length > 255) {
            toast.error("Checklist item text cannot exceed 255 characters");
            return;
        }
        setNewChecklistItems(prev => [...prev, tempItemText.trim()]);
        setTempItemText("");
        setErrors(prev => {
            const copy = { ...prev };
            delete copy.items;
            return copy;
        });
        if (typeof formNotification?.message === "string" && formNotification.message.includes("Verification Point")) {
            setFormNotification(null);
        }
    };

    const labelClasses = "block text-[10px] font-bold text-slate-700 uppercase tracking-widest mb-1.5 ml-1 font-inter";
    const inputClasses = "w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 font-inter";

    return (
        <>
            <Navbar title="Checklists" breadcrumb={["Engineer", "Execution", "Checklist Vault"]} />

            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
                {/* ── Header ──────────────────────────────────────────────── */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="inline-block text-2xl font-extrabold text-slate-900 tracking-tight bg-blue-50/70 border-l-4 border-primary px-3 py-1 rounded-r-lg mb-1">
                            Checklist Intelligence Ledger
                        </h1>
                        <p className="text-slate-500 text-sm">
                            Systematic verification protocols and site execution logs.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            onClick={handleOpenNewModal}
                            className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all"
                        >
                            New Checklist
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                    {[
                        {
                            title: "Total Checklists",
                            value: stats.total.toString(),
                            sub: "Protocols Logged",
                            accent: "text-slate-800",
                            status: "All",
                        },
                        {
                            title: "Compliance",
                            value: `${stats.compliance}%`,
                            sub: `${stats.done} / ${stats.total} Passed`,
                            accent: "text-emerald-500",
                            status: "Done",
                        },
                        {
                            title: "Pending Audits",
                            value: stats.pending.toString(),
                            sub: `${stats.pending} Need Action`,
                            accent: "text-rose-500",
                            status: "Pending",
                        },
                        {
                            title: "Global Health",
                            value: `${stats.globalHealth}%`,
                            sub: `${stats.globalDone} / ${stats.globalTotal} Overall`,
                            accent: "text-blue-500",
                            status: null,
                        },
                    ].map((s) => (
                        <div
                            key={s.title}
                            onClick={() => s.status && setActiveStatFilter(s.status as any)}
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

                {/* â”€â”€ Tab Selector â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
                <div className="flex flex-wrap gap-2 mb-8 font-inter">
                    {["All", "Daily Checklist", "Activity Checklist"].map((tab) => (
                        <button
                            key={tab}
                            onClick={() => {
                                setActiveTab(tab as any);
                                setCurrentPage(1);
                            }}
                            className={`px-6 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === tab
                                ? "bg-blue-50 text-blue-600 border border-blue-200 shadow-sm scale-105 font-black"
                                : "bg-white text-slate-500 border border-slate-200 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200"
                                }`}
                        >
                            {tab === "All" ? `All Checklists (${checklists.length})` : tab}
                        </button>
                    ))}
                </div>

                {/* â”€â”€ Scrollable Content Area â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
                <div className="flex-1 overflow-auto pr-2 scrollbar-thin scrollbar-thumb-slate-200">
                    {/* â”€â”€ Protocols Registry â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
                    <div className="mb-12 font-inter">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 font-inter">
                            {checklists.filter(c => activeTab === "All" || c.type?.toLowerCase() === activeTab.toLowerCase()).map((cl) => (
                                <div key={cl.id} className="bg-white rounded-2xl p-8 shadow-sm border border-slate-100 hover:shadow-2xl hover:shadow-primary/5 transition-all duration-500 group relative overflow-hidden font-inter">
                                    <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full -mr-16 -mt-16 blur-2xl group-hover:bg-primary/10 transition-colors" />

                                    <div className="flex items-start justify-between mb-8 relative z-10 font-inter">
                                        <div className="flex-1 font-inter">
                                            <h3 className="text-lg font-bold text-slate-800 group-hover:text-primary transition-colors leading-tight mb-2 font-inter">{cl.name}</h3>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest border font-inter ${(cl.type && typeColors[cl.type.toLowerCase()]) || "bg-slate-50 text-slate-400"}`}>
                                                    {cl.type}
                                                </span>
                                                <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-widest border font-inter ${(cl as any).is_active !== false ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-rose-50 text-rose-600 border-rose-100'}`}>
                                                    {(cl as any).is_active !== false ? 'ACTIVE' : 'INACTIVE'}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="p-3 bg-slate-50 rounded-2xl group-hover:bg-primary group-hover:text-white transition-all duration-500 font-inter">
                                            <ClipboardList className="w-5 h-5" />
                                        </div>
                                    </div>

                                    <div className="space-y-6 mb-8 relative z-10 font-inter">
                                        <div className="flex items-center justify-between font-inter">
                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-inter">Intelligence Domain</span>
                                            <span className="text-[10px] font-bold text-slate-800 uppercase tracking-widest font-inter">VERIFIED VAULT</span>
                                        </div>

                                    </div>

                                    <div className="grid grid-cols-3 gap-3 relative z-10 font-inter">
                                        <button
                                            onClick={() => openManageItemsModal(cl)}
                                            className="flex flex-col items-center gap-2 p-3 bg-slate-50 hover:bg-blue-50 text-slate-400 hover:text-primary rounded-2xl transition-all font-inter active:scale-95 border border-slate-100"
                                            title="Manage Items"
                                        >
                                            <Layout className="w-4 h-4" />
                                            <span className="text-[10px] font-bold uppercase tracking-widest">Manage Items</span>
                                        </button>
                                        <button
                                            onClick={() => openExecuteModal(cl)}
                                            className="flex flex-col items-center gap-2 p-3 bg-primary text-white rounded-2xl transition-all shadow-lg shadow-primary/20 hover:bg-blue-600 font-inter active:scale-95"
                                            title="Execute Audit"
                                        >
                                            <CheckCircle2 className="w-4 h-4" />
                                            <span className="text-[10px] font-bold uppercase tracking-widest">Execute Checklist</span>
                                        </button>
                                        <button
                                            onClick={() => { setDeleteId(cl.id); setIsDeleteModalOpen(true); }}
                                            className="flex flex-col items-center gap-2 p-3 bg-slate-50 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-2xl transition-all font-inter active:scale-95 border border-slate-100"
                                            title="Archive"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                            <span className="text-[10px] font-bold uppercase tracking-widest">Delete</span>
                                        </button>
                                    </div>
                                </div>
                            ))}
                            {checklists.filter(c => activeTab === "All" || c.type?.toLowerCase() === activeTab.toLowerCase()).length === 0 && (
                                <div className="col-span-full py-32 text-center bg-white rounded-2xl border-4 border-dashed border-slate-50 font-inter">
                                    <Layout className="w-16 h-16 mx-auto mb-6 text-slate-200" />
                                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 font-inter">No technical protocols discovered{activeTab === "All" ? "" : ` in the ${activeTab} domain`}.</p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* â”€â”€ Execution Intelligence Registry â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-12 font-inter flex flex-col">
                        <div className="p-4 border-b border-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white font-inter">
                            <div className="relative w-full lg:w-auto flex-1 max-w-md font-inter">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                                    <Search className="w-4 h-4" />
                                </span>
                                <input
                                    type="text"
                                    placeholder="Search by protocol or remarks..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-11 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 font-inter"
                                />
                            </div>
                            <div className="flex flex-wrap items-center gap-3 font-inter">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest hidden sm:block">Log Date:</span>
                                <input
                                    type="date"
                                    value={logDateFilter}
                                    onChange={(e) => setLogDateFilter(e.target.value)}
                                    className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-600 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary font-inter"
                                    title="Filter checklist logs by date"
                                />
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest hidden sm:block">Filter:</span>
                                <select
                                    value={activeStatFilter}
                                    onChange={(e) => setActiveStatFilter(e.target.value as "All" | "Pending" | "Done")}
                                    className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-600 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary cursor-pointer font-inter uppercase tracking-widest min-w-[140px]"
                                >
                                    <option value="All">ALL</option>
                                    <option value="Active">ACTIVE</option>
                                    <option value="Inactive">INACTIVE</option>
                                    <option value="Done">DONE</option>
                                    <option value="Pending">PENDING</option>
                                </select>
                                {(activeStatFilter !== "All" || logDateFilter !== "") && (
                                    <button onClick={() => { setActiveStatFilter("All"); setLogDateFilter(""); }} className="p-2.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-colors font-inter" title="Reset Filters">
                                        <RotateCcw className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-slate-200 font-inter">
                            <table className="w-full text-left font-inter min-w-[1000px]">
                                <thead>
                                    <tr className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200 font-inter">
                                        <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Protocol Identity</th>
                                        <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Project Name</th>
                                        <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Status</th>
                                        <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Compliance Profile</th>
                                        <th className="px-6 py-4 font-extrabold text-slate-900 font-inter">Intelligence Remarks</th>
                                        <th className="px-6 py-4 text-right font-extrabold text-slate-900 font-inter">Audit Sequence</th>
                                        <th className="px-6 py-4 text-center font-extrabold text-slate-900 font-inter">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50 font-inter">
                                    {paginatedChecklists.length > 0 ? (
                                        paginatedChecklists.map((cl) => {
                                            const latestLog = [...logs].sort((a, b) => b.id - a.id).find(l => l.checklist_id === cl.id);
                                            const isDone = latestLog?.status === 'Done' || latestLog?.status === 'DONE' || latestLog?.status === 'Passed';
                                            return (
                                                <tr key={cl.id} className="hover:bg-slate-50/50 transition-colors group font-inter">
                                                    <td className="px-6 py-4 font-inter">
                                                        <div className="flex flex-col font-inter">
                                                            <span className="text-sm font-bold text-slate-800 font-inter">
                                                                {cl.name}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 font-inter whitespace-nowrap">
                                                        <span className="text-xs font-bold text-slate-700 font-inter">
                                                            {getProjectName(cl.project_id)}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 font-inter whitespace-nowrap">
                                                        <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest border font-inter ${(cl as any).is_active !== false ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-rose-50 text-rose-600 border-rose-100'}`}>
                                                            {(cl as any).is_active !== false ? 'ACTIVE' : 'INACTIVE'}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 font-inter">
                                                        <div className="flex flex-col items-start gap-1">
                                                            <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-widest border font-inter ${isDone ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-amber-50 text-amber-600 border-amber-100'
                                                                }`}>
                                                                {isDone ? 'DONE' : 'PENDING'}
                                                            </span>
                                                            {latestLog?.item_statuses && latestLog.item_statuses.length > 0 && (
                                                                <span className="text-[10px] font-semibold text-slate-500">
                                                                    {latestLog.item_statuses.filter((i) => i.status === true || String(i.status || "").toLowerCase() === "pass").length}/{latestLog.item_statuses.length} Items Passed
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 font-inter">
                                                        <div className="flex items-center gap-2 font-inter max-w-xs">
                                                            <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                            <span className="text-xs font-bold text-slate-600 font-inter uppercase tracking-tight truncate">
                                                                {latestLog?.remarks || "PENDING AUDIT"}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 text-right font-inter">
                                                        <div className="flex flex-col items-end font-inter">
                                                            <span className="text-xs font-bold text-slate-800 font-inter">{latestLog?.log_date || (latestLog?.created_at ? new Date(latestLog.created_at).toLocaleDateString() : "Not Audited")}</span>
                                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-inter">{latestLog?.log_date ? "Log Date" : "Timestamp"}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 text-center font-inter">
                                                        <div className="flex items-center justify-center gap-2">
                                                            <button
                                                                onClick={() => openViewItemsModal(cl)}
                                                                className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter inline-flex"
                                                                title="View Items"
                                                            >
                                                                <Eye className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                onClick={() => openEditModal(cl)}
                                                                className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter inline-flex"
                                                                title="Edit Checklist"
                                                            >
                                                                <Edit3 className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                onClick={() => { setDeleteId(cl.id); setIsDeleteModalOpen(true); }}
                                                                className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all font-inter inline-flex"
                                                                title="Delete Checklist"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td colSpan={7} className="px-6 py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px] font-inter">
                                                No checklists discovered in the project vault.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* ── Pagination Controls ──────────────────────────── */}
                    <Pagination
                        currentPage={Math.max(0, currentPage - 1)}
                        totalItems={filteredChecklists.length}
                        pageSize={itemsPerPage}
                        onPageChange={(page) => setCurrentPage(page + 1)}
                        label="Checklists"
                    />
                </div>
            </PageTransition>

            {/* â”€â”€ MODALS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}

            {/* Modal 1: New Checklist */}
            <Modal
                isOpen={isNewModalOpen}
                onClose={handleCloseNewModal}
                title="Create Checklist"
                maxWidth="max-w-2xl"
                footer={
                    <div className="flex items-center justify-end gap-3 font-inter">
                        <button
                            type="button"
                            onClick={handleCloseNewModal}
                            className="h-10 px-6 bg-white text-slate-600 border border-slate-200 rounded-xl text-xs font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap flex items-center justify-center"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleCreateChecklist}
                            disabled={isSubmitting}
                            className="h-10 px-6 bg-primary text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-md shadow-primary/25 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 font-inter whitespace-nowrap flex items-center justify-center"
                        >
                            {isSubmitting ? "Saving..." : "Save Checklist"}
                        </button>
                    </div>
                }
            >
                <div className="p-6 space-y-8 font-inter">
                    {/* Inline Notification Banner */}
                    {formNotification && (
                        <div className={`p-4 rounded-xl border ${formNotification.type === 'error' ? 'bg-rose-50 border-rose-100 text-rose-700' : 'bg-emerald-50 border-emerald-100 text-emerald-700'} flex items-start gap-3 font-inter`}>
                            <div className="mt-0.5">
                                {formNotification.type === 'error' ? (
                                    <AlertTriangle className="w-5 h-5" />
                                ) : (
                                    <CheckCircle2 className="w-5 h-5" />
                                )}
                            </div>
                            <div>
                                <h4 className="text-sm font-bold">{formNotification.type === 'error' ? 'Validation Error' : 'Success'}</h4>
                                <p className="text-xs mt-1">{formNotification.message}</p>
                            </div>
                        </div>
                    )}
                    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm font-inter">
                        <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-6 border-b border-slate-50 pb-3 flex items-center gap-2 font-inter">
                            <Activity className="w-4 h-4 text-primary" />
                            Protocol Intelligence Profile
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-inter">
                            <div className="font-inter md:col-span-2 z-[66] relative">
                                <CustomSelect
                                    label="Project Context"
                                    required
                                    value={newChecklistProjectId?.toString() || ""}
                                    onChange={(val) => {
                                        setNewChecklistProjectId(val);
                                        if (errors.project_id) {
                                            setErrors(prev => { const next = { ...prev }; delete next.project_id; return next; });
                                        }
                                    }}
                                    options={projects.map(p => ({
                                        id: (p.id || p.project_id).toString(),
                                        label: p.name || p.project_name || `Project #${p.id || p.project_id}`
                                    }))}
                                    placeholder="Select Project"
                                    error={!!errors.project_id}
                                    placement="bottom"
                                />
                                {errors.project_id && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1 font-inter">{errors.project_id}</p>}
                            </div>
                            <div className="font-inter">
                                <label className={labelClasses}>Descriptive Title <span className="text-rose-500">*</span></label>
                                <input
                                    type="text"
                                    value={newChecklistName}
                                    onChange={(e) => {
                                        setNewChecklistName(e.target.value);
                                        if (errors.name) {
                                            setErrors(prev => { const next = { ...prev }; delete next.name; return next; });
                                        }
                                    }}
                                    placeholder="Enter descriptive title..."
                                    className={inputClasses}
                                />
                                {errors.name && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1 font-inter">{errors.name}</p>}
                            </div>
                            <div className="font-inter z-[65] relative">
                                <CustomSelect
                                    label="Domain Category"
                                    value={newChecklistType}
                                    onChange={(val) => {
                                        setNewChecklistType(val);
                                        if (errors.type) {
                                            setErrors(prev => { const next = { ...prev }; delete next.type; return next; });
                                        }
                                    }}
                                    options={[
                                        { id: 'Daily Checklist', label: 'Daily Checklist' },
                                        { id: 'Activity Checklist', label: 'Activity Checklist' }
                                    ]}
                                    placeholder="Select Category"
                                    error={!!errors.type}
                                    placement="bottom"
                                />
                                {errors.type && <p className="mt-1 text-[10px] text-rose-500 font-bold ml-1 font-inter">{errors.type}</p>}
                            </div>
                        </div>
                    </div>

                    <div className={`bg-white p-6 rounded-2xl border ${errors.items ? 'border-rose-200 ring-2 ring-rose-500/10' : 'border-slate-100'} shadow-sm font-inter transition-all`}>
                        <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-6 border-b border-slate-50 pb-3 flex items-center justify-between font-inter">
                            <span className="flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 text-primary" />
                                Verification Points Matrix <span className="text-rose-500 font-bold">*</span>
                            </span>
                            {errors.items && (
                                <span className="text-rose-500 text-[10px] font-bold normal-case">
                                    {errors.items}
                                </span>
                            )}
                        </h3>
                        {errors.items && (
                            <div className="mb-4 p-3 bg-rose-50 border border-rose-100 rounded-xl flex items-center gap-2 text-rose-600 text-xs font-semibold">
                                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                                <span>At least one verification point is required before saving.</span>
                            </div>
                        )}
                        <div className="flex flex-col gap-1.5 mb-6 font-inter">
                            <div className="flex gap-3">
                                <input
                                    type="text"
                                    value={tempItemText}
                                    maxLength={255}
                                    onChange={(e) => setTempItemText(e.target.value)}
                                    placeholder="Enter verification point..."
                                    className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all font-inter"
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            addTempItem();
                                        }
                                    }}
                                />
                                <button
                                    type="button"
                                    onClick={addTempItem}
                                    className="px-6 h-10 bg-primary text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-blue-600 shadow-sm transition-all active:scale-95 font-inter whitespace-nowrap shrink-0 flex items-center justify-center"
                                >
                                    ADD ITEM
                                </button>
                            </div>
                            <div className="flex justify-between items-center px-1">
                                <span className="text-[10px] text-slate-400">Max 255 characters</span>
                                <span className={`text-[10px] font-medium ${tempItemText.length > 240 ? 'text-amber-600 font-bold' : 'text-slate-400'}`}>
                                    {tempItemText.length}/255
                                </span>
                            </div>
                        </div>

                        <div className="space-y-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar font-inter">
                            {newChecklistItems.map((item, idx) => (
                                <div key={idx} className="flex items-start justify-between gap-3 p-4 bg-slate-50 border border-slate-100 rounded-2xl group/item hover:bg-blue-50 hover:border-blue-100 transition-all font-inter">
                                    <div className="flex items-start gap-3 flex-1 min-w-0 font-inter">
                                        <div className="w-6 h-6 min-w-[24px] min-h-[24px] shrink-0 aspect-square bg-primary text-white rounded-lg flex items-center justify-center text-[10px] font-bold font-inter mt-0.5">{idx + 1}</div>
                                        <span className="text-xs font-semibold text-slate-700 uppercase tracking-tight font-inter break-words leading-relaxed min-w-0 flex-1">{item}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setNewChecklistItems(prev => prev.filter((_, i) => i !== idx))}
                                        className="p-2 text-slate-400 hover:text-rose-500 hover:bg-white rounded-xl transition-all font-inter shrink-0"
                                        title="Delete"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                            {newChecklistItems.length === 0 && (
                                <div className={`py-12 text-center border-2 border-dashed ${errors.items ? 'border-rose-300 bg-rose-50/20' : 'border-slate-100'} rounded-2xl font-inter transition-all`}>
                                    <p className={`text-[10px] font-bold uppercase tracking-widest ${errors.items ? 'text-rose-600 font-black' : 'text-slate-400'} font-inter`}>
                                        {errors.items ? "At least one verification point is required" : "No verification points added."}
                                    </p>
                                    {errors.items && (
                                        <p className="text-[11px] text-rose-500 mt-1 font-medium font-inter">
                                            Type an item above and click "ADD ITEM" to include it in the checklist.
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </Modal>

            {/* Modal 1.5: Edit Checklist */}
            <Modal
                isOpen={isEditChecklistModalOpen}
                onClose={() => setIsEditChecklistModalOpen(false)}
                title="Update Technical Protocol"
                maxWidth="max-w-xl"
                footer={
                    <div className="flex items-center justify-end gap-3 font-inter">
                        <button
                            type="button"
                            onClick={() => setIsEditChecklistModalOpen(false)}
                            className="h-10 px-6 bg-white text-slate-600 border border-slate-200 rounded-xl text-xs font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap flex items-center justify-center"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleUpdateChecklist}
                            disabled={isSubmitting}
                            className="h-10 px-6 bg-primary text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-md shadow-primary/25 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 font-inter whitespace-nowrap flex items-center justify-center"
                        >
                            {isSubmitting ? "Saving..." : "Save Changes"}
                        </button>
                    </div>
                }
            >
                <div className="p-6 space-y-8 font-inter">
                    {/* Inline Notification Banner */}
                    {formNotification && (
                        <div className={`p-4 rounded-xl border ${formNotification.type === 'error' ? 'bg-rose-50 border-rose-100 text-rose-700' : 'bg-emerald-50 border-emerald-100 text-emerald-700'} flex items-start gap-3 font-inter`}>
                            <div className="mt-0.5">
                                {formNotification.type === 'error' ? (
                                    <AlertTriangle className="w-5 h-5" />
                                ) : (
                                    <CheckCircle2 className="w-5 h-5" />
                                )}
                            </div>
                            <div>
                                <h4 className="text-sm font-bold">{formNotification.type === 'error' ? 'Validation Error' : 'Success'}</h4>
                                <p className="text-xs mt-1">{formNotification.message}</p>
                            </div>
                        </div>
                    )}
                    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm font-inter">
                        <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-6 border-b border-slate-50 pb-3 flex items-center gap-2 font-inter">
                            <Edit3 className="w-4 h-4 text-primary" />
                            Update Intelligence Profile
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 font-inter">
                            <div className="font-inter md:col-span-2 z-[66] relative">
                                <CustomSelect
                                    label="Project Context"
                                    required
                                    value={editChecklistProjectId?.toString() || ""}
                                    onChange={(val) => setEditChecklistProjectId(val)}
                                    options={projects.map(p => ({
                                        id: (p.id || p.project_id).toString(),
                                        label: p.name || p.project_name || `Project #${p.id || p.project_id}`
                                    }))}
                                    placeholder="Select Project"
                                />
                            </div>
                            <div className="font-inter md:col-span-2">
                                <label className={labelClasses}>Descriptive Title <span className="text-rose-500">*</span></label>
                                <input
                                    type="text"
                                    value={editChecklistName}
                                    onChange={(e) => setEditChecklistName(e.target.value)}
                                    placeholder="Enter descriptive title..."
                                    className={inputClasses}
                                />
                            </div>
                            <div className="font-inter md:col-span-2">
                                <label className={labelClasses}>Description</label>
                                <textarea
                                    rows={3}
                                    value={editChecklistDescription}
                                    onChange={(e) => setEditChecklistDescription(e.target.value)}
                                    placeholder="Enter description..."
                                    className={inputClasses + " resize-none"}
                                />
                            </div>
                            <div className="font-inter z-[65] relative">
                                <CustomSelect
                                    label="Status"
                                    value={editChecklistIsActive ? "true" : "false"}
                                    onChange={(val) => setEditChecklistIsActive(val === "true")}
                                    options={[
                                        { id: 'true', label: 'Active' },
                                        { id: 'false', label: 'Inactive' }
                                    ]}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </Modal>

            {/* Modal 2: Manage Items */}
            <Modal
                isOpen={isAddItemModalOpen}
                onClose={() => setIsAddItemModalOpen(false)}
                title="Manage Verification Points"
                maxWidth="max-w-2xl"
                footer={
                    <button
                        type="button"
                        onClick={() => setIsAddItemModalOpen(false)}
                        className="px-6 py-2.5 bg-primary text-white rounded-xl text-xs font-bold hover:bg-blue-600 shadow-md shadow-primary/25 transition-all font-inter"
                    >
                        Done
                    </button>
                }
            >
                <div className="p-6 font-inter space-y-6">
                    {/* Add Item Form */}
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 flex gap-3">
                        <input
                            type="text"
                            value={addItemText}
                            onChange={(e) => setAddItemText(e.target.value)}
                            placeholder=""
                            className={inputClasses}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') handleAddItem(e as any);
                            }}
                        />
                        <button
                            onClick={handleAddItem}
                            disabled={isSubmitting || !addItemText.trim()}
                            className="px-6 bg-primary text-white rounded-xl text-xs font-bold hover:bg-blue-600 shadow-sm transition-all active:scale-95 disabled:opacity-50 font-inter whitespace-nowrap"
                        >
                            {isSubmitting && addItemText.trim() ? "Adding..." : "Add Point"}
                        </button>
                    </div>

                    {/* Existing Items List */}
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="bg-slate-50 px-4 py-3 border-b border-slate-200">
                            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Existing Points</h3>
                        </div>
                        <div className="max-h-96 overflow-y-auto custom-scrollbar p-2 space-y-2">
                            {isFetchingItems ? (
                                <div className="py-8 text-center text-slate-400 text-sm font-semibold">Loading points...</div>
                            ) : currentChecklistItems.length === 0 ? (
                                <div className="py-8 text-center text-slate-400 text-sm font-semibold">No points found. Add one above.</div>
                            ) : (
                                currentChecklistItems.map((item, idx) => (
                                    <div key={item.id} className="flex items-center justify-between p-3 bg-white border border-slate-100 rounded-xl hover:border-blue-100 transition-all font-inter">
                                        <div className="flex items-start gap-4 flex-1 min-w-0">
                                            <div className="w-6 h-6 min-w-[24px] min-h-[24px] shrink-0 aspect-square bg-slate-100 text-slate-600 rounded-lg flex items-center justify-center text-[10px] font-bold mt-0.5">{idx + 1}</div>
                                            {editingItemId === item.id ? (
                                                <input
                                                    type="text"
                                                    value={editItemText}
                                                    onChange={(e) => setEditItemText(e.target.value)}
                                                    className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm font-semibold outline-none focus:ring-2 focus:ring-primary/20"
                                                    autoFocus
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter') handleUpdateItem(item.id);
                                                        if (e.key === 'Escape') setEditingItemId(null);
                                                    }}
                                                />
                                            ) : (
                                                <span className="text-sm font-semibold text-slate-700 break-words leading-relaxed min-w-0 flex-1">{(item as any).item_name || item.item || (item as any).name}</span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2 ml-4">
                                            {editingItemId === item.id ? (
                                                <>
                                                    <button onClick={() => handleUpdateItem(item.id)} disabled={isSubmitting} className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all" title="Save"><Save className="w-4 h-4" /></button>
                                                    <button onClick={() => setEditingItemId(null)} className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-lg transition-all" title="Cancel"><X className="w-4 h-4" /></button>
                                                </>
                                            ) : (
                                                <>
                                                    <button onClick={() => { setEditingItemId(item.id); setEditItemText((item as any).item_name || item.item || ""); }} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-all" title="Edit"><Edit3 className="w-4 h-4" /></button>
                                                    <button onClick={() => handleDeleteItem(item.id)} disabled={isSubmitting} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-all" title="Delete"><Trash2 className="w-4 h-4" /></button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </Modal>

            {/* Modal 2.5: View Items */}
            <Modal
                isOpen={isViewItemsModalOpen}
                onClose={() => setIsViewItemsModalOpen(false)}
                title="View Verification Points"
                maxWidth="max-w-2xl"
                footer={
                    <button
                        type="button"
                        onClick={() => setIsViewItemsModalOpen(false)}
                        className="px-6 py-2.5 bg-primary hover:bg-blue-600 text-white rounded-xl text-xs font-bold shadow-md shadow-primary/20 transition-all active:scale-95 font-inter cursor-pointer"
                    >
                        Close
                    </button>
                }
            >
                <div className="p-6 font-inter space-y-6">
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="bg-slate-50 px-4 py-3 border-b border-slate-200">
                            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Points for {selectedChecklist?.name}</h3>
                        </div>
                        <div className="max-h-96 overflow-y-auto custom-scrollbar p-2 space-y-2">
                            {isFetchingItems ? (
                                <div className="py-8 text-center text-slate-400 text-sm font-semibold">Loading points...</div>
                            ) : currentChecklistItems.length === 0 ? (
                                <div className="py-8 text-center text-slate-400 text-sm font-semibold">No points found.</div>
                            ) : (
                                currentChecklistItems.map((item, idx) => (
                                    <div key={item.id} className="flex items-start p-3 bg-white border border-slate-100 rounded-xl font-inter hover:bg-slate-50 transition-all">
                                        <div className="flex items-start gap-4 flex-1 min-w-0">
                                            <div className="w-6 h-6 min-w-[24px] min-h-[24px] shrink-0 aspect-square bg-slate-100 text-slate-600 rounded-lg flex items-center justify-center text-[10px] font-bold mt-0.5">{idx + 1}</div>
                                            <span className="text-sm font-semibold text-slate-700 break-words leading-relaxed min-w-0 flex-1">{(item as any).item_name || item.item || (item as any).name}</span>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </Modal>

            {/* Modal 3: Execute Checklist */}
            <Modal
                isOpen={isExecuteModalOpen}
                onClose={() => setIsExecuteModalOpen(false)}
                title="Execute Checklist"
                maxWidth="max-w-2xl"
                footer={
                    <div className="flex items-center justify-end gap-3 font-inter">
                        <button
                            type="button"
                            onClick={() => setIsExecuteModalOpen(false)}
                            className="h-10 px-6 bg-white text-slate-600 border border-slate-200 rounded-xl text-xs font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap flex items-center justify-center"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={handleExecuteChecklist}
                            disabled={isSubmitting}
                            className="h-10 px-6 bg-emerald-600 text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-md shadow-emerald-600/25 hover:bg-emerald-700 transition-all active:scale-95 disabled:opacity-50 font-inter whitespace-nowrap flex items-center justify-center"
                        >
                            {isSubmitting ? "Saving..." : "Save Execution"}
                        </button>
                    </div>
                }
            >
                <div className="p-6 space-y-5 font-inter">
                    <div className="p-4 bg-primary rounded-2xl border border-primary/20 text-white shadow-lg relative overflow-hidden font-inter">
                        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 font-inter">
                            <div>
                                <p className="text-[10px] font-bold text-white/80 uppercase tracking-widest font-inter">Active Protocol Execution</p>
                                <p className="text-lg font-bold tracking-tight font-inter">{selectedChecklist?.name}</p>
                            </div>
                            <span className="text-[10px] font-bold bg-white/15 px-3 py-1 rounded-lg uppercase tracking-wider">
                                Project #{projectId} · Checklist #{selectedChecklist?.id}
                            </span>
                        </div>
                    </div>

                    {/* 1. status */}
                    <div className="font-inter">
                        <label className={labelClasses}>Status <span className="text-rose-500">*</span></label>
                        <div className="flex gap-3 font-inter">
                            {["Done", "Pending"].map((s) => (
                                <button
                                    key={s}
                                    type="button"
                                    onClick={() => setExecuteStatus(s as any)}
                                    className={`flex-1 py-3 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all border font-inter ${executeStatus === s
                                        ? (s === "Done" ? "bg-emerald-600 border-emerald-600 text-white shadow-lg shadow-emerald-200" : "bg-amber-500 border-amber-500 text-white shadow-lg shadow-amber-200")
                                        : "bg-white border-slate-200 text-slate-400 hover:bg-slate-50"
                                        }`}
                                >
                                    {s}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 2. remarks */}
                    <div className="font-inter">
                        <label className={labelClasses}>Remarks</label>
                        <textarea
                            rows={2}
                            value={executeRemarks}
                            onChange={(e) => {
                                setExecuteRemarks(e.target.value);
                            }}
                            placeholder="Overall compliance notes..."
                            className={`${inputClasses} resize-none font-bold`}
                        />
                    </div>

                    {/* 3 & 4. checklist_item_id & log_date */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-inter">
                        <div>
                            <label className={labelClasses}>Checklist Item (Optional)</label>
                            <CustomSelect
                                value={executeItemId}
                                onChange={(val) => setExecuteItemId(String(val ?? ""))}
                                options={[
                                    { id: "", label: "Entire Checklist / Multi-Item Matrix" },
                                    ...executeItems.map((it) => ({
                                        id: String(it.id),
                                        label: (it as any).item_name || it.item || (it as any).name || `Item #${it.id}`
                                    }))
                                ]}
                                placeholder="Entire Checklist / Multi-Item Matrix"
                                maxHeight="max-h-48"
                                portal
                            />
                        </div>
                        <div>
                            <label className={labelClasses}>Log Date</label>
                            <input
                                type="date"
                                value={executeLogDate}
                                max={new Date().toISOString().split("T")[0]}
                                onChange={(e) => setExecuteLogDate(e.target.value)}
                                className={inputClasses}
                            />
                        </div>
                    </div>

                    {/* 5. item_statuses */}
                    <div className="font-inter">
                        <div className="flex items-center justify-between mb-2">
                            <label className={labelClasses}>Item Statuses</label>
                            <button
                                type="button"
                                onClick={() =>
                                    setExecuteItemStatuses((prev) => [
                                        ...prev,
                                        { item: "", status: true, remarks: "", source: selectedChecklist?.name || "Checklist" },
                                    ])
                                }
                                className="text-[11px] font-bold text-primary hover:underline"
                            >
                                + Add Check Item
                            </button>
                        </div>
                        {isLoadingExecuteItems ? (
                            <p className="text-xs text-slate-400 py-3">Loading checklist items...</p>
                        ) : executeItemStatuses.length === 0 ? (
                            <p className="text-xs text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-3">
                                No sub-items configured for this checklist. Click &quot;+ Add Check Item&quot; or save overall status.
                            </p>
                        ) : (
                            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                {executeItemStatuses.map((row, idx) => (
                                    <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                                        <div className="md:col-span-4">
                                            <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">Item</label>
                                            <input
                                                type="text"
                                                value={row.item}
                                                onChange={(e) => {
                                                    const v = e.target.value;
                                                    setExecuteItemStatuses((prev) => prev.map((r, i) => (i === idx ? { ...r, item: v } : r)));
                                                }}
                                                placeholder="Checklist item..."
                                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 outline-none focus:border-primary"
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">Status</label>
                                            <select
                                                value={row.status === false || String(row.status || "").toLowerCase() === "fail" ? "false" : "true"}
                                                onChange={(e) => {
                                                    const v = e.target.value === "true";
                                                    setExecuteItemStatuses((prev) => prev.map((r, i) => (i === idx ? { ...r, status: v } : r)));
                                                }}
                                                className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700 outline-none focus:border-primary"
                                            >
                                                <option value="true">Pass</option>
                                                <option value="false">Fail</option>
                                            </select>
                                        </div>
                                        <div className="md:col-span-3">
                                            <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">Remarks</label>
                                            <input
                                                type="text"
                                                value={row.remarks || ""}
                                                onChange={(e) => {
                                                    const v = e.target.value;
                                                    setExecuteItemStatuses((prev) => prev.map((r, i) => (i === idx ? { ...r, remarks: v } : r)));
                                                }}
                                                placeholder="Item remarks..."
                                                className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-600 outline-none focus:border-primary"
                                            />
                                        </div>
                                        <div className="md:col-span-3 flex items-center gap-1.5">
                                            <div className="flex-1">
                                                <label className="block text-[9px] font-bold text-slate-400 uppercase mb-1">Source</label>
                                                <input
                                                    type="text"
                                                    value={row.source || ""}
                                                    onChange={(e) => {
                                                        const v = e.target.value;
                                                        setExecuteItemStatuses((prev) => prev.map((r, i) => (i === idx ? { ...r, source: v } : r)));
                                                    }}
                                                    placeholder="Source..."
                                                    className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-600 outline-none focus:border-primary"
                                                />
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setExecuteItemStatuses((prev) => prev.filter((_, i) => i !== idx))}
                                                className="p-1.5 mt-4 text-slate-400 hover:text-rose-500 rounded-lg"
                                                title="Remove row"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </Modal>

            {/* Modal 4: Confirm Delete */}
            <ConfirmModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={handleDeleteConfirm}
                title="Delete"
                message="Are you sure you want to delete this checklist protocol? This operation will permanently delete all verification history."
                confirmText="Delete"
                type="danger"
            />
        </>
    );
};

export default ChecklistsPage;
