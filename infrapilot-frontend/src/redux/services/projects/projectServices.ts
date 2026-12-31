
import http from "../../api/http";

// ======================================================
// API Configuration
// ======================================================

const BASE_URL = "/api/v1";
const MULTIPART = { headers: { "Content-Type": "multipart/form-data" } };

// ======================================================
// Common Types
// ======================================================

type Id = number | string;

// ======================================================
// Payload Types
// ======================================================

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

type UpdateTaskRequestPayload = {
    requestId: Id;
    requestData: unknown;
};

type DeleteTaskRequestPayload = {
    requestId: Id;
};

type WorkProgressActivitiesPayload = {
    projectId: Id;
    engineerId?: Id;
    limit?: number;
    offset?: number;
};

// ======================================================
// Project Services
// ======================================================

// Fetches projects with pagination and optional search/status filters.
const getProjectsService = (payload: GetProjectsPayload = {}) => {
    const {
        limit = 100,
        skip = 0,
        search = "",
        status = "",
        offset,
    } = payload;

    return http.get(`${BASE_URL}/projects`, {
        params: {
            limit,
            offset: offset ?? skip,
            search: search || undefined,
            status: status && status !== "All" ? status : undefined,
        },
    });
};

// Fetches projects assigned to a specific user.
const getAssignedProjectsService = (
    payload: AssignedProjectsPayload
) => {
    return http.get(`${BASE_URL}/projects`, {
        params: {
            user_id: payload.userId,
        },
    });
};

// Fetches a single project using its ID.
const getProjectByIdService = (payload: ProjectIdPayload) => {
    return http.get(`${BASE_URL}/projects/${payload.projectId}`);
};

// Creates a new project.
const createProjectService = (payload: CreateProjectPayload) => {
    return http.post(`${BASE_URL}/projects`, payload.projectData);
};

// Updates the details of an existing project.
const updateProjectService = (payload: UpdateProjectPayload) => {
    return http.put(
        `${BASE_URL}/projects/${payload.projectId}`,
        payload.projectData
    );
};

// Deletes a project using its ID.
const deleteProjectService = (payload: ProjectIdPayload) => {
    return http.delete(`${BASE_URL}/projects/${payload.projectId}`);
};

// Updates the overtime policy associated with a project.
const updateOTPolicyService = (payload: UpdateOTPolicyPayload) => {
    return http.put(
        `${BASE_URL}/projects/${payload.projectId}/ot-policy`,
        payload.policyData
    );
};

// ======================================================
// Scheduling & Monitoring Services
// ======================================================

// Schedules a project.
const scheduleProjectService = (payload: ScheduleProjectPayload) => {
    return http.post(
        `${BASE_URL}/projects/${payload.projectId}/schedule`,
        null,
        {
            params: payload.scheduleData,
        }
    );
};

// Fetches the project schedule.
const getProjectScheduleService = (payload: ProjectIdPayload) => {
    return http.get(`${BASE_URL}/projects/${payload.projectId}/schedule`);
};

// Fetches project progress.
const getProjectProgressService = (payload: ProjectIdPayload) => {
    return http.get(`${BASE_URL}/projects/${payload.projectId}/progress`);
};

// Fetches project alerts.
const getProjectAlertsService = () => {
    return http.get(`${BASE_URL}/projects/alerts/projects`);
};

// Fetches task alerts.
const getTaskAlertsService = () => {
    return http.get(`${BASE_URL}/projects/alerts/tasks`);
};

// ======================================================
// Project Member Services
// ======================================================

// Assigns a member to a project.
const assignMemberService = (payload: ProjectMemberPayload) => {
    return http.post(
        `${BASE_URL}/projects/${payload.projectId}/members/${payload.userId}`
    );
};

// Removes a member from a project.
const removeMemberService = (payload: ProjectMemberPayload) => {
    return http.delete(
        `${BASE_URL}/projects/${payload.projectId}/members/${payload.userId}`
    );
};

// Fetches project members.
const getProjectMembersService = (payload: ProjectIdPayload) => {
    return http.get(`${BASE_URL}/projects/${payload.projectId}/members`);
};

