import React, { useState, useEffect, useMemo } from 'react';
import Navbar from '../../components/common/Navbar';
import PageTransition from '../../components/common/PageTransition';
import toast from 'react-hot-toast';
import { formatApiDetail } from '../../utils/apiError';
import { useAuth } from '../../context/AuthContext';
import { useLabourProjectId } from '../../hooks/useLabourProjectId';
import { projectService } from '../../services/projectService';
import { taskRequestService } from '../../services/taskRequestService';
import type { TaskRequest } from '../../services/taskRequestService';
import { userService } from '../../services/userService';
import Modal from '../../components/common/Modal';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import Pagination from '../../components/common/Pagination';
import { safeSetItem, compressImageFile } from '../../utils/storageUtils';
import {
    ClipboardList,
    ChevronDown,
    Clock,
    CheckCircle2,
    AlertCircle,
    Loader2,
    Calendar,
    RefreshCw,
    Edit3,
    XCircle,
    Eye,
    Trash2,
    ImagePlus,
    X,
    Plus
} from 'lucide-react';

interface Project {
    id: number;
    name: string;
}

interface UserOption {
    id: number;
    name: string;
    role?: string;
}

const TaskRequestsPage: React.FC = () => {
    const { user } = useAuth();
    const { projectId: activeProjectId, projectName: activeProjectName, loading: isProjectLoading } = useLabourProjectId();

    const formatDate = (dateStr?: string) => {
        const date = dateStr ? new Date(dateStr) : new Date();
        if (isNaN(date.getTime())) return dateStr || '';
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = date.getFullYear();
        return `${day}-${month}-${year}`;
    };

    const formatImageUrl = (url?: string, requestId?: number, title?: string) => {
        if (!url) return '';
        if (url.startsWith('data:') || url.startsWith('blob:')) {
            return url;
        }

        // Check local storage caches
        try {
            if (requestId) {
                const cachedById = localStorage.getItem(`task_req_att_${requestId}`);
                if (cachedById) return cachedById;
            }
            if (title) {
                const cachedByTitle = localStorage.getItem(`task_req_att_title_${title}`);
                if (cachedByTitle) return cachedByTitle;
            }
            const cachedByName = localStorage.getItem(`task_req_att_name_${url}`);
            if (cachedByName) return cachedByName;
        } catch (_) { }

        if (url.startsWith('http://') || url.startsWith('https://')) {
            return url;
        }

        // Resolve backend URL
        let baseUrl = import.meta.env.VITE_API_URL || '';
        try {
            const parsed = new URL(baseUrl, window.location.origin);
            baseUrl = parsed.origin;
        } catch {
            baseUrl = baseUrl.replace(/\/api\/v1\/?$/, '');
        }

        let cleanPath = url;
        if (!cleanPath.startsWith('/') && !cleanPath.startsWith('uploads/') && !cleanPath.startsWith('static/')) {
            cleanPath = `/uploads/${cleanPath}`;
        } else if (!cleanPath.startsWith('/')) {
            cleanPath = `/${cleanPath}`;
        }

        return `${baseUrl}${cleanPath}`;
    };

    const [title, setTitle] = useState('');
    const [project, setProject] = useState('');
    const [category, setCategory] = useState('New Task');
    const [priority, setPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
    const [description, setDescription] = useState('');
    const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
    const [attachmentUrl, setAttachmentUrl] = useState('');
    const [attachmentFileName, setAttachmentFileName] = useState('');
    const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null);
    const [assignedTo, setAssignedTo] = useState(0);
    const [usersList, setUsersList] = useState<UserOption[]>([]);
    const [loadingUsers, setLoadingUsers] = useState(false);

    const [projects, setProjects] = useState<Project[]>([]);
    const [loadingProjects, setLoadingProjects] = useState(true);

    // List State
    const [requests, setRequests] = useState<TaskRequest[]>([]);
    const [isLoadingRequests, setIsLoadingRequests] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isFormModalOpen, setIsFormModalOpen] = useState(false);
    const [editingRequest, setEditingRequest] = useState<TaskRequest | null>(null);
    const [viewingRequest, setViewingRequest] = useState<TaskRequest | null>(null);
    const [previewImage, setPreviewImage] = useState<string | null>(null);
    const [deleteRequestId, setDeleteRequestId] = useState<number | null>(null);

    // Pagination State (0-indexed)
    const [currentPage, setCurrentPage] = useState(0);
    const [pageSize, setPageSize] = useState(10);

    const currentPid = activeProjectId || (project ? Number(project) : null);

    const filteredRequests = useMemo(() => {
        if (!currentPid) return requests;
        return requests.filter(r => {
            if (r.project_id == null) return false;
            return Number(r.project_id) === Number(currentPid);
        });
    }, [requests, currentPid]);

    const stats = useMemo(() => {
        const total = filteredRequests.length;
        const pending = filteredRequests.filter(r => (r.status || 'Pending').toLowerCase() === 'pending').length;
        const rejected = filteredRequests.filter(r => (r.status || '').toLowerCase() === 'rejected').length;
        const approval = filteredRequests.filter(r => {
            const s = (r.status || '').toLowerCase();
            return s === 'approved' || s.includes('approv');
        }).length;
        return { total, pending, rejected, approval };
    }, [filteredRequests]);

    const paginatedRequests = useMemo(() => {
        const start = currentPage * pageSize;
        return filteredRequests.slice(start, start + pageSize);
    }, [filteredRequests, currentPage, pageSize]);

    useEffect(() => {
        const maxPage = Math.max(0, Math.ceil(filteredRequests.length / pageSize) - 1);
        if (currentPage > maxPage) {
            setCurrentPage(maxPage);
        }
    }, [filteredRequests.length, pageSize, currentPage]);

    const fetchRequests = React.useCallback(async () => {
        setIsLoadingRequests(true);
        try {
            const data = await taskRequestService.getRequests(activeProjectId || undefined);
            setRequests(data);
        } catch (err) {
            console.error('Failed to fetch requests:', err);
            toast.error("Could not load active requests");
        } finally {
            setIsLoadingRequests(false);
        }
    }, [activeProjectId]);

    useEffect(() => {
        const fetchProjects = async () => {
            if (!user) return;
            setLoadingProjects(true);
            try {
                let resolvedProjects: Project[] = [];

                if (activeProjectId) {
                    let resolvedName = activeProjectName || user.project_name || '';
                    if (!resolvedName || resolvedName === 'Default Project') {
                        try {
                            const res = await projectService.getProjects(100, 0);
                            const items = Array.isArray(res) ? res : (res?.items || res?.data || []);
                            const found = items.find((p: any) => Number(p.id || p.project_id) === Number(activeProjectId));
                            if (found) {
                                resolvedName = found.project_name || found.name || `Project ${activeProjectId}`;
                            }
                        } catch (_) { }
                    }
                    if (!resolvedName) resolvedName = `Project ${activeProjectId}`;
                    resolvedProjects = [{ id: Number(activeProjectId), name: resolvedName }];
                    setProject(String(activeProjectId));
                } else if (user.project_id) {
                    const pid = Number(user.project_id);
                    const pName = user.project_name || `Project ${pid}`;
                    resolvedProjects = [{ id: pid, name: pName }];
                    setProject(String(pid));
                } else {
                    // Fallback to user project list from API if no current project is assigned
                    const res = await projectService.getProjects(100, 0);
                    const items = Array.isArray(res) ? res : (res?.items || res?.data || []);
                    resolvedProjects = items.map((p: any) => ({
                        id: p.id || p.project_id,
                        name: p.project_name || p.name || `Project ${p.id}`,
                    }));
                    if (resolvedProjects.length > 0) {
                        setProject(String(resolvedProjects[0].id));
                    }
                }

                setProjects(resolvedProjects);
            } catch (err) {
                console.error('Failed to load projects from API:', err);
                if (activeProjectId) {
                    setProjects([{ id: Number(activeProjectId), name: activeProjectName || user.project_name || `Project ${activeProjectId}` }]);
                    setProject(String(activeProjectId));
                } else if (user.project_id && user.project_name) {
                    setProjects([{ id: user.project_id, name: user.project_name }]);
                    setProject(String(user.project_id));
                }
            } finally {
                setLoadingProjects(false);
            }
        };

        if (!isProjectLoading) {
            fetchProjects();
        }
        fetchRequests();
    }, [user, fetchRequests, activeProjectId, activeProjectName, isProjectLoading]);

    useEffect(() => {
        if (activeProjectId) {
            setProject(String(activeProjectId));
        }
    }, [activeProjectId]);

    const loadAssignableMembers = React.useCallback(async (targetProjectId?: number | string | null) => {
        const pid = Number(targetProjectId || project || activeProjectId || (user as any)?.project_id);
        if (!pid || isNaN(pid)) return;

        setLoadingUsers(true);
        try {
            const memberMap = new Map<number, UserOption>();

            // 1. Fetch project members (GET /api/v1/projects/{projectId}/members)
            try {
                const memsRes = await projectService.getProjectMembers(pid);
                const mems = Array.isArray(memsRes) ? memsRes : (memsRes?.items || memsRes?.data || []);
                mems.forEach((m: any) => {
                    const u = m.user || m;
                    const uid = Number(u.id || u.user_id || m.user_id);
                    if (uid && !isNaN(uid)) {
                        memberMap.set(uid, {
                            id: uid,
                            name: u.full_name || u.name || u.username || `Member #${uid}`,
                            role: m.role || u.role || u.designation || 'Project Member'
                        });
                    }
                });
            } catch (err) {
                console.warn(`Failed to fetch project members for project ${pid}:`, err);
            }

            // 2. Fetch project details to include Manager & Site Engineer if not already present
            try {
                const proj = await projectService.getProjectById(pid);
                if (proj) {
                    if (proj.owner_id && !memberMap.has(Number(proj.owner_id))) {
                        memberMap.set(Number(proj.owner_id), {
                            id: Number(proj.owner_id),
                            name: proj.owner_name || `Manager (ID: ${proj.owner_id})`,
                            role: 'Project Manager'
                        });
                    }
                    if (proj.site_engineer_id && !memberMap.has(Number(proj.site_engineer_id))) {
                        memberMap.set(Number(proj.site_engineer_id), {
                            id: Number(proj.site_engineer_id),
                            name: proj.site_engineer_name || `Site Engineer (ID: ${proj.site_engineer_id})`,
                            role: 'Site Engineer'
                        });
                    }
                }
            } catch (_) { }

            // 3. Fallback: try userService.getAllUsers if allowed
            if (memberMap.size === 0) {
                try {
                    const res = await userService.getAllUsers(50, 0);
                    const list = Array.isArray(res) ? res : (res?.items || res?.data || []);
                    list.forEach((u: any) => {
                        const uid = Number(u.id || u.user_id);
                        if (uid && !memberMap.has(uid)) {
                            memberMap.set(uid, {
                                id: uid,
                                name: u.full_name || u.name || u.username || `User #${uid}`,
                                role: u.role || ''
                            });
                        }
                    });
                } catch (_) { }
            }

            const formatted = Array.from(memberMap.values());
            setUsersList(formatted);
        } catch (err) {
            console.error('Failed to load assignable members:', err);
        } finally {
            setLoadingUsers(false);
        }
    }, [project, activeProjectId, user]);

    useEffect(() => {
        loadAssignableMembers();
    }, [loadAssignableMembers]);

    useEffect(() => {
        if (project) {
            loadAssignableMembers(project);
        }
    }, [project, loadAssignableMembers]);

    useEffect(() => {
        if (isFormModalOpen) {
            loadAssignableMembers(project || activeProjectId);
        }
    }, [isFormModalOpen, project, activeProjectId, loadAssignableMembers]);

    const formatApiError = (err: any, fallback: string): string => {
        if (!err) return fallback;
        if (typeof err === 'string') return err;
        const detail = err?.response?.data?.detail || err?.response?.data?.message || err?.message;
        if (typeof detail === 'string') return detail;
        if (Array.isArray(detail)) {
            return detail
                .map((item: any) => {
                    if (typeof item === 'string') return item;
                    const loc = Array.isArray(item?.loc) ? item.loc.filter((l: any) => l !== 'body').join('.') : item?.loc;
                    const msg = item?.msg || item?.message || 'Field validation error';
                    if (loc) {
                        const formattedField = String(loc).replace(/_/g, ' ');
                        const capitalized = formattedField.charAt(0).toUpperCase() + formattedField.slice(1);
                        return `${capitalized}: ${msg}`;
                    }
                    return msg;
                })
                .filter(Boolean)
                .join('; ') || fallback;
        }
        if (detail && typeof detail === 'object') {
            try {
            return formatApiDetail(detail, fallback);
            } catch (_) {
                return fallback;
            }
        }
        return fallback;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim() || !description.trim() || !project || !priority) {
            toast.error("Please fill in all mandatory fields (Task Title, Project Name, Priority, Description)");
            return;
        }

        setIsSubmitting(true);
        try {
            const formData = new FormData();
            formData.append("project_id", String(project));
            formData.append("title", title.trim());
            formData.append("category", category || "New Task");
            formData.append("priority", priority || "Medium");

            if (description.trim()) {
                formData.append("description", description.trim());
            }

            if (assignedTo && Number(assignedTo) > 0) {
                formData.append("assigned_to", String(assignedTo));
            }

            if (attachmentFile) {
                formData.append("attachment", attachmentFile);
            }

            if (editingRequest) {
                formData.append("status", editingRequest.status || "Pending");
                // PUT /api/v1/projects/task-requests/{id} (multipart/form-data)
                await taskRequestService.updateRequest(editingRequest.id, formData);
                try {
                    if (attachmentUrl) {
                        safeSetItem(`task_req_att_${editingRequest.id}`, attachmentUrl);
                        safeSetItem(`task_req_att_title_${title.trim()}`, attachmentUrl);
                        if (attachmentFileName) safeSetItem(`task_req_att_name_${attachmentFileName}`, attachmentUrl);
                    }
                } catch (storageErr) {
                    console.warn("Storage caching warning:", storageErr);
                }
                toast.success("Task request updated successfully!");
            } else {
                // POST /api/v1/projects/task-requests (multipart/form-data)
                const res: any = await taskRequestService.createRequest(formData);
                const createdId = res?.id || res?.data?.id || res?.request_id;
                try {
                    if (attachmentUrl) {
                        if (createdId) safeSetItem(`task_req_att_${createdId}`, attachmentUrl);
                        safeSetItem(`task_req_att_title_${title.trim()}`, attachmentUrl);
                        if (attachmentFileName) safeSetItem(`task_req_att_name_${attachmentFileName}`, attachmentUrl);
                    }
                } catch (storageErr) {
                    console.warn("Storage caching warning:", storageErr);
                }
                const newReq: TaskRequest = {
                    id: createdId || Date.now(),
                    title: title.trim(),
                    description: description.trim(),
                    category: category || "New Task",
                    priority: priority || "Medium",
                    status: "Pending",
                    project_id: Number(project),
                    assigned_to: assignedTo ? Number(assignedTo) : undefined,
                    attachment_url: attachmentUrl || undefined,
                    created_at: new Date().toISOString()
                };
                setRequests(prev => [newReq, ...prev.filter(r => r.id !== newReq.id)]);
                toast.success("Task request saved successfully!");
            }
            setIsFormModalOpen(false);
            handleReset();
            fetchRequests(); // Refresh the list
        } catch (err: any) {
            const msg = formatApiError(err, editingRequest ? "Failed to update request" : "Failed to save task request");
            toast.error(msg);
            console.error("Task request submit error:", err?.response?.data ?? err);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleEdit = (req: TaskRequest) => {
        setEditingRequest(req);
        setTitle(req.title);
        setDescription(req.description);
        setCategory(req.category || 'New Task');
        setPriority((req.priority as any) || 'Medium');
        if (req.project_id) {
            setProject(String(req.project_id));
            setProjects(prev => {
                if (!prev.some(p => Number(p.id) === Number(req.project_id))) {
                    return [...prev, { id: Number(req.project_id), name: `Project ${req.project_id}` }];
                }
                return prev;
            });
        }
        setAttachmentUrl(req.attachment_url || '');
        setAttachmentFile(null);
        if (req.attachment_url) {
            setAttachmentPreview(formatImageUrl(req.attachment_url, req.id, req.title));
        } else {
            setAttachmentPreview(null);
        }
        setAttachmentFileName('');
        setAssignedTo(req.assigned_to || 0);

        setIsFormModalOpen(true);
    };

    const handleDelete = (id: number) => {
        setDeleteRequestId(id);
    };

    const confirmDelete = async () => {
        if (!deleteRequestId) return;
        try {
            await taskRequestService.deleteRequest(deleteRequestId);
            toast.success("Task request deleted successfully!");
            fetchRequests(); // Refresh the list
        } catch (err: any) {
            const msg = formatApiError(err, "Failed to delete request");
            toast.error(msg);
            console.error("Delete request error:", err);
        } finally {
            setDeleteRequestId(null);
        }
    };

    const handleReset = () => {
        setTitle('');
        setProject(projects.length > 0 ? String(projects[0].id) : '');
        setDescription('');
        setCategory('New Task');
        setPriority('Medium');
        setAttachmentFile(null);
        setAttachmentUrl('');
        setAttachmentFileName('');
        setAssignedTo(0);
        setAttachmentPreview(null);
        setEditingRequest(null);
    };

    return (
        <div className="min-h-screen bg-[#f8fafc]">
            <Navbar
                title="Task Requests"
                breadcrumb={['InfraPilot', 'Labour', 'Requests', 'Request a Task']}
            />
            <PageTransition className="p-3.5 sm:p-6 md:p-8 lg:p-12 font-inter pb-32 max-w-full overflow-x-hidden">
                <div className="max-w-[1600px] mx-auto space-y-8 sm:space-y-10">

                    {/* Header with side action button */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                            <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-800 tracking-tight">Request a Task</h1>
                            <p className="text-[10px] sm:text-[11px] font-black text-slate-400 uppercase tracking-[0.25em] sm:tracking-[0.3em]">
                                SUBMIT NEW TASK REQUIREMENTS TO YOUR ENGINEER
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                handleReset();
                                setIsFormModalOpen(true);
                            }}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 sm:px-7 py-3.5 sm:py-4 rounded-xl sm:rounded-2xl font-black text-xs uppercase tracking-[0.2em] flex items-center justify-center gap-3 shadow-lg shadow-indigo-500/25 transition-all active:scale-95 cursor-pointer w-full sm:w-auto shrink-0"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Request Task</span>
                        </button>
                    </div>

                    {/* Dashboard Cards: Total Tasks, Pending, Rejected, Approval */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
                        {/* Total Tasks */}
                        <div className="bg-white p-4 sm:p-7 rounded-2xl sm:rounded-[32px] border border-indigo-100/80 shadow-sm transition-all hover:shadow-md">
                            <div className="flex items-center justify-between mb-2 sm:mb-3">
                                <p className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Total Tasks</p>
                                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
                                    <ClipboardList className="w-4 h-4 sm:w-5 sm:h-5" />
                                </div>
                            </div>
                            <h3 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight mb-1">{stats.total}</h3>
                            <p className="text-[9px] sm:text-[10px] text-slate-400 font-bold uppercase tracking-wider sm:tracking-widest truncate">All submitted requisitions</p>
                        </div>

                        {/* Pending */}
                        <div className="bg-white p-4 sm:p-7 rounded-2xl sm:rounded-[32px] border border-amber-100/80 shadow-sm transition-all hover:shadow-md">
                            <div className="flex items-center justify-between mb-2 sm:mb-3">
                                <p className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Pending</p>
                                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600 shrink-0">
                                    <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
                                </div>
                            </div>
                            <h3 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight mb-1">{stats.pending}</h3>
                            <p className="text-[9px] sm:text-[10px] text-amber-500 font-bold uppercase tracking-wider sm:tracking-widest truncate">Awaiting review</p>
                        </div>

                        {/* Rejected */}
                        <div className="bg-white p-4 sm:p-7 rounded-2xl sm:rounded-[32px] border border-rose-100/80 shadow-sm transition-all hover:shadow-md">
                            <div className="flex items-center justify-between mb-2 sm:mb-3">
                                <p className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Rejected</p>
                                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-rose-50 flex items-center justify-center text-rose-600 shrink-0">
                                    <XCircle className="w-4 h-4 sm:w-5 sm:h-5" />
                                </div>
                            </div>
                            <h3 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight mb-1">{stats.rejected}</h3>
                            <p className="text-[9px] sm:text-[10px] text-rose-500 font-bold uppercase tracking-wider sm:tracking-widest truncate">Declined</p>
                        </div>

                        {/* Approval */}
                        <div className="bg-white p-4 sm:p-7 rounded-2xl sm:rounded-[32px] border border-emerald-100/80 shadow-sm transition-all hover:shadow-md">
                            <div className="flex items-center justify-between mb-2 sm:mb-3">
                                <p className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Approval</p>
                                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600 shrink-0">
                                    <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
                                </div>
                            </div>
                            <h3 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight mb-1">{stats.approval}</h3>
                            <p className="text-[9px] sm:text-[10px] text-emerald-500 font-bold uppercase tracking-wider sm:tracking-widest truncate">Approved</p>
                        </div>
                    </div>

                    {/* Request Task Form Modal */}
                    <Modal
                        isOpen={isFormModalOpen}
                        onClose={() => {
                            setIsFormModalOpen(false);
                            handleReset();
                        }}
                        title={editingRequest ? "Edit Task Request" : "Request a Task"}
                        maxWidth="max-w-2xl"
                    >
                        <form onSubmit={handleSubmit} className="space-y-6 p-1">
                            {/* Form Header Info Banner */}
                            <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100 flex items-center gap-4">
                                <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                                    <ClipboardList className="w-5 h-5" />
                                </div>
                                <div>
                                    <h4 className="text-sm font-bold text-slate-800">
                                        {editingRequest ? `Updating Request #${editingRequest.id}` : 'Task Information'}
                                    </h4>
                                    <p className="text-xs text-slate-500">
                                        Provide the details of the task you need. Mandatory fields (<span className="text-rose-500 font-bold">*</span>) are required.
                                    </p>
                                </div>
                            </div>

                            {/* Task Title & Category */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div className="sm:col-span-2 space-y-1.5">
                                    <label className="text-[11px] font-black text-slate-700 uppercase tracking-widest pl-1">
                                        Task Title <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={title}
                                        onChange={(e) => setTitle(e.target.value)}
                                        placeholder="What needs to be done?"
                                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-500 focus:bg-white transition-all placeholder:text-slate-400"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-[11px] font-black text-slate-700 uppercase tracking-widest pl-1">
                                        Category
                                    </label>
                                    <div className="relative">
                                        <select
                                            value={category}
                                            onChange={(e) => setCategory(e.target.value)}
                                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 appearance-none cursor-pointer focus:outline-none focus:border-indigo-500 transition-all"
                                        >
                                            <option>New Task</option>
                                            <option>Support</option>
                                            <option>Repair</option>
                                            <option>Correction</option>
                                        </select>
                                        <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                                    </div>
                                </div>
                            </div>

                            {/* Project Name (Mandatory) */}
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black text-slate-700 uppercase tracking-widest pl-1">
                                    Project Name <span className="text-rose-500">*</span>
                                </label>
                                <div className="relative">
                                    <select
                                        required
                                        value={project}
                                        onChange={(e) => setProject(e.target.value)}
                                        disabled={loadingProjects}
                                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 appearance-none cursor-pointer focus:outline-none focus:border-indigo-500 transition-all disabled:opacity-60"
                                    >
                                        {loadingProjects ? (
                                            <option value="">Loading projects...</option>
                                        ) : projects.length === 0 ? (
                                            <option value="">No projects assigned</option>
                                        ) : (
                                            projects.map((p) => (
                                                <option key={p.id} value={String(p.id)}>{p.name}</option>
                                            ))
                                        )}
                                    </select>
                                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                                </div>
                            </div>

                            {/* Priority Selection (Mandatory) */}
                            <div className="space-y-2">
                                <label className="text-[11px] font-black text-slate-700 uppercase tracking-widest pl-1">
                                    Priority <span className="text-rose-500">*</span>
                                </label>
                                <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 gap-1">
                                    {(['Low', 'Medium', 'High'] as const).map(lvl => (
                                        <button
                                            key={lvl}
                                            type="button"
                                            onClick={() => setPriority(lvl)}
                                            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${priority === lvl
                                                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200'
                                                : 'text-slate-600 hover:bg-white'
                                                }`}
                                        >
                                            <div className={`w-2 h-2 rounded-full ${lvl === 'Low' ? 'bg-emerald-400' :
                                                lvl === 'Medium' ? 'bg-amber-400' : 'bg-rose-400'
                                                } ${priority === lvl ? 'bg-white' : ''}`} />
                                            {lvl}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Attachment and Assigned To Row */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                                <div className="space-y-1.5 flex flex-col">
                                    <label className="text-[11px] font-black text-slate-700 uppercase tracking-widest pl-1">
                                        Photo Attachment
                                    </label>
                                    <div className="relative h-11">
                                        {attachmentPreview ? (
                                            <div className="relative w-full h-full rounded-xl border border-indigo-300 overflow-hidden bg-slate-50 flex items-center px-3">
                                                <img src={attachmentPreview} alt="preview" className="w-7 h-7 rounded-lg object-cover mr-2 shrink-0" />
                                                <span className="text-xs font-bold text-slate-600 truncate flex-1">{attachmentFileName || "Photo selected"}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => { setAttachmentPreview(null); setAttachmentUrl(''); setAttachmentFile(null); setAttachmentFileName(''); }}
                                                    className="w-5 h-5 bg-white rounded-full shadow flex items-center justify-center text-rose-500 hover:bg-rose-50 cursor-pointer ml-1 shrink-0"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            </div>
                                        ) : (
                                            <label className="flex items-center justify-center gap-2 w-full h-full bg-slate-50 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/20 transition-all group px-4">
                                                <ImagePlus className="w-4 h-4 text-slate-400 group-hover:text-indigo-500 transition-colors" />
                                                <span className="text-xs font-bold text-slate-500 group-hover:text-indigo-600">Upload Photo</span>
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    className="hidden"
                                                    onChange={async (e) => {
                                                        const file = e.target.files?.[0];
                                                        if (!file) return;
                                                        setAttachmentFile(file);
                                                        setAttachmentFileName(file.name);
                                                        const preview = URL.createObjectURL(file);
                                                        setAttachmentPreview(preview);
                                                        try {
                                                            const compressed = await compressImageFile(file, 600, 600, 0.6);
                                                            setAttachmentUrl(compressed);
                                                            safeSetItem(`task_req_att_name_${file.name}`, compressed);
                                                        } catch (_) {
                                                            const reader = new FileReader();
                                                            reader.onload = () => {
                                                                const dataUrl = reader.result as string;
                                                                setAttachmentUrl(dataUrl);
                                                                safeSetItem(`task_req_att_name_${file.name}`, dataUrl);
                                                            };
                                                            reader.readAsDataURL(file);
                                                        }
                                                    }}
                                                />
                                            </label>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-1.5 flex flex-col">
                                    <label className="text-[11px] font-black text-slate-700 uppercase tracking-widest pl-1">
                                        Assigned To
                                    </label>
                                    <div className="relative h-11">
                                        <select
                                            value={assignedTo ? String(assignedTo) : ''}
                                            onChange={(e) => setAssignedTo(e.target.value ? Number(e.target.value) : 0)}
                                            className="w-full h-full px-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-500 focus:bg-white appearance-none cursor-pointer pr-10 transition-all"
                                        >
                                            <option value="">{loadingUsers ? "Loading assignees..." : "Select Assignee (Optional)"}</option>
                                            {usersList.map((u) => (
                                                <option key={u.id} value={String(u.id)}>
                                                    {u.name} {u.role ? `(${u.role})` : ''}
                                                </option>
                                            ))}
                                        </select>
                                        <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                                    </div>
                                </div>
                            </div>

                            {/* Detailed Description (Mandatory) */}
                            <div className="space-y-1.5">
                                <label className="text-[11px] font-black text-slate-700 uppercase tracking-widest pl-1">
                                    Detailed Description <span className="text-rose-500">*</span>
                                </label>
                                <div className="border border-slate-200 rounded-xl overflow-hidden focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100 transition-all bg-white">
                                    <textarea
                                        required
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value.slice(0, 1000))}
                                        placeholder="Provide more context about the task..."
                                        rows={4}
                                        className="w-full p-4 focus:outline-none text-slate-700 text-sm font-medium placeholder:text-slate-400 border-none bg-white resize-none"
                                    />
                                    <div className="p-2 px-4 bg-slate-50/50 flex justify-end border-t border-slate-100">
                                        <span className="text-[10px] font-bold text-slate-400 tabular-nums">{description.length}/1000</span>
                                    </div>
                                </div>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex gap-3 pt-3 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsFormModalOpen(false);
                                        handleReset();
                                    }}
                                    className="px-6 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-slate-200 transition-all cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black text-xs uppercase tracking-wider shadow-lg shadow-indigo-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {isSubmitting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            <span>Saving...</span>
                                        </>
                                    ) : (
                                        <span>Save</span>
                                    )}
                                </button>
                            </div>
                        </form>
                    </Modal>

                    {/* Active Requests List */}
                    <div className="space-y-6">
                        <div className="flex items-center justify-between px-1">
                            <div className="space-y-1">
                                <h2 className="text-2xl font-black text-slate-800 tracking-tight">Active Requests</h2>
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                    TRACK THE STATUS OF YOUR SUBMITTED REQUISITIONS
                                </p>
                            </div>
                            <button
                                onClick={fetchRequests}
                                className="p-3 bg-white border border-slate-100 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-slate-50 transition-all active:rotate-180 duration-500"
                            >
                                <RefreshCw className={`w-5 h-5 ${isLoadingRequests ? 'animate-spin' : ''}`} />
                            </button>
                        </div>

                        <div className="bg-white rounded-2xl sm:rounded-[32px] border border-slate-100 shadow-sm overflow-hidden min-h-[300px]">
                            {isLoadingRequests ? (
                                <div className="flex flex-col items-center justify-center py-20 sm:py-32 opacity-30">
                                    <Loader2 className="w-10 h-10 sm:w-12 sm:h-12 text-indigo-600 animate-spin mb-3" />
                                    <p className="text-xs font-black uppercase tracking-widest text-slate-400">Synchronizing Data...</p>
                                </div>
                            ) : filteredRequests.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-20 sm:py-32 px-4 opacity-40 text-center">
                                    <ClipboardList className="w-12 h-12 sm:w-16 sm:h-16 text-slate-300 mb-3" />
                                    <p className="text-xs font-black uppercase tracking-widest text-slate-500">No requests found</p>
                                    <p className="text-[11px] font-medium text-slate-400 mt-1 max-w-sm">Submit your first task request for this project using the Request Task button</p>
                                </div>
                            ) : (
                                <>
                                    {/* Mobile Cards View (< 768px) */}
                                    <div className="block md:hidden divide-y divide-slate-100">
                                        {paginatedRequests.map((req, idx) => {
                                            const p = (req.priority || '').toString().toUpperCase();
                                            const isHigh = p === 'HIGH';
                                            const isMedium = p === 'MEDIUM';
                                            const isApproved = req.status?.toLowerCase() === 'approved';
                                            const isRejected = req.status?.toLowerCase() === 'rejected';

                                            return (
                                                <div key={req.id || idx} className="p-4 hover:bg-slate-50/50 transition-colors space-y-3">
                                                    {/* Header: Status Pill + Priority & Category */}
                                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                                        <div className="flex items-center gap-2">
                                                            {isApproved ? (
                                                                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100/60">
                                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                                    <span className="text-[10px] font-black uppercase tracking-wider">{req.status || 'Approved'}</span>
                                                                </div>
                                                            ) : isRejected ? (
                                                                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-600 border border-rose-100/60">
                                                                    <AlertCircle className="w-3.5 h-3.5" />
                                                                    <span className="text-[10px] font-black uppercase tracking-wider">{req.status || 'Rejected'}</span>
                                                                </div>
                                                            ) : (
                                                                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-600 border border-amber-100/60">
                                                                    <Clock className="w-3.5 h-3.5" />
                                                                    <span className="text-[10px] font-black uppercase tracking-wider">{req.status || 'Pending'}</span>
                                                                </div>
                                                            )}
                                                            {req.category && (
                                                                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md text-[9px] font-black uppercase tracking-tight">
                                                                    {req.category}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${isHigh ? 'bg-rose-50 text-rose-600 border-rose-100' :
                                                            isMedium ? 'bg-amber-50 text-amber-600 border-amber-100' :
                                                                'bg-emerald-50 text-emerald-600 border-emerald-100'
                                                            }`}>
                                                            <div className={`w-1.5 h-1.5 rounded-full ${isHigh ? 'bg-rose-500' : isMedium ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                                                            <span>{req.priority || 'Normal'}</span>
                                                        </div>
                                                    </div>

                                                    {/* Title & Description */}
                                                    <div className="space-y-1">
                                                        <h4 className="text-sm font-bold text-slate-800 break-words leading-snug">
                                                            {req.title}
                                                        </h4>
                                                        {req.description && (
                                                            <p className="text-xs text-slate-600 font-medium leading-relaxed break-words line-clamp-3">
                                                                {req.description}
                                                            </p>
                                                        )}
                                                    </div>

                                                    {/* Meta: Attachment thumbnail & Date */}
                                                    <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                                                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                                                            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                            <span>{formatDate(req.created_at)}</span>
                                                        </div>

                                                        {req.attachment_url ? (() => {
                                                            const resolvedImg = formatImageUrl(req.attachment_url, req.id, req.title);
                                                            const fileName = req.attachment_url.split('/').pop()?.split('\\').pop() || 'Attachment';
                                                            return (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setPreviewImage(resolvedImg || req.attachment_url || null)}
                                                                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50/80 border border-indigo-100 text-indigo-700 hover:bg-indigo-100 transition-colors text-[10px] font-bold"
                                                                >
                                                                    <ImagePlus className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                                                                    <span className="truncate max-w-[120px]">{fileName}</span>
                                                                    <Eye className="w-3 h-3 text-indigo-400 shrink-0 ml-0.5" />
                                                                </button>
                                                            );
                                                        })() : (
                                                            <span className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">No Attachment</span>
                                                        )}
                                                    </div>

                                                    {/* Actions Toolbar */}
                                                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                                                        <button
                                                            onClick={() => setViewingRequest(req)}
                                                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50/50 hover:border-indigo-200 text-xs font-bold transition-all active:scale-95"
                                                            title="View Details"
                                                        >
                                                            <Eye className="w-3.5 h-3.5" />
                                                            <span>View</span>
                                                        </button>
                                                        <button
                                                            onClick={() => handleEdit(req)}
                                                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 hover:text-amber-600 hover:bg-amber-50/50 hover:border-amber-200 text-xs font-bold transition-all active:scale-95"
                                                            title="Edit Request"
                                                        >
                                                            <Edit3 className="w-3.5 h-3.5" />
                                                            <span>Edit</span>
                                                        </button>
                                                        <button
                                                            onClick={() => handleDelete(req.id)}
                                                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-600 hover:text-rose-600 hover:bg-rose-50/50 hover:border-rose-200 text-xs font-bold transition-all active:scale-95"
                                                            title="Delete Request"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                            <span>Delete</span>
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Desktop Table View (>= 768px) */}
                                    <div className="hidden md:block overflow-x-auto">
                                        <table className="w-full text-left border-collapse min-w-[850px]">
                                            <thead>
                                                <tr className="bg-slate-100 border-b border-slate-200">
                                                    <th className="px-5 py-4 text-xs font-bold text-slate-800 uppercase tracking-wider whitespace-nowrap">Title</th>
                                                    <th className="px-5 py-4 text-xs font-bold text-slate-800 uppercase tracking-wider whitespace-nowrap">Description</th>
                                                    <th className="px-5 py-4 text-xs font-bold text-slate-800 uppercase tracking-wider whitespace-nowrap">Category</th>
                                                    <th className="px-5 py-4 text-xs font-bold text-slate-800 uppercase tracking-wider whitespace-nowrap">Priority</th>
                                                    <th className="px-5 py-4 text-xs font-bold text-slate-800 uppercase tracking-wider whitespace-nowrap">Attachment</th>
                                                    <th className="px-5 py-4 text-xs font-bold text-slate-800 uppercase tracking-wider whitespace-nowrap">Date Submitted</th>
                                                    <th className="px-5 py-4 text-xs font-bold text-slate-800 uppercase tracking-wider whitespace-nowrap">Status</th>
                                                    <th className="px-5 py-4 text-xs font-bold text-slate-800 uppercase tracking-wider whitespace-nowrap text-right">Action</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-50">
                                                {paginatedRequests.map((req, idx) => (
                                                    <tr key={req.id || idx} className="hover:bg-slate-50/40 transition-colors group">
                                                        <td className="px-5 py-4">
                                                            <h4 className="text-sm font-bold text-slate-800 break-words">{req.title}</h4>
                                                        </td>
                                                        <td className="px-5 py-4">
                                                            <p className="text-sm text-slate-600 font-medium max-w-[200px] truncate" title={req.description}>
                                                                {req.description}
                                                            </p>
                                                        </td>
                                                        <td className="px-5 py-4">
                                                            <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-lg text-[9px] font-black uppercase tracking-tight w-fit inline-block">
                                                                {req.category}
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-4">
                                                            {(() => {
                                                                const p = (req.priority || '').toString().toUpperCase();
                                                                const isHigh = p === 'HIGH';
                                                                const isMedium = p === 'MEDIUM';
                                                                return (
                                                                    <div className={`flex items-center gap-2 text-[10px] font-black uppercase tracking-widest ${isHigh ? 'text-rose-500' : isMedium ? 'text-amber-500' : 'text-emerald-500'}`}>
                                                                        <div className={`w-1.5 h-1.5 rounded-full ${isHigh ? 'bg-rose-500' : isMedium ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                                                                        {req.priority}
                                                                    </div>
                                                                );
                                                            })()}
                                                        </td>
                                                        <td className="px-5 py-4">
                                                            {req.attachment_url ? (() => {
                                                                const resolvedImg = formatImageUrl(req.attachment_url, req.id, req.title);
                                                                const fileName = req.attachment_url.split('/').pop()?.split('\\').pop() || 'Attachment';
                                                                return (
                                                                    <div
                                                                        onClick={() => setPreviewImage(resolvedImg || req.attachment_url || null)}
                                                                        className="relative group/thumb w-10 h-10 rounded-xl border border-slate-200 overflow-hidden bg-slate-50 cursor-pointer shadow-sm hover:shadow-md transition-all flex items-center justify-center"
                                                                        title={`View ${fileName}`}
                                                                    >
                                                                        <img
                                                                            src={resolvedImg}
                                                                            alt={fileName}
                                                                            className="w-full h-full object-cover group-hover/thumb:scale-110 transition-transform"
                                                                            onError={(e) => {
                                                                                const target = e.target as HTMLElement;
                                                                                target.style.display = 'none';
                                                                                const parent = target.parentElement;
                                                                                if (parent) {
                                                                                    const fallback = parent.querySelector('.img-thumb-fallback') as HTMLElement;
                                                                                    if (fallback) fallback.style.display = 'flex';
                                                                                }
                                                                            }}
                                                                        />
                                                                        <div className="img-thumb-fallback hidden flex-col items-center justify-center text-slate-400 p-1 text-center">
                                                                            <ImagePlus className="w-4 h-4 text-indigo-400" />
                                                                        </div>
                                                                        <div className="absolute inset-0 bg-black/25 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center text-white">
                                                                            <Eye className="w-3.5 h-3.5" />
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })() : (
                                                                <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">No Attachment</span>
                                                            )}
                                                        </td>
                                                        <td className="px-5 py-4 whitespace-nowrap">
                                                            <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500 uppercase tracking-tight">
                                                                <Calendar className="w-3.5 h-3.5 text-slate-300" />
                                                                {formatDate(req.created_at)}
                                                            </div>
                                                        </td>
                                                        <td className="px-5 py-4 whitespace-nowrap">
                                                            <div className="flex items-center gap-2">
                                                                {req.status?.toLowerCase() === 'approved' ? (
                                                                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                                                ) : req.status?.toLowerCase() === 'rejected' ? (
                                                                    <AlertCircle className="w-4 h-4 text-rose-500" />
                                                                ) : (
                                                                    <Clock className="w-4 h-4 text-amber-500" />
                                                                )}
                                                                <span className="text-[10px] font-black text-slate-700 uppercase tracking-widest">
                                                                    {req.status || 'Pending'}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="px-5 py-4 text-right">
                                                            <div className="flex items-center justify-end gap-1">
                                                                <button
                                                                    onClick={() => setViewingRequest(req)}
                                                                    className="p-1.5 text-slate-400 hover:text-indigo-600 transition-colors"
                                                                    title="View Details"
                                                                >
                                                                    <Eye className="w-4 h-4" />
                                                                </button>
                                                                <button
                                                                    onClick={() => handleEdit(req)}
                                                                    className="p-1.5 text-slate-400 hover:text-amber-500 transition-colors"
                                                                    title="Edit Request"
                                                                >
                                                                    <Edit3 className="w-4 h-4" />
                                                                </button>
                                                                <button
                                                                    onClick={() => handleDelete(req.id)}
                                                                    className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors"
                                                                    title="Delete Request"
                                                                >
                                                                    <Trash2 className="w-4 h-4" />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            )}

                            {!isLoadingRequests && filteredRequests.length > 0 && (
                                <Pagination
                                    currentPage={currentPage}
                                    totalItems={filteredRequests.length}
                                    pageSize={pageSize}
                                    onPageChange={setCurrentPage}
                                    onPageSizeChange={setPageSize}
                                    label="requests"
                                />
                            )}
                        </div>
                    </div>
                </div>

                {/* View Request Details Modal */}
                <Modal
                    isOpen={viewingRequest !== null}
                    onClose={() => setViewingRequest(null)}
                    title="Task Request Details"
                    maxWidth="max-w-xl"
                >
                    {viewingRequest && (
                        <div className="space-y-6 p-2 font-inter text-slate-700">
                            <div>
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                    Task Title
                                </span>
                                <h3 className="text-xl font-bold text-slate-800">
                                    {viewingRequest.title}
                                </h3>
                            </div>

                            <div>
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                    Description
                                </span>
                                <p className="text-sm font-medium text-slate-600 bg-slate-50 p-4 rounded-xl whitespace-pre-line border border-slate-100">
                                    {viewingRequest.description}
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                        Category
                                    </span>
                                    <span className="px-3 py-1.5 bg-slate-100 text-slate-600 rounded-lg text-xs font-black uppercase tracking-wider inline-block">
                                        {viewingRequest.category}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                        Priority
                                    </span>
                                    {(() => {
                                        const p = (viewingRequest.priority || '').toString().toUpperCase();
                                        const isHigh = p === 'HIGH';
                                        const isMedium = p === 'MEDIUM';
                                        return (
                                            <span className={`inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest ${isHigh ? 'text-rose-500' : isMedium ? 'text-amber-500' : 'text-emerald-500'
                                                }`}>
                                                <span className={`w-2 h-2 rounded-full ${isHigh ? 'bg-rose-500' : isMedium ? 'bg-amber-500' : 'bg-emerald-500'
                                                    }`} />
                                                {viewingRequest.priority}
                                            </span>
                                        );
                                    })()}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                        Project Name
                                    </span>
                                    <span className="text-sm font-bold text-slate-800">
                                        {projects.find(project => Number(project.id) === Number(viewingRequest.project_id))?.name || 'Project name unavailable'}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                        Date Submitted
                                    </span>
                                    <span className="text-sm font-bold text-slate-800">
                                        {formatDate(viewingRequest.created_at)}
                                    </span>
                                </div>
                            </div>

                            <div>
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                    Status
                                </span>
                                <div className="flex items-center gap-2">
                                    {viewingRequest.status?.toLowerCase() === 'approved' ? (
                                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                    ) : viewingRequest.status?.toLowerCase() === 'rejected' ? (
                                        <AlertCircle className="w-4 h-4 text-rose-500" />
                                    ) : (
                                        <Clock className="w-4 h-4 text-amber-500" />
                                    )}
                                    <span className="text-xs font-black text-slate-700 uppercase tracking-widest">
                                        {viewingRequest.status || 'Pending'}
                                    </span>
                                </div>
                            </div>

                            {viewingRequest.assigned_to ? (
                                <div>
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                        Assigned To
                                    </span>
                                    <span className="text-sm font-bold text-slate-800">
                                        {usersList.find(u => u.id === Number(viewingRequest.assigned_to))?.name || `User ID: ${viewingRequest.assigned_to}`}
                                    </span>
                                </div>
                            ) : null}

                            {viewingRequest.attachment_url && (() => {
                                const resolvedModalImg = formatImageUrl(viewingRequest.attachment_url, viewingRequest.id, viewingRequest.title);
                                return (
                                    <div>
                                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">
                                            Attachment Preview
                                        </span>
                                        <div className="rounded-2xl border border-slate-100 overflow-hidden bg-slate-50 p-3 flex flex-col items-center justify-center">
                                            <img
                                                src={resolvedModalImg}
                                                alt="Attachment"
                                                className="max-h-56 rounded-xl object-contain shadow-sm cursor-pointer hover:scale-[1.02] transition-transform"
                                                onClick={() => setPreviewImage(resolvedModalImg)}
                                                onError={(e) => {
                                                    const target = e.target as HTMLElement;
                                                    target.style.display = 'none';
                                                    const parent = target.parentElement;
                                                    if (parent) {
                                                        const fallback = parent.querySelector('.img-modal-fallback') as HTMLElement;
                                                        if (fallback) fallback.style.display = 'flex';
                                                    }
                                                }}
                                            />
                                            <div className="img-modal-fallback hidden flex-col items-center justify-center p-6 text-center">
                                                <ImagePlus className="w-10 h-10 text-indigo-400 mb-2" />
                                                <p className="text-xs font-bold text-slate-700">{viewingRequest.attachment_url}</p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })()}

                            <div className="pt-4 border-t border-slate-100 flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => setViewingRequest(null)}
                                    className="px-6 py-3 bg-primary text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-blue-600 transition-all"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    )}
                </Modal>

                {/* Full Image Preview Modal */}
                <Modal
                    isOpen={previewImage !== null}
                    onClose={() => setPreviewImage(null)}
                    title="Attachment Image Preview"
                    maxWidth="max-w-3xl"
                >
                    {previewImage && (
                        <div className="p-4 flex flex-col items-center justify-center gap-4">
                            <div className="relative w-full min-h-[200px] max-h-[70vh] flex flex-col items-center justify-center overflow-hidden rounded-2xl bg-slate-50 border border-slate-100 p-3">
                                <img
                                    src={formatImageUrl(previewImage)}
                                    alt="Attachment Full Preview"
                                    className="max-h-[65vh] w-auto max-w-full rounded-xl object-contain shadow-lg"
                                    onError={(e) => {
                                        const target = e.target as HTMLElement;
                                        target.style.display = 'none';
                                        const parent = target.parentElement;
                                        if (parent) {
                                            const fallback = parent.querySelector('.full-img-fallback') as HTMLElement;
                                            if (fallback) fallback.style.display = 'flex';
                                        }
                                    }}
                                />
                                <div className="full-img-fallback hidden flex-col items-center justify-center p-10 text-center">
                                    <div className="w-16 h-16 rounded-2xl bg-indigo-50 flex items-center justify-center text-indigo-500 mb-3 shadow-sm">
                                        <ImagePlus className="w-8 h-8" />
                                    </div>
                                    <h4 className="text-sm font-bold text-slate-800 mb-1">
                                        Attachment: {previewImage.split('/').pop()?.split('\\').pop()}
                                    </h4>
                                    <p className="text-xs text-slate-400 font-medium max-w-md break-all">
                                        {previewImage}
                                    </p>
                                </div>
                            </div>
                            {(previewImage.startsWith('http') || previewImage.startsWith('data:') || previewImage.startsWith('blob:')) && (
                                <a
                                    href={formatImageUrl(previewImage)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-6 py-3 bg-indigo-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-indigo-700 transition-all flex items-center gap-2 shadow-md shadow-indigo-100"
                                >
                                    <Eye className="w-4 h-4" /> Open Full Image
                                </a>
                            )}
                        </div>
                    )}
                </Modal>

                {/* Delete Confirmation Modal */}
                <ConfirmationModal
                    isOpen={deleteRequestId !== null}
                    onClose={() => setDeleteRequestId(null)}
                    onConfirm={confirmDelete}
                    title="Delete Task Request"
                    message="Are you sure you want to delete this task request? This action cannot be undone and will permanently remove it from your records."
                    confirmLabel="Delete Request"
                    confirmClass="bg-rose-500 hover:bg-rose-600 shadow-rose-500/20"
                />
            </PageTransition>
        </div>
    );
};

export default TaskRequestsPage;
