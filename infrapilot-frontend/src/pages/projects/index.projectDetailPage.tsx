/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable react-hooks/set-state-in-effect */
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useState, useMemo, useEffect, useCallback } from "react";
import toast from "react-hot-toast";

import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import actions from "../../redux/features/projects/project.actions";
import * as select from "../../redux/features/projects/project.selectors";

import { projectService, normalizeProjectStatus } from "../../services/projectService";
import { getMergedProjectLabours, reconcileProjectMembersWithLabours } from "../../services/labourService";
import { boqService } from "../../services/boqService";
import { sitePhotoService } from "../../services/sitePhotoService";
import { expenseService } from "../../services/expenseService";
import { reportService } from "../../services/reportService";

import { generateProjectReport, generateProjectReportPDF, enrichProjectReportExcelBlob } from "../../utils/reportGenerator";
import Navbar from "../../components/common/Navbar";

import PageTransition from "../../components/common/PageTransition";
import ConfirmModal from "../../components/common/ConfirmModal";
import TeamMembersList from "../../components/projects/TeamMembersList";
import AssignMemberModal from "../../components/projects/AssignMemberModal";
import ScheduleProjectModal from "../../components/projects/ScheduleProjectModal";
import EditProjectModal from "../../components/dashboard/EditProjectModal";
import ProjectStatsCards from "./components/ProjectStatsCards";
import ProjectProgressList from "./components/ProjectProgressList";
import ProjectActivityFeed from "./components/ProjectActivityFeed";

const TABS = ["Overview", "Milestones", "Members", "Tasks", "Task Requests", "Profit & Loss", "OT Policy", "Photos", "Logs"] as const;
type Tab = (typeof TABS)[number];

const toList = (d: any): any[] => (Array.isArray(d) ? d : d?.items || d?.data || d?.logs || []);

