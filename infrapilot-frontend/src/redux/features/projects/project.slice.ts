
import { createSlice } from "@reduxjs/toolkit";
import projectActions from "./project.actions";

// ==============================
// Project State Types
// ==============================

interface ProjectState {
    loading: boolean;
    error: string | null;

    // Project data
    projects: unknown;
    selectedProject: unknown;
    projectSchedule: unknown;
    projectProgress: unknown;
    projectAlerts: unknown;
    taskAlerts: unknown;

    // Project members
    projectMembers: unknown;

    // Reporting and finance
    projectLogs: unknown;
    projectProfitLoss: unknown;

    // Milestone data
    milestones: unknown;
    selectedMilestone: unknown;

    // Task data
    tasks: unknown;
    taskRequests: unknown;
    selectedTask: unknown;
    taskProgressHistory: unknown;
    taskComments: unknown;

    // Work progress
    workProgressActivities: unknown;

    // Mutation response
    lastMutation: unknown;
}

// ==============================
// Initial State
// ==============================

const initialState: ProjectState = {
    loading: false,
    error: null,

    // Project data
    projects: [],
    selectedProject: null,
    projectSchedule: null,
    projectProgress: null,
    projectAlerts: [],
    taskAlerts: [],

    // Project members
    projectMembers: [],

    // Reporting and finance
    projectLogs: [],
    projectProfitLoss: null,

    // Milestone data
    milestones: [],
    selectedMilestone: null,

    // Task data
    tasks: [],
    taskRequests: [],
    selectedTask: null,
    taskProgressHistory: [],
    taskComments: [],

    // Work progress
    workProgressActivities: [],

    // Mutation response
    lastMutation: null,
};

// ==============================
// Project Slice
// ==============================