// ======================================================
// Reporting & Finance Services
// ======================================================

// Fetches project logs.
const getProjectLogsService = (payload: ProjectIdPayload) => {
    return http.get(`${BASE_URL}/projects/${payload.projectId}/logs`);
};

// Fetches project profit and loss details.
const getProjectProfitLossService = (payload: ProjectIdPayload) => {
    return http.get(`${BASE_URL}/projects/${payload.projectId}/profit-loss`);
};

// Exports project data to Excel.
const exportProjectExcelService = (payload: ProjectIdPayload) => {
    return http.get(`${BASE_URL}/reports/projects/excel`, {
        params: { project_id: payload.projectId },
        responseType: "blob",
    });
};

// Exports project data to PDF.
const exportProjectPdfService = (payload: ProjectIdPayload) => {
    return http.get(`${BASE_URL}/reports/projects/pdf`, {
        params: { project_id: payload.projectId },
        responseType: "blob",
    });
};

// ======================================================
// Milestone Services
// ======================================================

// Fetches project milestones.
const getMilestonesService = (payload: MilestoneQueryPayload) => {
    return http.get(
        `${BASE_URL}/projects/${payload.projectId}/milestones`,
        {
            params: {
                limit: 100,
                offset: 0,
                ...payload.params,
            },
        }
    );
};

// Creates a milestone.
const createMilestoneService = (payload: MilestoneDataPayload) => {
    return http.post(
        `${BASE_URL}/projects/${payload.projectId}/milestones`,
        payload.milestoneData
    );
};

// Fetches milestone details.
const getMilestoneService = (payload: MilestoneIdPayload) => {
    return http.get(
        `${BASE_URL}/projects/${payload.projectId}/milestones/${payload.milestoneId}`
    );
};

// Updates a milestone.
const updateMilestoneService = (payload: UpdateMilestonePayload) => {
    return http.put(
        `${BASE_URL}/projects/${payload.projectId}/milestones/${payload.milestoneId}`,
        payload.milestoneData
    );
};

// Deletes a milestone.
const deleteMilestoneService = (payload: MilestoneIdPayload) => {
    return http.delete(
        `${BASE_URL}/projects/${payload.projectId}/milestones/${payload.milestoneId}`
    );
};

// ======================================================
// Task Services
// ======================================================

// Fetches project tasks.
const getTasksService = (payload: TaskQueryPayload) => {
    return http.get(
        `${BASE_URL}/projects/${payload.projectId}/tasks`,
        {
            params: {
                limit: 100,
                offset: 0,
                ...payload.params,
            },
        }
    );
};

// Creates a task.
const createTaskService = (payload: CreateTaskPayload) => {
    return http.post(
        `${BASE_URL}/projects/${payload.projectId}/tasks`,
        payload.taskData,
        MULTIPART
    );
};

// Fetches task details.
const getTaskService = (payload: TaskIdPayload) => {
    return http.get(
        `${BASE_URL}/projects/${payload.projectId}/tasks/${payload.taskId}`
    );
};

// Updates a task.
const updateTaskService = (payload: UpdateTaskPayload) => {
    return http.put(
        `${BASE_URL}/projects/${payload.projectId}/tasks/${payload.taskId}`,
        payload.taskData,
        MULTIPART
    );
};

// Updates task status.
const updateTaskStatusService = (payload: UpdateTaskStatusPayload) => {
    return http.patch(
        `${BASE_URL}/projects/${payload.projectId}/tasks/${payload.taskId}/status`,
        { status: payload.status }
    );
};

// Deletes a task.
const deleteTaskService = (payload: TaskIdPayload) => {
    return http.delete(
        `${BASE_URL}/projects/${payload.projectId}/tasks/${payload.taskId}`
    );
};

// Passes a task.
const passTaskService = (payload: PassTaskPayload) => {
    return http.post(
        `${BASE_URL}/projects/${payload.projectId}/tasks/${payload.taskId}/pass`,
        payload.passData
    );
};

