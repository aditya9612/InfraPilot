
import http from "../../api/http";

// Base URL
const BASE_URL = "/api/v1";

// Common types
type Id = number | string;

// Query parameter types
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
// Project Services
// ==============================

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

const getProjectByIdService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}`);
};

const createProjectService = (projectData: unknown) => {
  return http.post(`${BASE_URL}/projects`, projectData);
};

const updateProjectService = (projectId: Id, projectData: unknown) => {
  return http.put(`${BASE_URL}/projects/${projectId}`, projectData);
};

const deleteProjectService = (projectId: Id) => {
  return http.delete(`${BASE_URL}/projects/${projectId}`);
};

const updateOTPolicyService = (projectId: Id, policyData: unknown) => {
  return http.put(`${BASE_URL}/projects/${projectId}/ot-policy`, policyData);
};

// ==============================
// Scheduling & Monitoring Services
// ==============================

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

// ==============================
// Project Member Services
// ==============================

const assignMemberService = (projectId: Id, userId: Id) => {
  return http.post(`${BASE_URL}/projects/${projectId}/members/${userId}`);
};

const removeMemberService = (projectId: Id, userId: Id) => {
  return http.delete(`${BASE_URL}/projects/${projectId}/members/${userId}`);
};

const getProjectMembersService = (projectId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/members`);
};

// ==============================
// Reporting & Finance Services
// ==============================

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

// ==============================
// Milestone Services
// ==============================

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

// ==============================
// Task Services
// ==============================

const getTasksService = (projectId: Id, params: TaskQueryParams = {}) => {
  return http.get(`${BASE_URL}/projects/${projectId}/tasks`, {
    params: {
      limit: 100,
      offset: 0,
      ...params,
    },
  });
};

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

const deleteTaskRequestService = (arg1: number, arg2?: number) => {
  const requestId = arg2 !== undefined ? arg2 : arg1;

  return http.delete(`${BASE_URL}/projects/task-requests/${requestId}`);
};

const createTaskService = (projectId: Id, taskData: unknown) => {
  return http.post(`${BASE_URL}/projects/${projectId}/tasks`, taskData);
};

const getTaskService = (projectId: Id, taskId: Id) => {
  return http.get(`${BASE_URL}/projects/${projectId}/tasks/${taskId}`);
};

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
    {
      params: { limit, offset },
    },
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
    {
      params: { limit, offset },
    },
  );
};

const createTaskRequestService = (
  projectId: Id,
  requestData: unknown,
) => {
  return http.post(`${BASE_URL}/projects/task-requests`, requestData);
};

// ==============================
// Work Progress Services
// ==============================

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

// ==============================
// Project Service Object
// ==============================

const projectService = {
  // Project services
  getProjectsService,
  getProjectByIdService,
  createProjectService,
  updateProjectService,
  deleteProjectService,
  updateOTPolicyService,

  // Scheduling & monitoring services
  scheduleProjectService,
  getProjectScheduleService,
  getProjectProgressService,
  getProjectAlertsService,
  getTaskAlertsService,

  // Project member services
  assignMemberService,
  removeMemberService,
  getProjectMembersService,

  // Reporting & finance services
  getProjectLogsService,
  getProjectProfitLossService,
  exportProjectExcelService,
  exportProjectPdfService,

  // Milestone services
  getMilestonesService,
  createMilestoneService,
  getMilestoneService,
  updateMilestoneService,
  deleteMilestoneService,

  // Task services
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

  // Work progress services
  getWorkProgressActivitiesService,
};

export default projectService;
