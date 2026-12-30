
import http from "../../api/http";

// ======================================================
// API Configuration
// ======================================================

// Base API path used by all project-related API requests.
const BASE_URL = "/api/v1";

// ======================================================
// Common Types
// ======================================================

// Supports both numeric and string IDs across API endpoints.
type Id = number | string;

// ======================================================
// Query Parameter Types
// ======================================================

// Optional filters and pagination parameters for milestones.
type MilestoneQueryParams = {
  limit?: number;
  offset?: number;
  status?: string;
  task_id?: number;
};

// Optional filters and pagination parameters for project tasks.
type TaskQueryParams = {
  limit?: number;
  offset?: number;
  assigned_user_id?: number;
  status?: string;
};

// Optional filters and pagination parameters for task requests.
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
  const params: Record<string, unknown> = {
    limit,
    offset: offset !== undefined ? offset : skip,
  };

  if (search) params.search = search;
  if (status && status !== "All") params.status = status;

  return http.get(`${BASE_URL}/projects`, { params });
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

// Assigns a start date and end date to a project schedule.
const scheduleProjectService = (
  projectId: Id,
  scheduleData: { start_date: string; end_date: string },
) => {
  return http.post(`${BASE_URL}/projects/${projectId}/schedule`, null, {
    params: scheduleData,
  });
};

// Retrieves the schedule details of a project.
const getProjectScheduleService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/schedule`);
};

// Retrieves the current progress information of a project.
const getProjectProgressService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/progress`);
};

// Retrieves alerts related to projects.
const getProjectAlertsService = () => {
  return http.get(`${BASE_URL}/projects/alerts/projects`);
};

// Retrieves alerts related to tasks.
const getTaskAlertsService = () => {
  return http.get(`${BASE_URL}/projects/alerts/tasks`);
};

// ======================================================
// Project Member Services
// ======================================================

// Assigns a user to a specific project.
const assignMemberService = (projectId: Id, userId: Id) => {
  return http.post(`${BASE_URL}/projects/${projectId}/members/${userId}`);
};

// Removes a user from a specific project.
const removeMemberService = (projectId: Id, userId: Id) => {
  return http.delete(`${BASE_URL}/projects/${projectId}/members/${userId}`);
};

// Retrieves all members assigned to a project.
const getProjectMembersService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/members`);
};

// ======================================================
// Reporting & Finance Services
// ======================================================

// Retrieves activity and log records associated with a project.
const getProjectLogsService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/logs`);
};

