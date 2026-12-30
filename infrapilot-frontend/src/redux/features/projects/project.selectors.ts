import type { RootState } from "../../store";
// ==================== Project Selectors ====================

// Get projects
export const selectProjects = (state: RootState) =>
    state.projects.projects;
// Get all projects
export const selectAllProjects = (state: RootState) =>
    state.projects.allProjects;

// Get selected project
export const selectSelectedProject = (state: RootState) =>
    state.projects.selectedProject;

// ==================== Scheduling & Monitoring Selectors ====================

// Get project schedule
export const selectProjectSchedule = (state: RootState) =>
    state.projects.projectSchedule;

// Get project progress
export const selectProjectProgress = (state: RootState) =>
    state.projects.projectProgress;

// Get project alerts
export const selectProjectAlerts = (state: RootState) =>
    state.projects.projectAlerts;

// Get task alerts
export const selectTaskAlerts = (state: RootState) =>
    state.projects.taskAlerts;

// ==================== Project Members Selectors ====================

// Get project members
export const selectProjectMembers = (state: RootState) =>
    state.projects.projectMembers;

// ==================== Reporting & Finance Selectors ====================

// Get project logs
export const selectProjectLogs = (state: RootState) =>
    state.projects.projectLogs;

// Get project profit and loss
export const selectProjectProfitLoss = (state: RootState) =>
    state.projects.projectProfitLoss;

// ==================== Milestone Selectors ====================

// Get all milestones
export const selectMilestones = (state: RootState) =>
    state.projects.milestones;

// Get selected milestone
export const selectSelectedMilestone = (state: RootState) =>
    state.projects.selectedMilestone;

// ==================== Task Selectors ====================

// Get all tasks
export const selectTasks = (state: RootState) =>
    state.projects.tasks;

// Get task requests
export const selectTaskRequests = (state: RootState) =>
    state.projects.taskRequests;

// Get selected task
export const selectSelectedTask = (state: RootState) =>
    state.projects.selectedTask;

// Get task progress history
export const selectTaskProgressHistory = (state: RootState) =>
    state.projects.taskProgressHistory;

// Get task comments
export const selectTaskComments = (state: RootState) =>
    state.projects.taskComments;

// ==================== Work Progress Selectors ====================

// Get work progress activities
export const selectWorkProgressActivities = (state: RootState) =>
    state.projects.workProgressActivities;

// ==================== Common Selectors ====================

// Get loading state
export const selectProjectLoading = (state: RootState) =>
    state.projects.loading;

// Get error message
export const selectProjectError = (state: RootState) =>
    state.projects.error;

// Get last mutation response
export const selectLastMutation = (state: RootState) =>
    state.projects.lastMutation;