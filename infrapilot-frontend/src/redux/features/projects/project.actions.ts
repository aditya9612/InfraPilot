
import { createAsyncThunk } from "@reduxjs/toolkit";
import { isAxiosError } from "axios";
import projectService from "../../services/projects/projectServices";

// ==============================
// Common Types
// ==============================

type Id = number | string;

const getErrorMessage = (error: unknown): string => {
    if (isAxiosError(error)) {
        const data = error.response?.data;
        const message = data?.detail ?? data?.message;

        if (typeof message === "string") return message;
    }

    return error instanceof Error
        ? error.message
        : "Something went wrong";
};

// ==============================
// Payload Types
// ==============================

type GetProjectsPayload = {
    limit?: number;
    skip?: number;
    search?: string;
    status?: string;
    offset?: number;
};

type ProjectIdPayload = {
    projectId: Id;
};

type AssignedProjectsPayload = {
    userId: number;
};

type CreateProjectPayload = {
    projectData: unknown;
};

type UpdateProjectPayload = {
    projectId: Id;
    projectData: unknown;
};

type UpdateOTPolicyPayload = {
    projectId: Id;
    policyData: unknown;
};

type ScheduleProjectPayload = {
    projectId: Id;
    scheduleData: {
        start_date: string;
        end_date: string;
    };
};

type ProjectMemberPayload = {
    projectId: Id;
    userId: Id;
};

type MilestoneQueryParams = {
    limit?: number;
    offset?: number;
    status?: string;
    task_id?: number;
};

type MilestoneQueryPayload = {
    projectId: Id;
    params?: MilestoneQueryParams;
};

type MilestoneDataPayload = {
    projectId: Id;
    milestoneData: unknown;
};

type MilestoneIdPayload = {
    projectId: Id;
    milestoneId: Id;
};

type UpdateMilestonePayload = {
    projectId: Id;
    milestoneId: Id;
    milestoneData: unknown;
};

type TaskQueryParams = {
    limit?: number;
    offset?: number;
    assigned_user_id?: number;
    status?: string;
};

