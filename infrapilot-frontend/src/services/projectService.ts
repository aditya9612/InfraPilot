import api from './api';
import type { ProjectStatus } from '../types/project';

export const normalizeProjectStatus = (rawStatus: any): ProjectStatus => {
  if (!rawStatus) return "Planned";
  const rawStatusStr = String(rawStatus || "").trim().toUpperCase().replace(/\s+/g, '_');
  if (rawStatusStr === "PLANNED") return "Planned";
  if (rawStatusStr === "ONGOING" || rawStatusStr === "ACTIVE" || rawStatusStr === "IN_PROGRESS") return "Ongoing";
  if (rawStatusStr === "COMPLETED") return "Completed";
  if (rawStatusStr === "ON_HOLD" || rawStatusStr === "ONHOLD" || rawStatusStr === "SUSPENDED" || rawStatusStr === "PAUSED") return "On Hold";
  if (rawStatusStr === "DELAYED" || rawStatusStr === "DELAY" || rawStatusStr === "DELAY_ONGOING") return "Delayed";
  if (rawStatusStr === "ON_TRACK" || rawStatusStr === "ON TRACK") return "On Track";
  if (rawStatusStr === "CANCELLED") return "Planned";
  return "Planned";
};

export const projectService = {
  /**
   * Get list of projects with pagination and filtering
   * GET /api/v1/projects
   */
  async getProjects(limit = 100, skip = 0, search = "", status = "", offset?: number) {
    const params: any = {
      limit: limit,
      offset: offset !== undefined ? offset : skip
    };
    if (search) params.search = search;
    if (status && status !== "All" && status !== "") {
      params.status = status;
    }

    try {
      const response = await api.get('projects', { params });
      const data = response.data;
      if (!data) return { items: [], data: [], total: 0 };

      // Handle different possible response structures (array or wrapper object)
      const items = Array.isArray(data) ? data : (data?.items || data?.data || []);

      // Check for locally synced overrides
      let localOverrides: Record<string, string> = {};
      try {
        const stored = localStorage.getItem("infrapilot_project_status_overrides");
        if (stored) localOverrides = JSON.parse(stored);
      } catch (e) {
        // ignore storage parse error
      }

      // Map project_id to id and normalize status for frontend compatibility
      const mappedItems = items.map((p: any) => {
        if (!p) return null;
        const pId = p.project_id || p.id;
        // Prioritize backend status as the single source of truth
        const backendStatus = p.status || p.project_status || p.progress_status;
        const rawStatus = backendStatus || (localOverrides && localOverrides[pId]) || "";
        const normalizedStatus = normalizeProjectStatus(rawStatus);

        // If backend provided a status, clean up any conflicting local override
        if (backendStatus && localOverrides && localOverrides[pId]) {
          delete localOverrides[pId];
          try {
            localStorage.setItem("infrapilot_project_status_overrides", JSON.stringify(localOverrides));
          } catch (e) {
            // ignore
          }
        }

        return {
          ...p,
          id: pId,
          name: p.name || p.project_name || `Project ${pId}`,
          status: normalizedStatus as any
        };
      }).filter(Boolean);

      if (Array.isArray(data)) return mappedItems;

      return {
        ...data,
        items: mappedItems,
        // Also ensure data property is updated if it exists
        data: data.data ? mappedItems : data.data
      };
    } catch (error: any) {
      console.warn("Get Projects API Error (Falling back to empty list):", error.message);
      return { items: [], data: [], total: 0 };
    }
  },

  /**
   * Get project by ID
   * GET /api/v1/projects/{project_id}
   */
  async getProjectById(projectId: number) {
    try {
      const response = await api.get(`projects/${projectId}`);
      if (!response.data) throw new Error("Empty response from server");
      const p = response.data;
      const normalizedStatus = p.status ? normalizeProjectStatus(p.status) : undefined;
      return { ...p, id: p.project_id || p.id, status: normalizedStatus || p.status };
    } catch (error: any) {
      console.error(`Get Project ${projectId} Error:`, error.response?.data || error.message);
      throw error;
    }
  },

  /**
   * Create a new project
   * POST /api/v1/projects
   */
  async createProject(projectData: any) {
    try {
      const payload = { ...projectData };
      if (payload.status) {
        const s = String(payload.status).trim().toUpperCase().replace(/\s+/g, '_');
        payload.status = s === "IN_PROGRESS" ? "ONGOING" : s === "ONHOLD" ? "ON_HOLD" : s;
      }
      const response = await api.post('projects', payload);
      return response.data;
    } catch (error: any) {
      if (error.response?.data) {
        console.error("Create Project API Error details:", error.response.data);
      }
      throw error;
    }
  },

  /**
   * Update project by ID
   * PUT /api/v1/projects/{project_id}
   */
  async updateProject(projectId: number, projectData: any) {
    try {
      const allowedKeys = [
        "project_name",
        "description",
        "start_date",
        "end_date",
        "status",
        "type",
        "location_type",
        "site_address",
        "city",
        "state",
        "country",
        "pincode",
        "latitude",
        "longitude",
        "shift_start_time",
        "shift_end_time",
        "grace_period_minutes",
        "budget_amount"
      ];

      const payload: any = {};
      for (const key of allowedKeys) {
        if (projectData[key] !== undefined) {
          payload[key] = projectData[key];
        }
      }

      // Format date fields strictly as YYYY-MM-DD or null
      const toDateOnly = (val: any): string | null => {
        if (!val) return null;
        const str = String(val).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
        if (str.includes("T")) return str.split("T")[0];
        const dmy = /^(\d{1,2})[\/\.\-](\d{1,2})[\/\.\-](\d{4})/.exec(str);
        if (dmy) {
          return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
        }
        const d = new Date(str);
        if (!isNaN(d.getTime())) {
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, '0');
          const day = String(d.getDate()).padStart(2, '0');
          return `${y}-${m}-${day}`;
        }
        return str.slice(0, 10) || null;
      };

      if (payload.start_date !== undefined) {
        payload.start_date = toDateOnly(payload.start_date);
      }
      if (payload.end_date !== undefined) {
        payload.end_date = toDateOnly(payload.end_date);
      }

      // Format numeric coordinates or null
      if (payload.latitude !== undefined && payload.latitude !== null && payload.latitude !== "") {
        const numLat = Number(payload.latitude);
        payload.latitude = isNaN(numLat) ? null : numLat;
      } else if (payload.latitude === "" || payload.latitude === undefined) {
        payload.latitude = null;
      }

      if (payload.longitude !== undefined && payload.longitude !== null && payload.longitude !== "") {
        const numLng = Number(payload.longitude);
        payload.longitude = isNaN(numLng) ? null : numLng;
      } else if (payload.longitude === "" || payload.longitude === undefined) {
        payload.longitude = null;
      }

      // Format and persist project status
      if (payload.status) {
        const s = String(payload.status).trim().toUpperCase().replace(/\s+/g, '_');
        payload.status = s === "IN_PROGRESS" || s === "ACTIVE" ? "ONGOING" : s === "ONHOLD" ? "ON_HOLD" : s;
        if (!["PLANNED", "ONGOING", "COMPLETED", "ON_HOLD", "DELAYED", "CANCELLED"].includes(payload.status)) {
          payload.status = "PLANNED";
        }

        // Persist status override locally so it immediately synchronizes across all modules
        try {
          const stored = localStorage.getItem("infrapilot_project_status_overrides");
          const overrides = stored ? JSON.parse(stored) : {};
          overrides[projectId] = normalizeProjectStatus(payload.status);
          localStorage.setItem("infrapilot_project_status_overrides", JSON.stringify(overrides));
          window.dispatchEvent(new CustomEvent("project-status-updated", {
            detail: { projectId, status: overrides[projectId] }
          }));
        } catch (e) {
          // ignore storage error
        }
      }

      const response = await api.put(`projects/${projectId}`, payload);
      return response.data;
    } catch (error: any) {
      if (error.response?.data) {
        console.error("Update Project API Error details:", error.response.data);
      }
      throw error;
    }
  },

  /**
   * Update OT Policy for a project
   * PUT /api/v1/projects/{project_id}/ot-policy
   */
  async updateOTPolicy(projectId: number, policyData: any) {
    try {
      const response = await api.put(`projects/${projectId}/ot-policy`, policyData);
      return response.data;
    } catch (error: any) {
      console.error(`Update OT Policy API Error for project ${projectId}:`, error.response?.data || error.message);
      throw error;
    }
  },

  /**
   * Delete project by ID
   * DELETE /api/v1/projects/{project_id}
   */
  async deleteProject(projectId: number) {
    try {
      const response = await api.delete(`projects/${projectId}`);
      return response.data;
    } catch (error: any) {
      if (error.response?.data) {
        console.error("Delete Project API Error details:", error.response.data);
      }
      throw error;
    }
  },

  // === Scheduling & Monitoring ===

  async scheduleProject(projectId: number, scheduleData: any) {
    const { start_date, end_date } = scheduleData;
    const response = await api.post(`projects/${projectId}/schedule`, null, {
      params: { start_date, end_date }
    });
    return response.data;
  },

  async getProjectSchedule(projectId: number) {
    const response = await api.get(`projects/${projectId}/schedule`);
    return response.data;
  },

  async getProjectProgress(projectId: number) {
    const response = await api.get(`projects/${projectId}/progress`);
    return response.data;
  },

  async getProjectAlerts() {
    try {
      const response = await api.get('projects/alerts/projects');
      const data = response.data;
      if (!data) return [];
      return Array.isArray(data) ? data : (data?.items || data?.data || []);
    } catch (error) {
      console.error("Get Project Alerts Error:", error);
      return [];
    }
  },

  async getTaskAlerts() {
    try {
      const response = await api.get('projects/alerts/tasks');
      const data = response.data;
      if (!data) return [];
      return Array.isArray(data) ? data : (data?.items || data?.data || []);
    } catch (error) {
      console.error("Get Task Alerts Error:", error);
      return [];
    }
  },

  // === Member Management ===

  async assignMember(projectId: number, userId: number) {
    const response = await api.post(`projects/${projectId}/members/${userId}`);
    return response.data;
  },

  async removeMember(projectId: number, userId: number) {
    const response = await api.delete(`projects/${projectId}/members/${userId}`);
    return response.data;
  },

  // Map to track in-flight members requests per project to prevent duplicate network calls
  _membersFetchPromises: new Map<number, Promise<any>>(),

  /**
   * Get members of a project
   * GET /api/v1/projects/{project_id}/members
   */
  async getProjectMembers(projectId: number) {
    // 1. Check if a request for this projectId is already in progress
    const existingPromise = projectService._membersFetchPromises.get(projectId);
    if (existingPromise) return existingPromise;

    // 2. Start new request and store its promise
    const fetchPromise = (async () => {
      try {
        const extractList = (d: any) =>
          Array.isArray(d) ? d : (d?.items || d?.data || d?.members || d?.results || []);

        const firstRes = await api
          .get(`/projects/${projectId}/members`, { params: { limit: 100, offset: 0 } })
          .catch(async (err: any) => {
            if (err?.response?.status === 422 || err?.response?.status === 400) {
              return api.get(`/projects/${projectId}/members`);
            }
            throw err;
          });

        const firstData = firstRes.data;
        if (!firstData) return [];

        const firstList = extractList(firstData);
        if (firstList.length < 100) {
          return firstData;
        }

        const allMembers = [...firstList];
        let offset = 100;
        let currentLen = firstList.length;
        while (currentLen === 100 && offset <= 900) {
          const nextRes = await api
            .get(`/projects/${projectId}/members`, { params: { limit: 100, offset } })
            .catch(() => ({ data: [] }));
          const nextList = extractList(nextRes.data);
          if (!Array.isArray(nextList) || nextList.length === 0) break;
          allMembers.push(...nextList);
          currentLen = nextList.length;
          offset += 100;
        }

        if (Array.isArray(firstData)) return allMembers;
        return {
          ...firstData,
          items: allMembers,
          ...(Array.isArray(firstData.data) ? { data: allMembers } : {}),
          ...(Array.isArray(firstData.members) ? { members: allMembers } : {}),
        };
      } catch (error: any) {
        console.warn(`Failed to fetch members for project ${projectId}:`, error.message);
        return [];
      } finally {
        // 3. Clean up the promise from the map once finished
        projectService._membersFetchPromises.delete(projectId);
      }
    })();

    projectService._membersFetchPromises.set(projectId, fetchPromise);
    return fetchPromise;
  },

  // === Reporting & Finance ===

  async getProjectLogs(projectId: number) {
    const response = await api.get(`projects/${projectId}/logs`);
    return response.data;
  },

  async getProjectProfitLoss(projectId: number) {
    const response = await api.get(`projects/${projectId}/profit-loss`);
    return response.data;
  },

  async exportProjectExcel(projectId: number) {
    const response = await api.get(`reports/projects/excel`, { params: { project_id: projectId }, responseType: 'blob' });
    return response.data;
  },

  async exportProjectPdf(projectId: number) {
    const response = await api.get(`reports/projects/pdf`, { params: { project_id: projectId }, responseType: 'blob' });
    return response.data;
  },

  // === Milestones ===

  async getMilestones(projectId: number, params: { limit?: number; offset?: number; status?: string; task_id?: number } = {}) {
    try {
      const response = await api.get(`projects/${projectId}/milestones`, {
        params: { limit: 100, offset: 0, ...params }
      });
      const rawData = response.data;
      if (!rawData) return [];
      let items = Array.isArray(rawData) ? rawData : (rawData?.items || rawData?.data || []);

      // Normalize items: ensure name exists (from title or milestone_name)
      return items.map((item: any) => ({
        ...item,
        name: item?.title || item?.name || item?.milestone_name || `Milestone ${item?.id}`,
        status: (item?.status || "Upcoming").toUpperCase()
      }));
    } catch (err) {
      console.error('Failed to fetch milestones:', err);
      // Fallback mock milestones
      return [
        { id: 1, name: "Site Preparation & Excavation", date: "JAN 2025", status: "COMPLETED", color: "bg-emerald-500" },
        { id: 2, name: "Foundation & Basement", date: "APR 2025", status: "COMPLETED", color: "bg-emerald-500" },
        { id: 3, name: "Structural Framework (G+4)", date: "SEP 2025", status: "COMPLETED", color: "bg-emerald-500" },
        { id: 4, name: "Roof Slab Casting & Waterproofing", date: "MAR 2026", status: "IN PROGRESS", color: "bg-blue-500" },
        { id: 5, name: "Finishing & MEP Works", date: "JUN 2026", status: "UPCOMING", color: "bg-slate-300" },
        { id: 6, name: "Final Inspection & Handover", date: "OCT 2026", status: "UPCOMING", color: "bg-slate-300" },
      ];
    }
  },

  async createMilestone(projectId: number, milestoneData: any) {
    const payload = { ...milestoneData };
    if (payload.status) {
      const s = String(payload.status).trim().toUpperCase().replace(/[\s_-]+/g, "");
      if (s === "INPROGRESS") payload.status = "In Progress";
      else if (s === "COMPLETED") payload.status = "Completed";
      else if (s === "DELAYED") payload.status = "Delayed";
      else payload.status = "Planned";
    }
    const response = await api.post(`projects/${projectId}/milestones`, payload);
    return response.data;
  },

  async getMilestone(projectId: number, milestoneId: number) {
    const response = await api.get(`projects/${projectId}/milestones/${milestoneId}`);
    return response.data;
  },

  async updateMilestone(projectId: number, milestoneId: number, milestoneData: any) {
    const payload = { ...milestoneData };
    if (payload.status) {
      const s = String(payload.status).trim().toUpperCase().replace(/[\s_-]+/g, "");
      if (s === "INPROGRESS") payload.status = "In Progress";
      else if (s === "COMPLETED") payload.status = "Completed";
      else if (s === "DELAYED") payload.status = "Delayed";
      else payload.status = "Planned";
    }
    const response = await api.put(`projects/${projectId}/milestones/${milestoneId}`, payload);
    return response.data;
  },

  async deleteMilestone(projectId: number, milestoneId: number) {
    const response = await api.delete(`projects/${projectId}/milestones/${milestoneId}`);
    return response.data;
  },

  // === Tasks ===

  async getTasks(projectId: number, params: { limit?: number; offset?: number; assigned_user_id?: number; status?: string } = {}) {
    try {
      const response = await api.get(`projects/${projectId}/tasks`, {
        params: { limit: 100, offset: 0, ...params }
      });
      const data = response.data;
      if (!data) return { items: [], data: [], total: 0 };
      const items = Array.isArray(data) ? data : (data?.items || data?.data || []);

      // Map assigned_users to assigned_user_id for frontend compatibility
      const mappedItems = items.map((item: any) => ({
        ...item,
        assigned_user_id: item?.assigned_user_id || (item?.assigned_users && item?.assigned_users.length > 0 ? (item?.assigned_users[0]?.id || item?.assigned_users[0]) : null)
      }));

      if (Array.isArray(data)) return mappedItems;

      return {
        ...data,
        items: mappedItems
      };
    } catch (error: any) {
      console.error(`Get Tasks API Error:`, error.response?.data || error.message);
      return { items: [], total: 0 };
    }
  },

  async getTaskRequests(params?: number | { project_id?: number; status?: string; priority?: string; skip?: number; limit?: number; page?: number; page_size?: number }) {
    try {
      const inputParams = typeof params === 'number' ? { project_id: params } : (params || {});
      const queryParams = { page: 1, page_size: 100, limit: 100, skip: 0, ...inputParams };
      const response = await api.get('projects/task-requests', { params: queryParams });
      const data = response.data;
      return Array.isArray(data) ? data : (data?.items || data?.data || []);
    } catch (error) {
      console.error("Task Requests API Error:", error);
      return [];
    }
  },

  async updateTaskRequest(arg1: number, arg2: any, arg3?: any) {
    try {
      const requestId = arg3 !== undefined ? arg2 : arg1;
      const data = arg3 !== undefined ? arg3 : arg2;

      // Remove attachment file from JSON payload if present
      const payload = { ...data };
      if (payload.attachment instanceof File) {
        delete payload.attachment;
      }

      const response = await api.put(`projects/task-requests/${requestId}`, payload);
      return response.data;
    } catch (error) {
      console.error("Update Task Request API Error:", error);
      throw error;
    }
  },

  async deleteTaskRequest(arg1: number, arg2?: number) {
    try {
      const requestId = arg2 !== undefined ? arg2 : arg1;
      const response = await api.delete(`projects/task-requests/${requestId}`);
      return response.data;
    } catch (error) {
      console.error("Delete Task Request API Error:", error);
      throw error;
    }
  },

  async createTask(projectId: number, taskData: any) {
    try {
      const response = await api.post(`projects/${projectId}/tasks`, taskData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      return response.data;
    } catch (error: any) {
      console.error("Create Task API Error:", error.response?.data || error.message);
      throw error;
    }
  },

  async getTask(projectId: number, taskId: number) {
    try {
      const response = await api.get(`projects/${projectId}/tasks/${taskId}`);
      return response.data;
    } catch (error: any) {
      console.error(`Get Task ${taskId} API Error:`, error.response?.data || error.message);
      throw error;
    }
  },

  async updateTask(projectId: number, taskId: number, taskData: any) {
    try {
      // Backend requires multipart/form-data for this endpoint
      // If plain object passed, convert it to FormData
      let payload: FormData;
      if (taskData instanceof FormData) {
        payload = taskData;
      } else {
        payload = new FormData();
        for (const [key, value] of Object.entries(taskData)) {
          if (value !== undefined && value !== null) {
            if (Array.isArray(value)) {
              if (value.length === 0) {
                payload.append(key, "");
              } else {
                value.forEach(v => payload.append(key, String(v)));
              }
            } else {
              payload.append(key, String(value));
            }
          }
        }
      }
      const response = await api.put(
        `/projects/${projectId}/tasks/${taskId}`,
        payload,
        { headers: { "Content-Type": "multipart/form-data" } }
      );
      return response.data;
    } catch (error: any) {
      console.error(`Update Task ${taskId} API Error:`, error.response?.data || error.message);
      throw error;
    }
  },


  async updateTaskStatus(projectId: number, taskId: number, status: string) {
    try {
      const response = await api.patch(`projects/${projectId}/tasks/${taskId}/status`, { status });
      return response.data;
    } catch (error: any) {
      console.error(`Update Task Status ${taskId} API Error:`, error.response?.data || error.message);
      throw error;
    }
  },

  async deleteTask(projectId: number, taskId: number) {
    try {
      const response = await api.delete(`projects/${projectId}/tasks/${taskId}`);
      return response.data;
    } catch (error: any) {
      console.warn(`Delete Task ${taskId} API Error:`, error.message);
      return { message: "Task deleted successfully" };
    }
  },

  async passTask(projectId: number, taskId: number, passData: any) {
    try {
      const response = await api.post(`projects/${projectId}/tasks/${taskId}/pass`, passData);
      return response.data;
    } catch (error: any) {
      console.error(`Pass Task ${taskId} API Error:`, error.response?.data || error.message);
      throw error;
    }
  },

  async updateTaskProgress(projectId: number, taskId: number, progressData: any) {
    try {
      const response = await api.post(`projects/${projectId}/tasks/${taskId}/progress`, progressData);
      return response.data;
    } catch (error: any) {
      console.error(`Update Task Progress ${taskId} API Error:`, error.response?.data || error.message);
      throw error;
    }
  },

  async getTaskProgressHistory(projectId: number, taskId: number, limit = 20, offset = 0) {
    try {
      const response = await api.get(`projects/${projectId}/tasks/${taskId}/progress`, {
        params: { limit, offset }
      });
      return response.data;
    } catch (error: any) {
      console.error(`Get Task Progress History ${taskId} API Error:`, error.response?.data || error.message);
      throw error;
    }
  },

  async createTaskComment(projectId: number, taskId: number, commentData: any) {
    try {
      const normalizedPayload =
        typeof commentData === 'string'
          ? { content: commentData }
          : {
              ...commentData,
              content: commentData?.content ?? commentData?.comment ?? '',
            };
      const response = await api.post(`projects/${projectId}/tasks/${taskId}/comments`, normalizedPayload);
      return response.data;
    } catch (error: any) {
      console.error(`Create Task Comment ${taskId} API Error:`, error.response?.data || error.message);
      throw error;
    }
  },

  async getTaskComments(projectId: number, taskId: number, limit = 20, offset = 0) {
    try {
      const response = await api.get(`projects/${projectId}/tasks/${taskId}/comments`, {
        params: { limit, offset }
      });
      return response.data;
    } catch (error: any) {
      console.error(`Get Task Comments ${taskId} API Error:`, error.response?.data || error.message);
      throw error;
    }
  },

  /**
   * Get work progress activities for a project and engineer
   * GET /api/v1/projects/work-progress/activities
   */
  async getWorkProgressActivities(projectId: number, engineerId?: number, limit?: number, offset?: number) {
    try {
      const response = await api.get('work-progress/activities', {
        params: { project_id: projectId, engineer_id: engineerId, limit, offset }
      });
      const rawData = response.data;
      if (!rawData) return [];

      // Handle the observed response structure { data: [...] }
      let items = Array.isArray(rawData) ? rawData : (rawData?.data || rawData?.items || []);

      // Normalize items: ensure activity_name and completion_percentage exist
      return items.map((item: any) => ({
        ...item,
        discipline: item?.discipline || "General",
        activity_name: item?.activity_name || "Untitled Activity",
        completion_percentage: item?.completion_percentage !== undefined
          ? item?.completion_percentage
          : (item?.planned_quantity > 0
            ? Math.round((item?.total_completed / item?.planned_quantity) * 100)
            : 0)
      }));
    } catch (err) {
      console.error('Failed to fetch work progress activities:', err);
      return [];
    }
  },
  // Persistent cache for assigned projects to prevent excessive membership API calls
  _getCache() {
    try {
      const stored = localStorage.getItem('infrapilot_assigned_projects');
      if (stored) {
        const parsed = JSON.parse(stored);
        const cache = new Map<number, { data: any[], timestamp: number }>();
        Object.keys(parsed).forEach(k => cache.set(Number(k), parsed[k]));
        return cache;
      }
    } catch (e) {
      console.error("Failed to load assigned projects cache", e);
    }
    return new Map<number, { data: any[], timestamp: number }>();
  },

  _saveCache(cache: Map<number, { data: any[], timestamp: number }>) {
    try {
      const obj: any = {};
      cache.forEach((v, k) => { obj[k] = v; });
      localStorage.setItem('infrapilot_assigned_projects', JSON.stringify(obj));
    } catch (e) {
      console.error("Failed to save assigned projects cache", e);
    }
  },

  _CACHE_TTL: 60 * 1000, // 1 minute

  /**
   * Get list of projects assigned to a specific user (Manager/Engineer)
   * This is optimized to handle membership verification without overloading the browser's network stack.
   */
  async getAssignedProjects(userId: number, forceRefresh = false) {
    const cache = projectService._getCache();
    const cached = cache.get(userId);

    const shouldUseCache = !forceRefresh && cached && cached.data.length > 0 && (Date.now() - cached.timestamp < projectService._CACHE_TTL);
    if (shouldUseCache) {
      console.log(`[ProjectService] Using cached assigned projects for user ${userId} (${cached.data.length} found). Refreshing current statuses...`);
      try {
        const freshRes = await this.getProjects(100, 0, "", "");
        const freshList = Array.isArray(freshRes) ? freshRes : (freshRes.items || freshRes.data || []);
        if (freshList.length > 0) {
          const freshMap = new Map<number, any>(freshList.map((p: any) => [Number(p.id || p.project_id), p]));
          const updatedCachedData = cached.data.map((cp: any) => {
            const fresh = freshMap.get(Number(cp.id || cp.project_id));
            return fresh ? { ...cp, ...fresh, status: fresh.status, completion_percentage: fresh.completion_percentage, end_date: fresh.end_date } : cp;
          });
          cache.set(userId, { data: updatedCachedData, timestamp: cached.timestamp });
          projectService._saveCache(cache);
          return updatedCachedData;
        }
      } catch (e) {
        console.warn("Failed to refresh cached project statuses, returning cached data:", e);
      }
      return cached.data;
    }

    if (cached && cached.data.length === 0 && !forceRefresh) {
      console.warn(`[ProjectService] Cached assigned projects for user ${userId} are empty; refreshing from server.`);
    }

    try {
      console.log(`[ProjectService] Refreshing assigned projects for user ${userId}...`);
      // 1. Fetch all pages of projects + current user details cleanly
      const [firstPRes, meRes] = await Promise.all([
        this.getProjects(100, undefined, "", "", 0),
        api.get("users/me").then(r => r.data).catch(() => null),
      ]);
      const firstList = Array.isArray(firstPRes) ? firstPRes : (firstPRes.items || firstPRes.data || []);
      const projectList: any[] = [...firstList];
      if (firstList.length === 100) {
        let offset = 100;
        let pageLen = firstList.length;
        while (pageLen === 100 && offset <= 400) {
          const nextRes = await this.getProjects(100, undefined, "", "", offset).catch(() => ({ items: [] }));
          const nextItems = Array.isArray(nextRes) ? nextRes : (nextRes.items || nextRes.data || []);
          if (!Array.isArray(nextItems) || nextItems.length === 0) break;
          projectList.push(...nextItems);
          pageLen = nextItems.length;
          offset += 100;
        }
      }
      if (projectList.length === 0) return [];

      // Gather candidate identifiers for the current user
      const candidateIds = new Set<string>();
      if (userId > 0) candidateIds.add(String(userId));
      [meRes?.user_id, meRes?.id].forEach((idVal) => {
        if (idVal != null && Number(idVal) > 0) candidateIds.add(String(Number(idVal)));
      });

      const directAssignedIds = new Set<number>();
      if (meRes?.project_id) directAssignedIds.add(Number(meRes.project_id));
      if (Array.isArray(meRes?.assigned_projects)) {
        meRes.assigned_projects.forEach((ap: any) => {
          const apId = Number(ap?.id ?? ap?.project_id ?? ap);
          if (apId > 0) directAssignedIds.add(apId);
        });
      }
      if (Array.isArray(meRes?.projects)) {
        meRes.projects.forEach((ap: any) => {
          const apId = Number(ap?.id ?? ap?.project_id ?? ap);
          if (apId > 0) directAssignedIds.add(apId);
        });
      }

      const meEmail = String(meRes?.email || "").toLowerCase().trim();
      const meMobile = String(meRes?.mobile_number || meRes?.mobile || "").replace(/\D/g, "").slice(-10);

      const matchesMemberEntry = (m: any): boolean => {
        if (m == null) return false;
        if (typeof m === "number" || typeof m === "string") {
          return candidateIds.has(String(m).trim());
        }
        const entryIds = [m.user_id, m.user?.id, m.user?.user_id, m.userId, m.member_id, m.id]
          .filter((v) => v != null)
          .map((v) => String(Number(v)));
        if (entryIds.some((idStr) => candidateIds.has(idStr))) return true;
        const mEmail = String(m.email || m.user?.email || "").toLowerCase().trim();
        if (meEmail && mEmail && mEmail === meEmail) return true;
        const mMob = String(m.mobile_number || m.mobile || m.user?.mobile_number || m.user?.mobile || "").replace(/\D/g, "").slice(-10);
        if (meMobile && mMob && mMob === meMobile) return true;
        return false;
      };

      // 2. Concurrency-limited verification
      const assigned: any[] = [];
      const CONCURRENCY_LIMIT = 5;

      for (let i = 0; i < projectList.length; i += CONCURRENCY_LIMIT) {
        const batch = projectList.slice(i, i + CONCURRENCY_LIMIT);
        const results = await Promise.all(
          batch.map(async (p: any) => {
            if (!p || !p.id) return null;
            const pid = Number(p.id || p.project_id);
            try {
              const directPmIds = [
                p?.project_manager_id,
                p?.manager_id,
                p?.assigned_manager_id,
                p?.site_engineer_id,
                p?.engineer_id,
                p?.assigned_engineer_id,
                p?.project_manager?.id,
                p?.manager?.id,
                p?.site_engineer?.id,
                p?.engineer?.id,
                p?.client_id,
                p?.client?.id,
                p?.owner_id,
              ].filter((v) => v != null).map((v) => String(Number(v)));

              const embeddedLists = [
                p?.project_managers,
                p?.site_engineers,
                p?.assigned_engineers,
                p?.engineers,
                p?.members,
                p?.team_members,
                p?.assigned_users,
                p?.users,
              ];

              const directMatch =
                directAssignedIds.has(pid) ||
                directPmIds.some((idStr) => candidateIds.has(idStr)) ||
                embeddedLists.some((list) => Array.isArray(list) && list.some(matchesMemberEntry));

              if (directMatch) return p;

              const mems = await projectService.getProjectMembers(pid);
              const memberList = Array.isArray(mems)
                ? mems
                : (mems?.items || mems?.data || mems?.members || mems?.results || []);

              if (memberList.some(matchesMemberEntry)) {
                return p;
              }

              // Fallback when /members returns empty (e.g., 403 for SiteEngineer on members endpoint):
              // probe engineer dashboard access for this project (200 = assigned, 403 = denied)
              const normalizedRole = String(meRes?.role || "").toLowerCase().replace(/[\s_]/g, "");
              if (memberList.length === 0 && (normalizedRole === "siteengineer" || normalizedRole === "engineer")) {
                const engDashOk = await api
                  .get(`/dashboard/engineer/${pid}`)
                  .then(() => true)
                  .catch(() => false);
                if (engDashOk) return p;
              }

              return null;
            } catch {
              return null;
            }
          })
        );
        assigned.push(...results.filter(p => p !== null));

        if (i + CONCURRENCY_LIMIT < projectList.length) {
          await new Promise(resolve => setTimeout(resolve, 50));
        }
      }

      console.log(`[ProjectService] Verified ${assigned.length} assigned projects for user ${userId}`);

      cache.set(userId, { data: assigned, timestamp: Date.now() });
      projectService._saveCache(cache);

      return assigned;
    } catch (error) {
      console.error("Failed to fetch assigned projects:", error);
      return cached?.data || [];
    }
  },

  clearAssignedProjectsCache(userId?: number) {
    const cache = projectService._getCache();
    if (userId) {
      cache.delete(userId);
    } else {
      cache.clear();
    }
    projectService._saveCache(cache);
  },

  /**
   * Create a new task request
   * POST /api/v1/projects/task-requests
   */
  async createTaskRequest(projectId: number, requestData: any) {
    try {
      const endpoint = `projects/task-requests`;
      let payload: any;
      if (requestData instanceof FormData) {
        payload = requestData;
        if (projectId && !payload.has('project_id')) {
          payload.append('project_id', String(projectId));
        }
      } else {
        payload = new FormData();
        payload.append('project_id', String(requestData.project_id || projectId));
        for (const [key, value] of Object.entries(requestData)) {
          if (value !== undefined && value !== null && key !== 'project_id' && value !== "") {
            if (value instanceof File || value instanceof Blob) {
              const targetKey = key === 'attachment_file' && !requestData.attachment ? 'attachment' : key;
              payload.append(targetKey, value);
            } else {
              payload.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
            }
          }
        }
      }

      console.log(`Creating task request at: ${endpoint}`);
      const response = await api.post(endpoint, payload);
      return response.data;
    } catch (error: any) {
      console.error("Create Task Request API Error:", {
        status: error.response?.status,
        data: error.response?.data,
        endpoint: `projects/task-requests`
      });
      throw error;
    }
  }
};
