import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import toast from "react-hot-toast";
import Navbar from "../../components/common/Navbar";
import StatCard from "../../components/common/StatCard";
import NewProjectModal from "../../components/dashboard/NewProjectModal";
import CreateUserModal from "../../components/forms/CreateUserModal";
import PageTransition from "../../components/common/PageTransition";
import CreateBOQModal from "../../components/forms/CreateBOQModal";
import { formatCompactCurrency } from "../../utils/currencyUtils";

import { projectService, normalizeProjectStatus } from "../../services/projectService";
import { financeService } from "../../services/financeService";
import { boqService } from "../../services/boqService";
import { userService } from "../../services/userService";
import { dashboardService } from "../../services/dashboardService";
import { generateProjectListPDF } from "../../utils/projectPDFGenerator";
import { notificationService } from "../../services/notificationService";
import type { Project, ProjectStatus } from "../../types/project";
import type { Notification } from "../../services/notificationService";

// ─── Styling Helpers ──────────────────────────────────────────────────────────
const statusBadge: Record<ProjectStatus, string> = {
  Planned: "bg-slate-100 text-slate-500",
  Ongoing: "bg-green-100 text-success",
  Delayed: "bg-red-100 text-danger",
  Completed: "bg-blue-100 text-primary",
  "On Hold": "bg-amber-100 text-warning",
  "On Track": "bg-emerald-100 text-emerald-600",
};

const statusDot: Record<ProjectStatus, string> = {
  Planned: "bg-slate-400",
  Ongoing: "bg-success",
  Delayed: "bg-danger",
  Completed: "bg-primary",
  "On Hold": "bg-warning",
  "On Track": "bg-emerald-500",
};

const progressPulse: Record<ProjectStatus, string> = {
  Planned: "bg-slate-300",
  Ongoing: "bg-success",
  Delayed: "bg-danger",
  Completed: "bg-primary",
  "On Hold": "bg-warning",
  "On Track": "bg-emerald-500",
};

export const formatProgress = (val: number | string | undefined | null): string => {
  if (val === undefined || val === null || val === '') return "0";
  const num = Number(val);
  if (isNaN(num)) return "0";
  return parseFloat(num.toFixed(2)).toString();
};