const projectSlice = createSlice({
    name: "projects",
    initialState,

    reducers: {
        // Clear project error
        clearProjectError: (state) => {
            state.error = null;
        },

        // Reset project state
        resetProjectState: () => initialState,
    },

    extraReducers: (builder) => {

        // ==================== Get Projects Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getProjectsAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getProjectsAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched projects in Redux state
            state.projects = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getProjectsAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Projects Slice ====================


        // ==================== Get Project By ID Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getProjectByIdAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getProjectByIdAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched project details in Redux state
            state.selectedProject = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getProjectByIdAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Project By ID Slice ====================


        // ==================== Create Project Slice ====================

        // Pending Slice
        builder.addCase(projectActions.createProjectAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.createProjectAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the newly created project response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.createProjectAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Create Project Slice ====================


        // ==================== Update Project Slice ====================

        // Pending Slice
        builder.addCase(projectActions.updateProjectAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.updateProjectAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the updated project response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.updateProjectAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Update Project Slice ====================


        // ==================== Delete Project Slice ====================

        // Pending Slice
        builder.addCase(projectActions.deleteProjectAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.deleteProjectAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the deleted project response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.deleteProjectAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Delete Project Slice ====================


        // ==================== Update OT Policy Slice ====================

        // Pending Slice
        builder.addCase(projectActions.updateOTPolicyAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.updateOTPolicyAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the updated overtime policy response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.updateOTPolicyAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Update OT Policy Slice ====================


        // ==================== Schedule Project Slice ====================

        // Pending Slice
        builder.addCase(projectActions.scheduleProjectAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.scheduleProjectAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the successfully created project schedule in Redux state
            state.projectSchedule = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.scheduleProjectAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Schedule Project Slice ====================


        // ==================== Get Project Schedule Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getProjectScheduleAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getProjectScheduleAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched project schedule in Redux state
            state.projectSchedule = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getProjectScheduleAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Project Schedule Slice ====================


        // ==================== Get Project Progress Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getProjectProgressAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getProjectProgressAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched project progress data in Redux state
            state.projectProgress = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getProjectProgressAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Project Progress Slice ====================


        // ==================== Get Project Alerts Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getProjectAlertsAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getProjectAlertsAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched project alerts in Redux state
            state.projectAlerts = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getProjectAlertsAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Project Alerts Slice ====================


        // ==================== Get Task Alerts Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getTaskAlertsAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getTaskAlertsAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched task alerts in Redux state
            state.taskAlerts = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getTaskAlertsAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Task Alerts Slice ====================


        // ==================== Assign Member Slice ====================

        // Pending Slice
        builder.addCase(projectActions.assignMemberAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.assignMemberAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the successfully assigned member response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.assignMemberAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Assign Member Slice ====================


        // ==================== Remove Member Slice ====================

        // Pending Slice
        builder.addCase(projectActions.removeMemberAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.removeMemberAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the successfully removed member response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.removeMemberAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Remove Member Slice ====================


        // ==================== Get Project Members Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getProjectMembersAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getProjectMembersAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched project members in Redux state
            state.projectMembers = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getProjectMembersAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Project Members Slice ====================


        // ==================== Get Project Logs Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getProjectLogsAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getProjectLogsAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched project logs in Redux state
            state.projectLogs = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getProjectLogsAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Project Logs Slice ====================


        // ==================== Get Project Profit Loss Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getProjectProfitLossAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getProjectProfitLossAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched project profit and loss data in Redux state
            state.projectProfitLoss = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getProjectProfitLossAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Project Profit Loss Slice ====================


        // ==================== Export Project Excel Slice ====================

        // Pending Slice
        builder.addCase(projectActions.exportProjectExcelAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.exportProjectExcelAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the successful Excel export response
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.exportProjectExcelAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Export Project Excel Slice ====================


        // ==================== Export Project PDF Slice ====================

        // Pending Slice
        builder.addCase(projectActions.exportProjectPdfAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.exportProjectPdfAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the successful PDF export response
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.exportProjectPdfAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Export Project PDF Slice ====================


        // ==================== Get Milestones Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getMilestonesAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getMilestonesAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched project milestones in Redux state
            state.milestones = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getMilestonesAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Milestones Slice ====================


        // ==================== Create Milestone Slice ====================

        // Pending Slice
        builder.addCase(projectActions.createMilestoneAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.createMilestoneAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the newly created milestone response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.createMilestoneAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Create Milestone Slice ====================


        // ==================== Get Milestone Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getMilestoneAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getMilestoneAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched milestone details in Redux state
            state.selectedMilestone = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getMilestoneAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Milestone Slice ====================


        // ==================== Update Milestone Slice ====================

        // Pending Slice
        builder.addCase(projectActions.updateMilestoneAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.updateMilestoneAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the updated milestone response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.updateMilestoneAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Update Milestone Slice ====================


        // ==================== Delete Milestone Slice ====================

        // Pending Slice
        builder.addCase(projectActions.deleteMilestoneAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.deleteMilestoneAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the deleted milestone response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.deleteMilestoneAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Delete Milestone Slice ====================


        // ==================== Get Tasks Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getTasksAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getTasksAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched project tasks in Redux state
            state.tasks = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getTasksAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Tasks Slice ====================


        // ==================== Get Task Requests Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getTaskRequestsAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getTaskRequestsAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched task requests in Redux state
            state.taskRequests = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getTaskRequestsAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Task Requests Slice ====================


        // ==================== Update Task Request Slice ====================

        // Pending Slice
        builder.addCase(projectActions.updateTaskRequestAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.updateTaskRequestAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the updated task request response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.updateTaskRequestAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Update Task Request Slice ====================


        // ==================== Delete Task Request Slice ====================

        // Pending Slice
        builder.addCase(projectActions.deleteTaskRequestAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.deleteTaskRequestAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the deleted task request response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.deleteTaskRequestAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Delete Task Request Slice ====================


        // ==================== Create Task Slice ====================

        // Pending Slice
        builder.addCase(projectActions.createTaskAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.createTaskAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the newly created task response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.createTaskAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Create Task Slice ====================


        // ==================== Get Task Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getTaskAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getTaskAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched task details in Redux state
            state.selectedTask = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getTaskAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Task Slice ====================


        // ==================== Update Task Slice ====================

        // Pending Slice
        builder.addCase(projectActions.updateTaskAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.updateTaskAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the updated task response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.updateTaskAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Update Task Slice ====================


        // ==================== Update Task Status Slice ====================

        // Pending Slice
        builder.addCase(projectActions.updateTaskStatusAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.updateTaskStatusAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the updated task status response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.updateTaskStatusAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Update Task Status Slice ====================


        // ==================== Delete Task Slice ====================

        // Pending Slice
        builder.addCase(projectActions.deleteTaskAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.deleteTaskAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the deleted task response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.deleteTaskAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Delete Task Slice ====================


        // ==================== Pass Task Slice ====================

        // Pending Slice
        builder.addCase(projectActions.passTaskAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.passTaskAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the successfully passed task response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.passTaskAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Pass Task Slice ====================


        // ==================== Update Task Progress Slice ====================

        // Pending Slice
        builder.addCase(projectActions.updateTaskProgressAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.updateTaskProgressAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the updated task progress response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.updateTaskProgressAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Update Task Progress Slice ====================


        // ==================== Get Task Progress History Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getTaskProgressHistoryAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getTaskProgressHistoryAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched task progress history in Redux state
            state.taskProgressHistory = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getTaskProgressHistoryAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Task Progress History Slice ====================


        // ==================== Create Task Comment Slice ====================

        // Pending Slice
        builder.addCase(projectActions.createTaskCommentAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.createTaskCommentAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the newly created task comment response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.createTaskCommentAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Create Task Comment Slice ====================


        // ==================== Get Task Comments Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getTaskCommentsAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getTaskCommentsAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched task comments in Redux state
            state.taskComments = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getTaskCommentsAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Task Comments Slice ====================


        // ==================== Create Task Request Slice ====================

        // Pending Slice
        builder.addCase(projectActions.createTaskRequestAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.createTaskRequestAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store the newly created task request response in Redux state
            state.lastMutation = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.createTaskRequestAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Create Task Request Slice ====================


        // ==================== Get Work Progress Activities Slice ====================

        // Pending Slice
        builder.addCase(projectActions.getWorkProgressActivitiesAction.pending, (state) => {
            // Set loading state and clear previous errors
            state.loading = true;
            state.error = null;
        });

        // Fulfilled Slice
        builder.addCase(projectActions.getWorkProgressActivitiesAction.fulfilled, (state, action) => {
            state.loading = false;

            // Store successfully fetched work progress activities in Redux state
            state.workProgressActivities = action.payload;
        });

        // Rejected Slice
        builder.addCase(projectActions.getWorkProgressActivitiesAction.rejected, (state, action) => {
            // Stop loading and store API error message
            state.loading = false;
            state.error = action.payload as string;
        });

        // ==================== End Get Work Progress Activities Slice ====================
    },
});

// ==============================
// Export Actions & Reducer
// ==============================

export const { clearProjectError, resetProjectState } = projectSlice.actions;

export default projectSlice.reducer;