// Retrieves profit and loss information for a project.
const getProjectProfitLossService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/profit-loss`);
};

// Downloads the project report in Excel format.
const exportProjectExcelService = (projectId: Id) => {
  return http.get(`${BASE_URL}/reports/projects/excel`, {
    params: { project_id: projectId },
    responseType: "blob",
  });
};

// Downloads the project report in PDF format.
const exportProjectPdfService = (projectId: Id) => {
  return http.get(`${BASE_URL}/reports/projects/pdf`, {
    params: { project_id: projectId },
    responseType: "blob",
  });
};

// ======================================================
// Milestone Services
// ======================================================

// Retrieves project milestones with optional filtering and pagination.
const getMilestonesService = (
  projectId: Id,
  params: MilestoneQueryParams = {},
) => {
  return http.get(`${BASE_URL}/projects/${projectId}/milestones`, {
    params: {
      limit: 100,
      offset: 0,
      ...params,
    },
  });
};

// Creates a new milestone under a specific project.
const createMilestoneService = (projectId: Id, milestoneData: unknown) => {
  return http.post(
    `${BASE_URL}/projects/${projectId}/milestones`,
    milestoneData,
  );
};

// Retrieves a specific milestone using its project and milestone IDs.
const getMilestoneService = (projectId: Id, milestoneId: Id) => {
  return http.get(
    `${BASE_URL}/projects/${projectId}/milestones/${milestoneId}`,
  );
};

// Updates an existing milestone.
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

// Deletes a milestone from a project.
const deleteMilestoneService = (projectId: Id, milestoneId: Id) => {
  return http.delete(
    `${BASE_URL}/projects/${projectId}/milestones/${milestoneId}`,
  );
};

// ======================================================
// Task Services
// ======================================================

// Retrieves project tasks with optional filters and pagination.
const getTasksService = (projectId: Id, params: TaskQueryParams = {}) => {
  return http.get(`${BASE_URL}/projects/${projectId}/tasks`, {
    params: {
      limit: 100,
      offset: 0,
      ...params,
    },
  });
};

// Retrieves task requests using either a project ID or filter parameters.
const getTaskRequestsService = (
  inputParams?: number | TaskRequestQueryParams,
) => {
  const params: TaskRequestQueryParams = {
    page: 1,
    page_size: 100,
    limit: 100,
    skip: 0,
    ...(typeof inputParams === "number"
      ? { project_id: inputParams }
      : inputParams),
  };

  return http.get(`${BASE_URL}/projects/task-requests`, { params });
};

// Updates a task request.
// Supports both the existing one-argument-ID and two-argument-ID calling patterns.
const updateTaskRequestService = (
  arg1: number,
  arg2: unknown,
  arg3?: unknown,
) => {
  const requestId = arg3 !== undefined ? arg2 : arg1;
  const payload = arg3 !== undefined ? arg3 : arg2;

  return http.put(
    `${BASE_URL}/projects/task-requests/${requestId}`,
    payload,
  );
};

// Deletes a task request using its ID.
const deleteTaskRequestService = (arg1: number, arg2?: number) => {
  const requestId = arg2 !== undefined ? arg2 : arg1;

  return http.delete(`${BASE_URL}/projects/task-requests/${requestId}`);
};

// Creates a new task under a specific project.
const createTaskService = (projectId: Id, taskData: unknown) => {
  return http.post(`${BASE_URL}/projects/${projectId}/tasks`, taskData);
};

// Retrieves a specific task using its project and task IDs.
const getTaskService = (projectId: Id, taskId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/tasks/${taskId}`);
};

// Updates the details of an existing task.
const updateTaskService = (
  projectId: Id,
  taskId: Id,
  taskData: unknown,
) => {
  return http.put(
    `${BASE_URL}/projects/${projectId}/tasks/${taskId}`,
    taskData,
  );
};

// Updates the status of a task.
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

// Deletes a task from a project.
const deleteTaskService = (projectId: Id, taskId: Id) => {
  return http.delete(`${BASE_URL}/projects/${projectId}/tasks/${taskId}`);
};

// Passes a task to another user or workflow using the supplied payload.
const passTaskService = (
  projectId: Id,
  taskId: Id,
  passData: unknown,
) => {
  return http.post(
    `${BASE_URL}/projects/${projectId}/tasks/${taskId}/pass`,
    passData,
  );
};

// Submits progress information for a specific task.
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

// Retrieves the progress history of a task with pagination.
const getTaskProgressHistoryService = (
  projectId: Id,
  taskId: Id,
  limit = 20,
  offset = 0,
) => {
  return http.get(
    `${BASE_URL}/projects/${projectId}/tasks/${taskId}/progress`,
    {
      params: { limit, offset },
    },
  );
};

// Adds a comment to a specific task.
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

// Retrieves task comments with pagination.
const getTaskCommentsService = (
  projectId: Id,
  taskId: Id,
  limit = 20,
  offset = 0,
) => {
  return http.get(
    `${BASE_URL}/projects/${projectId}/tasks/${taskId}/comments`,
    {
      params: { limit, offset },
    },
  );
};

// Creates a new task request under a specific project.
const createTaskRequestService = (
  projectId: Id,
  requestData: unknown,
) => {
  return http.post(`${BASE_URL}/projects/task-requests`, requestData);
};

// ======================================================
// Work Progress Services
// ======================================================

// Retrieves work progress activities with optional engineer filtering and pagination.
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

// Centralized collection of project-related API service methods.
// Other application modules can import this object to access project APIs.
const projectService = {
  // Project management
  getProjectsService,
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
  getTaskRequestsService,
  updateTaskRequestService,
  deleteTaskRequestService,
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
  createTaskRequestService,

  // Work progress
  getWorkProgressActivitiesService,
};

export default projectService;
