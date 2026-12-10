import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import PageTransition from "../../components/common/PageTransition";
import Navbar from "../../components/common/Navbar";
import Modal from "../../components/common/Modal";
import ConfirmModal from "../../components/common/ConfirmModal";
import Pagination from "../../components/common/Pagination";
import { CustomSelect } from "../../components/common/CustomDropdown";
import toast from "react-hot-toast";
import { useProject } from "../../context/ProjectContext";
import {
  Plus, Search, Eye, Edit2, RotateCcw, Trash2,
  HeartPulse,
  AlertOctagon, ShieldCheck, Mail, Briefcase, Activity
} from "lucide-react";
import { safetyService } from "../../services/safetyService";
import { projectService } from "../../services/projectService";
import type { IncidentItem as SafetyItem, CreateIncidentRequest } from "../../services/safetyService";

const violationTypeColors: Record<string, string> = {
  "No Helmet": "bg-red-100 text-red-600 border-red-200",
  "Unsafe Equipment Usage": "bg-orange-100 text-orange-600 border-orange-200",
  "No Safety Harness": "bg-yellow-100 text-yellow-600 border-yellow-200",
  "Unsafe Scaffolding": "bg-amber-100 text-amber-600 border-amber-200",
  "Fire Hazard": "bg-rose-100 text-rose-600 border-rose-200",
  "Electrical Hazard": "bg-blue-100 text-blue-600 border-blue-200",
};

const VIOLATION_TYPES = [
  "No Helmet", "Unsafe Equipment Usage", "No Safety Harness",
  "Unsafe Scaffolding", "Fire Hazard", "Electrical Hazard",
];

