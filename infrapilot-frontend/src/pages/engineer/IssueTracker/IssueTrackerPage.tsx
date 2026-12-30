import React, { useState, useMemo, useEffect, useCallback } from "react";
import PageTransition from "../../../components/common/PageTransition";
import Navbar from "../../../components/common/Navbar";

import Modal from "../../../components/common/Modal";
import ConfirmModal from "../../../components/common/ConfirmModal";
import toast from "react-hot-toast";
import { CustomSelect } from "../../../components/common/CustomDropdown";
import {
    Search,
    Eye,
    Edit2,
    Activity,
    Filter,
    RotateCcw,
    Briefcase,
    FileDown,
    FileText,
    Trash2,
    Package,
    ShieldAlert,
    Clock,
    AlertTriangle
} from "lucide-react";
import Pagination from "../../../components/common/Pagination";

import { issueService } from "../../../services/issueService";
import { reportService } from "../../../services/reportService";
import { projectService } from "../../../services/projectService";
import { userService } from "../../../services/userService";
import { labourService, isInactiveLabour } from "../../../services/labourService";
import type { IssueItem } from "../../../types/issue";
import IssueFilterModal from "../../../components/dashboard/IssueFilterModal";
import type { IssueFilterSelection } from "../../../components/dashboard/IssueFilterModal";
import { generateIssueReportPDF } from "../../../utils/issuePDFGenerator";
import { useProject } from "../../../context/ProjectContext";


const PRIORITY_COLORS: Record<string, string> = {
    Critical: "bg-rose-100 text-rose-700 border-rose-200",
    High: "bg-rose-50 text-rose-600 border-rose-100",
    Medium: "bg-amber-50 text-amber-600 border-amber-100",
    Low: "bg-emerald-50 text-emerald-600 border-emerald-100",
};

const STATUS_COLORS: Record<string, string> = {
    Open: "bg-rose-50 text-rose-600 border-rose-100",
    Closed: "bg-emerald-50 text-emerald-600 border-emerald-100",
    "In Progress": "bg-blue-50 text-blue-600 border-blue-100",
};

const INITIAL_FORM_DATA = {
    project_id: 0,
    title: "",
    category: "",
    description: "",
    reported_date: new Date().toISOString().split("T")[0],
    priority: "",
    assigned_to: "" as any,
    status: "Open",
    resolution: "",
};