// ─── Main Component ──────────────────────────────────────────────────────────
const AdminDashboard = () => {
  const [timeFilter, setTimeFilter] = useState("This Year");
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [isBOQModalOpen, setIsBOQModalOpen] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [graphData, setGraphData] = useState<any[]>([]);
  const [systemAlerts, setSystemAlerts] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // Pagination
  const [progressPage, setProgressPage] = useState(0);
  const [tablePage, setTablePage] = useState(0);
  const PROGRESS_PER_PAGE = 6;
  const TABLE_PER_PAGE = 10;

  const [dashboardStats, setDashboardStats] = useState({
    totalRevenue: 0,
    totalExpenses: 0,
    profitLoss: 0,
    activeUsers: 0,
    pendingApprovals: 0,
    actionItems: 0,
    siteIssuesOpen: 0,
    totalLabourToday: 0,
    materialUsedToday: 0,
    projectOverview: {
      total: 0,
      active: 0,
      planned: 0,
      completed: 0,
      delayed: 0,
      onHold: 0
    }
  });

  const [kpiComparison, setKpiComparison] = useState({
    current_month: 0,
    previous_month: 0,
    difference: 0,
  });

  const [disciplineProgress, setDisciplineProgress] = useState<any[]>([]);

  const fetchDashboardData = useCallback(async () => {
    try {
      setIsLoading(true);
      console.log("Dashboard: Fetching from /api/v1/dashboard/admin...");

      const [data, invoicesRes, liveProjectsRes] = await Promise.all([
        dashboardService.getAdminDashboard(),
        financeService.getInvoices(100, 0).catch(() => []),
        projectService.getProjects(100, 0).catch(() => ({ items: [] })),
      ]);
      console.log("Dashboard: API response received", data);

      // --- Map stats from API response shape ---
      const po = (data.project_overview || {}) as any;
      const financial = (data.financial || {}) as any;
      const vitals = (data.vitals || {}) as any;

      // Invoices sum for reliable total revenue across all projects
      const invoices = Array.isArray(invoicesRes) ? invoicesRes : ((invoicesRes as any)?.items || (invoicesRes as any)?.data || []);
      const invoiceRevenue = invoices.reduce((sum: number, inv: any) => sum + (Number(inv.total_amount) || Number(inv.amount) || 0), 0);
      const kpiCurrentMonth = Number(data.kpi_comparison?.current_month) || 0;
      const apiRevenue = Number(financial.revenue) || 0;
      // Total Revenue should never be lower than current month KPI revenue
      const resolvedTotalRevenue = Math.max(apiRevenue, invoiceRevenue, kpiCurrentMonth);
      const totalExpenses = Number(financial.expense) || 0;
      const profitLoss = resolvedTotalRevenue - totalExpenses;

      // Check for locally synced overrides from Projects module
      let localOverrides: Record<string, string> = {};
      try {
        const stored = localStorage.getItem("infrapilot_project_status_overrides");
        if (stored) localOverrides = JSON.parse(stored);
      } catch (e) {
        // ignore
      }

      const liveProjectsList = Array.isArray(liveProjectsRes) ? liveProjectsRes : ((liveProjectsRes as any)?.items || (liveProjectsRes as any)?.data || []);
      const liveMap = new Map<number, Project>();
      liveProjectsList.forEach((lp: Project) => {
        if (lp && lp.id) liveMap.set(Number(lp.id), lp);
      });

      // Projects: master_projects[] -> map to Project shape with unified status
      const projectsList = (data.master_projects || []).map((p: any) => {
        const pId = Number(p.id);
        const liveProj = liveMap.get(pId);

        let resolvedStatus: ProjectStatus;
        if (liveProj && liveProj.status) {
          resolvedStatus = normalizeProjectStatus(liveProj.status);
        } else if (p.status || p.health) {
          resolvedStatus = normalizeProjectStatus(p.status || p.health);
        } else if (localOverrides && localOverrides[pId]) {
          resolvedStatus = normalizeProjectStatus(localOverrides[pId]);
        } else {
          resolvedStatus = "Planned";
        }

        return {
          id: p.id,
          project_name: (liveProj && liveProj.project_name) || p.name,
          start_date: (liveProj && liveProj.start_date) || p.start_date,
          end_date: (liveProj && liveProj.end_date) || p.end_date,
          completion_percentage: (() => {
            const raw = (liveProj && liveProj.completion_percentage !== undefined) ? liveProj.completion_percentage : (p.progress ?? 0);
            const num = typeof raw === 'number' ? raw : parseFloat(String(raw || 0));
            return isNaN(num) ? 0 : parseFloat(num.toFixed(2));
          })(),
          status: resolvedStatus,
          performance_score: p.performance_score,
        } as unknown as Project;
      });

      // Ensure projects are sorted consistently by ID ascending (matching dashboard view)
      const sortedProjectsList = [...projectsList].sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
      setProjects(sortedProjectsList);

      // Compute consistent project counts matching the projects displayed on dashboard
      const hasProjects = sortedProjectsList.length > 0;
      const totalProjectsCount = hasProjects ? sortedProjectsList.length : (Number(po.total) || 0);
      const ongoingProjectsCount = hasProjects
        ? sortedProjectsList.filter(p => p.status === "Ongoing" || p.status === "On Track").length
        : (Number(po.active) || 0);
      const plannedProjectsCount = hasProjects
        ? sortedProjectsList.filter(p => p.status === "Planned").length
        : (Number(po.planned) || 0);
      const completedProjectsCount = hasProjects
        ? sortedProjectsList.filter(p => p.status === "Completed").length
        : (Number(po.completed) || 0);
      const delayedProjectsCount = hasProjects
        ? sortedProjectsList.filter(p => p.status === "Delayed").length
        : (Number(po.delayed) || 0);
      const onHoldProjectsCount = hasProjects
        ? sortedProjectsList.filter(p => p.status === "On Hold").length
        : (Number(po.on_hold || po.paused) || 0);

      setDashboardStats({
        totalRevenue: resolvedTotalRevenue,
        totalExpenses: totalExpenses,
        profitLoss: profitLoss,
        activeUsers: Number(data.active_users) || 0,
        pendingApprovals: Number(vitals.pending_approvals) || 0,
        actionItems: Number(vitals.action_items) || 0,
        siteIssuesOpen: Number(vitals.site_issues_open) || 0,
        totalLabourToday: Number(vitals.total_labour_today) || 0,
        materialUsedToday: Number(vitals.material_used_today) || 0,
        projectOverview: {
          total: totalProjectsCount,
          active: ongoingProjectsCount,
          planned: plannedProjectsCount,
          completed: completedProjectsCount,
          delayed: delayedProjectsCount,
          onHold: onHoldProjectsCount,
        }
      });

      // KPI comparison
      if (data.kpi_comparison) {
        setKpiComparison(data.kpi_comparison);
      }

      // Discipline progress (used for chart)
      const discipline = Array.isArray(data.discipline_progress) ? data.discipline_progress : [];
      setDisciplineProgress(discipline);

      // System Critical Alerts: fetch true alerts in background (Non-blocking)
      notificationService.getAlertsOnly()
        .then((alertsData) => {
          const criticalOnes = (alertsData || []).filter(n => n.type === "Alert" || n.type === "Approval").slice(0, 8);
          setSystemAlerts(criticalOnes);
        })
        .catch((err) => {
          console.warn("Non-blocking alerts fetch warning:", err?.message);
        });

      // Activity / alerts feed from recent_activities
      const activities = Array.isArray(data.recent_activities) ? data.recent_activities : [];
      const ACTIVITY_ICONS: Record<string, string> = {
        UPDATE_USER: "👤", DELETE_USER: "🗑️", CREATE_USER: "👤+",
        UPDATE_PROJECT: "🏗️", DELETE_PROJECT: "🗑️", CREATE_PROJECT: "🏗️+",
        UPDATE_INVOICE: "🧾", CREATE_INVOICE: "🧾+", DELETE_INVOICE: "🗑️",
      };
      setAlerts(activities.map((a: any) => ({
        user: a.user || "System",
        action: `${a.description || a.type}${a.project_name && a.project_name !== "Global" ? ` — ${a.project_name}` : ""}`,
        time: a.time || "Recent",
        rawTime: a.time || "",
        type: (a.type || "").toLowerCase().includes("delete") ? "alert" :
          (a.type || "").toLowerCase().includes("invoice") ? "money" : "task",
        icon: ACTIVITY_ICONS[a.type] || "🔔",
        color: (a.type || "").toLowerCase().includes("delete") ? "bg-red-50 text-red-500" :
          (a.type || "").toLowerCase().includes("invoice") ? "bg-amber-50 text-amber-500" :
            "bg-blue-50 text-blue-500",
      })));

      // Discipline dataset is stored entirely into state; we construct the timeline via useEffect
      if (discipline.length === 0) {
        setGraphData([{ name: "None", budget: 0, actual: 0 }]);
      }

    } catch (error) {
      console.error("Dashboard: /api/v1/dashboard/admin failed", error);
      toast.error("Failed to load dashboard data");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const lastFocusFetchTimeRef = useRef<number>(0);

  // Reflect project status changes & window focus with 30-second cooldown
  useEffect(() => {
    const handleStatusSync = () => {
      fetchDashboardData();
    };
    const handleFocusSync = () => {
      const now = Date.now();
      // Cooldown: at least 30 seconds must pass before refetching on window focus
      if (now - lastFocusFetchTimeRef.current < 30000) {
        return;
      }
      lastFocusFetchTimeRef.current = now;
      fetchDashboardData();
    };
    window.addEventListener("project-status-updated", handleStatusSync);
    window.addEventListener("focus", handleFocusSync);
    return () => {
      window.removeEventListener("project-status-updated", handleStatusSync);
      window.removeEventListener("focus", handleFocusSync);
    };
  }, [fetchDashboardData]);

  // Generate timeline data for the graph depending on timeFilter
  useEffect(() => {
    if (disciplineProgress.length === 0) return;

    // Use the first discipline (General) or sum them to trace the primary timeline
    const targetPlanned = disciplineProgress[0]?.planned_percent || 0;
    const targetActual = disciplineProgress[0]?.actual_percent || 0;
    const d = new Date();

    if (timeFilter === "This Year") {
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const currentMonth = d.getMonth();
      const mapped = months.map((m, i) => {
        // Curve Planned Budget up to target linearly
        const budget = Number(((targetPlanned / 11) * i).toFixed(2));

        let actual = 0;
        if (i <= currentMonth) {
          // Curve Actual Cost up to the target on the current month
          actual = currentMonth === 0 ? targetActual : Number(((targetActual / currentMonth) * i).toFixed(2));
        }

        return { name: m, budget, actual };
      });
      setGraphData(mapped);
    } else {
      // "This Month" filter
      const weeks = ["Week 1", "Week 2", "Week 3", "Week 4"];
      const currentWeek = Math.min(Math.floor(d.getDate() / 7), 3);
      const mapped = weeks.map((w, i) => {
        const budget = Number(((targetPlanned / 3) * i).toFixed(2));
        let actual = 0;
        if (i <= currentWeek) {
          actual = currentWeek === 0 ? targetActual : Number(((targetActual / currentWeek) * i).toFixed(2));
        }
        return { name: w, budget, actual };
      });
      setGraphData(mapped);
    }
  }, [disciplineProgress, timeFilter]);

  const navigate = useNavigate();

  const handleViewProject = (id: number) => {
    navigate(`/admin/projects/${id}`);
  };

  const handleDownloadCSV = () => {
    const now = new Date();
    const dateStr = now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    const genStr = `Generated: ${dateStr} ${timeStr}`;

    const totalCount = dashboardStats.projectOverview.total;
    const ongoingCount = dashboardStats.projectOverview.active;
    const completedCount = dashboardStats.projectOverview.completed;
    const delayedCount = dashboardStats.projectOverview.delayed;

    const lines: string[] = [
      `"COMPANY PORTFOLIO OVERVIEW"`,
      `"${genStr}"`,
      `""`,
      `"Total Projects",${totalCount}`,
      `"Ongoing",${ongoingCount}`,
      `"Completed",${completedCount}`,
      `"Delayed",${delayedCount}`,
      `""`,
      `"ID","Site / Project","Start Date","End Date","Total Progress","Health"`,
    ];

    projects.forEach((p) => {
      const id = p.id ? `PRJ-${p.id}` : "-";
      const name = (p.project_name || "").replace(/"/g, '""');
      const start = p.start_date || "-";
      const end = p.end_date || "-";
      const completion = `${formatProgress(p.completion_percentage)}%`;
      const status = p.status || "-";
      lines.push(`"${id}","${name}","${start}","${end}","${completion}","${status}"`);
    });

    lines.push(`""`);
    lines.push(`"Prepared By: ___________"`);
    lines.push(`"Reviewed By: ___________"`);
    lines.push(`"Approved By: ___________"`);

    const csvContent = lines.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `company_portfolio_overview_${now.toISOString().split("T")[0]}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCreateUser = async (userData: any) => {
    try {
      await userService.createUser(userData);
      toast.success("User created successfully!");
      setIsUserModalOpen(false);
      fetchDashboardData(); // Refresh stats
    } catch (error) {
      toast.error("Failed to create user");
    }
  };

  const handleCreateProject = async (projectData: any) => {
    try {
      await projectService.createProject(projectData);
      toast.success("Project created successfully!");
      setIsNewProjectModalOpen(false);
      fetchDashboardData();
    } catch (error) {
      toast.error("Failed to create project");
    }
  };

  const handleCreateBOQ = async (boqData: any) => {
    try {
      await boqService.createBoq(boqData);
      toast.success("BOQ item created successfully!");
      setIsBOQModalOpen(false);
    } catch (error) {
      toast.error("Failed to create BOQ item");
    }
  };

  return (
    <>
      <Navbar
        title="Admin Overview"
        breadcrumb={["InfraPilot", "Dashboard", "Admin"]}
      />

      <PageTransition className="p-4 sm:p-6 bg-slate-50 min-h-screen font-inter">
        {/* Header Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
              Project Pulse
            </h1>
            <p className="text-slate-500 text-sm">
              Real-time infrastructure health and budget monitoring.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setIsNewProjectModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 shadow-sm transition-all"
            >
              + New Project
            </button>
            <button
              onClick={() => setIsUserModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 shadow-sm transition-all"
            >
              + Create User
            </button>
            <button
              onClick={() => setIsBOQModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 shadow-sm transition-all"
            >
              + Create BOQ
            </button>

          </div>
        </div>

        {/* Top Feature Stats - Project Overview */}
        <div className="mb-6">
          <h2 className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">
            Project Overview
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-5">
            <StatCard
              title="Total Projects"
              value={String(dashboardStats.projectOverview.total)}
              sub="Master projects"
              accent="text-primary"
            />
            <StatCard
              title="Ongoing Projects"
              value={String(dashboardStats.projectOverview.active)}
              sub="On-going sites"
              accent="text-blue-500"
            />
            <StatCard
              title="Planned Projects"
              value={String(dashboardStats.projectOverview.planned ?? 0)}
              sub="Scheduled sites"
              accent="text-indigo-500"
            />
            <StatCard
              title="Completed Projects"
              value={String(dashboardStats.projectOverview.completed)}
              sub="Handed over"
              accent="text-emerald-500"
            />
            <StatCard
              title="Delayed Projects"
              value={String(dashboardStats.projectOverview.delayed)}
              sub="At high risk"
              accent="text-rose-500"
            />
            <StatCard
              title="On Hold Projects"
              value={String(dashboardStats.projectOverview.onHold ?? 0)}
              sub="Paused sites"
              accent="text-amber-500"
            />
          </div>
        </div>

        {/* Financial Overview */}
        <div className="mb-6">
          <h2 className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">
            Financial Status
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <StatCard
              title="Total Revenue"
              value={formatCompactCurrency(dashboardStats.totalRevenue)}
              sub="Total Invoiced"
              accent="text-indigo-500"
            />
            <StatCard
              title="Total Expenses"
              value={formatCompactCurrency(dashboardStats.totalExpenses)}
              sub="Payments & Purchases"
              accent="text-orange-500"
            />
            <StatCard
              title="Profit / Loss"
              value={`${dashboardStats.profitLoss > 0 ? '+ ' : ''}${formatCompactCurrency(dashboardStats.profitLoss)}`}
              sub="Net Margin"
              accent={dashboardStats.profitLoss >= 0 ? "text-green-600" : "text-danger"}
            />
          </div>
        </div>

        {/* Operations & Vitals */}
        <div className="mb-8">
          <h2 className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">
            Operations &amp; Vitals
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <StatCard
              title="Active Users"
              value={dashboardStats.activeUsers.toString()}
              sub={`Across ${projects.length} sites`}
              accent="text-sky-500"
            />
            <StatCard
              title="Pending Approvals"
              value={dashboardStats.pendingApprovals.toString()}
              sub="Awaiting review"
              accent="text-amber-500"
            />
            <StatCard
              title="Action Items"
              value={dashboardStats.actionItems.toString()}
              sub="Requires action"
              accent="text-orange-500"
            />
            <StatCard
              title="Site Issues Open"
              value={dashboardStats.siteIssuesOpen.toString()}
              sub="Open tickets"
              accent="text-danger"
            />
            <StatCard
              title="Labour Today"
              value={dashboardStats.totalLabourToday.toString()}
              sub="On-site workers"
              accent="text-emerald-500"
            />
            <StatCard
              title="Material Used Today"
              value={dashboardStats.materialUsedToday.toString()}
              sub="Items consumed"
              accent="text-violet-500"
            />
          </div>
        </div>

        {/* KPI Comparison */}
        <div className="mb-8">
          <h2 className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">
            KPI — Month on Month
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Current Month</p>
              <p className="text-2xl font-black text-indigo-600">{formatCompactCurrency(kpiComparison.current_month)}</p>
              <p className="text-xs text-slate-400 mt-1">Revenue this month</p>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Previous Month</p>
              <p className="text-2xl font-black text-slate-600">{formatCompactCurrency(kpiComparison.previous_month)}</p>
              <p className="text-xs text-slate-400 mt-1">Revenue last month</p>
            </div>
            <div className={`bg-white rounded-2xl p-5 shadow-sm border border-slate-100 border-l-4 ${kpiComparison.difference >= 0 ? 'border-l-emerald-400' : 'border-l-red-400'}`}>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Difference</p>
              <p className={`text-2xl font-black ${kpiComparison.difference >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                {kpiComparison.difference >= 0 ? '+' : ''}{formatCompactCurrency(kpiComparison.difference)}
              </p>
              <p className="text-xs text-slate-400 mt-1">{kpiComparison.difference >= 0 ? 'Growth' : 'Decline'} vs last month</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
          {/* Main Chart Section */}
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  Discipline Progress
                </h2>
                <p className="text-xs text-slate-400">
                  Planned vs Actual % progress across disciplines
                </p>
              </div>
              <select
                value={timeFilter}
                onChange={(e) => setTimeFilter(e.target.value)}
                className="text-xs font-bold text-slate-500 bg-slate-50 border-none rounded-lg px-3 py-1.5 focus:ring-0"
              >
                <option value="This Year">This Year</option>
                <option value="This Month">This Month</option>
              </select>
            </div>
            <div className="h-[300px] w-full relative">
              {!isLoading && graphData.length > 0 ? (
                <ResponsiveContainer
                  width="100%"
                  height={300}
                  debounce={100}
                >
                  <ComposedChart
                    data={graphData}
                    margin={{ top: 5, right: 10, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#f1f5f9"
                    />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#94a3b8", fontSize: 12 }}
                      dy={10}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#94a3b8", fontSize: 12 }}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "none",
                        boxShadow: "0 10px 15px -3px rgb(0 0 0 / 0.1)",
                      }}
                    />
                    <Legend
                      iconType="circle"
                      wrapperStyle={{ paddingTop: "20px" }}
                    />
                    <Area type="monotone" dataKey="actual" name="Actual Cost" stroke="#f43f5e" strokeWidth={2} fill="#f43f5e" fillOpacity={0.05} dot={{ r: 4, strokeWidth: 2, fill: "#f43f5e" }} activeDot={{ r: 6 }} />
                    <Line type="monotone" dataKey="budget" name="Planned Budget" stroke="#3b82f6" strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "#3b82f6" }} activeDot={{ r: 6 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                  <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin mb-4" />
                  <p className="text-xs font-bold uppercase tracking-widest">
                    Loading Analytics...
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Activity Panel */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 flex flex-col">
            <div className="px-6 py-5 border-b border-slate-50 flex justify-between items-center">
              <h2 className="font-bold text-slate-800">Activity Pulse</h2>
            </div>
            <div className="flex-1 p-6 space-y-6 overflow-y-auto max-h-[400px]">
              {alerts.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 opacity-50">
                  <span className="text-2xl mb-2">✨</span>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    No Alerts
                  </p>
                </div>
              ) : (
                alerts.map((act, i) => (
                  <div key={i} className="flex gap-4 group">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${act.color || (act.type === "alert"
                        ? "bg-red-50 text-red-500"
                        : act.type === "money"
                          ? "bg-green-50 text-green-500"
                          : "bg-blue-50 text-blue-500")
                        }`}
                    >
                      {act.icon || (
                        <>
                          {act.type === "task" && "✔"}
                          {act.type === "money" && "₹"}
                          {act.type === "photo" && "📷"}
                          {act.type === "alert" && "⚠️"}
                        </>
                      )}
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

        {/* Lower Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
          {/* Critical Alerts */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 border-l-4 border-l-red-500">
            <div className="flex items-center gap-2 mb-6">
              <span className="text-red-500 font-bold">⚠️</span>
              <h2 className="font-bold text-slate-800">Critical Alerts</h2>
            </div>
            <div className="space-y-4 max-h-[250px] overflow-y-auto pr-1 custom-scrollbar">
              {systemAlerts.length === 0 ? (
                <div className="text-center py-6">
                  <p className="text-2xl mb-1">✅</p>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                    All Systems Healthy
                  </p>
                </div>
              ) : (
                systemAlerts.map((alert, i) => (
                  <div
                    key={i}
                    className="p-3 bg-red-50 rounded-xl flex items-start gap-3 border border-red-100/50 hover:bg-red-100/50 transition-all cursor-pointer"
                    onClick={() => {
                      if ((alert as any).project_id) handleViewProject((alert as any).project_id);
                    }}
                  >
                    <div className="w-2 h-2 rounded-full bg-red-500 mt-1.5 animate-pulse" />
                    <div className="flex-1">
                      <p className="text-xs font-bold text-red-900 flex justify-between items-center">
                        {alert.title}
                        <span className="text-[8px] px-1.5 py-0.5 bg-red-100 text-red-600 rounded">
                          {alert.type}
                        </span>
                      </p>
                      <p className="text-[10px] text-red-700 mt-1 font-medium leading-relaxed">
                        {alert.description}
                      </p>
                      <p className="text-[9px] text-red-400 mt-0.5">
                        {new Date(alert.timestamp).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Project Progress */}
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 lg:col-span-2">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-bold text-slate-800">Project Progress</h2>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                {projects.length} OF {projects.length} PROJECTS
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {isLoading ? (
                <div className="col-span-2 py-8 text-center text-slate-400 italic text-sm">
                  Loading progress...
                </div>
              ) : projects.length === 0 ? (
                <div className="col-span-2 py-8 text-center text-slate-400 italic text-sm">
                  No projects available.
                </div>
              ) : (
                projects
                  .slice(progressPage * PROGRESS_PER_PAGE, (progressPage + 1) * PROGRESS_PER_PAGE)
                  .map((p, i) => (
                    <div key={i} className="group cursor-pointer" onClick={() => handleViewProject(p.id)}>
                      <div className="flex justify-between items-center mb-1">
                        <p className="text-[10px] font-black text-primary/70 uppercase tracking-widest">
                          PRJ-{p.id}
                        </p>
                        <span className="text-[10px] font-bold text-slate-400">
                          {formatProgress(p.completion_percentage)}%
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-700 group-hover:text-primary transition-colors mb-2 truncate">
                        {p.project_name}
                      </p>
                      <div className="w-full h-1.5 bg-slate-50 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${progressPulse[p.status] || "bg-slate-300"} transition-all duration-1000`}
                          style={{ width: `${Math.min(100, Math.max(0, Number(formatProgress(p.completion_percentage))))}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center gap-1.5">
                          <span className={`w-1.5 h-1.5 rounded-full ${statusDot[p.status] || "bg-slate-400"}`} />
                          <span className="text-[9px] font-bold text-slate-400 uppercase">{p.status}</span>
                        </div>
                        <span className="text-[9px] text-slate-400 font-medium">{p.end_date}</span>
                      </div>
                    </div>
                  ))
              )}
            </div>
            {/* Progress Pagination */}
            {projects.length > PROGRESS_PER_PAGE && (
              <div className="flex items-center justify-between mt-6 pt-4 border-t border-slate-50">
                <span className="text-xs text-slate-400 font-medium">
                  {progressPage * PROGRESS_PER_PAGE + 1}–{Math.min((progressPage + 1) * PROGRESS_PER_PAGE, projects.length)} of {projects.length} projects
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setProgressPage(p => Math.max(0, p - 1))}
                    disabled={progressPage === 0}
                    className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                  <div className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-xs font-bold text-slate-700">
                    {progressPage + 1}
                  </div>
                  <button
                    onClick={() => setProgressPage(p => Math.min(Math.ceil(projects.length / PROGRESS_PER_PAGE) - 1, p + 1))}
                    disabled={progressPage >= Math.ceil(projects.length / PROGRESS_PER_PAGE) - 1}
                    className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>


        {/* Projects Overview Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-bold text-slate-800">
              Master Projects Overview
            </h2>
            <div className="flex items-center gap-4">
              <button
                onClick={() => {
                  const toastId = toast.loading("Generating PDF...");
                  try {
                    generateProjectListPDF(projects);
                    toast.success("PDF downloaded!", { id: toastId });
                  } catch (err) {
                    console.error("Failed to generate PDF:", err);
                    toast.error("Failed to download PDF", { id: toastId });
                  }
                }}
                className="flex items-center gap-1.5 text-xs text-primary font-bold hover:underline transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                Download PDF
              </button>
              <button
                onClick={() => {
                  handleDownloadCSV();
                  toast.success("Excel / CSV downloaded!");
                }}
                className="flex items-center gap-1.5 text-xs text-primary font-bold hover:underline transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Download CSV
              </button>
            </div>
          </div>
          {/* Mobile Card View */}
          <div className="block sm:hidden divide-y divide-slate-100">
            {isLoading ? (
              <div className="p-6 text-center text-slate-400 italic text-sm">
                Loading projects...
              </div>
            ) : projects.length === 0 ? (
              <div className="p-6 text-center text-slate-400 italic text-sm">
                No projects found.
              </div>
            ) : (
              projects
                .slice(tablePage * TABLE_PER_PAGE, (tablePage + 1) * TABLE_PER_PAGE)
                .map((p, i) => (
                  <div
                    key={i}
                    onClick={() => handleViewProject(p.id)}
                    className="p-4 hover:bg-slate-50/70 transition-all cursor-pointer space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-bold text-slate-800 text-sm">{p.project_name}</h4>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black tracking-widest uppercase shrink-0 ${statusBadge[p.status] || "bg-slate-100 text-slate-500"}`}>
                        {p.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                      <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      <span>{p.start_date || "—"} to {p.end_date || "—"}</span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Progress</span>
                        <span className="font-bold text-slate-700">{formatProgress(p.completion_percentage)}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${progressPulse[p.status] || "bg-slate-300"}`}
                          style={{ width: `${Math.min(100, Math.max(0, Number(formatProgress(p.completion_percentage))))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left min-w-[650px]">
              <thead>
                <tr className="bg-slate-50/50 text-slate-400 text-[10px] font-bold uppercase tracking-[0.2em] border-b border-slate-50">
                  <th className="px-6 py-4">Site/Project</th>
                  <th className="px-6 py-4">Dates</th>
                  <th className="px-6 py-4">Total Progress</th>
                  <th className="px-6 py-4">Health</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {isLoading ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-slate-400 italic text-sm">
                      Loading projects...
                    </td>
                  </tr>
                ) : projects.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-slate-400 italic text-sm">
                      No projects found.
                    </td>
                  </tr>
                ) : (
                  projects
                    .slice(tablePage * TABLE_PER_PAGE, (tablePage + 1) * TABLE_PER_PAGE)
                    .map((p, i) => (
                      <tr
                        key={i}
                        onClick={() => handleViewProject(p.id)}
                        className="hover:bg-slate-50/50 transition-colors group cursor-pointer"
                      >
                        <td className="px-6 py-4 font-bold text-slate-700 whitespace-nowrap">
                          {p.project_name}
                        </td>
                        <td className="px-6 py-4 text-slate-500 font-medium text-xs whitespace-nowrap">
                          {p.start_date} To {p.end_date}
                        </td>
                        <td className="px-6 py-4 min-w-[180px]">
                          <div className="flex items-center gap-3">
                            <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${progressPulse[p.status] || "bg-slate-300"}`}
                                style={{ width: `${Math.min(100, Math.max(0, Number(formatProgress(p.completion_percentage))))}%` }}
                              />
                            </div>
                            <span className="text-xs font-bold text-slate-500 whitespace-nowrap">
                              {formatProgress(p.completion_percentage)}%
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-3 py-1 rounded-lg text-[10px] font-bold tracking-widest uppercase ${statusBadge[p.status] || "bg-slate-100 text-slate-500"}`}>
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
          {/* Table Pagination */}
          {projects.length > TABLE_PER_PAGE && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-4 border-t border-slate-50">
              <span className="text-xs text-slate-400 font-medium">
                {tablePage * TABLE_PER_PAGE + 1}–{Math.min((tablePage + 1) * TABLE_PER_PAGE, projects.length)} of {projects.length} projects
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setTablePage(p => Math.max(0, p - 1))}
                  disabled={tablePage === 0}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <div className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-xs font-bold text-slate-700">
                  {tablePage + 1}
                </div>
                <button
                  onClick={() => setTablePage(p => Math.min(Math.ceil(projects.length / TABLE_PER_PAGE) - 1, p + 1))}
                  disabled={tablePage >= Math.ceil(projects.length / TABLE_PER_PAGE) - 1}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            </div>
          )}
        </div>
      </PageTransition>

      <CreateUserModal
        isOpen={isUserModalOpen}
        onClose={() => setIsUserModalOpen(false)}
        onSubmit={handleCreateUser}
      />
      <NewProjectModal
        isOpen={isNewProjectModalOpen}
        onClose={() => setIsNewProjectModalOpen(false)}
        onSubmit={handleCreateProject}
      />
      <CreateBOQModal
        isOpen={isBOQModalOpen}
        projects={projects}
        onClose={() => setIsBOQModalOpen(false)}
        onSubmit={handleCreateBOQ}
      />

    </>
  );
};

export default AdminDashboard;