const ManagerSafetyPage = () => {
  const navigate = useNavigate();
  const { tab } = useParams();
  // Align with sidebar paths: /manager/safety/incidents, /manager/safety/actions
  const activeTab = tab === "actions" ? "actions" : "incidents";
  const { selectedProjectId } = useProject();

  const [incidentList, setIncidentList] = useState<SafetyItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeStatFilter, setActiveStatFilter] = useState<"All" | "Compliance" | "HighRisk" | "Critical" | "Month">("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(20);
  const [breakdownPage, setBreakdownPage] = useState(0);
  const [sortOrder, setSortOrder] = useState<"latest" | "oldest">("latest");
  const [filterViolationType, setFilterViolationType] = useState("");
  const [filterProjectId, setFilterProjectId] = useState<number | "">("");
  const [filterChecklistStatus, setFilterChecklistStatus] = useState("");

  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<SafetyItem | null>(null);
  const [selectedIncidentTask, setSelectedIncidentTask] = useState<any | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [tasks, setTasks] = useState<{ id: number; title: string }[]>([]);
  const [taskCache, setTaskCache] = useState<Record<number, { id: number; title: string }[]>>({});

  useEffect(() => {
    const pids = Array.from(new Set(incidentList.map(item => Number(item.project_id)).filter(Boolean)));
    pids.forEach(pid => {
      if (!taskCache[pid]) {
        projectService.getTasks(pid).then(res => {
          const items = Array.isArray(res) ? res : ((res as any).items || (res as any).data || []);
          setTaskCache(prev => ({ ...prev, [pid]: items.map((t: any) => ({ id: t.id, title: t.title || t.name })) }));
        }).catch(() => { });
      }
    });
  }, [incidentList, taskCache]);

  const getTaskNameFromCache = (projectId: number, taskId: number) => {
    const cachedTasks = taskCache[projectId] || [];
    const task = cachedTasks.find(t => t.id === taskId);
    return task ? task.title : `Task #${taskId}`;
  };

  const fetchTasks = useCallback(async (projectId: number) => {
    if (!projectId) return;
    try {
      const res = await projectService.getTasks(projectId);
      const items = Array.isArray(res) ? res : (res.items || res.data || []);
      setTasks(items.map((t: any) => ({ id: t.id, title: t.title || t.name || `Task #${t.id}` })));
    } catch {
      setTasks([]);
    }
  }, []);

  const [projects, setProjects] = useState<any[]>([]);

  useEffect(() => {
    const fetchProjects = async () => {
      const userStr = localStorage.getItem('infrapilot_user');
      let currentUserId = 0;
      let localProjects: any[] = [];
      if (userStr) {
        try {
          const user = JSON.parse(userStr);
          currentUserId = user?.id || user?.user?.id || 0;
          localProjects = user?.assigned_projects || user?.user?.assigned_projects || [];
        } catch (e) { }
      }
      try {
        const [assignedRes, allProjRes] = await Promise.all([
          projectService.getAssignedProjects(currentUserId).catch(() => []),
          projectService.getProjects(100).catch(() => []),
        ]);
        const apiAssigned = Array.isArray(assignedRes) ? assignedRes : ((assignedRes as any).items || (assignedRes as any).data || []);
        const apiAll = Array.isArray(allProjRes) ? allProjRes : ((allProjRes as any).items || (allProjRes as any).data || []);
        const combined = apiAssigned.length > 0 ? apiAssigned : (localProjects.length > 0 ? localProjects : apiAll);
        setProjects(combined.length > 0 ? combined : apiAll);
      } catch (err) {
        console.error("Failed to fetch projects", err);
        setProjects(localProjects);
      }
    };
    fetchProjects();
  }, []);

  const getProjectName = (projId: number) => {
    const project = projects.find(p => Number(p.id || p.project_id) === Number(projId));
    return project ? (project.name || project.project_name) : `Project #${projId}`;
  };

  // Ensure project name is available when viewing a record — fetch if missing
  useEffect(() => {
    if (!isViewModalOpen || !selectedIncident) return;
    const pid = Number(selectedIncident.project_id);
    const found = projects.find(p => Number(p.id || p.project_id) === pid);
    if (!found) {
      (async () => {
        try {
          const proj = await projectService.getProjectById(pid);
          setProjects(prev => {
            const exists = prev.find(p => Number(p.id || p.project_id) === pid);
            if (exists) return prev;
            return [...prev, proj];
          });
        } catch (e) {
          // ignore
        }
      })();
    }

    const taskId = Number(selectedIncident.task_id);
    if (taskId) {
      (async () => {
        try {
          const task = await projectService.getTask(pid, taskId);
          setSelectedIncidentTask(task || null);
        } catch (e) {
          setSelectedIncidentTask(null);
        }
      })();
    } else {
      setSelectedIncidentTask(null);
    }
  }, [isViewModalOpen, selectedIncident, projects]);

  const defaultForm = (): CreateIncidentRequest => ({
    project_id: selectedProjectId || projects[0]?.id || 0,
    task_id: null,
    date: new Date().toISOString().split("T")[0],
    violation_type: "No Helmet",
    description: "",
    injury_details: "",
    action_taken: "",
    responsible_person: "",
    safety_checklist_status: "pending",
    ppe_compliance: true,
  });

  const [formData, setFormData] = useState<CreateIncidentRequest>(defaultForm());

  // ── DATA ──────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      // When "All Projects" (filterProjectId === "") is selected, omit project_id so all projects' safety records are returned
      const projectId = filterProjectId !== "" ? Number(filterProjectId) : undefined;
      const res = await safetyService.listIncidents(projectId, filterViolationType || undefined);
      const items = (res.items || []).sort((a: SafetyItem, b: SafetyItem) => Number(b.id) - Number(a.id));
      setIncidentList(items);
    } catch {
      toast.error("Failed to load safety records from the command center");
    } finally {
      setIsLoading(false);
    }
  }, [filterViolationType, filterProjectId]);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { setCurrentPage(1); }, [searchTerm, filterViolationType, filterProjectId, filterChecklistStatus, activeStatFilter, sortOrder]);
  useEffect(() => { setActiveStatFilter("All"); }, [activeTab]);
  useEffect(() => {
    const pid = Number(formData.project_id);
    if (pid) fetchTasks(pid);
  }, [formData.project_id, fetchTasks]);

  // ── STATS ─────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const total = incidentList.length;
    const critical = incidentList.filter(i => i.violation_type === "Electrical Hazard" || i.violation_type === "Fire Hazard").length;
    const noInjury = incidentList.filter(i => {
      const t = (i.injury_details || "").trim().toLowerCase();
      return !t || t.includes("no injury") || t.includes("none") || t.includes("n/a") || t === "-";
    }).length;

    const ppeCompliant = incidentList.filter(i => i.ppe_compliance).length;
    const checklistDone = incidentList.filter(i => i.safety_checklist_status === "completed").length;

    const ppeRate = total > 0 ? (ppeCompliant / total) * 100 : 100;
    const checklistRate = total > 0 ? (checklistDone / total) * 100 : 100;
    const injuryFreeRate = total > 0 ? (noInjury / total) * 100 : 100;

    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    const thisMonthCount = incidentList.filter(item => {
      const itemDate = new Date(item.date);
      return itemDate.getMonth() === currentMonth && itemDate.getFullYear() === currentYear;
    }).length;

    return {
      total, critical,
      compliance: Math.round((noInjury / (total || 1)) * 100),
      siteSafety: Math.round((ppeRate + checklistRate + injuryFreeRate) / 3),
      thisMonthCount,
    };
  }, [incidentList]);

  // ── FILTERED LIST ─────────────────────────────────────────────
  const filteredList = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    let data = incidentList.filter(i =>
      (filterProjectId === "" || Number(i.project_id) === Number(filterProjectId)) &&
      (!term || i.description.toLowerCase().includes(term) ||
        (i.responsible_person || (i as any).supervised_person || "").toLowerCase().includes(term) ||
        i.violation_type.toLowerCase().includes(term) ||
        getProjectName(Number(i.project_id)).toLowerCase().includes(term)) &&
      (!filterViolationType || i.violation_type === filterViolationType) &&
      (!filterChecklistStatus || (i.safety_checklist_status || "pending") === filterChecklistStatus)
    );

    if (activeStatFilter === "HighRisk") data = data.filter(i => i.violation_type === "Electrical Hazard" || i.violation_type === "Fire Hazard");
    if (activeStatFilter === "Compliance") data = data.filter(i => !i.injury_details || i.injury_details.toLowerCase().includes("no injury"));
    if (activeStatFilter === "Critical") data = data.filter(i => !!(i.injury_details && !i.injury_details.toLowerCase().includes("no injury")));
    if (activeStatFilter === "Month") {
      const currentMonth = new Date().getMonth();
      const currentYear = new Date().getFullYear();
      data = data.filter(item => {
        const itemDate = new Date(item.date);
        return itemDate.getMonth() === currentMonth && itemDate.getFullYear() === currentYear;
      });
    }

    return data.sort((a, b) => sortOrder === "latest" ? Number(b.id) - Number(a.id) : Number(a.id) - Number(b.id));
  }, [incidentList, searchTerm, filterProjectId, filterViolationType, filterChecklistStatus, activeStatFilter, sortOrder, projects]);

  const breakdown = useMemo(() => {
    const groups: Record<string, { total: number; resolved: number; unresolved: number }> = {};
    filteredList.forEach(q => {
      if (!groups[q.violation_type]) groups[q.violation_type] = { total: 0, resolved: 0, unresolved: 0 };
      groups[q.violation_type].total++;
      if (q.safety_checklist_status === "completed") groups[q.violation_type].resolved++;
      else groups[q.violation_type].unresolved++;
    });
    return Object.entries(groups).map(([type, d]) => ({ type, ...d, resolutionRate: Math.round((d.resolved / d.total) * 100) + "%" }));
  }, [filteredList]);

  const paginatedList = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredList.slice(start, start + itemsPerPage);
  }, [filteredList, currentPage, itemsPerPage]);

  // ── HANDLERS ──────────────────────────────────────────────────
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const val = type === "checkbox" ? (e.target as HTMLInputElement).checked : value;
    setFormData(p => ({ ...p, [name]: val }));
  };

  const handleCreateSubmit = async (e?: React.BaseSyntheticEvent) => {
    if (e) e.preventDefault();
    const targetProjId = selectedProjectId || formData.project_id;
    const isFutureDate = formData.date > new Date().toISOString().split("T")[0];
    const missingFields = [
      !targetProjId && "Project",
      !formData.date && "Date",
      !formData.safety_checklist_status && "Checklist Status",
      !formData.responsible_person?.trim() && "Responsible Person",
    ].filter(Boolean);
    if (isFutureDate) {
      toast.error("Date cannot be in the future");
      return;
    }
    if (missingFields.length > 0) {
      toast.error(`Please fill required fields: ${missingFields.join(", ")}`);
      return;
    }
    setIsSubmitting(true);
    try {
      await safetyService.createIncident({
        ...formData,
        project_id: targetProjId,
        violation_type: formData.violation_type || "None",
        description: formData.description || "N/A",
        action_taken: formData.action_taken || "N/A",
        injury_details: formData.injury_details || "No injury reported"
      });
      toast.success("Safety record created!");
      setIsNewModalOpen(false);
      setFormData(defaultForm());
      fetchData();
    } catch {
      toast.error("Failed to create record");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateSubmit = async (e?: React.BaseSyntheticEvent) => {
    if (e) e.preventDefault();
    if (!selectedIncident) return;
    const targetProjId = formData.project_id;
    const isFutureDate = formData.date > new Date().toISOString().split("T")[0];
    const missingFields = [
      !targetProjId && "Project",
      !formData.date && "Date",
      !formData.safety_checklist_status && "Checklist Status",
      !formData.responsible_person?.trim() && "Responsible Person",
    ].filter(Boolean);
    if (isFutureDate) {
      toast.error("Date cannot be in the future");
      return;
    }
    if (missingFields.length > 0) {
      toast.error(`Please fill required fields: ${missingFields.join(", ")}`);
      return;
    }
    setIsSubmitting(true);
    try {
      await safetyService.updateIncident(selectedIncident.id, {
        ...formData,
        project_id: targetProjId,
        violation_type: formData.violation_type || "None",
        description: formData.description || "N/A",
        action_taken: formData.action_taken || "N/A",
        injury_details: formData.injury_details || "No injury reported"
      });
      toast.success("Record updated!");
      setIsEditModalOpen(false);
      fetchData();
    } catch {
      toast.error("Failed to update");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewClick = async (id: number) => {
    try {
      const item = await safetyService.getIncident(id);
      setSelectedIncident(item);
      setSelectedIncidentTask(null);
      setIsViewModalOpen(true);
    } catch { toast.error("Failed to fetch details"); }
  };

  const handleEditClick = async (id: number) => {
    try {
      const item = await safetyService.getIncident(id);
      setSelectedIncident(item);
      setFormData({
        project_id: item.project_id, task_id: item.task_id || null, date: item.date,
        violation_type: item.violation_type, description: item.description,
        injury_details: item.injury_details || "", action_taken: item.action_taken,
        responsible_person: item.responsible_person,
        safety_checklist_status: item.safety_checklist_status || "pending",
        ppe_compliance: item.ppe_compliance ?? true,
      });
      setIsEditModalOpen(true);
    } catch { toast.error("Failed to fetch details"); }
  };

  const handleDeleteIncident = async () => {
    if (!deleteTargetId) return;
    try {
      await safetyService.deleteIncident(deleteTargetId);
      toast.success("Incident deleted!");
      setIncidentList(prev => prev.filter(i => i.id !== deleteTargetId));
      setIsDeleteModalOpen(false);
      setDeleteTargetId(null);
    } catch { toast.error("Failed to delete incident"); }
  };

  const labelCls = "block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5 ml-1";
  const getFieldCls = (isFilled: boolean) =>
    `w-full px-4 py-2.5 rounded-xl text-sm outline-none transition-all ${
      isFilled
        ? "bg-blue-50/25 border-2 border-primary/50 text-slate-900 font-semibold shadow-sm"
        : "bg-white border border-slate-300 text-slate-800"
    } focus:ring-2 focus:ring-primary/20 focus:border-primary`;

  const tabs = [
    { id: "incidents", label: "Safety Checklist" },
    { id: "actions", label: "Incident Report" },
  ];

  const isActions = activeTab === "actions";

  return (
    <>
      <Navbar
        title="Safety Management"
        breadcrumb={["Manager", "Safety", isActions ? "Incident Report" : "Safety Checklist"]}
      />

      <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
        {/* ── Header ── */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary border border-primary/20">
              <AlertOctagon className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight font-inter">
                {isActions ? "Incident Report" : "Safety Checklist"}
              </h1>
              <p className="text-slate-500 text-sm">
                {isActions ? "Verified logs of safety inspections and site compliance." : "Detailed archive of site accidents and response protocols."}
              </p>
            </div>
            <Pagination
              currentPage={breakdownPage}
              totalItems={breakdown.length}
              pageSize={itemsPerPage}
              onPageChange={setBreakdownPage}
              label="Profiles"
            />
          </div>
          {!isActions && (
            <div className="flex flex-wrap gap-2">
              <button onClick={() => { setFormData(defaultForm()); setIsNewModalOpen(true); }}
                className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all">
                <Plus className="w-4 h-4" />
                Log Safety Checklist
              </button>
            </div>
          )}
        </div>

        {/* ── Stat Cards ── */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          {[
            { title: "Total Records", value: stats.total.toString(), sub: "All Time Logs", accent: "text-slate-800", status: "All" },
            { title: "Compliance", value: `${stats.compliance}%`, sub: "Safe Operations", accent: "text-emerald-500", status: "Compliance" },
            { title: "High Risks", value: stats.critical.toString(), sub: "Critical Hazards", accent: "text-rose-500", status: "HighRisk" },
            { title: "Site Safety", value: `${stats.siteSafety}%`, sub: "Safety Movement Score", accent: "text-blue-500", status: "Month" },
          ].map(s => (
            <div key={s.title}
              onClick={() => s.status && setActiveStatFilter(s.status as any)}
              className={`bg-white rounded-xl p-5 shadow-sm border border-slate-100 transition-all ${s.status ? "hover:shadow-md cursor-pointer active:scale-95 hover:border-primary/20" : "cursor-default"} group ${activeStatFilter === s.status ? "border-primary bg-primary/[0.02]" : ""}`}>
              <p className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 group-hover:text-primary">{s.title}</p>
              <p className={`text-2xl font-bold ${s.accent}`}>{s.value}</p>
              <p className="text-[10px] text-slate-400 mt-1.5 font-medium">{s.sub}</p>
            </div>
          ))}
        </div>

        {/* ── Tab Nav ── */}
        <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm w-fit mb-6 overflow-x-auto scrollbar-none">
          {tabs.map(t => (
            <button key={t.id} onClick={() => navigate(`/manager/safety/${t.id}`)}
              className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === t.id ? "bg-slate-100 text-slate-800 shadow-sm" : "text-slate-500 hover:bg-slate-50"}`}>
              {t.label}
            </button>
          ))}
        </div>

        {/* ── Incident / Action Registry ── */}
        {!isActions && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-6">
            <div className="p-4 border-b border-slate-50 flex flex-col lg:flex-row lg:items-center gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input type="text" placeholder="Search by description, person or violation..." value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all placeholder:text-slate-400 font-bold" />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select value={filterProjectId} onChange={e => setFilterProjectId(e.target.value === "" ? "" : Number(e.target.value))}
                  className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-600 outline-none shadow-sm">
                  <option value="">All Projects</option>
                  {projects.map(p => (
                    <option key={p.id || p.project_id} value={p.id || p.project_id}>
                      {p.name || p.project_name || `Project #${p.id || p.project_id}`}
                    </option>
                  ))}
                </select>
                <select value={filterViolationType} onChange={e => setFilterViolationType(e.target.value)}
                  className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-600 outline-none shadow-sm">
                  <option value="">All Violations</option>
                  {VIOLATION_TYPES.map(v => <option key={v} value={v}>{v}</option>)}
                </select>
                <select value={filterChecklistStatus} onChange={e => setFilterChecklistStatus(e.target.value)}
                  className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-600 outline-none shadow-sm">
                  <option value="">All Status</option>
                  <option value="pending">Pending</option>
                  <option value="completed">Completed</option>
                  <option value="failed">Failed</option>
                </select>
                {activeStatFilter !== "All" && (
                  <button onClick={() => setActiveStatFilter("All")} className="p-2 text-slate-400 hover:text-rose-500 bg-white border border-slate-200 rounded-xl shadow-sm">
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
                <select value={sortOrder} onChange={e => setSortOrder(e.target.value as any)}
                  className="bg-white border border-slate-200 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-slate-600 outline-none shadow-sm">
                  <option value="latest">Latest First</option>
                  <option value="oldest">Oldest First</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto scrollbar-thin">
              {isLoading ? (
                <div className="p-20 text-center">
                  <div className="inline-block w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4" />
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Syncing vault...</p>
                </div>
              ) : (
                <table className="w-full text-left min-w-[1250px]">
                  <thead className="bg-slate-100 border-b border-slate-200">
                    <tr className="bg-slate-100/80 text-slate-700 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                      <th className="px-6 py-4 whitespace-nowrap min-w-[130px] font-bold text-slate-700 font-inter">Date</th>
                      <th className="px-6 py-4 whitespace-nowrap min-w-[150px] font-bold text-slate-700 font-inter">Project Name</th>
                      <th className="px-6 py-4 whitespace-nowrap min-w-[140px] font-bold text-slate-700 font-inter">Task</th>
                      <th className="px-6 py-4 min-w-[220px] font-bold text-slate-700 font-inter">Incident Summary</th>
                      <th className="px-6 py-4 whitespace-nowrap min-w-[180px] font-bold text-slate-700 font-inter">Violation Type</th>
                      <th className="px-6 py-4 whitespace-nowrap min-w-[130px] font-bold text-slate-700 font-inter">Status</th>
                      <th className="px-6 py-4 whitespace-nowrap min-w-[160px] font-bold text-slate-700 font-inter">Resources</th>
                      <th className="px-6 py-4 whitespace-nowrap min-w-[150px] font-bold text-slate-700 font-inter">Action Taken</th>
                      <th className="px-6 py-4 text-right whitespace-nowrap min-w-[120px] font-bold text-slate-700 font-inter">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {paginatedList.length > 0 ? paginatedList.map(item => (
                      <tr key={item.id} className="hover:bg-slate-50/50 transition-colors group">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="text-sm font-bold text-slate-800 whitespace-nowrap">{item.date}</span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">{getProjectName(item.project_id)}</span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg truncate inline-block max-w-[150px]" title={item.task_id ? getTaskNameFromCache(item.project_id, item.task_id) : "—"}>
                            {item.task_id ? getTaskNameFromCache(item.project_id, item.task_id) : "—"}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-col max-w-[240px]">
                            <span className="text-xs font-bold text-slate-700 truncate" title={item.description}>{item.description}</span>
                            <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5">
                              <HeartPulse className="w-3 h-3 text-rose-500 flex-shrink-0" />
                              <span className="truncate" title={item.injury_details || "No injuries"}>{item.injury_details || "No injuries"}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider whitespace-nowrap inline-flex items-center ${violationTypeColors[item.violation_type] || "bg-slate-100 text-slate-500"}`}>
                            {item.violation_type}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider whitespace-nowrap inline-flex items-center ${(item.safety_checklist_status || "pending") === "completed"
                            ? "bg-emerald-100 text-emerald-600"
                            : (item.safety_checklist_status || "pending") === "failed"
                              ? "bg-rose-100 text-rose-600"
                              : "bg-amber-100 text-amber-600"
                            }`}>
                            {item.safety_checklist_status || "pending"}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <p className="text-xs font-bold text-slate-800 uppercase tracking-wider whitespace-nowrap">{item.responsible_person || (item as any).supervised_person || "Unassigned"}</p>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                            {item.action_taken || "—"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button onClick={() => handleViewClick(item.id)} className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all" title="View Details">
                              <Eye className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleEditClick(item.id)} className="p-1.5 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-xl transition-all" title="Edit Record">
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button onClick={() => { setDeleteTargetId(item.id); setIsDeleteModalOpen(true); }} className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all" title="Delete Record">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan={9} className="px-6 py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px]">
                          No safety records found.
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
                totalItems={filteredList.length}
                pageSize={itemsPerPage}
                onPageChange={(page) => setCurrentPage(page + 1)}
                label="Records"
              />
            )}
          </div>
        )}

        {/* ── Corrective Actions Tab ── */}
        {isActions && (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-4 border-b border-slate-50 flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-primary" />
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider font-inter">Resolution Velocity Breakdown</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-100 border-b border-slate-200">
                  <tr className="bg-slate-100/80 text-slate-700 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
                    <th className="px-6 py-4 font-bold text-slate-700 font-inter">Violation Profile</th>
                    <th className="px-6 py-4 text-center font-bold text-slate-700 font-inter">Incident Count</th>
                    <th className="px-6 py-4 text-center font-bold text-slate-700 font-inter">Resolved</th>
                    <th className="px-6 py-4 text-center font-bold text-slate-700 font-inter">Unresolved</th>
                    <th className="px-6 py-4 text-right font-bold text-slate-700 font-inter">Resolution Velocity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {breakdown.slice(breakdownPage * itemsPerPage, (breakdownPage + 1) * itemsPerPage).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4 text-sm font-bold text-slate-800">{row.type}</td>
                      <td className="px-6 py-4 text-center text-sm text-slate-600">{row.total}</td>
                      <td className="px-6 py-4 text-center"><span className="px-2.5 py-1 bg-emerald-50 text-emerald-600 rounded-lg text-[10px] font-bold uppercase tracking-widest">{row.resolved}</span></td>
                      <td className="px-6 py-4 text-center"><span className="px-2.5 py-1 bg-rose-50 text-rose-600 rounded-lg text-[10px] font-bold uppercase tracking-widest">{row.unresolved}</span></td>
                      <td className="px-6 py-4 text-right text-sm font-bold text-primary">{row.resolutionRate}</td>
                    </tr>
                  ))}
                  {breakdown.length === 0 && (
                    <tr><td colSpan={5} className="px-6 py-20 text-center text-slate-400 font-bold uppercase tracking-widest text-[10px]">No incidents reported.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={breakdownPage}
              totalItems={breakdown.length}
              pageSize={itemsPerPage}
              onPageChange={setBreakdownPage}
              label="Profiles"
            />
          </div>
        )}
      </PageTransition>

      {/* ── Create/Edit Modal ── */}
      <Modal
        isOpen={isNewModalOpen || isEditModalOpen}
        onClose={() => { setIsNewModalOpen(false); setIsEditModalOpen(false); }}
        title={isEditModalOpen ? "Modify Safety Intelligence" : (isActions ? "Record Safety Audit" : "Log Safety Checklist")}
        maxWidth="max-w-2xl"
        footer={
          <>
            <button type="button" onClick={() => { setIsNewModalOpen(false); setIsEditModalOpen(false); }}
              disabled={isSubmitting} className="px-6 py-2.5 text-sm font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 hover:text-rose-700 border border-rose-200 rounded-xl transition-all shadow-sm active:scale-95 disabled:opacity-50">
              Cancel
            </button>
            <button type="button" onClick={isEditModalOpen ? handleUpdateSubmit : handleCreateSubmit}
              disabled={isSubmitting}
              className={`px-8 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all flex items-center gap-2 ${isSubmitting ? "opacity-70 cursor-not-allowed" : "active:scale-95"}`}>
              {isSubmitting ? "Syncing..." : (isEditModalOpen ? "Save Changes" : "Save Entry")}
            </button>
          </>
        }
      >
        <form className="space-y-4 p-2" onSubmit={isEditModalOpen ? handleUpdateSubmit : handleCreateSubmit}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className={labelCls}>Impacted Project <span className="text-rose-500">*</span></label>
              <select name="project_id" required value={formData.project_id}
                onChange={(e) => setFormData(p => ({ ...p, project_id: Number(e.target.value), task_id: null }))}
                className={getFieldCls(Boolean(formData.project_id))}>
                <option value="">Select Project</option>
                {projects.map(p => (
                  <option key={p.id || p.project_id} value={p.id || p.project_id}>
                    {p.name || p.project_name || `Project #${p.id || p.project_id}`}
                  </option>
                ))}
              </select>
            </div>
            <div className="relative z-30">
              <label className={labelCls}>Task (Optional)</label>
              <CustomSelect
                value={formData.task_id ? String(formData.task_id) : ""}
                onChange={(val) => setFormData(p => ({ ...p, task_id: val ? Number(val) : null }))}
                options={[
                  { id: "", label: "— None —" },
                  ...tasks.map(t => ({ id: String(t.id), label: t.title }))
                ]}
                placeholder="— None —"
                maxHeight="max-h-48"
                searchable={tasks.length > 5}
              />
            </div>
            <div>
              <label className={labelCls}>Date <span className="text-rose-500">*</span></label>
              <input name="date" type="date" required max={new Date().toISOString().split("T")[0]} value={formData.date} onChange={handleInputChange} className={getFieldCls(Boolean(formData.date))} />
            </div>
            <div>
              <label className={labelCls}>Violation Type (Optional)</label>
              <select name="violation_type" value={formData.violation_type || ""} onChange={handleInputChange} className={getFieldCls(Boolean(formData.violation_type && formData.violation_type !== ""))}>
                <option value="">-- Select Violation Type (Optional) --</option>
                {VIOLATION_TYPES.map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Responsible Person <span className="text-rose-500">*</span></label>
              <input name="responsible_person" type="text" required value={formData.responsible_person}
                onChange={e => setFormData(p => ({ ...p, responsible_person: e.target.value.replace(/[^a-zA-Z\s.'-]/g, "") }))}
                maxLength={50} placeholder="Full Name" className={getFieldCls(Boolean(formData.responsible_person && formData.responsible_person.trim() !== ""))} />
            </div>
            <div>
              <label className={labelCls}>Checklist Status <span className="text-rose-500">*</span></label>
              <select name="safety_checklist_status" required value={formData.safety_checklist_status} onChange={handleInputChange} className={getFieldCls(Boolean(formData.safety_checklist_status))}>
                <option value="">Select status</option>
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
                <option value="failed">Failed</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Description (Optional)</label>
              <textarea name="description" value={formData.description || ""} onChange={handleInputChange} rows={2} placeholder="Describe the incident (optional)..." className={getFieldCls(Boolean(formData.description && formData.description.trim() !== "")) + " resize-none"} />
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Action Taken (Optional)</label>
              <textarea name="action_taken" value={formData.action_taken || ""} onChange={handleInputChange} rows={2} placeholder="Corrective action taken (optional)..." className={getFieldCls(Boolean(formData.action_taken && formData.action_taken.trim() !== "")) + " resize-none"} />
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Injury Details</label>
              <input name="injury_details" type="text" value={formData.injury_details || ""} onChange={handleInputChange} placeholder="e.g. No injury / Minor abrasion" className={getFieldCls(Boolean(formData.injury_details && formData.injury_details.trim() !== ""))} />
            </div>
            <div className="flex items-center gap-3">
              <input type="checkbox" name="ppe_compliance" id="ppe_compliance" checked={formData.ppe_compliance ?? true}
                onChange={handleInputChange} className="w-4 h-4 accent-primary" />
              <label htmlFor="ppe_compliance" className="text-sm font-bold text-slate-700">PPE Compliant <span className="text-xs font-medium text-slate-400">(Optional)</span></label>
            </div>
            <Pagination
              currentPage={breakdownPage}
              totalItems={breakdown.length}
              pageSize={itemsPerPage}
              onPageChange={setBreakdownPage}
              label="Profiles"
            />
          </div>
        </form>
      </Modal>

      {/* ── View Modal ── */}
      <Modal
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        title="Safety Protocol Insight"
        maxWidth="max-w-xl"
      >
        {selectedIncident && (
          <div className="p-6 font-inter">
            <div className="bg-primary rounded-xl p-8 mb-8 text-white shadow-2xl relative overflow-hidden font-inter">
              <div className="absolute top-0 right-0 w-40 h-40 bg-white/10 rounded-full -mr-20 -mt-20 blur-3xl" />
              <div className="relative z-10 flex items-center gap-8 font-inter">
                <div className="w-24 h-24 bg-white/20 backdrop-blur-xl rounded-xl flex items-center justify-center border border-white/20 shadow-inner font-inter relative">
                  <span className="text-4xl font-bold font-inter text-center leading-none px-2">{selectedIncident.violation_type.split(" ").map(w => w[0]).join("").slice(0, 2)}</span>
                  <div className={`absolute -bottom-1 -right-1 w-6 h-6 border-4 border-slate-800 rounded-full animate-pulse ${selectedIncident.safety_checklist_status === 'completed'
                    ? 'bg-emerald-500'
                    : selectedIncident.safety_checklist_status === 'failed'
                      ? 'bg-rose-500'
                      : 'bg-amber-500'
                    }`} />
                </div>
                <div className="font-inter">
                  <div className="flex items-center gap-3 mb-2 font-inter">
                    <h3 className="text-2xl font-bold tracking-tight font-inter truncate max-w-[200px]">{selectedIncident.violation_type}</h3>
                    <span className={`px-2 py-0.5 rounded-lg text-[9px] font-bold uppercase tracking-widest ${selectedIncident.safety_checklist_status === 'completed'
                      ? 'bg-emerald-500/20 text-emerald-100'
                      : selectedIncident.safety_checklist_status === 'failed'
                        ? 'bg-rose-500/20 text-rose-100'
                        : 'bg-amber-500/20 text-amber-100'
                      }`}>
                      {selectedIncident.safety_checklist_status || "pending"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-white/60 mb-4 font-inter">
                    <Mail className="w-3 h-3" />
                    <span className="text-[10px] font-bold font-inter uppercase tracking-widest">sfty.ref-#{selectedIncident.id}</span>
                  </div>
                  <div className="px-4 py-1.5 bg-white/15 rounded-xl border border-white/10 inline-block font-inter shadow-sm">
                    <span className="text-[9px] font-bold uppercase tracking-widest font-inter">OFFICER: {selectedIncident.responsible_person}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-8 px-2 mb-10 font-inter">
              <div className="font-inter">
                <div className="flex items-center gap-2 mb-6 font-inter">
                  <div className="p-2 bg-blue-50 rounded-lg font-inter">
                    <Briefcase className="w-4 h-4 text-primary" />
                  </div>
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.15em] font-inter">Incident Intelligence</p>
                </div>
                <div className="grid grid-cols-2 gap-x-12 gap-y-6 font-inter">
                  <div className="font-inter">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Violation Profile</p>
                    <p className="text-sm font-bold text-slate-800 font-inter uppercase truncate" title={selectedIncident.violation_type}>{selectedIncident.violation_type}</p>
                  </div>
                  <div className="font-inter">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">PPE Compliance</p>
                    <p className={`text-sm font-bold font-inter uppercase tracking-widest ${selectedIncident.ppe_compliance ? 'text-emerald-500' : 'text-rose-500'}`}>
                      {selectedIncident.ppe_compliance ? 'Compliant' : 'Non-Compliant'}
                    </p>
                  </div>
                  <div className="font-inter">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Audit Date</p>
                    <p className="text-sm font-bold text-slate-800 font-inter">{selectedIncident.date}</p>
                  </div>
                  <div className="font-inter">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Project Link</p>
                    <p className="text-sm font-bold text-slate-800 font-inter truncate" title={getProjectName(selectedIncident.project_id)}>{getProjectName(selectedIncident.project_id)}</p>
                  </div>
                  <div className="font-inter">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Task Name</p>
                    <p className="text-sm font-bold text-slate-800 font-inter truncate" title={selectedIncidentTask ? (selectedIncidentTask.title || `Task #${selectedIncident.task_id}`) : (selectedIncident.task_id ? `Task #${selectedIncident.task_id}` : "-")}>
                      {selectedIncidentTask ? (selectedIncidentTask.title || `Task #${selectedIncident.task_id}`) : (selectedIncident.task_id ? `Task #${selectedIncident.task_id}` : "-")}
                    </p>
                  </div>
                </div>
              </div>

              <div className="font-inter">
                <div className="flex items-center gap-2 mb-6 font-inter">
                  <div className="p-2 bg-blue-50 rounded-lg font-inter">
                    <Activity className="w-4 h-4 text-primary" />
                  </div>
                  <p className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.15em] font-inter">Observation Narrative</p>
                </div>
                <div className="grid grid-cols-1 gap-6 font-inter">
                  <div className="font-inter">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Description</p>
                    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 text-sm text-slate-600 leading-relaxed font-inter">
                      "{selectedIncident.description || "No narrative provided."}"
                    </div>
                  </div>
                  {selectedIncident.injury_details && (
                    <div className="font-inter">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Injury Report</p>
                      <div className="p-4 bg-rose-50 rounded-2xl border border-rose-100 text-sm text-rose-700 leading-relaxed font-inter">
                        "{selectedIncident.injury_details}"
                      </div>
                    </div>
                  )}
                  {selectedIncident.action_taken && (
                    <div className="font-inter">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-inter">Action Taken</p>
                      <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-100 text-sm text-emerald-700 leading-relaxed font-inter">
                        "{selectedIncident.action_taken}"
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <button
              onClick={() => setIsViewModalOpen(false)}
              className="w-full py-4 bg-primary text-white rounded-xl text-xs font-bold transition-all shadow-xl shadow-primary/20 active:scale-95 font-inter"
            >
              Close
            </button>
          </div>
        )}
      </Modal>

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => { setIsDeleteModalOpen(false); setDeleteTargetId(null); }}
        onConfirm={handleDeleteIncident}
        title="Delete Incident"
        message="Are you sure you want to delete this incident? This action cannot be undone."
        confirmText="Delete"
        type="danger"
      />
    </>
  );
};

export default ManagerSafetyPage;
