import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../../components/common/Navbar';
import PageTransition from '../../components/common/PageTransition';
import {
    Search, Calendar,
    CheckCircle, Clock, XCircle, List, Grid,
    Eye,
    Play,
    Pause,
    Volume2,
    ChevronLeft,
    ChevronRight
} from 'lucide-react';
import { projectService } from '../../services/projectService';
import { userService } from '../../services/userService';
import { useAuth } from '../../context/AuthContext';
import { useEffect } from 'react';
import toast from 'react-hot-toast';
import { formatApiError } from '../../utils/apiError';
import TaskDetailModal from '../../components/labour/TaskDetailModal';

import { useLabourProjectId } from '../../hooks/useLabourProjectId';

import type { Task } from '../../types/task';

const getFullUrl = (path: string | null | undefined): string | undefined => {
    if (!path || path === 'null') return undefined;
    if (path.startsWith('http') || path.startsWith('data:')) return path;
    const baseUrl = import.meta.env.VITE_API_URL
        ? import.meta.env.VITE_API_URL.replace('/api/v1', '').replace(/\/+$/, '')
        : 'http://127.0.0.1:8000';
    return `${baseUrl}/${path.replace(/^\/+/, '')}`;
};

const resolveCreatorName = (
    t: any,
    userMap: Record<number, string>,
    currentUser?: any
): string => {
    // 1. Check if the task payload directly includes a creator name
    if (t.created_by_name && typeof t.created_by_name === 'string') return t.created_by_name;
    if (t.creator_name && typeof t.creator_name === 'string') return t.creator_name;
    if (t.creator_user_name && typeof t.creator_user_name === 'string') return t.creator_user_name;

    // 2. Check nested creator objects (e.g. t.created_by, t.creator, t.created_by_user)
    const creatorObj = (typeof t.created_by === 'object' && t.created_by !== null) ? t.created_by
        : ((typeof t.creator === 'object' && t.creator !== null) ? t.creator
            : ((typeof t.created_by_user === 'object' && t.created_by_user !== null) ? t.created_by_user : null));

    if (creatorObj) {
        const objName = creatorObj.full_name || creatorObj.name || creatorObj.username;
        if (objName) return objName;
    }

    // 3. Extract numeric creator ID
    const rawId = t.created_by_user_id ?? (typeof t.created_by === 'number' ? t.created_by : (creatorObj?.id || creatorObj?.user_id || t.creator_id));
    const creatorId = rawId !== undefined && rawId !== null ? Number(rawId) : undefined;

    if (creatorId && !isNaN(creatorId)) {
        if (userMap[creatorId]) {
            return userMap[creatorId];
        }
        if (currentUser) {
            const currentUserId = Number(currentUser.id || currentUser.user_id || currentUser.user?.id);
            if (currentUserId === creatorId) {
                return currentUser.full_name || currentUser.name || currentUser.username || `User #${creatorId}`;
            }
        }
        if (Array.isArray(t.assigned_users)) {
            const foundInAssigned = t.assigned_users.find((u: any) => Number(u.id || u.user_id) === creatorId);
            if (foundInAssigned) {
                const name = foundInAssigned.full_name || foundInAssigned.name || foundInAssigned.username;
                if (name) return name;
            }
        }
        return `User #${creatorId}`;
    }

    if (t.assigned_by_name && typeof t.assigned_by_name === 'string' && t.assigned_by_name !== 'Site Engineer') {
        return t.assigned_by_name;
    }

    return 'Site Engineer';
};

