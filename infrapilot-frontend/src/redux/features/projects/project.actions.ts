import { createAsyncThunk } from "@reduxjs/toolkit";
import { isAxiosError } from "axios";
import projectService from "../../services/projects/projectServices";

// Common types
type Id = number | string;

// Error handling service
const getErrorMessage = (error: unknown): string => {
    if (isAxiosError(error)) {
        const data = error.response?.data;
        const message = data?.detail ?? data?.message;
        if (typeof message === "string") return message;
    }
    return error instanceof Error ? error.message : "Something went wrong";
};

// Project query parameter types
type GetProjectsParams = {
    limit?: number;
    skip?: number;
    search?: string;
    status?: string;
    offset?: number;
};

type MilestoneQueryParams = {
    limit?: number;
    offset?: number;
    status?: string;
    task_id?: number;
};

type TaskQueryParams = {
    limit?: number;
    offset?: number;
    assigned_user_id?: number;
    status?: string;
};

type TaskRequestQueryParams = {
    project_id?: number;
    status?: string;
    priority?: string;
    skip?: number;
    limit?: number;
    page?: number;
    page_size?: number;
};

// ==============================
// Project Actions
// ==============================

// Get projects action
const getProjectsAction = createAsyncThunk(
    "projects/getProjects",
    async (params: GetProjectsParams | undefined, { rejectWithValue }) => {
        try {
            const response = await projectService.getProjectsService(
                params?.limit,
                params?.skip,
                params?.search,
                params?.status,
                params?.offset
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get all projects action (for dashboard statistics)
const getAllProjectsAction = createAsyncThunk(
    "projects/getAllProjects",
    async (_, { rejectWithValue }) => {
        try {
            const response = await projectService.getProjectsService(100, 0);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get project details by ID action
const getProjectByIdAction = createAsyncThunk(
    "projects/getProjectById",
    async (projectId: Id, { rejectWithValue }) => {
        try {
            const response = await projectService.getProjectByIdService(projectId);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get assigned projects action
const getAssignedProjectsAction = createAsyncThunk(
    "projects/getAssignedProjects",
    async (userId: Id, { rejectWithValue }) => {
        try {
            const response = await projectService.getAssignedProjectsService(userId);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Create project action
const createProjectAction = createAsyncThunk(
    "projects/createProject",
    async (projectData: unknown, { rejectWithValue }) => {
        try {
            const response = await projectService.createProjectService(projectData);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update project action
const updateProjectAction = createAsyncThunk(
    "projects/updateProject",
    async (
        { projectId, projectData }: { projectId: Id; projectData: unknown },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.updateProjectService(
                projectId,
                projectData
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Delete project action
const deleteProjectAction = createAsyncThunk(
    "projects/deleteProject",
    async (projectId: Id, { rejectWithValue }) => {
        try {
            const response = await projectService.deleteProjectService(projectId);
            return { projectId, data: response.data };
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update project overtime policy action
const updateOTPolicyAction = createAsyncThunk(
    "projects/updateOTPolicy",
    async (
        { projectId, policyData }: { projectId: Id; policyData: unknown },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.updateOTPolicyService(
                projectId,
                policyData
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// ==============================
// Scheduling & Monitoring Actions
// ==============================

// Schedule project action
const scheduleProjectAction = createAsyncThunk(
    "projects/scheduleProject",
    async (
        {
            projectId,
            scheduleData,
        }: {
            projectId: Id;
            scheduleData: { start_date: string; end_date: string };
        },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.scheduleProjectService(
                projectId,
                scheduleData
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get project schedule action
const getProjectScheduleAction = createAsyncThunk(
    "projects/getProjectSchedule",
    async (projectId: Id, { rejectWithValue }) => {
        try {
            const response = await projectService.getProjectScheduleService(projectId);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get project progress action
const getProjectProgressAction = createAsyncThunk(
    "projects/getProjectProgress",
    async (projectId: Id, { rejectWithValue }) => {
        try {
            const response = await projectService.getProjectProgressService(projectId);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get project alerts action
const getProjectAlertsAction = createAsyncThunk(
    "projects/getProjectAlerts",
    async (_, { rejectWithValue }) => {
        try {
            const response = await projectService.getProjectAlertsService();
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get task alerts action
const getTaskAlertsAction = createAsyncThunk(
    "projects/getTaskAlerts",
    async (_, { rejectWithValue }) => {
        try {
            const response = await projectService.getTaskAlertsService();
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// ==============================
// Project Member Actions
// ==============================

// Assign project member action
const assignMemberAction = createAsyncThunk(
    "projects/assignMember",
    async (
        { projectId, userId }: { projectId: Id; userId: Id },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.assignMemberService(
                projectId,
                userId
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Remove project member action
const removeMemberAction = createAsyncThunk(
    "projects/removeMember",
    async (
        { projectId, userId }: { projectId: Id; userId: Id },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.removeMemberService(
                projectId,
                userId
            );
            return { projectId, userId, data: response.data };
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get project members action
const getProjectMembersAction = createAsyncThunk(
    "projects/getProjectMembers",
    async (projectId: Id, { rejectWithValue }) => {
        try {
            const response = await projectService.getProjectMembersService(projectId);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// ==============================
// Reporting & Finance Actions
// ==============================

// Get project logs action
const getProjectLogsAction = createAsyncThunk(
    "projects/getProjectLogs",
    async (projectId: Id, { rejectWithValue }) => {
        try {
            const response = await projectService.getProjectLogsService(projectId);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get project profit and loss details action
const getProjectProfitLossAction = createAsyncThunk(
    "projects/getProjectProfitLoss",
    async (projectId: Id, { rejectWithValue }) => {
        try {
            const response = await projectService.getProjectProfitLossService(projectId);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Export project data to Excel action
const exportProjectExcelAction = createAsyncThunk(
    "projects/exportProjectExcel",
    async (projectId: Id, { rejectWithValue }) => {
        try {
            const response = await projectService.exportProjectExcelService(projectId);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Export project data to PDF action
const exportProjectPdfAction = createAsyncThunk(
    "projects/exportProjectPdf",
    async (projectId: Id, { rejectWithValue }) => {
        try {
            const response = await projectService.exportProjectPdfService(projectId);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// ==============================
// Milestone Actions
// ==============================

// Get project milestones action
const getMilestonesAction = createAsyncThunk(
    "projects/getMilestones",
    async (
        {
            projectId,
            params,
        }: { projectId: Id; params?: MilestoneQueryParams },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.getMilestonesService(
                projectId,
                params
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Create milestone action
const createMilestoneAction = createAsyncThunk(
    "projects/createMilestone",
    async (
        { projectId, milestoneData }: { projectId: Id; milestoneData: unknown },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.createMilestoneService(
                projectId,
                milestoneData
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get milestone details action
const getMilestoneAction = createAsyncThunk(
    "projects/getMilestone",
    async (
        { projectId, milestoneId }: { projectId: Id; milestoneId: Id },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.getMilestoneService(
                projectId,
                milestoneId
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update milestone action
const updateMilestoneAction = createAsyncThunk(
    "projects/updateMilestone",
    async (
        {
            projectId,
            milestoneId,
            milestoneData,
        }: { projectId: Id; milestoneId: Id; milestoneData: unknown },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.updateMilestoneService(
                projectId,
                milestoneId,
                milestoneData
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Delete milestone action
const deleteMilestoneAction = createAsyncThunk(
    "projects/deleteMilestone",
    async (
        { projectId, milestoneId }: { projectId: Id; milestoneId: Id },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.deleteMilestoneService(
                projectId,
                milestoneId
            );
            return { projectId, milestoneId, data: response.data };
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// ==============================
// Task Actions
// ==============================

// Get project tasks action
const getTasksAction = createAsyncThunk(
    "projects/getTasks",
    async (
        { projectId, params }: { projectId: Id; params?: TaskQueryParams },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.getTasksService(projectId, params);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get task requests action
const getTaskRequestsAction = createAsyncThunk(
    "projects/getTaskRequests",
    async (
        inputParams: number | TaskRequestQueryParams | undefined,
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.getTaskRequestsService(inputParams);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update task request action
const updateTaskRequestAction = createAsyncThunk(
    "projects/updateTaskRequest",
    async (
        { arg1, arg2, arg3 }: {
            arg1: number;
            arg2: unknown;
            arg3?: unknown;
        },
        { rejectWithValue }
    ) => {
        try {
            // Accepts (requestId, data) or (projectId, requestId, data)
            const requestId = (arg3 !== undefined ? arg2 : arg1) as number;
            const payload = arg3 !== undefined ? arg3 : arg2;

            const response = await projectService.updateTaskRequestService(
                requestId,
                payload
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Delete task request action
const deleteTaskRequestAction = createAsyncThunk(
    "projects/deleteTaskRequest",
    async (
        { arg1, arg2 }: { arg1: number; arg2?: number },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.deleteTaskRequestService(
                arg2 ?? arg1
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Create task action
const createTaskAction = createAsyncThunk(
    "projects/createTask",
    async (
        { projectId, taskData }: { projectId: Id; taskData: unknown },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.createTaskService(
                projectId,
                taskData
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get task details action
const getTaskAction = createAsyncThunk(
    "projects/getTask",
    async (
        { projectId, taskId }: { projectId: Id; taskId: Id },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.getTaskService(projectId, taskId);
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update task action
const updateTaskAction = createAsyncThunk(
    "projects/updateTask",
    async (
        { projectId, taskId, taskData }: {
            projectId: Id;
            taskId: Id;
            taskData: unknown;
        },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.updateTaskService(
                projectId,
                taskId,
                taskData
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update task status action
const updateTaskStatusAction = createAsyncThunk(
    "projects/updateTaskStatus",
    async (
        { projectId, taskId, status }: {
            projectId: Id;
            taskId: Id;
            status: string;
        },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.updateTaskStatusService(
                projectId,
                taskId,
                status
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Delete task action
const deleteTaskAction = createAsyncThunk(
    "projects/deleteTask",
    async (
        { projectId, taskId }: { projectId: Id; taskId: Id },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.deleteTaskService(
                projectId,
                taskId
            );
            return { projectId, taskId, data: response.data };
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Pass task action
const passTaskAction = createAsyncThunk(
    "projects/passTask",
    async (
        { projectId, taskId, passData }: {
            projectId: Id;
            taskId: Id;
            passData: unknown;
        },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.passTaskService(
                projectId,
                taskId,
                passData
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update task progress action
const updateTaskProgressAction = createAsyncThunk(
    "projects/updateTaskProgress",
    async (
        { projectId, taskId, progressData }: {
            projectId: Id;
            taskId: Id;
            progressData: unknown;
        },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.updateTaskProgressService(
                projectId,
                taskId,
                progressData
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get task progress history action
const getTaskProgressHistoryAction = createAsyncThunk(
    "projects/getTaskProgressHistory",
    async (
        {
            projectId,
            taskId,
            limit,
            offset,
        }: { projectId: Id; taskId: Id; limit?: number; offset?: number },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.getTaskProgressHistoryService(
                projectId,
                taskId,
                limit,
                offset
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Create task comment action
const createTaskCommentAction = createAsyncThunk(
    "projects/createTaskComment",
    async (
        { projectId, taskId, commentData }: {
            projectId: Id;
            taskId: Id;
            commentData: unknown;
        },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.createTaskCommentService(
                projectId,
                taskId,
                commentData
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get task comments action
const getTaskCommentsAction = createAsyncThunk(
    "projects/getTaskComments",
    async (
        {
            projectId,
            taskId,
            limit,
            offset,
        }: { projectId: Id; taskId: Id; limit?: number; offset?: number },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.getTaskCommentsService(
                projectId,
                taskId,
                limit,
                offset
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Create task request action
const createTaskRequestAction = createAsyncThunk(
    "projects/createTaskRequest",
    async (
        { projectId, requestData }: { projectId: Id; requestData: unknown },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.createTaskRequestService(
                projectId,
                requestData
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// ==============================
// Work Progress Actions
// ==============================

// Get work progress activities action
const getWorkProgressActivitiesAction = createAsyncThunk(
    "projects/getWorkProgressActivities",
    async (
        {
            projectId,
            engineerId,
            limit,
            offset,
        }: { projectId: Id; engineerId?: Id; limit?: number; offset?: number },
        { rejectWithValue }
    ) => {
        try {
            const response = await projectService.getWorkProgressActivitiesService(
                projectId,
                engineerId,
                limit,
                offset
            );
            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// ==============================
// Project Actions Object
// ==============================

const projectActions = {
    // Project actions
    getProjectsAction,
    getAllProjectsAction,
    getProjectByIdAction,
    getAssignedProjectsAction,
    createProjectAction,
    updateProjectAction,
    deleteProjectAction,
    updateOTPolicyAction,

    // Scheduling & monitoring actions
    scheduleProjectAction,
    getProjectScheduleAction,
    getProjectProgressAction,
    getProjectAlertsAction,
    getTaskAlertsAction,

    // Project member actions
    assignMemberAction,
    removeMemberAction,
    getProjectMembersAction,

    // Reporting & finance actions
    getProjectLogsAction,
    getProjectProfitLossAction,
    exportProjectExcelAction,
    exportProjectPdfAction,

    // Milestone actions
    getMilestonesAction,
    createMilestoneAction,
    getMilestoneAction,
    updateMilestoneAction,
    deleteMilestoneAction,

    // Task actions
    getTasksAction,
    getTaskRequestsAction,
    updateTaskRequestAction,
    deleteTaskRequestAction,
    createTaskAction,
    getTaskAction,
    updateTaskAction,
    updateTaskStatusAction,
    deleteTaskAction,
    passTaskAction,
    updateTaskProgressAction,
    getTaskProgressHistoryAction,
    createTaskCommentAction,
    getTaskCommentsAction,
    createTaskRequestAction,

    // Work progress actions
    getWorkProgressActivitiesAction,
};

export default projectActions;