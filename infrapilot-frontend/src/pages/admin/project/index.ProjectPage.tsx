
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import { useAuth } from "../../../context/AuthContext";

// Redux
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import projectActions from "../../../redux/features/projects/project.actions";
import { selectProjects } from "../../../redux/features/projects/project.selectors";

// Common components
import Navbar from "../../../components/common/Navbar";
import PageTransition from "../../../components/common/PageTransition";
import ConfirmModal from "../../../components/common/ConfirmModal";

// Project components
import ProjectsHeader from "./components/ProjectsHeader";
import ProjectStats from "./components/ProjectStats";
import ProjectFilters from "./components/ProjectFilters";
import ProjectProgress from "./components/ProjectProgress";
import ProjectActivity, {
  type ProjectActivityItem,
} from "./components/ProjectActivity";
import ProjectsTable from "./components/ProjectsTable";

// Modals
import NewProjectModal from "../../../components/dashboard/NewProjectModal";
import EditProjectModal from "../../../components/dashboard/EditProjectModal";
import ConvertQuotationModal from "../../../components/dashboard/ConvertQuotationModal";

// Services
import { financeService } from "../../../services/financeService";
import { quotationService } from "../../../services/quotationService";

// Utils
import {
  normalizeProject,
  toCreatePayload,
  toList,
  toUpdatePayload,
} from "./utils/projectUtils";

import type { Project, ProjectStatus } from "../../../types/project";

// Constants
const TABLE_PER_PAGE = 10;
const FOCUS_COOLDOWN_MS = 30000;

