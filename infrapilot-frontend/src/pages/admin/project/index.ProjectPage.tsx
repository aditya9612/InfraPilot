
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import { formatDateBySettings } from "../../../utils/dateUtils";
import {
  normalizeProject,
  toCreatePayload,
  toList,
  toUpdatePayload,
} from "./utils/projectUtils";
import { useAuth } from "../../../context/AuthContext";

// Redux
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import projectActions from "../../../redux/features/projects/project.actions";
import { selectProjects } from "../../../redux/features/projects/project.selectors";

import Navbar from "../../../components/common/Navbar";
import PageTransition from "../../../components/common/PageTransition";
import Pagination from "../../../components/common/Pagination";
import SortDropdown from "../../../components/common/SortDropdown";
import ConfirmModal from "../../../components/common/ConfirmModal";
import NewProjectModal from "../../../components/dashboard/NewProjectModal";
import EditProjectModal from "../../../components/dashboard/EditProjectModal";
import ConvertQuotationModal from "../../../components/dashboard/ConvertQuotationModal";

import { financeService } from "../../../services/financeService";
import { quotationService } from "../../../services/quotationService";
import type { Project, ProjectStatus } from "../../../types/project";

// ─── Constants ────────────────────────────────────────────────────────────────
const PROGRESS_PER_PAGE = 6;
const TABLE_PER_PAGE = 10;
const FOCUS_COOLDOWN_MS = 30000;

const statusBadge: Record<ProjectStatus, string> = {
  Planned: "bg-slate-100 text-slate-500",
  Ongoing: "bg-green-100 text-success",
  Delayed: "bg-red-100 text-red-600",
  Completed: "bg-blue-100 text-primary",
  "On Hold": "bg-amber-100 text-warning",
  "On Track": "bg-emerald-100 text-emerald-600",
};

const progressFill: Record<ProjectStatus, string> = {
  Planned: "bg-slate-300",
  Ongoing: "bg-success",
  Delayed: "bg-red-500",
  Completed: "bg-primary",
  "On Hold": "bg-warning",
  "On Track": "bg-emerald-500",
};

const statusDot: Record<ProjectStatus, string> = {
  Planned: "bg-slate-400",
  Ongoing: "bg-success",
  Delayed: "bg-red-500",
  Completed: "bg-primary",
  "On Hold": "bg-warning",
  "On Track": "bg-emerald-500",
};