type TaskQueryPayload = {
    projectId: Id;
    params?: TaskQueryParams;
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

type TaskRequestsPayload = {
    inputParams?: number | TaskRequestQueryParams;
};

type UpdateTaskRequestPayload = {
    arg1: number;
    arg2: unknown;
    arg3?: unknown;
};

type DeleteTaskRequestPayload = {
    arg1: number;
    arg2?: number;
};

type CreateTaskPayload = {
    projectId: Id;
    taskData: unknown;
};

type TaskIdPayload = {
    projectId: Id;
    taskId: Id;
};

type UpdateTaskPayload = {
    projectId: Id;
    taskId: Id;
    taskData: unknown;
};

type UpdateTaskStatusPayload = {
    projectId: Id;
    taskId: Id;
    status: string;
};

type PassTaskPayload = {
    projectId: Id;
    taskId: Id;
    passData: unknown;
};

type UpdateTaskProgressPayload = {
    projectId: Id;
    taskId: Id;
    progressData: unknown;
};

type TaskHistoryPayload = {
    projectId: Id;
    taskId: Id;
    limit?: number;
    offset?: number;
};

type CreateTaskCommentPayload = {
    projectId: Id;
    taskId: Id;
    commentData: unknown;
};

type CreateTaskRequestPayload = {
    projectId: Id;
    requestData: unknown;
};

type WorkProgressActivitiesPayload = {
    projectId: Id;
    engineerId?: Id;
    limit?: number;
    offset?: number;
};

// ==============================
// Project Actions
// ==============================

// Get projects action
const getProjectsAction = createAsyncThunk(
    "projects/getProjects",
    async (payload: GetProjectsPayload = {}, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getProjectsService(payload);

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
            const response = await projectService.getProjectsService({
                limit: 100,
                skip: 0,
            });

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get project details by ID action
const getProjectByIdAction = createAsyncThunk(
    "projects/getProjectById",
    async (payload: ProjectIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getProjectByIdService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get assigned projects action
const getAssignedProjectsAction = createAsyncThunk(
    "projects/getAssignedProjects",
    async (payload: AssignedProjectsPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getAssignedProjectsService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Create project action
const createProjectAction = createAsyncThunk(
    "projects/createProject",
    async (payload: CreateProjectPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.createProjectService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update project action
const updateProjectAction = createAsyncThunk(
    "projects/updateProject",
    async (payload: UpdateProjectPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.updateProjectService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Delete project action
const deleteProjectAction = createAsyncThunk(
    "projects/deleteProject",
    async (payload: ProjectIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.deleteProjectService(payload);

            return {
                projectId: payload.projectId,
                data: response.data,
            };
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update project overtime policy action
const updateOTPolicyAction = createAsyncThunk(
    "projects/updateOTPolicy",
    async (payload: UpdateOTPolicyPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.updateOTPolicyService(payload);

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
    async (payload: ScheduleProjectPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.scheduleProjectService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get project schedule action
const getProjectScheduleAction = createAsyncThunk(
    "projects/getProjectSchedule",
    async (payload: ProjectIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getProjectScheduleService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get project progress action
const getProjectProgressAction = createAsyncThunk(
    "projects/getProjectProgress",
    async (payload: ProjectIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getProjectProgressService(payload);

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
    async (payload: ProjectMemberPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.assignMemberService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Remove project member action
const removeMemberAction = createAsyncThunk(
    "projects/removeMember",
    async (payload: ProjectMemberPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.removeMemberService(payload);

            return {
                projectId: payload.projectId,
                userId: payload.userId,
                data: response.data,
            };
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get project members action
const getProjectMembersAction = createAsyncThunk(
    "projects/getProjectMembers",
    async (payload: ProjectIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getProjectMembersService(payload);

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
    async (payload: ProjectIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getProjectLogsService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get project profit and loss details action
const getProjectProfitLossAction = createAsyncThunk(
    "projects/getProjectProfitLoss",
    async (payload: ProjectIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getProjectProfitLossService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Export project data to Excel action
const exportProjectExcelAction = createAsyncThunk(
    "projects/exportProjectExcel",
    async (payload: ProjectIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.exportProjectExcelService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Export project data to PDF action
const exportProjectPdfAction = createAsyncThunk(
    "projects/exportProjectPdf",
    async (payload: ProjectIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.exportProjectPdfService(payload);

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
    async (payload: MilestoneQueryPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getMilestonesService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Create milestone action
const createMilestoneAction = createAsyncThunk(
    "projects/createMilestone",
    async (payload: MilestoneDataPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.createMilestoneService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get milestone details action
const getMilestoneAction = createAsyncThunk(
    "projects/getMilestone",
    async (payload: MilestoneIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getMilestoneService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update milestone action
const updateMilestoneAction = createAsyncThunk(
    "projects/updateMilestone",
    async (payload: UpdateMilestonePayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.updateMilestoneService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Delete milestone action
const deleteMilestoneAction = createAsyncThunk(
    "projects/deleteMilestone",
    async (payload: MilestoneIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.deleteMilestoneService(payload);

            return {
                projectId: payload.projectId,
                milestoneId: payload.milestoneId,
                data: response.data,
            };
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
    async (payload: TaskQueryPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getTasksService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get task requests action
const getTaskRequestsAction = createAsyncThunk(
    "projects/getTaskRequests",
    async (payload: TaskRequestsPayload = {}, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getTaskRequestsService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update task request action
const updateTaskRequestAction = createAsyncThunk(
    "projects/updateTaskRequest",
    async (payload: UpdateTaskRequestPayload, { rejectWithValue }) => {
        try {
            // Supports both:
            // { arg1: requestId, arg2: requestData }
            // { arg1: projectId, arg2: requestId, arg3: requestData }

            const requestId =
                payload.arg3 !== undefined
                    ? payload.arg2 as Id
                    : payload.arg1;

            const requestData =
                payload.arg3 !== undefined
                    ? payload.arg3
                    : payload.arg2;

            const response =
                await projectService.updateTaskRequestService({
                    requestId,
                    requestData,
                });

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Delete task request action
const deleteTaskRequestAction = createAsyncThunk(
    "projects/deleteTaskRequest",
    async (payload: DeleteTaskRequestPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.deleteTaskRequestService({
                    requestId: payload.arg2 ?? payload.arg1,
                });

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Create task action
const createTaskAction = createAsyncThunk(
    "projects/createTask",
    async (payload: CreateTaskPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.createTaskService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get task details action
const getTaskAction = createAsyncThunk(
    "projects/getTask",
    async (payload: TaskIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getTaskService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update task action
const updateTaskAction = createAsyncThunk(
    "projects/updateTask",
    async (payload: UpdateTaskPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.updateTaskService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update task status action
const updateTaskStatusAction = createAsyncThunk(
    "projects/updateTaskStatus",
    async (payload: UpdateTaskStatusPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.updateTaskStatusService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Delete task action
const deleteTaskAction = createAsyncThunk(
    "projects/deleteTask",
    async (payload: TaskIdPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.deleteTaskService(payload);

            return {
                projectId: payload.projectId,
                taskId: payload.taskId,
                data: response.data,
            };
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Pass task action
const passTaskAction = createAsyncThunk(
    "projects/passTask",
    async (payload: PassTaskPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.passTaskService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Update task progress action
const updateTaskProgressAction = createAsyncThunk(
    "projects/updateTaskProgress",
    async (payload: UpdateTaskProgressPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.updateTaskProgressService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get task progress history action
const getTaskProgressHistoryAction = createAsyncThunk(
    "projects/getTaskProgressHistory",
    async (payload: TaskHistoryPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getTaskProgressHistoryService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Create task comment action
const createTaskCommentAction = createAsyncThunk(
    "projects/createTaskComment",
    async (payload: CreateTaskCommentPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.createTaskCommentService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Get task comments action
const getTaskCommentsAction = createAsyncThunk(
    "projects/getTaskComments",
    async (payload: TaskHistoryPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getTaskCommentsService(payload);

            return response.data;
        } catch (error: unknown) {
            return rejectWithValue(getErrorMessage(error));
        }
    }
);

// Create task request action
const createTaskRequestAction = createAsyncThunk(
    "projects/createTaskRequest",
    async (payload: CreateTaskRequestPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.createTaskRequestService(payload);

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
    async (payload: WorkProgressActivitiesPayload, { rejectWithValue }) => {
        try {
            const response =
                await projectService.getWorkProgressActivitiesService(payload);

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