// Format activity time
const formatTime = (value?: string) => {
  if (!value) return "Recent";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Recent";
  }

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const ProjectsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const userId = user?.id;
  const isPM = user?.role === "ProjectManager";

  // Redux data
  const rawProjects = useAppSelector(selectProjects);

  const rawAssignedProjects = useAppSelector(
    (state) => state.projects.assignedProjects,
  );

  // Normalize project data
  const adminProjects = useMemo(
    () => toList(rawProjects).map(normalizeProject),
    [rawProjects],
  );

  const assignedProjects = useMemo(
    () => toList(rawAssignedProjects).map(normalizeProject),
    [rawAssignedProjects],
  );

  const projects = isPM ? assignedProjects : adminProjects;

  // UI state
  const [isLoading, setIsLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [showConvertModal, setShowConvertModal] = useState(false);

  const [filterStatus, setFilterStatus] = useState<"All" | ProjectStatus>(
    "All",
  );

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [sortOrder, setSortOrder] = useState<"latest" | "oldest">("oldest");

  // Project Activity state
  const [actTab, setActTab] = useState<"All" | "Finance" | "Site">("All");

  const [activities, setActivities] = useState<ProjectActivityItem[]>([]);

  // Delete state
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<number | null>(null);

  // Edit state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  // Pagination
  const [progressPage, setProgressPage] = useState(0);
  const [tablePage, setTablePage] = useState(0);

  // Request tracking
  const latestRequestRef = useRef(0);
  const lastFocusFetchRef = useRef(0);

  // Fetch projects and activities
  const fetchProjects = useCallback(async () => {
    const requestId = ++latestRequestRef.current;

    const isManagerView =
      isPM || window.location.pathname.startsWith("/manager/");

    try {
      setIsLoading(true);

      let projectList: Project[] = [];

      // Fetch projects according to user role
      if (isPM) {
        if (!userId) {
          setActivities([]);
          return;
        }

        const response = await dispatch(
          projectActions.getAssignedProjectsAction(Number(userId)),
        ).unwrap();

        if (requestId !== latestRequestRef.current) return;

        projectList = toList(response).map(normalizeProject);
      } else {
        const response = await dispatch(
          projectActions.getProjectsAction({
            limit: 100,
            skip: 0,
          }),
        ).unwrap();

        if (requestId !== latestRequestRef.current) return;

        projectList = toList(response).map(normalizeProject);
      }

      // Fetch activity data
      const [projectAlerts, taskAlerts, invoices, quotations] =
        await Promise.all([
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

      // Get assigned project IDs
      const assignedIds = new Set(
        projectList.map((project) => Number(project.id)),
      );

      // Filter alerts for assigned projects
      const filterAssignedAlerts = (list: any[]) =>
        isPM
          ? list.filter((item) =>
              assignedIds.has(Number(item.project_id)),
            )
          : list;

      const pAlerts = filterAssignedAlerts(toList(projectAlerts));
      const tAlerts = filterAssignedAlerts(toList(taskAlerts));

      const invoiceList = isManagerView ? [] : toList(invoices);
      const quotationList = isManagerView ? [] : toList(quotations);

      // Combine all activities
      const combined: ProjectActivityItem[] = [
        // Project activities
        ...pAlerts.map((item: any): ProjectActivityItem => {
          const rawTime = item.created_at || item.updated_at || "";

          return {
            user: item.user_name || "System",

            action: `${item.project_name || "Project"} is ${
              item.status || "Updated"
            }`,

            rawTime,
            time: formatTime(rawTime),

            type: "Site",
            icon: "⚠️",
            color: "bg-red-50 text-red-500",
          };
        }),

        // Task activities
        ...tAlerts.map((item: any): ProjectActivityItem => {
          const isFinance =
            /payment|invoice|bill|payroll|budget|expense|salary/i.test(
              item.task_name || "",
            );

          const rawTime = item.updated_at || item.created_at || "";

          return {
            user:
              item.assigned_to_name ||
              item.author ||
              "Member",

            action: `${item.task_name || "Task"}: ${
              item.status || "Updated"
            }`,

            rawTime,
            time: formatTime(rawTime),

            type: isFinance ? "Finance" : "Site",

            icon: isFinance ? "💰" : "✔",

            color: isFinance
              ? "bg-emerald-50 text-emerald-500"
              : "bg-blue-50 text-blue-500",
          };
        }),

        // Invoice activities
        ...invoiceList.map((item: any): ProjectActivityItem => {
          const rawTime = item.created_at || item.updated_at || "";

          return {
            user: item.client_name || "System",

            action: `Invoice #${item.invoice_number || item.id}: ${
              item.status || "Pending"
            }`,

            rawTime,
            time: formatTime(rawTime),

            type: "Finance",
            icon: "🧾",
            color: "bg-amber-50 text-amber-500",
          };
        }),

        // Quotation activities
        ...quotationList.map((item: any): ProjectActivityItem => {
          const rawTime = item.created_at || item.updated_at || "";

          return {
            user: item.client_name || "System",

            action: `Quotation #${item.id}: ${
              item.status || "Generated"
            }`,

            rawTime,
            time: formatTime(rawTime),

            type: "Finance",
            icon: "📄",
            color: "bg-indigo-50 text-indigo-500",
          };
        }),
      ];

      // Sort activities by newest date first
      combined.sort((a, b) => {
        const dateA = new Date(a.rawTime).getTime() || 0;
        const dateB = new Date(b.rawTime).getTime() || 0;

        return dateB - dateA;
      });

      if (requestId === latestRequestRef.current) {
        setActivities(combined);
      }
    } catch (error) {
      if (requestId !== latestRequestRef.current) return;

      toast.error("Failed to fetch data");

      console.error("Projects fetch error:", error);
    } finally {
      if (requestId === latestRequestRef.current) {
        setIsLoading(false);
      }
    }
  }, [dispatch, isPM, userId]);

  // Initial fetch
  useEffect(() => {
    void fetchProjects();

    return () => {
      latestRequestRef.current++;
    };
  }, [fetchProjects]);

  // Search debounce
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);

    return () => clearTimeout(handler);
  }, [search]);

  // Refetch on project status changes and window focus
  useEffect(() => {
    const handleStatusSync = () => {
      void fetchProjects();
    };

    const handleFocusSync = () => {
      const now = Date.now();

      if (now - lastFocusFetchRef.current < FOCUS_COOLDOWN_MS) {
        return;
      }

      lastFocusFetchRef.current = now;

      void fetchProjects();
    };

    window.addEventListener("project-status-updated", handleStatusSync);
    window.addEventListener("focus", handleFocusSync);

    return () => {
      window.removeEventListener("project-status-updated", handleStatusSync);
      window.removeEventListener("focus", handleFocusSync);
    };
  }, [fetchProjects]);

  // Reset pagination
  const resetPages = () => {
    setProgressPage(0);
    setTablePage(0);
  };

  // Change status filter
  const handleFilterChange = (status: "All" | ProjectStatus) => {
    setFilterStatus(status);
    resetPages();
  };

  // Create project
  const handleCreateProject = async (projectData: any) => {
    try {
      await dispatch(
        projectActions.createProjectAction(toCreatePayload(projectData)),
      ).unwrap();

      toast.success("Project created successfully!");

      setShowForm(false);

      void fetchProjects();
    } catch (error) {
      toast.error(
        typeof error === "string" ? error : "Failed to create project",
      );

      console.error(error);
    }
  };

  // Edit project
  const handleEditClick = async (project: Project) => {
    const toastId = toast.loading("Fetching project details...");

    try {
      const response = await dispatch(
        projectActions.getProjectByIdAction(project.id),
      ).unwrap();

      setEditingProject(normalizeProject(response));
    } catch (error) {
      toast.error("Failed to load project details");

      console.error(error);

      setEditingProject(project);
    } finally {
      toast.dismiss(toastId);
      setIsEditModalOpen(true);
    }
  };

  // Update project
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

      void fetchProjects();
    } catch (error) {
      toast.error(
        typeof error === "string" ? error : "Failed to update project",
      );

      console.error(error);

      throw error;
    }
  };

  // Delete project
  const handleDeleteClick = (id: number) => {
    setProjectToDelete(id);
    setIsDeleteModalOpen(true);
  };

  const closeDeleteModal = () => {
    setIsDeleteModalOpen(false);
    setProjectToDelete(null);
  };

  const handleDeleteConfirm = async () => {
    if (projectToDelete === null) return;

    try {
      await dispatch(
        projectActions.deleteProjectAction(projectToDelete),
      ).unwrap();

      toast.success("Project deleted successfully!");

      closeDeleteModal();

      void fetchProjects();
    } catch (error) {
      toast.error(
        typeof error === "string" ? error : "Failed to delete project",
      );

      console.error(error);
    }
  };

  // Navigate to project details
  const handleViewProject = (id: number, tab?: string) => {
    const basePath = window.location.pathname.startsWith("/admin")
      ? "/admin"
      : "/manager";

    navigate(`${basePath}/projects/${id}${tab ? `?tab=${tab}` : ""}`);
  };

  // Filter and sort projects
  const filtered = useMemo(() => {
    const term = debouncedSearch.trim().toLowerCase();

    return projects
      .filter((project) => {
        const matchesStatus =
          filterStatus === "All" ||
          project.status === filterStatus ||
          (filterStatus === "Ongoing" && project.status === "On Track");

        const matchesSearch =
          !term ||
          (project.project_name || "").toLowerCase().includes(term) ||
          (project.description || "").toLowerCase().includes(term);

        return matchesStatus && matchesSearch;
      })
      .sort((a, b) =>
        sortOrder === "latest" ? b.id - a.id : a.id - b.id,
      );
  }, [projects, filterStatus, sortOrder, debouncedSearch]);

  // Project statistics
  const stats = useMemo(() => {
    const count = (...statuses: ProjectStatus[]) =>
      projects.filter((project) => statuses.includes(project.status)).length;

    return {
      total: projects.length,
      ongoing: count("Ongoing", "On Track"),
      completed: count("Completed"),
      delayed: count("Delayed"),
      planned: count("Planned"),
      onhold: count("On Hold"),
    };
  }, [projects]);

  return (
    <>
      <Navbar title="Projects" breadcrumb={["InfraPilot", "Projects"]} />

      <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
        {/* Header */}
        {isPM ? (
          <div className="mb-8">
            <h1 className="inline-flex items-center gap-2 text-2xl font-extrabold text-primary tracking-tight">
              <span className="h-7 w-1.5 rounded-full bg-primary" />
              Site / Project Management
            </h1>

            <p className="text-slate-500 text-sm">
              Real-time infrastructure projects and budget monitoring.
            </p>
          </div>
        ) : (
          <ProjectsHeader
            onCreateProject={() => setShowForm(true)}
            onConvertQuotation={() => setShowConvertModal(true)}
          />
        )}

        {/* Statistics */}
        <ProjectStats stats={stats} onFilter={handleFilterChange} />

        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
          {/* Left Column */}
          <div className="lg:col-span-2 space-y-4">
            {/* Search and Filters */}
            <ProjectFilters
              search={search}
              filterStatus={filterStatus}
              sortOrder={sortOrder}
              stats={stats}
              onSearchChange={(value) => {
                setSearch(value);
                resetPages();
              }}
              onFilterStatusChange={handleFilterChange}
              onSortOrderChange={(value) => {
                setSortOrder(value);
                resetPages();
              }}
            />

            {/* Project Progress */}
            <ProjectProgress
              projects={filtered}
              totalProjects={projects.length}
              isLoading={isLoading}
              currentPage={progressPage}
              onPageChange={setProgressPage}
              onViewProject={handleViewProject}
            />
          </div>

          {/* Right Column */}
          <ProjectActivity
            activities={activities}
            activeTab={actTab}
            onTabChange={setActTab}
          />
        </div>

        {/* Master Projects Overview */}
        <ProjectsTable
          projects={filtered}
          isLoading={isLoading}
          currentPage={tablePage}
          pageSize={TABLE_PER_PAGE}
          onPageChange={setTablePage}
          onViewProject={handleViewProject}
          onEditProject={handleEditClick}
          onDeleteProject={handleDeleteClick}
          isProjectManager={user?.role === "ProjectManager"}
        />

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