const backendStatusMap: Record<string, string> = {
  Planned: "PLANNED",
  Ongoing: "ONGOING",
  Completed: "COMPLETED",
  "On Hold": "ON_HOLD",
  "On Track": "ON_TRACK",
  Delayed: "",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const formatProgress = (val: number | string | undefined | null) => {
  const num = Number(val ?? 0);
  return isNaN(num) ? "0" : parseFloat(num.toFixed(2)).toString();
};

const formatTime = (value?: string) =>
  value
    ? new Date(value).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Recent";

// ─── Main Page ───────────────────────────────────────────────────────────────
const ProjectsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const userId = user?.id;
  const isPM = user?.role === "ProjectManager";

  // ── Redux data ──
  const rawProjects = useAppSelector(selectProjects);

  const rawAssignedProjects = useAppSelector(
    (state) => state.projects.assignedProjects,
  );

  // ── Local UI state ──
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [filterStatus, setFilterStatus] = useState<"All" | ProjectStatus>(
    "All",
  );
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<"latest" | "oldest">("oldest");
  const [actTab, setActTab] = useState("All");
  const [activities, setActivities] = useState<any[]>([]);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<number | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [progressPage, setProgressPage] = useState(0);
  const [tablePage, setTablePage] = useState(0);

  // ── Normalized project lists ──
  const adminProjects = useMemo(
    () => toList(rawProjects).map(normalizeProject),
    [rawProjects],
  );

  const assignedProjects = useMemo(
    () => toList(rawAssignedProjects).map(normalizeProject),
    [rawAssignedProjects],
  );

  const projects = isPM ? assignedProjects : adminProjects;

  // Statistics use the complete fetched project list.
  const allProjects = projects;

  // Used to ignore results from older requests.
  const latestRequestRef = useRef(0);

  // ── Fetch projects and activity feed ──
  const fetchProjects = useCallback(async () => {
    const requestId = ++latestRequestRef.current;

    const isManagerView =
      isPM || window.location.pathname.startsWith("/manager/");

    try {
      setIsLoading(true);

      let projectList: Project[] = [];

      if (isPM) {
        // Fetch projects assigned to the current Project Manager.
        const assignedResponse = await dispatch(
          projectActions.getAssignedProjectsAction(Number(userId)),
        ).unwrap();

        if (requestId !== latestRequestRef.current) return;

        projectList = toList(assignedResponse).map(normalizeProject);
      } else {
        // Fetch all projects once. Search and status filtering are handled
        // locally so project statistics remain accurate.
        const projectsResponse = await dispatch(
          projectActions.getProjectsAction({
            limit: 100,
            skip: 0,
          }),
        ).unwrap();

        if (requestId !== latestRequestRef.current) return;

        projectList = toList(projectsResponse).map(normalizeProject);
      }

      const [pAlertsRes, tAlertsRes, invoices, quotations] = await Promise.all([
        dispatch(projectActions.getProjectAlertsAction())
          .unwrap()
          .catch(() => []),

        dispatch(projectActions.getTaskAlertsAction())
          .unwrap()
          .catch(() => []),

        isManagerView
          ? Promise.resolve([])
          : financeService.getInvoices(50, 0).catch(() => []),

        isManagerView
          ? Promise.resolve([])
          : quotationService.getQuotations(50, 0).catch(() => []),
      ]);

      if (requestId !== latestRequestRef.current) return;

      // Project Managers only see alerts for their assigned projects.
      const assignedIds = new Set(projectList.map((p) => p.id));

      const onlyAssigned = (list: any[]) =>
        isPM ? list.filter((item) => assignedIds.has(item.project_id)) : list;

      const pAlerts = onlyAssigned(toList(pAlertsRes));
      const tAlerts = onlyAssigned(toList(tAlertsRes));

      // Manager pages load no invoices or quotations.
      const invoiceList: any[] = isManagerView ? [] : toList(invoices);
      const quotationList: any[] = isManagerView ? [] : toList(quotations);

      // Merge everything into one feed, newest first.
      const combined = [
        ...pAlerts.map((a) => ({
          user: a.user_name || "System",
          action: `${a.project_name || "Project"} is ${a.status || "Updated"}`,
          rawTime: a.created_at || "",
          time: formatTime(a.created_at),
          type: "Site",
          icon: "⚠️",
          color: "bg-red-50 text-red-500",
        })),

        ...tAlerts.map((a) => {
          const isFinance =
            /payment|invoice|bill|payroll|budget|expense|salary/i.test(
              a.task_name || "",
            );

          return {
            user: a.assigned_to_name || a.author || "Member",
            action: `${a.task_name || "Task"}: ${a.status || "Updated"}`,
            rawTime: a.updated_at || a.created_at || "",
            time: formatTime(a.updated_at),
            type: isFinance ? "Finance" : "Site",
            icon: isFinance ? "💰" : "✔",
            color: isFinance
              ? "bg-emerald-50 text-emerald-500"
              : "bg-blue-50 text-blue-500",
          };
        }),

        ...invoiceList.map((inv) => ({
          user: inv.client_name || "System",
          action: `Invoice #${inv.invoice_number || inv.id}: ${inv.status}`,
          rawTime: inv.created_at || "",
          time: formatTime(inv.created_at),
          type: "Finance",
          icon: "🧾",
          color: "bg-amber-50 text-amber-500",
        })),

        ...quotationList.map((q) => ({
          user: q.client_name || "System",
          action: `Quotation #${q.id}: ${q.status || "Generated"}`,
          rawTime: q.created_at || "",
          time: formatTime(q.created_at),
          type: "Finance",
          icon: "📄",
          color: "bg-indigo-50 text-indigo-500",
        })),
      ].sort(
        (a, b) => new Date(b.rawTime).getTime() - new Date(a.rawTime).getTime(),
      );

      setActivities(combined);
    } catch (error) {
      if (requestId !== latestRequestRef.current) return;

      toast.error("Failed to fetch data");
      console.error(error);
    } finally {
      if (requestId === latestRequestRef.current) {
        setIsLoading(false);
      }
    }
  }, [dispatch, isPM, userId]);

  // ── Effects ──
  useEffect(() => {
    void fetchProjects();
  }, [fetchProjects]);

  // Debounce the search box.
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedSearch(search), 300);

    return () => clearTimeout(handler);
  }, [search]);

  // Refetch on status changes and when the window regains focus.
  const lastFocusFetchRef = useRef(0);

  useEffect(() => {
    const handleStatusSync = () => fetchProjects();

    const handleFocusSync = () => {
      const now = Date.now();

      if (now - lastFocusFetchRef.current < FOCUS_COOLDOWN_MS) return;

      lastFocusFetchRef.current = now;
      fetchProjects();
    };

    window.addEventListener("project-status-updated", handleStatusSync);
    window.addEventListener("focus", handleFocusSync);

    return () => {
      window.removeEventListener("project-status-updated", handleStatusSync);
      window.removeEventListener("focus", handleFocusSync);
    };
  }, [fetchProjects]);

  // ── Handlers ──
  const handleCreateProject = async (projectData: any) => {
    try {
      await dispatch(
        projectActions.createProjectAction(toCreatePayload(projectData)),
      ).unwrap();

      toast.success("Project created successfully!");
      setShowForm(false);
      fetchProjects();
    } catch (error) {
      toast.error(
        typeof error === "string" ? error : "Failed to create project",
      );
      console.error(error);
    }
  };

  const handleEditClick = async (project: Project) => {
    const toastId = toast.loading("Fetching project details...");

    try {
      const fresh = await dispatch(
        projectActions.getProjectByIdAction(project.id),
      ).unwrap();

      setEditingProject(normalizeProject(fresh));
    } catch {
      toast.error("Failed to load project details");
      setEditingProject(project);
    } finally {
      toast.dismiss(toastId);
      setIsEditModalOpen(true);
    }
  };

  const handleEditProject = async (updatedData: any) => {
    if (!editingProject) return;

    try {
      await dispatch(
        projectActions.updateProjectAction({
          projectId: editingProject.id,
          projectData: toUpdatePayload(updatedData),
        }),
      ).unwrap();

      toast.success("Project updated successfully!");
      setIsEditModalOpen(false);
      setEditingProject(null);
      fetchProjects();
    } catch (error) {
      toast.error(
        typeof error === "string" ? error : "Failed to update project",
      );
      console.error(error);
      throw error;
    }
  };

  const handleDeleteClick = (id: number) => {
    setProjectToDelete(id);
    setIsDeleteModalOpen(true);
  };

  const closeDeleteModal = () => {
    setIsDeleteModalOpen(false);
    setProjectToDelete(null);
  };

  const handleDeleteConfirm = async () => {
    if (!projectToDelete) return;

    try {
      await dispatch(
        projectActions.deleteProjectAction(projectToDelete),
      ).unwrap();

      toast.success("Project deleted successfully!");
      closeDeleteModal();
      fetchProjects();
    } catch (error) {
      toast.error(
        typeof error === "string" ? error : "Failed to delete project",
      );
      console.error(error);
    }
  };

  // Go back to the first page.
  const resetPages = () => {
    setProgressPage(0);
    setTablePage(0);
  };

  const handleFilterChange = (status: "All" | ProjectStatus) => {
    setFilterStatus(status);
    resetPages();
  };

  const handleViewProject = (id: number, tab?: string) => {
    const basePath = window.location.pathname.startsWith("/admin")
      ? "/admin"
      : "/manager";

    navigate(`${basePath}/projects/${id}${tab ? `?tab=${tab}` : ""}`);
  };

  // ── Derived data ──
  const filtered = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase();

    return projects
      .filter((p) => {
        // "Ongoing" also includes "On Track".
        const matchesStatus =
          filterStatus === "All" ||
          p.status === filterStatus ||
          (filterStatus === "Ongoing" && p.status === "On Track");

        const matchesSearch =
          !term ||
          (p.project_name || "").toLowerCase().includes(term) ||
          (p.description || "").toLowerCase().includes(term);

        return matchesStatus && matchesSearch;
      })
      .sort((a, b) => (sortOrder === "latest" ? b.id - a.id : a.id - b.id));
  }, [projects, filterStatus, sortOrder, debouncedSearch]);

  const stats = useMemo(() => {
    const count = (...statuses: ProjectStatus[]) =>
      allProjects.filter((p) => statuses.includes(p.status)).length;

    return {
      total: allProjects.length,
      ongoing: count("Ongoing", "On Track"),
      completed: count("Completed"),
      delayed: count("Delayed"),
      planned: count("Planned"),
      onhold: count("On Hold"),
    };
  }, [allProjects]);

  const visibleActivities = useMemo(
    () => activities.filter((act) => actTab === "All" || act.type === actTab),
    [activities, actTab],
  );

  const progressItems = filtered.slice(
    progressPage * PROGRESS_PER_PAGE,
    (progressPage + 1) * PROGRESS_PER_PAGE,
  );

  const tableItems = filtered.slice(
    tablePage * TABLE_PER_PAGE,
    (tablePage + 1) * TABLE_PER_PAGE,
  );

  // ── Render ──
  return (
    <>
      <Navbar title="Projects" breadcrumb={["InfraPilot", "Projects"]} />

      <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="inline-flex items-center gap-2 text-2xl font-extrabold text-primary tracking-tight">
              <span
                className="h-7 w-1.5 rounded-full bg-primary"
                aria-hidden="true"
              />
              Site / Project Management
            </h1>

            <p className="text-slate-500 text-sm">
              Real-time infrastructure projects and budget monitoring.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {!isPM && (
              <button
                onClick={() => setShowConvertModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-emerald-200 hover:bg-emerald-600 transition-all active:scale-95"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M7 7h10v10" />
                  <path d="M7 17 17 7" />
                </svg>
                <span>Convert Quotation</span>
              </button>
            )}

            {!isPM && (
              <button
                onClick={() => setShowForm(true)}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all"
              >
                + New Project
              </button>
            )}
          </div>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 lg:gap-5 mb-8">
          {(
            [
              {
                title: "Total Projects",
                value: stats.total,
                sub: "Across all locations",
                accent: "text-primary",
                status: "All",
              },
              {
                title: "Ongoing Sites",
                value: stats.ongoing,
                sub: "Currently in progress",
                accent: "text-success",
                status: "Ongoing",
              },
              {
                title: "Planned",
                value: stats.planned,
                sub: "Scheduled sites",
                accent: "text-indigo-500",
                status: "Planned",
              },
              {
                title: "Completed",
                value: stats.completed,
                sub: "Successfully delivered",
                accent: "text-blue-500",
                status: "Completed",
              },
              {
                title: "Delayed",
                value: stats.delayed,
                sub: "Needs urgent attention",
                accent: "text-red-500",
                status: "Delayed",
              },
              {
                title: "On Hold",
                value: stats.onhold,
                sub: "Currently on hold",
                accent: "text-amber-500",
                status: "On Hold",
              },
            ] as const
          ).map((s) => (
            <div
              key={s.title}
              onClick={() => handleFilterChange(s.status)}
              className="bg-white rounded-xl p-5 shadow-sm border border-slate-100 transition-all hover:shadow-md cursor-pointer active:scale-95 group hover:border-primary/20"
            >
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1 group-hover:text-primary transition-colors">
                {s.title}
              </p>

              <p className={`text-2xl font-bold ${s.accent}`}>{s.value}</p>

              <p className="text-[10px] text-slate-400 mt-1.5 font-medium">
                {s.sub}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
          <div className="lg:col-span-2 space-y-4">
            {/* Search, sort and filters */}
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
              <div className="flex flex-wrap gap-3 items-center">
                <div className="flex items-center gap-2 bg-slate-50 rounded-lg px-3 py-2 flex-1 min-w-[200px]">
                  <svg
                    className="w-3.5 h-3.5 text-slate-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <circle cx="11" cy="11" r="8" strokeWidth="2" />
                    <path
                      strokeLinecap="round"
                      strokeWidth="2"
                      d="M21 21l-4.35-4.35"
                    />
                  </svg>

                  <input
                    type="text"
                    placeholder="Search project name or description..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      resetPages();
                    }}
                    className="bg-transparent text-xs text-slate-500 outline-none w-full placeholder:text-slate-400"
                  />
                </div>

                <SortDropdown value={sortOrder} onChange={setSortOrder} />

                <div className="flex gap-2">
                  {(
                    [
                      "All",
                      "Ongoing",
                      "Planned",
                      "Delayed",
                      "Completed",
                      "On Hold",
                    ] as const
                  ).map((s) => {
                    const count = {
                      All: stats.total,
                      Ongoing: stats.ongoing,
                      Planned: stats.planned,
                      Delayed: stats.delayed,
                      Completed: stats.completed,
                      "On Hold": stats.onhold,
                    }[s];

                    return (
                      <button
                        key={s}
                        onClick={() => handleFilterChange(s)}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all flex items-center gap-1.5 ${
                          filterStatus === s
                            ? "bg-primary text-white shadow-md shadow-primary/20"
                            : "bg-slate-50 text-slate-500 hover:bg-slate-100"
                        }`}
                      >
                        {s.toUpperCase()}

                        <span
                          className={`px-1 rounded-md ${
                            filterStatus === s
                              ? "bg-white/20 text-white"
                              : "bg-slate-200 text-slate-500"
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Progress cards */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
              <div className="flex items-center justify-between mb-6">
                <h2 className="font-bold text-slate-800">Project Progress</h2>

                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  {filtered.length} of {projects.length} Projects
                </span>
              </div>

              {isLoading ? (
                <div className="flex flex-col items-center justify-center py-12 text-slate-400 italic text-sm">
                  <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin mb-3" />
                  Loading project progress...
                </div>
              ) : filtered.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-3xl mb-2">🏗️</p>
                  <p className="font-bold text-slate-500 text-sm">
                    No projects found
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {progressItems.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => handleViewProject(p.id)}
                        className="group cursor-pointer bg-slate-50/50 rounded-xl p-4 hover:bg-slate-50 transition-all border border-slate-50 hover:border-primary/20 hover:shadow-md"
                      >
                        <div className="flex justify-between items-start mb-1">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-700 group-hover:text-primary transition-colors truncate max-w-[150px]">
                              {p.project_name}
                            </p>
                          </div>

                          <span className="text-[10px] font-bold text-slate-400">
                            {formatProgress(p.completion_percentage)}%
                          </span>
                        </div>

                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-3 mb-2">
                          <div
                            className={`h-full ${
                              progressFill[p.status] || "bg-slate-300"
                            } transition-all duration-1000`}
                            style={{
                              width: `${p.completion_percentage}%`,
                            }}
                          />
                        </div>

                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                statusDot[p.status] || "bg-slate-400"
                              }`}
                            />

                            <span className="text-[9px] font-bold text-slate-400 uppercase translate-y-px">
                              {p.status}
                            </span>
                          </div>

                          <span className="text-[9px] font-bold text-slate-500">
                            {formatDateBySettings(p.start_date)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 -mx-6 -mb-6">
                    <Pagination
                      currentPage={progressPage}
                      totalItems={filtered.length}
                      pageSize={PROGRESS_PER_PAGE}
                      onPageChange={setProgressPage}
                      label="Projects"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Activity feed */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 flex flex-col">
            <div className="px-6 py-5 border-b border-slate-50">
              <h2 className="font-bold text-slate-800 mb-4">
                Project Activity
              </h2>

              <div className="flex gap-2">
                {["All", "Finance", "Site"].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActTab(tab)}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                      actTab === tab
                        ? "bg-primary text-white shadow-md shadow-primary/20"
                        : "bg-slate-50 text-slate-500 hover:bg-slate-100"
                    }`}
                  >
                    {tab.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 p-6 space-y-6 overflow-y-auto max-h-[420px]">
              {activities.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 opacity-50">
                  <span className="text-2xl mb-2">✨</span>

                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    No Activities
                  </p>
                </div>
              ) : (
                visibleActivities.map((act, i) => (
                  <div
                    key={i}
                    className="flex gap-4 group animate-in fade-in duration-300"
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${act.color}`}
                    >
                      {act.icon}
                    </div>

                    <div className="min-w-0">
                      <p className="text-xs text-slate-800 leading-snug">
                        <span className="font-bold">{act.user}</span>{" "}
                        {act.action}
                      </p>

                      <p className="text-[10px] text-slate-400 mt-1">
                        {act.time}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Projects table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-50 flex items-center justify-between">
            <h2 className="font-bold text-slate-800">
              Master Projects Overview
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-blue-50 text-primary text-[10px] font-extrabold uppercase tracking-[0.2em] border-b border-blue-100">
                  <th className="px-6 py-4">Project Name</th>
                  <th className="px-6 py-4">Dates</th>
                  <th className="px-6 py-4">Progress</th>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4 text-center">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-50">
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-12 text-center text-slate-400 italic text-sm"
                    >
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-5 h-5 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                        Loading projects...
                      </div>
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-12 text-center text-slate-400 italic text-sm"
                    >
                      No projects found.
                    </td>
                  </tr>
                ) : (
                  tableItems.map((p) => (
                    <tr
                      key={p.id}
                      className="hover:bg-slate-50/50 transition-colors group"
                    >
                      <td className="px-6 py-4 font-bold text-slate-700 group-hover:text-primary transition-colors">
                        {p.project_name}
                      </td>

                      <td className="px-6 py-4 text-slate-500 text-xs">
                        {formatDateBySettings(p.start_date)} to{" "}
                        {formatDateBySettings(p.end_date)}
                      </td>

                      <td className="px-6 py-4 min-w-[200px]">
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${
                                progressFill[p.status] || "bg-slate-300"
                              }`}
                              style={{
                                width: `${p.completion_percentage}%`,
                              }}
                            />
                          </div>

                          <span className="text-xs font-bold text-slate-400">
                            {formatProgress(p.completion_percentage)}%
                          </span>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`px-3 py-1 rounded-lg text-[10px] font-bold tracking-widest uppercase ${
                            statusBadge[p.status] ||
                            "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleViewProject(p.id)}
                            className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-all"
                            title="View Details"
                          >
                            <svg
                              className="w-4 h-4"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="2"
                                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                              />
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="2"
                                d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542-7-4.477 0-8.268-2.943-9.542-7z"
                              />
                            </svg>
                          </button>

                          {!isPM && (
                            <>
                              <button
                                onClick={() => handleEditClick(p)}
                                className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition-all"
                                title="Edit Project"
                              >
                                <svg
                                  className="w-4 h-4"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="2"
                                    d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                                  />
                                </svg>
                              </button>

                              <button
                                onClick={() => handleDeleteClick(p.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                                title="Delete Project"
                              >
                                <svg
                                  className="w-4 h-4"
                                  fill="none"
                                  stroke="currentColor"
                                  viewBox="0 0 24 24"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth="2"
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-4v6m1-10V4a2 2 0 00-1-1h-4a2 2 0 00-1 1v3M4 7h16"
                                  />
                                </svg>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {!isLoading && (
            <Pagination
              currentPage={tablePage}
              totalItems={filtered.length}
              pageSize={TABLE_PER_PAGE}
              onPageChange={setTablePage}
              label="Projects"
            />
          )}
        </div>

        {/* Modals */}
        <NewProjectModal
          isOpen={showForm}
          onClose={() => setShowForm(false)}
          onSubmit={handleCreateProject}
        />

        <EditProjectModal
          isOpen={isEditModalOpen}
          onClose={() => {
            setIsEditModalOpen(false);
            setEditingProject(null);
          }}
          project={editingProject}
          onSubmit={handleEditProject}
        />

        <ConfirmModal
          isOpen={isDeleteModalOpen}
          onClose={closeDeleteModal}
          onConfirm={handleDeleteConfirm}
          title="Delete Project"
          message="Are you sure you want to delete this project? This will permanently remove all associated data including tasks and finance records."
          confirmText="Delete"
          type="danger"
        />

        <ConvertQuotationModal
          isOpen={showConvertModal}
          onClose={() => setShowConvertModal(false)}
          onSuccess={fetchProjects}
        />
      </PageTransition>
    </>
  );
};

export default ProjectsPage;
