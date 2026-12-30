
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
// Query Parameter Types
// ======================================================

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

// ======================================================
// Project Services
// ======================================================

// Fetches projects with pagination and optional search/status filters.
const getProjectsService = (
  limit = 100,
  skip = 0,
  search = "",
  status = "",
  offset?: number,
) => {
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
const getAssignedProjectsService = (userId: Id) => {
  return http.get(`${BASE_URL}/projects`, {
    params: {
      user_id: userId,
    },
  });
};

// Fetches a single project using its ID.
const getProjectByIdService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}`);
};

// Creates a new project.
const createProjectService = (projectData: unknown) => {
  return http.post(`${BASE_URL}/projects`, projectData);
};

// Updates the details of an existing project.
const updateProjectService = (projectId: Id, projectData: unknown) => {
  return http.put(`${BASE_URL}/projects/${projectId}`, projectData);
};

// Deletes a project using its ID.
const deleteProjectService = (projectId: Id) => {
  return http.delete(`${BASE_URL}/projects/${projectId}`);
};

// Updates the overtime policy associated with a project.
const updateOTPolicyService = (projectId: Id, policyData: unknown) => {
  return http.put(`${BASE_URL}/projects/${projectId}/ot-policy`, policyData);
};

// ======================================================
// Scheduling & Monitoring Services
// ======================================================

const scheduleProjectService = (
  projectId: Id,
  scheduleData: { start_date: string; end_date: string },
) => {
  return http.post(`${BASE_URL}/projects/${projectId}/schedule`, null, {
    params: scheduleData,
  });
};

const getProjectScheduleService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/schedule`);
};

const getProjectProgressService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/progress`);
};

const getProjectAlertsService = () => {
  return http.get(`${BASE_URL}/projects/alerts/projects`);
};

const getTaskAlertsService = () => {
  return http.get(`${BASE_URL}/projects/alerts/tasks`);
};

// ======================================================
// Project Member Services
// ======================================================

const assignMemberService = (projectId: Id, userId: Id) => {
  return http.post(`${BASE_URL}/projects/${projectId}/members/${userId}`);
};

const removeMemberService = (projectId: Id, userId: Id) => {
  return http.delete(`${BASE_URL}/projects/${projectId}/members/${userId}`);
};

const getProjectMembersService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/members`);
};

// ======================================================
// Reporting & Finance Services
// ======================================================

const getProjectLogsService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/logs`);
};

const getProjectProfitLossService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/profit-loss`);
};

const exportProjectExcelService = (projectId: Id) => {
  return http.get(`${BASE_URL}/reports/projects/excel`, {
    params: { project_id: projectId },
    responseType: "blob",
  });
};

const exportProjectPdfService = (projectId: Id) => {
  return http.get(`${BASE_URL}/reports/projects/pdf`, {
    params: { project_id: projectId },
    responseType: "blob",
  });
};

// ======================================================
// Milestone Services
// ======================================================

const getMilestonesService = (
  projectId: Id,
  params: MilestoneQueryParams = {},
) => {
  return http.get(`${BASE_URL}/projects/${projectId}/milestones`, {
    params: { limit: 100, offset: 0, ...params },
  });
};

const createMilestoneService = (projectId: Id, milestoneData: unknown) => {
  return http.post(
    `${BASE_URL}/projects/${projectId}/milestones`,
    milestoneData,
  );
};

const getMilestoneService = (projectId: Id, milestoneId: Id) => {
  return http.get(
    `${BASE_URL}/projects/${projectId}/milestones/${milestoneId}`,
  );
};

const updateMilestoneService = (
  projectId: Id,
  milestoneId: Id,
  milestoneData: unknown,
) => {
  return http.put(
    `${BASE_URL}/projects/${projectId}/milestones/${milestoneId}`,
    milestoneData,
  );
};

const deleteMilestoneService = (projectId: Id, milestoneId: Id) => {
  return http.delete(
    `${BASE_URL}/projects/${projectId}/milestones/${milestoneId}`,
  );
};

// ======================================================
// Task Services
// ======================================================

const getTasksService = (projectId: Id, params: TaskQueryParams = {}) => {
  return http.get(`${BASE_URL}/projects/${projectId}/tasks`, {
    params: { limit: 100, offset: 0, ...params },
  });
};

const createTaskService = (projectId: Id, taskData: unknown) => {
  return http.post(
    `${BASE_URL}/projects/${projectId}/tasks`,
    taskData,
    MULTIPART,
  );
};

const getTaskService = (projectId: Id, taskId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/tasks/${taskId}`);
};

const updateTaskService = (projectId: Id, taskId: Id, taskData: unknown) => {
  return http.put(
    `${BASE_URL}/projects/${projectId}/tasks/${taskId}`,
    taskData,
    MULTIPART,
  );
};

const updateTaskStatusService = (
  projectId: Id,
  taskId: Id,
  status: string,
) => {
  return http.patch(
    `${BASE_URL}/projects/${projectId}/tasks/${taskId}/status`,
    { status },
  );
};

const deleteTaskService = (projectId: Id, taskId: Id) => {
  return http.delete(`${BASE_URL}/projects/${projectId}/tasks/${taskId}`);
};

const passTaskService = (projectId: Id, taskId: Id, passData: unknown) => {
  return http.post(
    `${BASE_URL}/projects/${projectId}/tasks/${taskId}/pass`,
    passData,
  );
};

const updateTaskProgressService = (
  projectId: Id,
  taskId: Id,
  progressData: unknown,
) => {
  return http.post(
    `${BASE_URL}/projects/${projectId}/tasks/${taskId}/progress`,
    progressData,
  );
};

const getTaskProgressHistoryService = (
  projectId: Id,
  taskId: Id,
  limit = 20,
  offset = 0,
) => {
  return http.get(
    `${BASE_URL}/projects/${projectId}/tasks/${taskId}/progress`,
    { params: { limit, offset } },
  );
};

const createTaskCommentService = (
  projectId: Id,
  taskId: Id,
  commentData: unknown,
) => {
  return http.post(
    `${BASE_URL}/projects/${projectId}/tasks/${taskId}/comments`,
    commentData,
  );
};

const getTaskCommentsService = (
  projectId: Id,
  taskId: Id,
  limit = 20,
  offset = 0,
) => {
  return http.get(
    `${BASE_URL}/projects/${projectId}/tasks/${taskId}/comments`,
    { params: { limit, offset } },
  );
};

// ======================================================
// Task Request Services
// ======================================================

const getTaskRequestsService = (input?: number | TaskRequestQueryParams) => {
  return http.get(`${BASE_URL}/projects/task-requests`, {
    params: {
      page: 1,
      page_size: 100,
      limit: 100,
      skip: 0,
      ...(typeof input === "number" ? { project_id: input } : input),
    },
  });
};

const createTaskRequestService = (_projectId: Id, requestData: unknown) => {
  return http.post(
    `${BASE_URL}/projects/task-requests`,
    requestData,
    MULTIPART,
  );
};

const updateTaskRequestService = (requestId: Id, payload: unknown) => {
  return http.put(`${BASE_URL}/projects/task-requests/${requestId}`, payload);
};

const deleteTaskRequestService = (requestId: Id) => {
  return http.delete(`${BASE_URL}/projects/task-requests/${requestId}`);
};

// ======================================================
// Work Progress Services
// ======================================================

const getWorkProgressActivitiesService = (
  projectId: Id,
  engineerId?: Id,
  limit?: number,
  offset?: number,
) => {
  return http.get(`${BASE_URL}/work-progress/activities`, {
    params: {
      project_id: projectId,
      engineer_id: engineerId,
      limit,
      offset,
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