const MyTasksPage: React.FC = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { projectId: activeProjectId, projectName: activeProjectName, loading: isProjectLoading } = useLabourProjectId();
    const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
    const activeTab: string = 'All Tasks';
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('All Status');
    const [tasks, setTasks] = useState<Task[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
    const [selectedTask, setSelectedTask] = useState<Task | null>(null);
    const filterType: string = 'MY TASKS';
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize] = useState(10);
    const [totalTasks, setTotalTasks] = useState(0);
    const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
    const [playingTaskId, setPlayingTaskId] = useState<string | null>(null);
    const audioRef = React.useRef<HTMLAudioElement | null>(null);
    const userMapRef = React.useRef<Record<number, string>>({});

    const handlePlayAudio = (task: Task) => {
        if (!task.audioUrl) {
            return;
        }

        if (playingTaskId === task.id) {
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current = null;
            }
            if (window.speechSynthesis) {
                window.speechSynthesis.cancel();
            }
            setPlayingTaskId(null);
            return;
        }

        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current = null;
        }
        if (window.speechSynthesis) {
            window.speechSynthesis.cancel();
        }

        const audio = new Audio(task.audioUrl);
        audioRef.current = audio;
        setPlayingTaskId(task.id);

        audio.onended = () => {
            setPlayingTaskId(null);
            audioRef.current = null;
        };
        audio.onerror = () => {
            setPlayingTaskId(null);
            audioRef.current = null;
            toast.error("Failed to play audio instruction");
        };
        audio.play().catch(err => {
            console.error("Audio playback error:", err);
            setPlayingTaskId(null);
            audioRef.current = null;
        });
    };

    useEffect(() => {
        return () => {
            if (audioRef.current) {
                audioRef.current.pause();
            }
            if (window.speechSynthesis) {
                window.speechSynthesis.cancel();
            }
        };
    }, []);

    const fetchTasks = async () => {
        if (!activeProjectId && isProjectLoading) return;
        setIsLoading(true);
        try {
            const params: any = {
                limit: pageSize,
                offset: (currentPage - 1) * pageSize
            };

            // Backend filtering based on filterType and active tab
            if (filterType === 'MY TASKS' || activeTab === 'My Tasks') {
                if (user?.id) {
                    params.assigned_user_id = Number(user.id);
                }
            }

            const projectId = activeProjectId || 0;
            const currentProjectName = activeProjectName || 'Project';

            const response = await projectService.getTasks(projectId, params);

            const taskItems = Array.isArray(response) ? response : (response.items || []);
            const total = response.meta?.total || (Array.isArray(response) ? response.length : (response.total || response.items?.length || 0));
            setTotalTasks(total);

            // Extract all unique creator IDs and project IDs from the tasks
            const creatorIds: number[] = Array.from(new Set<number>(
                taskItems.map((t: any) => {
                    const rawId = t.created_by_user_id ?? (typeof t.created_by === 'number' ? t.created_by : (t.created_by?.id || t.created_by?.user_id || t.creator_id));
                    return rawId !== undefined && rawId !== null ? Number(rawId) : null;
                }).filter((id: any): id is number => typeof id === 'number' && !isNaN(id))
            ));

            const projectIds: number[] = Array.from(new Set<number>(
                taskItems.map((t: any) => Number(t.project_id || projectId)).filter((id: any): id is number => typeof id === 'number' && id > 0)
            ));

            const currentMap = { ...userMapRef.current };
            const missingCreatorIds = creatorIds.filter((id: number) => !currentMap[id]);

            if (missingCreatorIds.length > 0 || Object.keys(currentMap).length === 0) {
                try {
                    const [usersRes, ...membersResults] = await Promise.all([
                        userService.getAllUsers(100, 0).catch(() => []),
                        ...projectIds.map((pid: number) => projectService.getProjectMembers(pid).catch(() => []))
                    ]);

                    const usersList = Array.isArray(usersRes) ? usersRes : (usersRes.items || usersRes.data || []);
                    usersList.forEach((u: any) => {
                        const uid = Number(u.id || u.user_id);
                        const name = u.full_name || u.name || u.username;
                        if (uid && name) currentMap[uid] = name;
                    });

                    membersResults.forEach((mRes: any) => {
                        const mList = Array.isArray(mRes) ? mRes : (mRes.items || mRes.data || mRes.members || []);
                        mList.forEach((m: any) => {
                            const mid = Number(m.user_id || m.id);
                            const name = m.full_name || m.name || m.username;
                            if (mid && name) currentMap[mid] = name;
                        });
                    });

                    // For any creatorId still missing, query getUserById directly
                    const stillMissing: number[] = creatorIds.filter((id: number) => !currentMap[id]);
                    if (stillMissing.length > 0) {
                        const singleUserResults = await Promise.all(
                            stillMissing.map((id: number) => userService.getUserById(id).catch(() => null))
                        );
                        singleUserResults.forEach((su: any, idx: number) => {
                            if (su) {
                                const name = su.full_name || su.name || su.username;
                                if (name) currentMap[stillMissing[idx]] = name;
                            }
                        });
                    }

                    userMapRef.current = currentMap;
                } catch (err) {
                    console.warn("Failed to load user names for task creators:", err);
                }
            }

            const mappedTasks: Task[] = taskItems.map((t: any) => {
                // Determine assignee from assigned_users array
                const assignee = t.assigned_users && t.assigned_users.length > 0
                    ? t.assigned_users.map((u: any) => u.full_name || u.name || u.username).join(', ')
                    : 'Unassigned';

                // Check local storage for status updates
                const localStatus = localStorage.getItem(`task_status_${t.id}`);

                // Construct media URLs if present
                const audioUrl = getFullUrl(t.audio_instruction_url || (t as any).audio_url || (t as any).audio_data);
                const imageUrl = getFullUrl((t as any).instruction_image_url || (t as any).image_url);

                const creatorName = resolveCreatorName(t, currentMap, user);

                return {
                    id: t.id,
                    name: t.title || 'Untitled Task',
                    project: t.project_name || t.project?.name || t.project?.title || currentProjectName,
                    project_id: t.project_id || projectId,
                    assignedFrom: creatorName,
                    assignedTo: assignee,
                    description: t.description === 'ffghj' ? 'NA' : (t.description || 'NA'),
                    priority: (t.priority === 'Low' || t.priority === 'Medium' || t.priority === 'High') ? t.priority : 'Medium',
                    startDate: t.start_date || '2026-06-25',
                    endDate: t.end_date || '2026-06-30',
                    status: (localStatus === 'Completed' ? 'Completed' : (localStatus === 'In Progress' ? 'In Progress' : (t.status === 'Hold' || t.status === 'Cancelled' ? 'Cancelled' : (t.status === 'In Progress' ? 'In Progress' : 'Planned')))) as any,
                    progress: (localStatus === 'Completed' ? 100 : (t.completion_percentage || 0)),
                    audioUrl,
                    imageUrl,
                    assigned_user_id: t.assigned_user_id,
                    assigned_user_ids: t.assigned_users?.map((u: any) => u.id || u.user_id)
                } as any;
            });

            setTasks(mappedTasks);
        } catch (error) {
            console.error('Error fetching tasks:', error);
            toast.error('Failed to load tasks');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchTasks();
    }, [activeTab, filterType, currentPage, activeProjectId, activeProjectName, isProjectLoading]);

    const filteredTasks = useMemo(() => {
        return tasks.filter(t => {
            // When MY TASKS is selected (or active tab is My Tasks), filter to only show tasks assigned to the logged-in user (e.g., Ramesh Sharma)
            if (filterType === 'MY TASKS' || activeTab === 'My Tasks') {
                const currentUserName = (user?.name || (user as any)?.username || 'Ramesh Sharma').toLowerCase();
                const assignedText = (t.assignedTo || '').toLowerCase();

                const isAssignedToMe = assignedText.includes(currentUserName) ||
                    (currentUserName.includes('ramesh') && assignedText.includes('ramesh')) ||
                    ((t as any).assigned_user_id && user?.id && Number((t as any).assigned_user_id) === Number(user.id)) ||
                    ((t as any).assigned_user_ids && Array.isArray((t as any).assigned_user_ids) && user?.id && (t as any).assigned_user_ids.includes(Number(user.id)));

                if (!isAssignedToMe) return false;
            }

            const matchesSearch = t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                t.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
                t.project.toLowerCase().includes(searchQuery.toLowerCase());
            const matchesStatus = statusFilter === 'All Status' || t.status === statusFilter || (statusFilter === 'Planned' && (t.status === 'Pending' || t.status === 'Planned'));
            return matchesSearch && matchesStatus;
        });
    }, [tasks, searchQuery, statusFilter, filterType, activeTab, user]);


    const handleTaskClick = (task: Task) => {
        if (task.status === 'Completed') {
            setSelectedTask(task);
            setIsDetailModalOpen(true);
            return;
        }
        navigate(`/labour/work-updates?taskId=${task.id}&projectId=${task.project_id || activeProjectId || ''}&taskName=${encodeURIComponent(task.name)}&taskCategory=${encodeURIComponent(task.priority)}`);
    };

    const handleUpdateStatus = async (taskId: string, newStatus: string, taskProjectId?: number | string) => {
        try {
            // Map frontend display status to backend API status
            const apiStatusMap: Record<string, string> = {
                'Planned': 'Planned',
                'Pending': 'Planned',
                'In Progress': 'In Progress',
                'Completed': 'Completed',
                'Cancelled': 'Cancelled',
            };
            const apiStatus = apiStatusMap[newStatus] || newStatus;

            // Resolve project ID for the API call
            const pId = Number(taskProjectId) || activeProjectId || 0;

            await projectService.updateTaskStatus(pId, Number(taskId), apiStatus);
            localStorage.setItem(`task_status_${taskId}`, newStatus);
            toast.success(`Task status updated to ${newStatus}`);
            fetchTasks();
        } catch (e: any) {
            console.error('Failed to update task status:', e);
            toast.error(formatApiError(e, 'Failed to update status'));
        }
    };

    const priorityBadge = (priority: string) => {
        switch (priority) {
            case 'High': return 'bg-rose-500 text-white';
            case 'Medium': return 'bg-blue-500 text-white';
            case 'Low': return 'bg-emerald-500 text-white';
            default: return 'bg-slate-500 text-white';
        }
    };

    const statusBadge = (status: string) => {
        switch (status) {
            case 'Completed': return 'bg-emerald-50 text-emerald-600 border-emerald-100';
            case 'In Progress': return 'bg-blue-50 text-blue-600 border-blue-100';
            case 'Planned': return 'bg-slate-50 text-slate-600 border-slate-100';
            case 'Cancelled': return 'bg-rose-50 text-rose-600 border-rose-100';
            default: return 'bg-slate-50 text-slate-600';
        }
    };

    return (
        <>
            <Navbar title="Task Management" breadcrumb={['Labour', 'Task Management']} />
            <PageTransition className="p-6 md:p-10 bg-slate-50 min-h-screen font-inter pb-32">

                {/* Header Section */}
                <div className="mb-10">
                    <h1 className="text-3xl font-black text-slate-800 tracking-tight">Task Management</h1>
                    <p className="text-slate-500 text-sm font-medium mt-1">Efficiently organize, track, and manage <span className="text-blue-500 font-semibold">all</span> your tasks in one place.</p>
                </div>



                {/* Stats Cards */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-10">
                    {[
                        { label: 'TOTAL TASKS', count: filteredTasks.length, icon: List, filterStatus: 'All Status' },
                        { label: 'PLANNED', count: filteredTasks.filter(t => t.status === 'Planned' || t.status === 'Pending').length, icon: Calendar, filterStatus: 'Planned' },
                        { label: 'IN PROGRESS', count: filteredTasks.filter(t => t.status === 'In Progress').length, icon: Clock, filterStatus: 'In Progress' },
                        { label: 'COMPLETED', count: filteredTasks.filter(t => t.status === 'Completed').length, icon: CheckCircle, filterStatus: 'Completed' },
                        { label: 'CANCELLED', count: filteredTasks.filter(t => t.status === 'Cancelled').length, icon: XCircle, filterStatus: 'Cancelled' },
                    ].map(stat => (
                        <div
                            key={stat.label}
                            onClick={() => setStatusFilter(stat.filterStatus)}
                            className={`bg-white p-5 rounded-2xl border-2 transition-all cursor-pointer hover:shadow-md ${statusFilter === stat.filterStatus
                                ? 'border-blue-500 shadow-lg shadow-blue-50'
                                : 'border-slate-100 shadow-sm hover:border-slate-200'
                                }`}
                        >
                            <div className="flex items-start justify-between">
                                <div className="flex-1">
                                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400 mb-2">{stat.label}</p>
                                    <h3 className={`text-3xl font-black ${statusFilter === stat.filterStatus ? 'text-blue-600' : 'text-slate-800'}`}>{stat.count}</h3>
                                </div>
                                <stat.icon className={`w-5 h-5 flex-shrink-0 mt-1 ${statusFilter === stat.filterStatus ? 'text-blue-500' :
                                    stat.label === 'IN PROGRESS' ? 'text-blue-400' :
                                        stat.label === 'COMPLETED' ? 'text-emerald-500' :
                                            stat.label === 'CANCELLED' ? 'text-rose-400' :
                                                'text-slate-300'
                                    }`} />
                            </div>
                        </div>
                    ))}
                </div>

                {/* Filters View Table Container */}
                <div className="bg-white rounded-[40px] border border-slate-100 shadow-sm overflow-hidden min-h-[400px] flex flex-col">

                    {/* Filter Bar */}
                    <div className="p-8 border-b border-slate-50 flex flex-col xl:flex-row items-center justify-between gap-8 bg-slate-50/20">
                        <div className="flex flex-col md:flex-row items-center gap-8 w-full xl:w-auto">
                            <div className="relative flex-1 md:w-80">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Search tasks..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-400 transition-all placeholder:text-slate-300"
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-6 w-full xl:w-auto justify-end">
                            <div className="flex flex-col gap-1.5">
                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest px-1">Status</span>
                                <select
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                    className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-[10px] font-black uppercase tracking-widest text-slate-600 outline-none cursor-pointer hover:border-slate-300 transition-all min-w-[140px]"
                                >
                                    <option>All Status</option>
                                    <option>Planned</option>
                                    <option>In Progress</option>
                                    <option>Completed</option>
                                    <option>Cancelled</option>
                                </select>
                            </div>


                            <div className="flex items-center gap-1.5 md:mt-5">
                                <button
                                    onClick={() => setViewMode('list')}
                                    className={`p-3 rounded-xl transition-all shadow-sm ${viewMode === 'list' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-400 border border-slate-100 hover:bg-slate-50'}`}
                                >
                                    <List className="w-4 h-4" />
                                </button>
                                <button
                                    onClick={() => setViewMode('grid')}
                                    className={`p-3 rounded-xl transition-all shadow-sm ${viewMode === 'grid' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-400 border border-slate-100 hover:bg-slate-50'}`}
                                >
                                    <Grid className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Conditional Views */}
                    <div className="flex-1 flex flex-col">
                        {viewMode === 'list' ? (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-slate-50/50">
                                            {['PROJECT', 'TITLE', 'DESCRIPTION', 'PRIORITY', 'STATUS', 'START / END DATE', 'CREATED BY', 'ASSIGNED USERS', 'COMPLETION %', 'DELAY DAYS', 'AUDIO INSTRUCTION', 'INSTRUCTION IMAGE', 'ACTION'].map(header => (
                                                <th key={header} className="px-6 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-50 whitespace-nowrap">
                                                    {header}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredTasks.map(task => (
                                            <tr
                                                key={task.id}
                                                className="group transition-colors border-b border-slate-50 hover:bg-slate-50/50 cursor-pointer"
                                                onClick={() => handleTaskClick(task)}
                                            >
                                                {/* PROJECT */}
                                                <td className="px-6 py-5 whitespace-nowrap">
                                                    <span className="text-xs font-bold text-slate-600">{task.project}</span>
                                                </td>

                                                {/* TITLE */}
                                                <td className="px-6 py-5 whitespace-nowrap">
                                                    <p className="text-sm font-black text-slate-800 tracking-tight">{task.name}</p>
                                                </td>

                                                {/* DESCRIPTION */}
                                                <td className="px-6 py-5 max-w-[180px]">
                                                    <p className="text-[11px] font-medium text-slate-500 truncate" title={task.description}>
                                                        {task.description && task.description !== 'NA' ? task.description : <span className="text-slate-300 italic">—</span>}
                                                    </p>
                                                </td>

                                                {/* PRIORITY */}
                                                <td className="px-6 py-5 whitespace-nowrap">
                                                    <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${priorityBadge(task.priority)}`}>
                                                        {task.priority}
                                                    </span>
                                                </td>

                                                {/* STATUS */}
                                                <td className="px-6 py-5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                                    <div className="relative">
                                                        <div className="flex items-center gap-2">
                                                            <div className={`w-2 h-2 rounded-full flex-shrink-0 ${task.status === 'Completed' ? 'bg-emerald-500' :
                                                                task.status === 'In Progress' ? 'bg-blue-500' :
                                                                    task.status === 'Cancelled' ? 'bg-rose-500' :
                                                                        'bg-slate-400'
                                                                }`} />
                                                            <select
                                                                value={task.status === 'Pending' ? 'Planned' : task.status}
                                                                onChange={(e) => {
                                                                    const selected = e.target.value;
                                                                    const mappedStatus = selected === 'Planned' ? 'Pending' : selected;
                                                                    handleUpdateStatus(task.id, mappedStatus, task.project_id);
                                                                }}
                                                                className={`text-[10px] font-black uppercase tracking-wider bg-transparent border border-slate-200 rounded-lg px-2 py-1.5 pr-6 outline-none cursor-pointer hover:border-blue-300 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition-all appearance-none ${task.status === 'Completed' ? 'text-emerald-600' :
                                                                    task.status === 'In Progress' ? 'text-blue-600' :
                                                                        task.status === 'Cancelled' ? 'text-rose-600' :
                                                                            'text-slate-600'
                                                                    }`}
                                                                style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'%3E%3C/polyline%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 6px center' }}
                                                            >
                                                                <option value="Planned">Planned</option>
                                                                <option value="In Progress">In Progress</option>
                                                                <option value="Completed">Completed</option>
                                                                <option value="Cancelled">Cancelled</option>
                                                            </select>
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* START / END DATE */}
                                                <td className="px-6 py-5 whitespace-nowrap">
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="text-[10px] font-bold text-slate-500">Start: <span className="font-black text-slate-700">{task.startDate || 'NA'}</span></span>
                                                        <span className="text-[10px] font-bold text-slate-500">End: <span className="font-black text-slate-700">{task.endDate || 'NA'}</span></span>
                                                    </div>
                                                </td>

                                                {/* CREATED BY */}
                                                <td className="px-6 py-5 whitespace-nowrap">
                                                    <span className="text-xs font-bold text-slate-600">{task.assignedFrom || 'Unknown'}</span>
                                                </td>

                                                {/* ASSIGNED USERS */}
                                                <td className="px-6 py-5 whitespace-nowrap">
                                                    <div className="flex items-center gap-2">
                                                        <div className="w-7 h-7 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[9px] font-black text-indigo-500 flex-shrink-0">
                                                            {task.assignedTo?.charAt(0) || '?'}
                                                        </div>
                                                        <span className="text-xs font-bold text-slate-600 whitespace-nowrap">{task.assignedTo || 'Unassigned'}</span>
                                                    </div>
                                                </td>

                                                {/* COMPLETION % */}
                                                <td className="px-6 py-5 whitespace-nowrap">
                                                    <div className="flex flex-col gap-1.5 min-w-[70px]">
                                                        <span className="text-xs font-black text-slate-700">{task.progress ?? 0}</span>
                                                        <div className="h-1.5 w-16 bg-slate-100 rounded-full overflow-hidden">
                                                            <div
                                                                className="h-full bg-indigo-500 rounded-full transition-all"
                                                                style={{ width: `${task.progress ?? 0}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                </td>

                                                {/* DELAY DAYS */}
                                                <td className="px-6 py-5 whitespace-nowrap text-center">
                                                    <span className="text-xs font-black text-slate-400">0</span>
                                                </td>

                                                {/* AUDIO INSTRUCTION */}
                                                <td className="px-6 py-5 whitespace-nowrap">
                                                    {!task.audioUrl ? (
                                                        <span className="text-xs font-bold text-slate-400 font-inter">-</span>
                                                    ) : (
                                                        <div className={`flex items-center gap-2 rounded-full px-3 py-2 w-fit relative transition-all ${playingTaskId === task.id ? 'bg-indigo-50 border border-indigo-100 shadow-sm shadow-indigo-50/50' : 'bg-slate-100'}`}>
                                                            {/* Play / Pause button */}
                                                            <button
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    handlePlayAudio(task);
                                                                }}
                                                                className={`flex items-center justify-center flex-shrink-0 transition-colors ${playingTaskId === task.id ? 'text-indigo-600 hover:text-indigo-800' : 'text-slate-800 hover:text-slate-600'}`}
                                                            >
                                                                {playingTaskId === task.id ? (
                                                                    <Pause className="w-3 h-3 fill-current" />
                                                                ) : (
                                                                    <Play className="w-3 h-3 fill-current" />
                                                                )}
                                                            </button>
                                                            {/* Dash / progress line */}
                                                            <div className={`w-8 h-0.5 rounded-full flex-shrink-0 transition-colors ${playingTaskId === task.id ? 'bg-indigo-300' : 'bg-slate-400'}`} />
                                                            {/* Icon indicator */}
                                                            <Volume2 className={`w-3 h-3 transition-colors ${playingTaskId === task.id ? 'text-indigo-500 animate-bounce' : 'text-slate-400'}`} />
                                                        </div>
                                                    )}
                                                </td>

                                                {/* INSTRUCTION IMAGE */}
                                                <td
                                                    className="px-6 py-5 whitespace-nowrap"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    {task.imageUrl ? (
                                                        <div
                                                            className="w-10 h-10 rounded-lg overflow-hidden border border-slate-100 shadow-sm bg-slate-50 hover:scale-110 transition-transform cursor-zoom-in"
                                                            onClick={() => setLightboxUrl(task.imageUrl!)}
                                                        >
                                                            <img
                                                                src={task.imageUrl}
                                                                alt="Instruction"
                                                                className="w-full h-full object-cover"
                                                            />
                                                        </div>
                                                    ) : (
                                                        <span className="text-xs font-bold text-slate-400 font-inter">-</span>
                                                    )}
                                                </td>
                                                {/* ACTION — View icon only without background */}
                                                <td className="px-6 py-5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setSelectedTask(task); setIsDetailModalOpen(true); }}
                                                        className="p-2 text-slate-400 hover:text-indigo-600 transition-colors"
                                                        title="View Task Details"
                                                    >
                                                        <Eye className="w-5 h-5" />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="p-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 bg-slate-50/10">
                                {filteredTasks.map(task => (
                                    <div
                                        key={task.id}
                                        className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm transition-all group flex flex-col justify-between hover:shadow-xl hover:shadow-indigo-50 cursor-pointer"
                                        onClick={() => handleTaskClick(task)}
                                    >
                                        <div className="space-y-4">
                                            <div className="flex items-start justify-between">
                                                <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${priorityBadge(task.priority)}`}>
                                                    {task.priority}
                                                </span>
                                                <div className="flex items-center gap-2">
                                                    {task.audioUrl && (
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handlePlayAudio(task);
                                                            }}
                                                            className={`p-2 rounded-lg transition-all border ${playingTaskId === task.id
                                                                ? 'bg-indigo-50 text-indigo-600 border-indigo-100 shadow-sm'
                                                                : 'bg-slate-50 group-hover:bg-indigo-50 text-slate-300 group-hover:text-indigo-500 border-transparent'
                                                                }`}
                                                            title="Play Audio Instruction"
                                                        >
                                                            {playingTaskId === task.id ? (
                                                                <Pause className="w-3 h-3 fill-current animate-pulse" />
                                                            ) : (
                                                                <Play className="w-3 h-3 fill-current" />
                                                            )}
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); setSelectedTask(task); setIsDetailModalOpen(true); }}
                                                        className="p-1.5 text-slate-400 hover:text-indigo-600 transition-colors"
                                                        title="View Task Details"
                                                    >
                                                        <Eye className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>

                                            <div>
                                                <h3 className="text-sm font-black text-slate-800 group-hover:text-indigo-600 transition-colors line-clamp-2">{task.name}</h3>
                                                <p className="text-[9px] font-bold text-slate-400 mt-1 uppercase tracking-widest">{task.id}</p>
                                            </div>

                                            <div className="flex items-center gap-3 py-2">
                                                <div className="w-10 h-10 rounded-2xl bg-slate-100 flex items-center justify-center text-xs font-black text-slate-500 shadow-sm group-hover:shadow-indigo-100 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-all">
                                                    {typeof task.assignedTo === 'string' && task.assignedTo.length > 0 ? task.assignedTo.charAt(0).toUpperCase() : '?'}
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-[10px] font-black text-slate-800 uppercase tracking-tight">{task.assignedTo}</span>
                                                    <span className="text-[9px] font-bold text-slate-400">Assigned by {task.assignedFrom}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="mt-6 pt-4 border-t border-slate-50 space-y-4">
                                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                                                <div className="flex items-center gap-1.5">
                                                    <Calendar className="w-3 h-3" />
                                                    <span>{task.endDate === 'Invalid Date' ? 'N/A' : task.endDate}</span>
                                                </div>
                                                <span className={`px-3 py-1 rounded-lg border text-[8px] font-black uppercase tracking-widest ${statusBadge(task.status)}`}>
                                                    {task.status}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {filteredTasks.length === 0 && (
                            <div className="flex-1 flex flex-col items-center justify-center py-20 px-8">
                                <div className="w-20 h-20 rounded-full bg-slate-50 flex items-center justify-center mb-6">
                                    <Search className="w-10 h-10 text-slate-200" />
                                </div>
                                <h3 className="text-xl font-black text-slate-800">No tasks found</h3>
                                <p className="text-slate-400 text-sm mt-2 font-medium">Try adjusting your filters or search terms.</p>
                            </div>
                        )}
                    </div>

                    {/* Pagination Bar */}
                    <div className="p-6 border-t border-slate-50 bg-slate-50/20 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            SHOWING <span className="text-slate-900">{Math.min((currentPage - 1) * pageSize + 1, totalTasks)}</span> TO{' '}
                            <span className="text-slate-900">{Math.min(currentPage * pageSize, totalTasks)}</span> OF{' '}
                            <span className="text-slate-900">{totalTasks}</span> TASKS
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                disabled={currentPage === 1}
                                className={`p-2 rounded-xl border transition-all ${currentPage === 1 ? 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed' : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-400 hover:text-indigo-600 shadow-sm'}`}
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>

                            <div className="flex items-center gap-1 mx-2">
                                {Array.from({ length: Math.ceil(totalTasks / pageSize) }, (_, i) => {
                                    const pageNum = i + 1;
                                    // Only show 5 pages around the current page if there are many pages
                                    const totalPages = Math.ceil(totalTasks / pageSize);
                                    if (totalPages > 7) {
                                        if (pageNum !== 1 && pageNum !== totalPages && Math.abs(pageNum - currentPage) > 1) {
                                            if (pageNum === 2 || pageNum === totalPages - 1) return <span key={pageNum} className="text-slate-300 px-1">.</span>;
                                            return null;
                                        }
                                    }

                                    return (
                                        <button
                                            key={pageNum}
                                            onClick={() => setCurrentPage(pageNum)}
                                            className={`w-9 h-9 rounded-xl flex items-center justify-center text-[10px] font-black transition-all ${currentPage === pageNum ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100' : 'bg-white text-slate-400 border border-slate-100 hover:border-slate-300 hover:text-slate-600'}`}
                                        >
                                            {pageNum}
                                        </button>
                                    );
                                })}
                            </div>

                            <button
                                onClick={() => setCurrentPage(prev => Math.min(Math.ceil(totalTasks / pageSize), prev + 1))}
                                disabled={currentPage >= Math.ceil(totalTasks / pageSize)}
                                className={`p-2 rounded-xl border transition-all ${currentPage >= Math.ceil(totalTasks / pageSize) ? 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed' : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-400 hover:text-indigo-600 shadow-sm'}`}
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                </div>
            </PageTransition>

            {isLoading && (
                <div className="fixed inset-0 z-[200] bg-white/60 backdrop-blur-sm flex items-center justify-center">
                    <div className="flex flex-col items-center gap-4">
                        <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Loading Tasks...</p>
                    </div>
                </div>
            )}

            <TaskDetailModal
                isOpen={isDetailModalOpen}
                onClose={() => setIsDetailModalOpen(false)}
                task={selectedTask}
                onUpdateStatus={handleUpdateStatus}
            />

            {/* Image Lightbox */}
            {lightboxUrl && (
                <div
                    className="fixed inset-0 z-[300] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6"
                    onClick={() => setLightboxUrl(null)}
                >
                    <div
                        className="relative max-w-3xl w-full rounded-3xl overflow-hidden shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <img
                            src={lightboxUrl}
                            alt="Instruction"
                            className="w-full h-auto object-contain max-h-[80vh]"
                        />
                        <button
                            onClick={() => setLightboxUrl(null)}
                            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70 transition-colors text-lg font-black"
                        >
                            ×
                        </button>
                    </div>
                </div>
            )}
        </>
    );
};

export default MyTasksPage;