const download = (blob: Blob, name: string) => {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

const ProjectDetailsPageIndex = () => {
// hooks
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const projectId = id ? parseInt(id) : 0;
  const [activeTab, setActiveTab] = useState<Tab>((new URLSearchParams(location.search).get("tab") as Tab) || "Overview");

  // Selectors
  const selected = useAppSelector(select.selectSelectedProject) as any;
  const detailLoading = useAppSelector(select.selectProjectLoading);
  const schedule = useAppSelector(select.selectProjectSchedule) as any;
  const progress = useAppSelector(select.selectProjectProgress) as any;
  const memberData = useAppSelector(select.selectProjectMembers) as any;
  const milestoneData = useAppSelector(select.selectMilestones) as any;
  const taskData = useAppSelector(select.selectTasks) as any;
  const logData = useAppSelector(select.selectProjectLogs) as any;
  const plData = useAppSelector(select.selectProjectProfitLoss) as any;

  // States: Data not in Redux yet
  const [extra, setExtra] = useState<any>({ photos: [], expenses: [] });
  const [requestedId, setRequestedId] = useState(0);

  // UI state
  const [editOpen, setEditOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [memberToDelete, setMemberToDelete] = useState<number | null>(null);

  //hooks
  const fetchProjectData = useCallback(async () => {
    if (!projectId) return;
    setRequestedId(projectId);
    dispatch(actions.getProjectByIdAction(projectId));
    dispatch(actions.getProjectMembersAction(projectId));
    dispatch(actions.getMilestonesAction({ projectId }));
    dispatch(actions.getTasksAction({ projectId }));
    dispatch(actions.getProjectScheduleAction(projectId));
    dispatch(actions.getProjectProgressAction(projectId));
    dispatch(actions.getProjectProfitLossAction(projectId));
    dispatch(actions.getProjectLogsAction(projectId));

    const [labours, fs, photos, expenses, boqSummary, boqItems] = await Promise.all([
      getMergedProjectLabours(projectId).catch(() => null),
      reportService.getFinancialSummary(projectId).catch(() => null),
      sitePhotoService.getPhotos({ project_id: projectId }).catch(() => []),
      expenseService.getExpensesByProject(projectId).catch(() => []),
      boqService.getBoqSummary(projectId).catch(() => null),
      boqService.getBoqs({ project_id: projectId, limit: 100 } as any).catch(() => []),
    ]);

    setExtra({
      labours, fs, boqSummary, boqItems,
      photos: toList(photos),
      expenses: toList(expenses).map((e: any) => ({
        ...e,
        date: e.expense_date || e.date || new Date().toISOString(),
        category: e.category || "Other",
        amount: Number(e.amount) || 0,
        description: e.description || "No description",
        status: e.status || (e.payment_mode ? "Paid" : "Pending"),
      })),
    });
  }, [projectId, dispatch]);


  useEffect(() => {
    fetchProjectData();
  }, [fetchProjectData]);

  // Derived data
  const project: any = useMemo(() => {
    if (!selected || Number(selected.id) !== projectId) return null;
    const status = progress?.status || selected.status;
    return { ...selected, status: status ? normalizeProjectStatus(status) : status };
  }, [selected, progress, projectId]);

  const milestones = useMemo(() => toList(milestoneData), [milestoneData]);
  const tasks = useMemo(() => toList(taskData), [taskData]);
  const logs = Array.isArray(logData) || logData?.items || logData?.data || logData?.logs
    ? toList(logData)
    : logData ? [logData] : [];

  const members = useMemo(
    () =>
      reconcileProjectMembersWithLabours(toList(memberData), projectId, extra.labours?.projLabours || [], extra.labours?.allLabours || []).map((m: any) => ({
        ...m,
        user_id: m.user_id || m.user?.id || m.user?.user_id || m.id,
        full_name: m.full_name || m.labour_name || m.user?.full_name || m.user?.name || `User ${m.user_id || m.id || "Unknown"}`,
        email: m.email || m.user?.email || "",
        role: m.role || m.user?.role || "Member",
      })),
    [memberData, extra.labours, projectId]
  );

  const profitLoss = useMemo(() => {
    const { fs, boqSummary, boqItems } = extra;
    const pick = (key: string) => fs?.[key] ?? plData?.[key] ?? 0;
    const itemsSum = toList(boqItems).reduce((sum: number, i: any) => sum + (Number(i.total_cost) || 0), 0);
    const profit = fs?.profit ?? plData?.profit ?? pick("total_invoice") - pick("total_expense");
    return {
      ...plData,
      ...fs,
      total_invoice: pick("total_invoice"),
      total_expense: pick("total_expense"),
      paid_invoice: pick("paid_invoice"),
      pending_invoice: pick("pending_invoice"),
      profit,
      status: fs?.status ?? plData?.status ?? (profit >= 0 ? "profit" : "loss"),
      total_boq_value: Number(boqSummary?.total_boq_value ?? boqSummary?.estimated ?? boqSummary?.total_cost ?? (itemsSum > 0 ? itemsSum : selected?.budget || 0)),
    };
  }, [extra, plData, selected]);

  // Runs a request, shows a toast and reloads. Returns false if it fails.
  const run = async (request: () => Promise<unknown>, success: string) => {
    try {
      await request();
      toast.success(success);
      fetchProjectData();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
      return false;
    }
  };

  const handleUpdateProject = async (projectData: any) => {
    const ok = await run(() => dispatch(actions.updateProjectAction({ projectId, projectData })).unwrap(), "Project updated successfully");
    if (!ok) throw new Error("Failed to update project");
  };

  const handleAssignMember = async (newMembers: any[]) => {
    const isClient = (m: any) => {
      const role = m?.role?.name || m?.role_name || m?.role || m?.user_role || m?.user?.role?.name || m?.user?.role || "";
      return String(role).toLowerCase().trim() === "client";
    };
    const incoming = newMembers.filter(isClient).length;
    if (incoming > 1 || (incoming && (Number(project?.client_id) > 0 || members.some(isClient)))) {
      toast.error("A project can only have one client.");
      return;
    }
    await run(
      () => Promise.all(newMembers.map((m) => dispatch(actions.assignMemberAction({ projectId, userId: m.user_id })).unwrap())),
      "Team member(s) assigned!"
    );
  };

  const removeMember = async () => {
    if (memberToDelete === null) return;
    const member: any = members.find((m: any) => Number(m.user_id) === Number(memberToDelete));
    const ok = await run(async () => {
      if (memberToDelete > 0) await dispatch(actions.removeMemberAction({ projectId, userId: memberToDelete })).unwrap();
      try {
        const map = JSON.parse(localStorage.getItem("infrapilot_labour_projects") || "{}");
        if (member?.labour_id) delete map[member.labour_id];
        if (member?.full_name) delete map[`name_${member.full_name.toLowerCase().trim()}`];
        localStorage.setItem("infrapilot_labour_projects", JSON.stringify(map));
      } catch {
        // ignore invalid saved data
      }
    }, "Member removed from project");
    if (ok) setMemberToDelete(null);
  };

  const exportReport = async (type: "Excel" | "PDF") => {
    const toastId = toast.loading(`Generating ${type} report...`);
    const name = `SiteReport_${project.project_name.replace(/\s+/g, "_")}`;
    try {
      if (type === "Excel") {
        const raw = await projectService.exportProjectExcel(project.id);
        download(await enrichProjectReportExcelBlob(new Blob([raw]), profitLoss as any), `${name}.xlsx`);
      } else {
        const raw = await projectService.exportProjectPdf(project.id);
        download(new Blob([raw], { type: "application/pdf" }), `${name}.pdf`);
      }
    } catch {
      if (type === "Excel") generateProjectReport(project, members, milestones, extra.expenses, tasks, profitLoss as any);
      else generateProjectReportPDF(project, members, milestones, extra.expenses, tasks);
    }
    toast.success(`${type} report downloaded!`, { id: toastId });
  };

  if (!project && (detailLoading || requestedId !== projectId)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-slate-500 font-medium animate-pulse">Syncing site data...</p>
      </div>
    );
  }

  if (!project) {
    return (
      <>
        <Navbar title="Project Not Found" breadcrumb={["InfraPilot", "Projects", "Error"]} />
        <div className="flex flex-col items-center justify-center min-h-[60vh]">
          <h1 className="text-4xl font-bold text-slate-300 mb-4">404</h1>
          <p className="text-slate-500 mb-6">The project you are looking for does not exist or has been removed.</p>
          <button onClick={() => navigate(-1)} className="px-6 py-2 bg-primary text-white rounded-xl font-bold">Go Back</button>
        </div>
      </>
    );
  }

  const teamList = <TeamMembersList members={members} onAssignClick={() => setAssignOpen(true)} onRemoveMember={setMemberToDelete} />;

  return (
    <>
      <Navbar title={project.project_name} breadcrumb={["InfraPilot", "Projects", project.project_name]} />

      <PageTransition className="p-6 bg-slate-50 min-h-screen font-inter">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <span className="px-3 py-1 bg-primary text-white text-[10px] font-bold rounded-lg uppercase tracking-widest">PRJ-{project.id}</span>
              <span className={`px-3 py-1 rounded-lg text-[10px] font-bold tracking-widest uppercase ${project.status === "Ongoing" ? "bg-green-100 text-success" : project.status === "Delayed" ? "bg-red-100 text-red-600" : "bg-slate-100 text-slate-500"}`}>
                {project.status}
              </span>
            </div>
            <h1 className="text-3xl font-bold text-slate-800 tracking-tight mb-2">{project.project_name}</h1>
            <p className="text-slate-500 text-sm max-w-xl">{project.description}</p>
          </div>

          {activeTab === "Overview" && (
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={() => setEditOpen(true)} className="px-6 py-2.5 bg-white border border-slate-200 text-slate-700 text-sm font-bold rounded-xl shadow-sm">Update Project</button>
              <button onClick={() => exportReport("Excel")} className="px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold">Excel</button>
              <button onClick={() => exportReport("PDF")} className="px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-bold">PDF</button>
            </div>
          )}
        </div>

        <div className="flex border-b border-slate-200 mb-8 overflow-x-auto scrollbar-none pb-0.5">
          {TABS.map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab)} className={`shrink-0 px-6 py-4 text-sm font-bold border-b-2 -mb-[2px] whitespace-nowrap ${activeTab === tab ? "text-primary border-primary" : "text-slate-400 border-transparent hover:text-slate-600"}`}>
              {tab}
            </button>
          ))}
        </div>

        {(activeTab === "Overview" || activeTab === "Profit & Loss") && (
          <ProjectStatsCards
            view={activeTab}
            project={project}
            schedule={schedule}
            progress={progress}
            milestones={milestones}
            tasks={tasks}
            profitLoss={profitLoss}
            expenses={extra.expenses}
            teamList={teamList}
            onSchedule={() => setScheduleOpen(true)}
          />
        )}

        {activeTab === "Members" && teamList}

        {(activeTab === "Milestones" || activeTab === "Tasks" || activeTab === "Task Requests") && (
          <ProjectProgressList view={activeTab} project={project} projectId={projectId} milestones={milestones} tasks={tasks} members={members} run={run} />
        )}

        {(activeTab === "Photos" || activeTab === "OT Policy" || activeTab === "Logs") && (
          <ProjectActivityFeed view={activeTab} project={project} projectId={projectId} photos={extra.photos} logs={logs} run={run} />
        )}
      </PageTransition>

      <EditProjectModal isOpen={editOpen} onClose={() => setEditOpen(false)} project={project} onSubmit={handleUpdateProject} />
      <ConfirmModal isOpen={memberToDelete !== null} onClose={() => setMemberToDelete(null)} onConfirm={removeMember} title="Remove Member" message="Are you sure you want to remove this member from the project? This action cannot be undone." confirmText="Remove Member" />
      <AssignMemberModal isOpen={assignOpen} onClose={() => setAssignOpen(false)} onAssign={handleAssignMember} existingMemberIds={members.map((m: any) => m.user_id)} existingMembers={members} project={project} projectId={projectId} />
      <ScheduleProjectModal isOpen={scheduleOpen} onClose={() => setScheduleOpen(false)} projectId={projectId} initialStartDate={schedule?.start_date || project.start_date} initialEndDate={schedule?.end_date || project.end_date} onSuccess={fetchProjectData} />
    </>
  );
};

export default ProjectDetailsPageIndex;