const IssueTrackerPage = () => {
    const [issueData, setIssueData] = useState<IssueItem[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [priorityFilter, setPriorityFilter] = useState("All");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const { selectedProjectId } = useProject();
    const projectId = selectedProjectId || 0;
    const [projects, setProjects] = useState<any[]>([]);
    const [projectMembers, setProjectMembers] = useState<any[]>([]);
    const [usersMap, setUsersMap] = useState<Record<number, string>>({});
    const [inactiveUserIds, setInactiveUserIds] = useState<Set<number>>(new Set());
    const [inactiveLabourNames, setInactiveLabourNames] = useState<Set<string>>(new Set());
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage] = useState(10);
    const [isExporting, setIsExporting] = useState(false);

    // Export Modal State
    const [isIssueFilterOpen, setIsIssueFilterOpen] = useState(false);
    const [issueFilterFormat, setIssueFilterFormat] = useState<"PDF" | "Excel">("PDF");

    // Filter states StatCard Filter
    const [activeStatFilter, setActiveStatFilter] = useState<"All" | "Pending" | "High" | "Resolved">("All");

    // Modal State
    const [isFormModalOpen, setIsFormModalOpen] = useState(false);
    const [editingIssueId, setEditingIssueId] = useState<number | null>(null);
    const [issueToDelete, setIssueToDelete] = useState<number | null>(null);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [selectedIssue, setSelectedIssue] = useState<IssueItem | null>(null);
    const [formMode, setFormMode] = useState<"create" | "edit">("create");
    const [formData, setFormData] = useState(INITIAL_FORM_DATA);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formNotification, setFormNotification] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

    // Auto-hide form notification after 3 seconds
    useEffect(() => {
        if (formNotification) {
            const timer = setTimeout(() => {
                setFormNotification(null);
            }, 2000);
            return () => clearTimeout(timer);
        }
    }, [formNotification]);


    useEffect(() => {
        const initializeProject = async () => {
            try {
                const [res, usersRes, laboursRes] = await Promise.all([
                    projectService.getProjects(100, 0),
                    userService.getAllUsers(100, 0).catch(() => []),
                    labourService.getLabours(undefined, { limit: 500 }).catch(() => ({ items: [] }))
                ]);
                const projectsList = Array.isArray(res) ? res : (res.items || res.data || []);
                setProjects(projectsList);

                const usersList = Array.isArray(usersRes) ? usersRes : ((usersRes as any)?.items || (usersRes as any)?.data || (usersRes as any)?.users || []);
                const map: Record<number, string> = {};
                const nextInactiveIds = new Set<number>();
                const nextInactiveNames = new Set<string>();

                usersList.forEach((u: any) => {
                    const uid = Number(u.user_id ?? u.id);
                    const fullName = String(
                        u.full_name || u.name || (u.first_name ? `${u.first_name} ${u.last_name || ""}`.trim() : "") || u.username || ""
                    ).trim();
                    if (uid && fullName) map[uid] = fullName;
                    if (uid && isInactiveLabour(u)) {
                        nextInactiveIds.add(uid);
                    }
                });

                const laboursList = Array.isArray(laboursRes) ? laboursRes : ((laboursRes as any)?.items || (laboursRes as any)?.data || []);
                laboursList.forEach((l: any) => {
                    if (isInactiveLabour(l)) {
                        const uid = Number(l.user_id || 0);
                        const normName = String(l.labour_name || l.name || l.full_name || "").toLowerCase().trim();
                        if (uid > 0) nextInactiveIds.add(uid);
                        if (normName) nextInactiveNames.add(normName);
                    }
                });

                setUsersMap(map);
                setInactiveUserIds(nextInactiveIds);
                setInactiveLabourNames(nextInactiveNames);
            } catch (err) {
                console.error("Failed to fetch projects list", err);
            }
        };
        setFormData(prev => ({ ...prev, project_id: projectId || 0 }));
        initializeProject();
    }, [projectId]);

    useEffect(() => {
        const projectIdToFetch = selectedIssue?.project_id || formData.project_id;
        if (projectIdToFetch) {
            Promise.all([
                projectService.getProjectMembers(projectIdToFetch).catch(() => []),
                labourService.getLabours(projectIdToFetch, { limit: 500 }).catch(() => ({ items: [] }))
            ]).then(([membersRes, projLaboursRes]) => {
                const members = Array.isArray(membersRes) ? membersRes : ((membersRes as any)?.items || []);
                setProjectMembers(members);

                const projLabours = Array.isArray(projLaboursRes) ? projLaboursRes : ((projLaboursRes as any)?.items || (projLaboursRes as any)?.data || []);
                if (projLabours.length > 0) {
                    const addIds: number[] = [];
                    const addNames: string[] = [];
                    projLabours.forEach((l: any) => {
                        if (isInactiveLabour(l)) {
                            const uid = Number(l.user_id || 0);
                            const normName = String(l.labour_name || l.name || l.full_name || "").toLowerCase().trim();
                            if (uid > 0) addIds.push(uid);
                            if (normName) addNames.push(normName);
                        }
                    });
                    if (addIds.length > 0) {
                        setInactiveUserIds(prev => {
                            const next = new Set(prev);
                            addIds.forEach(id => next.add(id));
                            return next;
                        });
                    }
                    if (addNames.length > 0) {
                        setInactiveLabourNames(prev => {
                            const next = new Set(prev);
                            addNames.forEach(n => next.add(n));
                            return next;
                        });
                    }
                }
            });
        } else {
            setProjectMembers([]);
        }
    }, [formData.project_id, selectedIssue?.project_id]);

    const activeAssignableMembers = useMemo(() => {
        return projectMembers.filter((member: any) => {
            if (!member) return false;
            if (isInactiveLabour(member)) return false;
            if (member.user && isInactiveLabour(member.user)) return false;
            if (member.labour && isInactiveLabour(member.labour)) return false;

            const uid = Number(member.user?.id || member.user_id || member.id || 0);
            if (uid > 0 && inactiveUserIds.has(uid)) return false;

            const memberRole = String(
                member.role?.name || member.role_name || member.role || member.user?.role || ""
            ).toLowerCase().trim();
            const memberName = String(
                member.user?.full_name || member.full_name || member.name || member.username || ""
            ).toLowerCase().trim();
            if (
                memberName &&
                inactiveLabourNames.has(memberName) &&
                (!memberRole || memberRole.includes("labour"))
            ) {
                return false;
            }
            return true;
        });
    }, [projectMembers, inactiveUserIds, inactiveLabourNames]);

    const openExportModal = (type: 'pdf' | 'excel') => {
        if (!projectId) {
            toast.error("Please select a project first.");
            return;
        }
        setIssueFilterFormat(type === 'pdf' ? "PDF" : "Excel");
        setIsIssueFilterOpen(true);
    };

    const handleIssueFilterConfirm = async (filters: IssueFilterSelection) => {
        setIsIssueFilterOpen(false);
        setIsExporting(true);
        const t = toast.loading(`Generating ${issueFilterFormat}...`);
        try {
            if (issueFilterFormat === 'PDF') {
                const projName = projects.find(p => Number(p.id) === Number(projectId))?.name ||
                    projects.find(p => Number(p.id) === Number(projectId))?.project_name ||
                    `Project #${projectId}`;
                const doc = generateIssueReportPDF({
                    issues: issueData,
                    projectName: projName,
                    filters,
                    members: projectMembers
                });
                doc.save('executive_site_issue_report.pdf');
            } else {
                const blob = await reportService.exportIssuesExcel(projectId!, filters);
                const url = URL.createObjectURL(new Blob([blob], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
                const link = document.createElement('a');
                link.href = url;
                link.setAttribute('download', 'issue_report.xlsx');
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
            }
            toast.success("Download started", { id: t });
        } catch (e) {
            toast.error("Export failed", { id: t });
        } finally {
            setIsExporting(false);
        }
    };

    const fetchIssues = useCallback(async () => {
        if (!projectId) return;
        setIsLoading(true);
        try {
            const response = await issueService.getIssues({
                project_id: projectId,
                status: statusFilter,
                priority: priorityFilter,
                category: categoryFilter === "All" ? undefined : categoryFilter,
                search: searchTerm,
                limit: 1000
            });
            const allItems = response.items || [];
            // Fallback frontend filter in case backend doesn't filter properly
            const projectItems = allItems.filter(i => !projectId || i.project_id === projectId);
            setIssueData(projectItems);
        } catch (error) {
            console.error("Fetch Issues Failure:", error);
            toast.error("Failed to sync project constraints");
        } finally {
            setIsLoading(false);
        }
    }, [projectId, statusFilter, priorityFilter, categoryFilter, searchTerm]);

    useEffect(() => {
        fetchIssues();
    }, [fetchIssues]);

    // Auto-hide form notification after 3 seconds
    useEffect(() => {
        if (formNotification) {
            const timer = setTimeout(() => {
                setFormNotification(null);
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [formNotification]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        if (errors[name]) {
            if (name === "title") {
                const len = value.trim().length;
                setErrors(prev => ({
                    ...prev,
                    title: len === 0 ? "Title is required" : len < 3 ? "Title must be at least 3 characters" : ""
                }));
            } else if (name === "description") {
                const len = value.trim().length;
                setErrors(prev => ({
                    ...prev,
                    description: len > 0 && len < 3 ? "Description must be at least 3 characters" : ""
                }));
            } else {
                setErrors(prev => ({ ...prev, [name]: "" }));
            }
        }
    };

    const handleDeleteClick = (id: number) => {
        setIssueToDelete(id);
        setIsDeleteModalOpen(true);
    };

    const handleDeleteConfirm = async () => {
        if (!issueToDelete) return;
        setIsDeleting(true);
        try {
            await issueService.deleteIssue(issueToDelete);
            toast.success("Issue deleted successfully");
            setIsDeleteModalOpen(false);
            setIssueToDelete(null);
            fetchIssues();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Failed to delete issue");
        } finally {
            setIsDeleting(false);
        }
    };

    const handleOpenEdit = (issue: IssueItem) => {
        setEditingIssueId(issue.id);
        setFormMode("edit");
        setFormData({
            project_id: issue.project_id || projectId || 0,
            title: issue.title || "",
            category: issue.category || "Material",
            description: issue.description || "",
            reported_date: issue.reported_date || new Date().toISOString().split("T")[0],
            priority: issue.priority || "Medium",
            assigned_to: (issue as any).assigned_to || "",
            status: issue.status || "Open",
            resolution: issue.resolution || "",
        });
        setErrors({});
        setFormNotification(null);
        setIsFormModalOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormNotification(null);

        const missingFields: string[] = [];
        const newErrors: Record<string, string> = {};

        if (!formData.project_id) {
            newErrors.project_id = "Project is required";
            missingFields.push("Project");
        }
        const trimmedTitle = formData.title.trim();
        if (!trimmedTitle) {
            newErrors.title = "Title is required";
            missingFields.push("Title");
        } else if (trimmedTitle.length < 3) {
            newErrors.title = "Title must be at least 3 characters";
        }
        const trimmedDescription = formData.description.trim();
        if (trimmedDescription && trimmedDescription.length < 3) {
            newErrors.description = "Description must be at least 3 characters";
        }
        if (!formData.category) {
            newErrors.category = "Category is required";
            missingFields.push("Category");
        }
        if (!formData.priority) {
            newErrors.priority = "Priority is required";
            missingFields.push("Priority");
        }
        if (!formData.reported_date) {
            newErrors.reported_date = "Reported Date is required";
            missingFields.push("Reported Date");
        }
        if (!formData.assigned_to) {
            newErrors.assigned_to = "Assigned To is required";
            missingFields.push("Assigned To");
        }

        setErrors(newErrors);

        if (Object.keys(newErrors).length > 0) {
            const messages: string[] = [];
            if (missingFields.length > 0) {
                messages.push(`Mandatory fields required: ${missingFields.join(", ")}`);
            }
            if (newErrors.title && trimmedTitle && trimmedTitle.length < 3) {
                messages.push(newErrors.title);
            }
            if (newErrors.description) {
                messages.push(newErrors.description);
            }
            const errorMsg = messages.join(" • ");
            setFormNotification({ type: 'error', message: errorMsg });
            toast.error(errorMsg, { id: 'validation' });
            return;
        }

        setIsSubmitting(true);
        try {
            if (formMode === "create") {
                await issueService.createIssue({
                    ...formData,
                    project_id: Number(formData.project_id),
                    assigned_to: Number(formData.assigned_to),
                } as any);
                setFormNotification({ type: 'success', message: 'Issue logged successfully!' });
                toast.success("Issue logged successfully!");
            } else if (formMode === "edit" && editingIssueId) {
                const updatePayload: any = {
                    title: formData.title,
                    category: formData.category,
                    description: formData.description,
                    priority: formData.priority,
                    status: formData.status,
                    resolution: formData.resolution || null,
                    reported_date: formData.reported_date
                };
                if (formData.assigned_to) {
                    updatePayload.assigned_to = Number(formData.assigned_to) || undefined;
                }
                await issueService.updateIssue(editingIssueId, updatePayload);
                setFormNotification({ type: 'success', message: 'Issue updated successfully!' });
                toast.success("Issue updated successfully!");
            }
            setIsFormModalOpen(false);
            setFormNotification(null);
            fetchIssues();
        } catch (error: any) {
            let msgStr = "Failed to save issue. Please try again.";
            const detail = error?.response?.data?.detail;
            if (detail) {
                if (typeof detail === 'string') {
                    msgStr = detail;
                } else if (Array.isArray(detail)) {
                    msgStr = detail.map((e: any) => e.msg).join(", ");
                } else {
                    msgStr = JSON.stringify(detail);
                }
            } else if (error?.response?.data?.message) {
                msgStr = error.response.data.message;
            } else if (error?.message) {
                msgStr = error.message;
            }
            const errMsg = msgStr.startsWith("Error:") ? msgStr : `Error: ${msgStr}`;
            setFormNotification({ type: 'error', message: errMsg });
            toast.error(errMsg);
        } finally {
            setIsSubmitting(false);
        }
    };

    const filteredIssues = useMemo(() => {
        let data = issueData;

        // Apply StatCard Filter
        if (activeStatFilter === "Pending") {
            data = data.filter(i => i.status === "Open" || i.status === "In Progress");
        } else if (activeStatFilter === "High") {
            data = data.filter(i => i.priority === "High" || i.priority === "Critical");
        } else if (activeStatFilter === "Resolved") {
            data = data.filter(i => i.status === "Closed" || i.status === "Resolved");
        }

        return data.filter(i => {
            const matchesSearch = i.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                i.description.toLowerCase().includes(searchTerm.toLowerCase());
            const matchesStatus = statusFilter === "All" || i.status === statusFilter;
            const matchesPriority = priorityFilter === "All" || i.priority === priorityFilter;
            const matchesCategory = categoryFilter === "All" || i.category === categoryFilter;
            return matchesSearch && matchesStatus && matchesPriority && matchesCategory;
        });
    }, [issueData, searchTerm, statusFilter, priorityFilter, categoryFilter, activeStatFilter]);

    useEffect(() => {
        setCurrentPage(1);
    }, [searchTerm, statusFilter, priorityFilter, categoryFilter, activeStatFilter]);

    const paginatedIssues = filteredIssues.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    const stats = {
        total: issueData.length,
        open: issueData.filter(i => i.status === "Open" || i.status === "In Progress").length,
        high: issueData.filter(i => i.priority === "High" || i.priority === "Critical").length,
        closed: issueData.filter(i => i.status === "Closed" || i.status === "Resolved").length,
    };

    const resolveProjectName = (pId?: number | null, fallbackName?: string | null) => {
        if (fallbackName && String(fallbackName).trim()) return String(fallbackName);
        if (!pId) return "N/A";
        const found = projects.find((p) => Number(p.id || p.project_id) === Number(pId));
        return found ? (found.project_name || found.name || `Project #${pId}`) : `Project #${pId}`;
    };

    const resolveAssignedUserName = (assignedId?: number | null, fallbackName?: string | null) => {
        if (fallbackName && String(fallbackName).trim()) return String(fallbackName);
        if (!assignedId) return "Unassigned";
        const member = projectMembers.find(
            (m: any) => Number(m.user?.id || m.user_id || m.id) === Number(assignedId)
        );
        if (member) {
            return member.user?.full_name || member.full_name || member.name || member.username || `User #${assignedId}`;
        }
        if (usersMap[Number(assignedId)]) return usersMap[Number(assignedId)];
        return `User #${assignedId}`;
    };

    const renderIssueCategoryIcon = (category?: string) => {
        const normalized = String(category || "").toLowerCase().trim();
        if (normalized === "material") return <Package className="w-10 h-10 text-white" />;
        if (normalized === "safety") return <ShieldAlert className="w-10 h-10 text-white" />;
        if (normalized === "delay") return <Clock className="w-10 h-10 text-white" />;
        return <AlertTriangle className="w-10 h-10 text-white" />;
    };

    const labelClasses = "block text-sm font-semibold text-slate-700 mb-1.5 ml-1 font-inter";
    const inputClasses = (error?: string) => `
        w-full px-4 py-2.5 bg-slate-50 border 
        ${error ? 'border-rose-300 focus:ring-rose-200' : 'border-slate-200 focus:ring-primary/20 focus:border-primary'} 
        rounded-xl text-sm font-bold outline-none transition-all placeholder:text-slate-400 font-inter
    `;

    return (
        <>
            <Navbar title="Issue Tracker" breadcrumb={["Engineer", "Site Constraints", "Issue Log"]} />

            <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
                {/* ── Header ──────────────────────────────────────────────── */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                    <div>
                        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                            Constraint Management Vault
                        </h1>
                        <p className="text-slate-500 text-sm">
                            Identify, track, and resolve site impediments to ensure project flow.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button onClick={() => openExportModal('pdf')} disabled={isExporting} className="flex items-center gap-2 px-4 py-2 bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-50 rounded-xl text-sm font-bold transition-all border border-rose-100 shadow-sm">
                            <FileDown className="w-4 h-4" /> PDF Report
                        </button>
                        <button onClick={() => openExportModal('excel')} disabled={isExporting} className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 disabled:opacity-50 rounded-xl text-sm font-bold transition-all border border-emerald-100 shadow-sm">
                            <FileText className="w-4 h-4" /> Excel Sheet
                        </button>
                        <button
                            onClick={() => {
                                setEditingIssueId(null);
                                setFormMode("create");
                                setFormData({ ...INITIAL_FORM_DATA, project_id: projectId || 0 });
                                setErrors({});
                                setIsFormModalOpen(true);
                            }}
                            className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all"
                        >
                            Log Issue
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                    {[
                        {
                            title: "Total Logs",
                            value: stats.total.toString(),
                            sub: "Project Archive",
                            accent: "text-slate-800",
                            status: "All",
                        },
                        {
                            title: "Pending",
                            value: stats.open.toString(),
                            sub: "Action Required",
                            accent: "text-rose-500",
                            status: "Pending",
                        },
                        {
                            title: "High Priority",
                            value: stats.high.toString(),
                            sub: "Critical Impact",
                            accent: "text-amber-500",
                            status: "High",
                        },
                        {
                            title: "Resolved",
                            value: stats.closed.toString(),
                            sub: "Resolution Rate",
                            accent: "text-emerald-500",
                            status: "Resolved",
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

                {/* â”€â”€ Registry Container â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6 font-inter flex-1 flex flex-col min-h-0">
                    <div className="p-4 border-b border-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white font-inter">
                        <div className="relative w-full lg:w-auto flex-1 max-w-md font-inter">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                                <Search className="w-4 h-4" />
                            </span>
                            <input
                                type="text"
                                placeholder="Search by title or description..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 font-inter"
                            />
                        </div>
                        <div className="flex flex-col sm:flex-row flex-wrap items-center gap-3 w-full lg:w-auto font-inter">
                            <div className="flex items-center gap-2 font-inter">
                                <Filter className="w-4 h-4 text-slate-400" />
                                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-600 outline-none cursor-pointer shadow-sm font-inter">
                                    <option value="All">All Status</option>
                                    <option value="Open">Open</option>
                                    <option value="Closed">Closed</option>
                                </select>
                            </div>
                            <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-600 outline-none cursor-pointer shadow-sm font-inter">
                                <option value="All">All Priority</option>
                                <option value="Critical">Critical</option>
                                <option value="High">High</option>
                                <option value="Medium">Medium</option>
                                <option value="Low">Low</option>
                            </select>
                            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-600 outline-none cursor-pointer shadow-sm font-inter">
                                <option value="All">All Categories</option>
                                <option value="Material">Material</option>
                                <option value="Safety">Safety</option>
                                <option value="Delay">Delay</option>
                            </select>
                            {activeStatFilter !== "All" && (
                                <button onClick={() => setActiveStatFilter("All")} className="p-2 text-slate-400 hover:text-rose-500 transition-colors font-inter">
                                    <RotateCcw className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="flex-1 overflow-auto scrollbar-thin scrollbar-thumb-slate-200 font-inter">
                        {isLoading ? (
                            <div className="p-20 text-center font-inter">
                                <div className="inline-block w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4 font-inter" />
                                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 font-inter">Syncing issue vault...</p>
                            </div>
                        ) : (
                            <table className="w-full text-left font-inter min-w-[1200px]">
                                <thead>
                                    <tr className="bg-slate-100 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider border-b border-slate-200 font-inter">
                                        <th className="px-6 py-4 font-inter">Title</th>
                                        <th className="px-6 py-4 font-inter">Category</th>
                                        <th className="px-6 py-4 font-inter">Project Name</th>
                                        <th className="px-6 py-4 font-inter">Assign To</th>
                                        <th className="px-6 py-4 font-inter">Status</th>
                                        <th className="px-6 py-4 font-inter">Priority</th>
                                        <th className="px-6 py-4 font-inter">Report Date</th>
                                        <th className="px-6 py-4 text-right font-inter">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50 font-inter">
                                    {paginatedIssues.length > 0 ? (
                                        paginatedIssues.map((issue) => (
                                            <tr key={issue.id} className="hover:bg-slate-50/50 transition-colors group font-inter">
                                                <td className="px-6 py-4 font-inter">
                                                    <span className="text-sm font-bold text-slate-800 font-inter">{issue.title}</span>
                                                </td>
                                                <td className="px-6 py-4 font-inter">
                                                    {(() => {
                                                        const rawCat = issue.category && String(issue.category).trim() !== "" && String(issue.category).trim().toLowerCase() !== "null"
                                                            ? String(issue.category).trim()
                                                            : "N/A";
                                                        return (
                                                            <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider font-inter ${rawCat === "N/A" ? "bg-slate-50 text-slate-400" : "bg-slate-100 text-slate-700"}`}>
                                                                {rawCat}
                                                            </span>
                                                        );
                                                    })()}
                                                </td>
                                                <td className="px-6 py-4 font-inter">
                                                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold whitespace-nowrap font-inter">
                                                        {resolveProjectName(issue.project_id, (issue as any).project_name)}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 font-inter">
                                                    <span className={`text-xs font-semibold whitespace-nowrap font-inter ${issue.assigned_to ? "text-slate-700" : "text-slate-400"}`}>
                                                        {resolveAssignedUserName(issue.assigned_to, (issue as any).assigned_to_name)}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 font-inter">
                                                    <span className={`px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest border font-inter ${STATUS_COLORS[issue.status] || 'bg-slate-50 text-slate-400 border-slate-100'}`}>
                                                        {issue.status}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 font-inter">
                                                    <span className={`px-2.5 py-1 rounded-lg text-[9px] font-bold uppercase tracking-widest border font-inter ${PRIORITY_COLORS[issue.priority]}`}>
                                                        {issue.priority}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 font-inter">
                                                    <span className="text-xs font-bold text-slate-700 font-inter">{issue.reported_date}</span>
                                                </td>
                                                <td className="px-6 py-4 text-right font-inter">
                                                    <div className="flex items-center justify-end gap-1.5 font-inter">
                                                        <button
                                                            onClick={() => handleOpenEdit(issue)}
                                                            className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-all font-inter"
                                                            title="Edit Issue"
                                                        >
                                                            <Edit2 className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteClick(issue.id)}
                                                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all font-inter"
                                                            title="Delete Issue"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={async () => {
                                                                const loadToast = toast.loading("Syncing constraint intelligence...");
                                                                try {
                                                                    const fullIssue = await issueService.getIssue(issue.id);
                                                                    setSelectedIssue(fullIssue);
                                                                    toast.success("Intelligence profile loaded!", { id: loadToast });
                                                                } catch (e) {
                                                                    toast.error("Failed to load constraint record", { id: loadToast });
                                                                }
                                                            }}
                                                            className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all font-inter"
                                                            title="View Details"
                                                        >
                                                            <Eye className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={8} className="px-6 py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px] font-inter">
                                                No site issues found in the project ledger matching the criteria.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Pagination */}
                    {!isLoading && (
                        <Pagination
                            currentPage={Math.max(0, currentPage - 1)}
                            totalItems={filteredIssues.length}
                            pageSize={itemsPerPage}
                            onPageChange={(page) => setCurrentPage(page + 1)}
                            label="Issues"
                        />
                    )}
                </div>
            </PageTransition>

            {/* â”€â”€ Detail Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
            <Modal
                isOpen={!!selectedIssue && !isFormModalOpen}
                onClose={() => setSelectedIssue(null)}
                title="Constraint Intelligence Insight"
                maxWidth="max-w-xl"
                footer={
                    <button
                        onClick={() => setSelectedIssue(null)}
                        className="w-full py-3.5 bg-primary hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 font-inter"
                    >
                        Close
                    </button>
                }
            >
                {selectedIssue && (
                    <div className="p-6 font-inter">
                        {/* ── Profile Style Header ────────────────── */}
                        <div className="bg-primary rounded-xl p-8 mb-8 text-white shadow-2xl relative overflow-hidden font-inter">
                            <div className="absolute top-0 right-0 w-40 h-40 bg-white/10 rounded-full -mr-20 -mt-20 blur-3xl" />
                            <div className="relative z-10 flex items-center gap-8 font-inter">
                                <div className="w-24 h-24 bg-white/20 backdrop-blur-xl rounded-xl flex items-center justify-center border border-white/20 shadow-inner font-inter relative shrink-0">
                                    {renderIssueCategoryIcon(selectedIssue.category)}
                                </div>
                                <div className="font-inter min-w-0 flex-1">
                                    <div className="flex items-center gap-3 mb-2 font-inter flex-wrap">
                                        <h3 className="text-xl sm:text-2xl font-bold tracking-tight font-inter break-words leading-snug" title={selectedIssue.title}>{selectedIssue.title}</h3>
                                        <span className={`px-2 py-0.5 rounded-lg text-[9px] font-bold uppercase tracking-widest shrink-0 ${selectedIssue.status === 'Closed' ? 'bg-emerald-500/20 text-emerald-100' : 'bg-amber-500/20 text-amber-100'}`}>
                                            {selectedIssue.status}
                                        </span>
                                    </div>
                                    <div className="px-4 py-1.5 bg-white/15 rounded-xl border border-white/10 inline-block font-inter shadow-sm">
                                        <span className="text-[9px] font-bold uppercase tracking-widest font-inter">PRIORITY: {selectedIssue.priority}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-8 px-2 mb-4 font-inter">
                            <div className="font-inter">
                                <div className="flex items-center gap-2 mb-6 font-inter">
                                    <div className="p-2 bg-blue-50 rounded-xl font-inter border border-blue-100 shadow-sm">
                                        <Briefcase className="w-4 h-4 text-primary" />
                                    </div>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] font-inter">Issue Parameters</p>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-6 font-inter">
                                    <div>
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Project</p>
                                        <p className="text-sm font-bold text-slate-800 uppercase tracking-widest break-words" title={resolveProjectName(selectedIssue.project_id, (selectedIssue as any).project_name)}>
                                            {resolveProjectName(selectedIssue.project_id, (selectedIssue as any).project_name)}
                                        </p>
                                    </div>
                                    <div><p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Category</p><p className="text-sm font-bold text-slate-800 uppercase tracking-widest">{selectedIssue.category}</p></div>
                                    <div><p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Priority</p><p className="text-sm font-bold text-rose-500 uppercase tracking-widest">{selectedIssue.priority}</p></div>
                                    <div className="col-span-1 sm:col-span-3">
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-2 ml-1">Description</p>
                                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-xs font-medium text-slate-700 leading-relaxed shadow-inner whitespace-pre-wrap break-words max-h-40 overflow-y-auto custom-scrollbar">
                                            {selectedIssue.description && String(selectedIssue.description).trim() !== "" && String(selectedIssue.description).trim().toLowerCase() !== "null"
                                                ? selectedIssue.description
                                                : "—"}
                                        </div>
                                    </div>
                                    <div className="col-span-1 sm:col-span-3">
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Assigned To</p>
                                        <p className="text-sm font-bold text-slate-800">
                                            {resolveAssignedUserName(selectedIssue.assigned_to, (selectedIssue as any).assigned_to_name)}
                                        </p>
                                    </div>
                                    <div className="col-span-1 sm:col-span-3">
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-2 ml-1">Resolution</p>
                                        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 text-xs font-medium text-slate-700 leading-relaxed shadow-inner whitespace-pre-wrap break-words max-h-48 overflow-y-auto custom-scrollbar">
                                            {selectedIssue.resolution && String(selectedIssue.resolution).trim() !== "" && String(selectedIssue.resolution).trim().toLowerCase() !== "null"
                                                ? selectedIssue.resolution
                                                : "Pending"}
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="font-inter">
                                <div className="flex items-center gap-2 mb-4 font-inter">
                                    <div className="p-2 bg-blue-50 rounded-xl border border-blue-100 shadow-sm"><Activity className="w-4 h-4 text-primary" /></div>
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em]">Sequence Audit</p>
                                </div>
                                <div className="grid grid-cols-2 gap-6">
                                    <div><p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Reported</p><p className="text-sm font-bold text-slate-800">{selectedIssue.reported_date}</p></div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </Modal>

            {/* ─── Form Modal (DSR Style) ────────────────────────── */}
            <Modal
                isOpen={isFormModalOpen}
                onClose={() => { setIsFormModalOpen(false); setFormNotification(null); }}
                title={formMode === 'create' ? "Log Issue" : "Edit Issue"}
                maxWidth="max-w-4xl"
                footer={
                    <>
                        <button type="button" onClick={() => { setIsFormModalOpen(false); setFormNotification(null); }} disabled={isSubmitting} className="h-10 px-6 bg-white text-slate-700 border border-slate-200 rounded-xl text-sm font-bold hover:bg-slate-50 transition-all font-inter whitespace-nowrap inline-flex items-center justify-center disabled:opacity-50">
                            Cancel
                        </button>
                        <button form="issue-form" type="submit" disabled={isSubmitting} className={`h-10 px-8 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all font-inter whitespace-nowrap inline-flex items-center justify-center gap-2 ${isSubmitting ? 'opacity-70 cursor-not-allowed' : 'active:scale-95'}`}>
                            {isSubmitting ? "Saving..." : formMode === 'create' ? "Save Issue" : "Save Changes"}
                        </button>
                    </>
                }
            >
                <form id="issue-form" onSubmit={handleSubmit} noValidate className="space-y-5">
                    {/* Inline Notification Banner */}
                    {formNotification && (
                        <div className={`flex items-start gap-3 px-4 py-3 rounded-xl border text-sm font-semibold font-inter ${formNotification.type === 'error'
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            }`}>
                            <span className="text-lg leading-none mt-0.5">
                                {formNotification.type === 'error' ? '⚠️' : '✅'}
                            </span>
                            <span>{formNotification.message}</span>
                            <button
                                type="button"
                                onClick={() => setFormNotification(null)}
                                className="ml-auto text-current opacity-50 hover:opacity-100 transition-opacity text-lg leading-none"
                            >×</button>
                        </div>
                    )}
                    {/* Project */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
                        <div className="z-[66] relative">
                            <CustomSelect
                                label="Project"
                                required
                                searchable={false}
                                value={formData.project_id?.toString() || ""}
                                onChange={(val) => {
                                    setFormData(prev => ({ ...prev, project_id: Number(val) }));
                                    if (val && errors.project_id) setErrors(prev => ({ ...prev, project_id: "" }));
                                }}
                                options={projects.map((p: any) => ({
                                    id: (p.id || p.project_id).toString(),
                                    label: p.name || p.project_name || `Project #${p.id || p.project_id}`
                                }))}
                                placeholder="-- Select Project --"
                                error={!!errors.project_id}
                            />
                            {errors.project_id && <p className="mt-1 text-[10px] text-red-600 font-bold ml-1">{errors.project_id}</p>}
                        </div>
                    </div>

                    {/* Issue Details */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm">
                        <h3 className="text-sm font-bold text-slate-800 mb-4 border-b border-slate-50 pb-2">Issue Details</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="md:col-span-2">
                                <label className={labelClasses}>Title <span className="text-red-600">*</span></label>
                                <input name="title" minLength={3} value={formData.title} onChange={handleInputChange} placeholder="Enter issue title (min 3 characters)" className={inputClasses(errors.title)} />
                                {errors.title && <p className="mt-1 text-xs text-red-600 font-semibold ml-1">{errors.title}</p>}
                            </div>
                            <div className="z-[65] relative">
                                <CustomSelect
                                    label="Category"
                                    required
                                    searchable={false}
                                    placeholder="-- Select Category --"
                                    value={formData.category}
                                    onChange={(val) => handleInputChange({ target: { name: 'category', value: val } } as any)}
                                    options={[
                                        { id: 'Material', label: 'Material' },
                                        { id: 'Safety', label: 'Safety' },
                                        { id: 'Delay', label: 'Delay' }
                                    ]}
                                    error={!!errors.category}
                                />
                                {errors.category && <p className="mt-1 text-[10px] text-red-600 font-bold ml-1">{errors.category}</p>}
                            </div>
                            <div className="z-[64] relative">
                                <CustomSelect
                                    label="Priority"
                                    required
                                    searchable={false}
                                    placeholder="-- Select Priority --"
                                    value={formData.priority}
                                    onChange={(val) => handleInputChange({ target: { name: 'priority', value: val } } as any)}
                                    options={[
                                        { id: 'Low', label: 'Low' },
                                        { id: 'Medium', label: 'Medium' },
                                        { id: 'High', label: 'High' },
                                        { id: 'Critical', label: 'Critical' }
                                    ]}
                                    error={!!errors.priority}
                                />
                                {errors.priority && <p className="mt-1 text-[10px] text-red-600 font-bold ml-1">{errors.priority}</p>}
                            </div>
                            <div>
                                <label className={labelClasses}>Reported Date <span className="text-red-600">*</span></label>
                                <input name="reported_date" type="date" value={formData.reported_date} onChange={handleInputChange} className={inputClasses(errors.reported_date)} />
                                {errors.reported_date && <p className="mt-1 text-[10px] text-red-600 font-bold ml-1">{errors.reported_date}</p>}
                            </div>
                            <div className="z-[63] relative">
                                <CustomSelect
                                    label="Assigned To"
                                    required
                                    placement="bottom"
                                    searchable={false}
                                    value={formData.assigned_to?.toString() || ""}
                                    onChange={(val) => {
                                        setFormData(prev => ({ ...prev, assigned_to: val ? Number(val) : "" as any }));
                                        if (errors.assigned_to) setErrors(prev => ({ ...prev, assigned_to: "" }));
                                        if (formNotification) setFormNotification(null);
                                    }}
                                    options={[
                                        { id: '', label: '-- Unassigned --' },
                                        ...activeAssignableMembers.map((member: any) => ({
                                            id: (member.user?.id || member.user_id || member.id).toString(),
                                            label: member.user?.full_name || member.name || member.full_name || `User #${member.user?.id || member.user_id || member.id}`
                                        }))
                                    ]}
                                    error={!!errors.assigned_to}
                                />
                                {errors.assigned_to && <p className="mt-1 text-[10px] text-red-600 font-bold ml-1">{errors.assigned_to}</p>}
                            </div>
                            <div className="z-[62] relative">
                                <CustomSelect
                                    label="Status"
                                    required
                                    searchable={false}
                                    value={formData.status}
                                    onChange={(val) => handleInputChange({ target: { name: 'status', value: val } } as any)}
                                    options={[
                                        { id: 'Open', label: 'Open' },
                                        { id: 'In Progress', label: 'In Progress' },
                                        { id: 'Closed', label: 'Closed' }
                                    ]}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Description & Resolution */}
                    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm space-y-4">
                        <div>
                            <label className={labelClasses}>Description</label>
                            <textarea name="description" rows={3} value={formData.description} onChange={handleInputChange} placeholder="Enter detailed issue description..." className={`${inputClasses(errors.description)} resize-none`} />
                            {errors.description && <p className="mt-1 text-[10px] text-red-600 font-bold ml-1">{errors.description}</p>}
                        </div>

                        {formMode === 'edit' && (
                            <div>
                                <label className={labelClasses}>Resolution Details</label>
                                <textarea name="resolution" rows={3} value={formData.resolution || ""} onChange={handleInputChange} placeholder="Describe the resolution or actions taken..." className={`${inputClasses(errors.resolution)} resize-none`} />
                            </div>
                        )}
                    </div>
                </form>
            </Modal>
            <ConfirmModal
                isOpen={isDeleteModalOpen}
                onClose={() => {
                    setIsDeleteModalOpen(false);
                    setIssueToDelete(null);
                }}
                onConfirm={handleDeleteConfirm}
                title="Delete Issue"
                message="Are you sure you want to delete this issue? This action will permanently remove the record from the project ledger."
                confirmText="Delete"
                cancelText="Cancel"
                type="danger"
                isLoading={isDeleting}
            />

            <IssueFilterModal
                isOpen={isIssueFilterOpen}
                onClose={() => setIsIssueFilterOpen(false)}
                format={issueFilterFormat}
                onConfirm={handleIssueFilterConfirm}
            />
        </>
    );
};

export default IssueTrackerPage;