// Updates task progress.
const updateTaskProgressService = (payload: UpdateTaskProgressPayload) => {
    return http.post(
        `${BASE_URL}/projects/${payload.projectId}/tasks/${payload.taskId}/progress`,
        payload.progressData
    );
};

// Fetches task progress history.
const getTaskProgressHistoryService = (payload: TaskHistoryPayload) => {
    return http.get(
        `${BASE_URL}/projects/${payload.projectId}/tasks/${payload.taskId}/progress`,
        {
            params: {
                limit: payload.limit ?? 20,
                offset: payload.offset ?? 0,
            },
        }
    );
};

// Creates a task comment.
const createTaskCommentService = (payload: CreateTaskCommentPayload) => {
    return http.post(
        `${BASE_URL}/projects/${payload.projectId}/tasks/${payload.taskId}/comments`,
        payload.commentData
    );
};

// Fetches task comments.
const getTaskCommentsService = (payload: TaskHistoryPayload) => {
    return http.get(
        `${BASE_URL}/projects/${payload.projectId}/tasks/${payload.taskId}/comments`,
        {
            params: {
                limit: payload.limit ?? 20,
                offset: payload.offset ?? 0,
            },
        }
    );
};

// ======================================================
// Task Request Services
// ======================================================

// Fetches task requests.
const getTaskRequestsService = (payload: TaskRequestsPayload = {}) => {
    const input = payload.inputParams;

    return http.get(`${BASE_URL}/projects/task-requests`, {
        params: {
            page: 1,
            page_size: 100,
            limit: 100,
            skip: 0,
            ...(typeof input === "number"
                ? { project_id: input }
                : input),
        },
    });
};

// Creates a task request.
const createTaskRequestService = (payload: CreateTaskRequestPayload) => {
    return http.post(
        `${BASE_URL}/projects/task-requests`,
        payload.requestData,
        MULTIPART
    );
};

// Updates a task request.
const updateTaskRequestService = (payload: UpdateTaskRequestPayload) => {
    return http.put(
        `${BASE_URL}/projects/task-requests/${payload.requestId}`,
        payload.requestData
    );
};

// Deletes a task request.
const deleteTaskRequestService = (payload: DeleteTaskRequestPayload) => {
    return http.delete(
        `${BASE_URL}/projects/task-requests/${payload.requestId}`
    );
};

// ======================================================
// Work Progress Services
// ======================================================

// Fetches work progress activities.
const getWorkProgressActivitiesService = (
    payload: WorkProgressActivitiesPayload
) => {
    return http.get(`${BASE_URL}/work-progress/activities`, {
        params: {
            project_id: payload.projectId,
            engineer_id: payload.engineerId,
            limit: payload.limit,
            offset: payload.offset,
        },
    });
};

// ======================================================
// Project Service Object
// ======================================================

const projectService = {
    // Project management
    getProjectsService,
    getAssignedProjectsService,
    getProjectByIdService,
    createProjectService,
    updateProjectService,
    deleteProjectService,
    updateOTPolicyService,

    // Scheduling and monitoring
    scheduleProjectService,
    getProjectScheduleService,
    getProjectProgressService,
    getProjectAlertsService,
    getTaskAlertsService,

    // Project members
    assignMemberService,
    removeMemberService,
    getProjectMembersService,

    // Reporting and finance
    getProjectLogsService,
    getProjectProfitLossService,
    exportProjectExcelService,
    exportProjectPdfService,

    // Milestones
    getMilestonesService,
    createMilestoneService,
    getMilestoneService,
    updateMilestoneService,
    deleteMilestoneService,

    // Tasks and task requests
    getTasksService,
    createTaskService,
    getTaskService,
    updateTaskService,
    updateTaskStatusService,
    deleteTaskService,
    passTaskService,
    updateTaskProgressService,
    getTaskProgressHistoryService,
    createTaskCommentService,
    getTaskCommentsService,
    getTaskRequestsService,
    createTaskRequestService,
    updateTaskRequestService,
    deleteTaskRequestService,

    // Work progress
    getWorkProgressActivitiesService,
};

export default projectService;
