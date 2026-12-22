import api from "./api";

export interface Notification {
    id: number | string;
    title: string;
    description: string;
    details: string;
    type: "Alert" | "Approval" | "System" | "Info";
    timestamp: string;
    read: boolean;
    role_target: "SiteEngineer" | "Admin" | "All";
    source?: "general" | "project" | "task" | "direct" | "system";
    created_at: string;
    status?: string | null;
    project_name?: string | null;
    project_id?: number | string | null;
    user_name?: string | null;
    user_id?: number | string | null;
}

export const normalizeNotificationTimestamp = (ts: string | null | undefined): string => {
    if (!ts) return new Date().toISOString();
    let s = String(ts).trim();
    if (!s.includes('T') && s.includes(' ')) {
        s = s.replace(' ', 'T');
    }
    if (!s.includes('Z') && !s.includes('+') && !/[-+]\d{2}:\d{2}$/.test(s)) {
        s += 'Z';
    }
    return s;
};

const BOQ_ALERTS_STORAGE_KEY = 'infrapilot_boq_notifications';

const getStoredBoqNotifications = (): Notification[] => {
    try {
        const raw = localStorage.getItem(BOQ_ALERTS_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

export const emitNotificationUpdate = (unreadCount?: number) => {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('infrapilot-notifications-updated', { detail: { unreadCount } }));
    }
};

export const notificationService = {
    /**
     * Get aggregated notifications for a specific role
     * Combines general alerts, project alerts, and task alerts
     */
    getAllNotifications: async (): Promise<Notification[]> => {
        try {
            const [genRes, nRes] = await Promise.all([
                api.get('/alerts', { params: { limit: 50, offset: 0 } }).catch(() => ({ data: [] })),
                api.get('/notifications', { params: { limit: 50, offset: 0 } }).catch(() => ({ data: [] }))
            ]);
            // Note: /projects/alerts/projects and /projects/alerts/tasks require a project_id
            // and return 422 when called without one. They are intentionally excluded here.
            const pRes = { data: [] };
            const tRes = { data: [] };

            const extractData = (res: any) => {
                const data = res.data;
                if (Array.isArray(data)) return data;
                return data?.items || data?.data || data?.alerts || [];
            };

            const genAlerts = extractData(genRes);
            const pAlerts = extractData(pRes);
            const tAlerts = extractData(tRes);
            const sysNotifications = extractData(nRes);

            const normalizeTimestamp = normalizeNotificationTimestamp;

            const generateVirtualId = (prefix: string, item: any, index: number) => {
                const uniqueStr = `${prefix}-${item.project_id || item.task_id || ''}-${item.status || ''}-${item.created_at || item.timestamp || ''}-${index}`;
                let hash = 0;
                for (let i = 0; i < uniqueStr.length; i++) {
                    hash = ((hash << 5) - hash) + uniqueStr.charCodeAt(i);
                    hash = hash & hash;
                }
                return `${prefix}-${Math.abs(hash)}-${index}`;
            };

            const readIdsStr = localStorage.getItem('infrapilot_alerts_read_ids');
            const readIds = readIdsStr ? JSON.parse(readIdsStr) : [];
            const isVirtuallyRead = (id: string | number) => readIds.includes(String(id));

            const deletedIdsStr = localStorage.getItem('infrapilot_alerts_deleted_ids');
            const deletedIds = deletedIdsStr ? JSON.parse(deletedIdsStr) : [];
            const isVirtuallyDeleted = (id: string | number) => deletedIds.includes(String(id));

            const storedBoqAlerts = getStoredBoqNotifications().map((b: any) => ({
                ...b,
                read: isVirtuallyRead(b.id) || !!b.read,
                is_read: isVirtuallyRead(b.id) || !!b.read,
            }));

            const normalized: any[] = [
                ...storedBoqAlerts,
                ...genAlerts.map((a: any) => ({
                    ...a,
                    id: a.id || a.uuid || a.alert_id || `gen-${Math.random()}`,
                    title: (a.alert_type && typeof a.alert_type === 'string' && a.alert_type.includes('||')) ? a.alert_type.split('||')[1] : (a.alert_type || "System Alert"),
                    description: a.message || a.description || "New general alert",
                    details: a.message || a.details || "",
                    message: a.message || a.details || a.description || "",
                    type: (a.alert_type && typeof a.alert_type === 'string' && a.alert_type.includes('||')) ? a.alert_type.split('||')[0] : "Alert",
                    timestamp: normalizeTimestamp(a.created_at || a.timestamp),
                    created_at: normalizeTimestamp(a.created_at || a.timestamp),
                    read: isVirtuallyRead(a.id || a.uuid || a.alert_id) || !!(a.is_read || a.read || a.isRead || a.status === 'read'),
                    is_read: isVirtuallyRead(a.id || a.uuid || a.alert_id) || !!(a.is_read || a.read || a.isRead || a.status === 'read'),
                    role_target: "All" as const,
                    source: "general" as const,
                    status: (a.alert_type && typeof a.alert_type === 'string' && a.alert_type.includes('||')) ? a.alert_type.split('||')[0] : a.status,
                    alert_type: (a.alert_type && typeof a.alert_type === 'string' && a.alert_type.includes('||')) ? a.alert_type.split('||')[1] : a.alert_type
                })),
                ...pAlerts.map((a: any, index: number) => ({
                    ...a,
                    id: a.id ? `proj-${a.id}` : (a.uuid ? `proj-${a.uuid}` : generateVirtualId('proj', a, index)),
                    title: "Alert",
                    description: `${a.project_name || 'Project'}: ${a.status || 'Updated'}`,
                    details: `Project "${a.project_name}" has reported a status change to ${a.status}. Due Date: ${a.end_date || 'N/A'}.`,
                    message: `Project "${a.project_name}" has reported a status change to ${a.status}. Due Date: ${a.end_date || 'N/A'}.`,
                    type: "Alert" as const,
                    timestamp: normalizeTimestamp(a.created_at || a.timestamp),
                    created_at: normalizeTimestamp(a.created_at || a.timestamp),
                    read: isVirtuallyRead(a.id ? `proj-${a.id}` : (a.uuid ? `proj-${a.uuid}` : generateVirtualId('proj', a, index))) || !!(a.is_read || a.read || a.isRead || a.status === 'read'),
                    is_read: isVirtuallyRead(a.id ? `proj-${a.id}` : (a.uuid ? `proj-${a.uuid}` : generateVirtualId('proj', a, index))) || !!(a.is_read || a.read || a.isRead || a.status === 'read'),
                    role_target: "All" as const,
                    source: "project" as const,
                    status: (a.alert_type && typeof a.alert_type === 'string' && a.alert_type.includes('||')) ? a.alert_type.split('||')[0] : a.status,
                    alert_type: (a.alert_type && typeof a.alert_type === 'string' && a.alert_type.includes('||')) ? a.alert_type.split('||')[1] : a.alert_type
                })),
                ...tAlerts.map((a: any, index: number) => ({
                    ...a,
                    id: a.id ? `task-${a.id}` : (a.uuid ? `task-${a.uuid}` : generateVirtualId('task', a, index)),
                    title: "Task Update",
                    description: `${a.title || 'Task'}: ${a.status || 'Updated'}`,
                    details: `Task "${a.title}" is ${a.status}. Deadline: ${a.end_date || 'N/A'}.`,
                    message: `Task "${a.title}" is ${a.status}. Deadline: ${a.end_date || 'N/A'}.`,
                    type: "Info" as const,
                    timestamp: normalizeTimestamp(a.created_at || a.timestamp),
                    created_at: normalizeTimestamp(a.created_at || a.timestamp),
                    read: isVirtuallyRead(a.id ? `task-${a.id}` : (a.uuid ? `task-${a.uuid}` : generateVirtualId('task', a, index))) || !!(a.is_read || a.read || a.isRead || a.status === 'read'),
                    is_read: isVirtuallyRead(a.id ? `task-${a.id}` : (a.uuid ? `task-${a.uuid}` : generateVirtualId('task', a, index))) || !!(a.is_read || a.read || a.isRead || a.status === 'read'),
                    role_target: "All" as const,
                    source: "task" as const,
                    status: (a.alert_type && typeof a.alert_type === 'string' && a.alert_type.includes('||')) ? a.alert_type.split('||')[0] : a.status,
                    alert_type: (a.alert_type && typeof a.alert_type === 'string' && a.alert_type.includes('||')) ? a.alert_type.split('||')[1] : a.alert_type
                })),
                ...sysNotifications.map((n: any) => ({
                    ...n,
                    id: n.id || `sys-${Math.random()}`,
                    title: n.title || "System Message",
                    description: n.message || n.description || "",
                    details: n.message || n.details || "",
                    message: n.message || n.details || "",
                    type: (n.type === 'alert' ? 'Alert' : n.type === 'success' ? 'Info' : 'System') as any,
                    timestamp: normalizeTimestamp(n.created_at),
                    created_at: normalizeTimestamp(n.created_at),
                    read: !!n.is_read,
                    is_read: !!n.is_read,
                    role_target: "All" as const,
                    source: "system" as const,
                    status: n.type === 'alert' ? 'Warning' : n.type === 'success' ? 'Normal' : 'Info',
                    // Resolve project_id from any available field
                    project_id: n.project_id || n.reference_id || n.entity_id || n.related_id || null,
                    // Carry over names if they exist in the raw response
                    project_name: n.project_name || null,
                    user_name: n.user_name || n.full_name || n.username || null,
                    user_id: n.user_id || n.created_by || n.actor_id || null
                }))
            ].filter(a => !isVirtuallyDeleted(a.id));

            return normalized.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        } catch (error) {
            console.warn("Failed to fetch/process aggregated notifications (falling back to empty list):", error);
            return [];
        }
    },

    getNotifications: async function () { return this.getAllNotifications(); },

    /**
     * Fetch ONLY alert-type notifications (general, project, task alerts).
     * Used by the Alerts sub-page. Does NOT include system notifications.
     */
    async getAlertsOnly(): Promise<Notification[]> {
        try {
            const [genRes] = await Promise.all([
                api.get('/alerts', { params: { limit: 50, offset: 0 } }).catch(() => ({ data: [] })),
            ]);
            // Note: /projects/alerts/projects and /projects/alerts/tasks require a project_id
            // and return 422 when called without one. They are excluded here.
            const pRes = { data: [] };
            const tRes = { data: [] };

            const extractData = (res: any) => {
                const data = res.data;
                if (Array.isArray(data)) return data;
                return data?.items || data?.data || data?.alerts || [];
            };

            const readIdsStr = localStorage.getItem('infrapilot_alerts_read_ids');
            const readIds = readIdsStr ? JSON.parse(readIdsStr) : [];
            const deletedIdsStr = localStorage.getItem('infrapilot_alerts_deleted_ids');
            const deletedIds = deletedIdsStr ? JSON.parse(deletedIdsStr) : [];

            const normalizeTs = normalizeNotificationTimestamp;

            const genAlerts = extractData(genRes).map((a: any) => ({
                ...a,
                id: a.id || `gen-${Math.random()}`,
                title: (a.alert_type && typeof a.alert_type === 'string' && a.alert_type.includes('||')) ? a.alert_type.split('||')[1] : (a.alert_type || "System Alert"),
                description: a.message || a.description || "",
                details: a.message || "",
                type: (a.alert_type && typeof a.alert_type === 'string' && a.alert_type.includes('||')) ? a.alert_type.split('||')[0] : "Alert",
                timestamp: normalizeTs(a.created_at || a.timestamp),
                created_at: normalizeTs(a.created_at || a.timestamp),
                read: readIds.includes(String(a.id)) || !!(a.is_read || a.read || a.isRead || a.status === 'read'),
                source: "general" as const,
                role_target: "All" as const,
                status: (a.alert_type && typeof a.alert_type === 'string' && a.alert_type.includes('||')) ? a.alert_type.split('||')[0] : a.status,
            }));

            const projAlerts = extractData(pRes).map((a: any, i: number) => {
                const id = a.id ? `proj-${a.id}` : `proj-virtual-${i}`;
                return {
                    ...a, id,
                    title: "Project Alert",
                    description: `${a.project_name || 'Project'}: ${a.status || 'Updated'}`,
                    details: `Project "${a.project_name}" status changed to ${a.status}. Due: ${a.end_date || 'N/A'}.`,
                    type: "Alert" as const,
                    timestamp: normalizeTs(a.created_at || a.timestamp),
                    created_at: normalizeTs(a.created_at || a.timestamp),
                    read: readIds.includes(String(id)) || !!(a.is_read || a.read),
                    source: "project" as const,
                    role_target: "All" as const,
                };
            });

            const taskAlerts = extractData(tRes).map((a: any, i: number) => {
                const id = a.id ? `task-${a.id}` : `task-virtual-${i}`;
                return {
                    ...a, id,
                    title: "Task Update",
                    description: `${a.title || 'Task'}: ${a.status || 'Updated'}`,
                    details: `Task "${a.title}" is ${a.status}. Deadline: ${a.end_date || 'N/A'}.`,
                    type: "Info" as const,
                    timestamp: normalizeTs(a.created_at || a.timestamp),
                    created_at: normalizeTs(a.created_at || a.timestamp),
                    read: readIds.includes(String(id)) || !!(a.is_read || a.read),
                    source: "task" as const,
                    role_target: "All" as const,
                };
            });

            const storedBoqAlerts = getStoredBoqNotifications().map((b: any) => ({
                ...b,
                read: readIds.includes(String(b.id)) || !!b.read,
                is_read: readIds.includes(String(b.id)) || !!b.read,
            }));

            return [...storedBoqAlerts, ...genAlerts, ...projAlerts, ...taskAlerts]
                .filter(a => !deletedIds.includes(String(a.id)))
                .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        } catch (error) {
            console.warn("getAlertsOnly failed:", error);
            return [];
        }
    },

    /**
     * Fetch ONLY system notifications from /api/v1/notifications.
     * Used by the System Notifications sub-page. Does NOT include alerts.
     */
    async getSystemNotificationsOnly(): Promise<Notification[]> {
        try {
            const response = await api.get('/notifications', { params: { limit: 50, offset: 0 } });
            const rawItems = response.data?.items || response.data?.data || response.data || [];
            if (!Array.isArray(rawItems)) return [];

            return rawItems.map((item: any) => ({
                id: item.id ? `sys-${item.id}` : `sys-${Math.random()}`,
                title: item.title || item.alert_type || "System Notification",
                description: item.message || item.description || "",
                details: item.message || item.details || item.content || "",
                type: (item.type === 'alert' ? 'Alert' : item.type === 'success' ? 'Info' : 'System') as any,
                timestamp: normalizeNotificationTimestamp(item.created_at || item.timestamp),
                created_at: normalizeNotificationTimestamp(item.created_at || item.timestamp),
                read: !!(item.is_read || item.read),
                source: "system" as const,
                role_target: "All" as const,
            })).sort((a: any, b: any) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        } catch (error) {
            console.warn("getSystemNotificationsOnly failed:", error);
            return [];
        }
    },

    markAsRead: async (id: number | string, source = "general"): Promise<void> => {
        try {
            if (source === "system" || source === "direct") {
                // Determine if ID is virtual or numeric
                const numericId = String(id).replace('sys-', '').replace('notif-', '');
                if (!isNaN(Number(numericId))) {
                    await api.put(`/notifications/${numericId}/read`).catch(() => {});
                }
            } else if (source === "general" && !String(id).startsWith('boq-') && !String(id).includes('proj-') && !String(id).includes('task-') && !String(id).includes('.')) {
                await api.put(`/alerts/${id}/read`).catch(() => {});
                const readIdsStr = localStorage.getItem('infrapilot_alerts_read_ids');
                const readIds = readIdsStr ? JSON.parse(readIdsStr) : [];
                if (!readIds.includes(String(id))) {
                    readIds.push(String(id));
                    if (readIds.length > 500) readIds.shift();
                    localStorage.setItem('infrapilot_alerts_read_ids', JSON.stringify(readIds));
                }
            } else {
                const readIdsStr = localStorage.getItem('infrapilot_alerts_read_ids');
                const readIds = readIdsStr ? JSON.parse(readIdsStr) : [];
                if (!readIds.includes(String(id))) {
                    readIds.push(String(id));
                    if (readIds.length > 500) readIds.shift(); // Keep bounded
                    localStorage.setItem('infrapilot_alerts_read_ids', JSON.stringify(readIds));
                }
            }
            emitNotificationUpdate();
        } catch (error) {
            console.error(`Failed to mark notification ${id} as read:`, error);
        }
    },

    markAllAsRead: async (_role: string, notifications: Notification[]): Promise<void> => {
        try {
            const unread = notifications.filter(n => !n.read);

            // Use bulk endpoint for system notifications
            const hasSystemNotifs = unread.some(n => n.source === 'system' || n.source === 'direct');
            if (hasSystemNotifs) {
                await api.put('/notifications/read-all').catch(e =>
                    console.warn('PUT /notifications/read-all failed:', e)
                );
            }

            // Mark alert-type notifications individually (general/project/task)
            const alertUnread = unread.filter(n => n.source !== 'system' && n.source !== 'direct');
            await Promise.all(alertUnread.map(n =>
                notificationService.markAsRead(n.id, n.source)
            ));

            // Store virtual read state for project/task/general virtual IDs
            const virtualUnread = unread.filter(n => n.source === 'project' || n.source === 'task' || n.source === 'general');
            if (virtualUnread.length > 0) {
                const readIdsStr = localStorage.getItem('infrapilot_alerts_read_ids');
                const readIds = readIdsStr ? JSON.parse(readIdsStr) : [];
                virtualUnread.forEach(n => {
                    if (!readIds.includes(String(n.id))) readIds.push(String(n.id));
                });
                localStorage.setItem('infrapilot_alerts_read_ids', JSON.stringify(readIds));
            }
            emitNotificationUpdate(0);
        } catch (error) {
            console.error("Failed to mark all notifications as read:", error);
        }
    },

    /**
     * Get all aggregated alerts (alias for getAllNotifications)
     */
    async listAlerts(limit = 100, offset = 0): Promise<any[]> {
        const all = await this.getAllNotifications();
        return all.slice(offset, offset + limit);
    },

    /**
     * Create a new alert
     * POST /api/v1/alerts
     */
    pushBoqAlertsToNotifications(
        boqItem: { id: number; item_name?: string; project_id?: number; project_name?: string },
        rawAlerts: any
    ): number {
        const list: any[] = Array.isArray(rawAlerts)
            ? rawAlerts
            : Array.isArray(rawAlerts?.alerts)
                ? rawAlerts.alerts
                : Array.isArray(rawAlerts?.items)
                    ? rawAlerts.items
                    : Array.isArray(rawAlerts?.data)
                        ? rawAlerts.data
                        : (rawAlerts && typeof rawAlerts === 'object' && (rawAlerts.message || rawAlerts.detail))
                            ? [{ message: rawAlerts.message || rawAlerts.detail, ...rawAlerts }]
                            : [];

        if (list.length === 0) return 0;

        const nowIso = new Date().toISOString();
        const itemLabel = boqItem.item_name || `BOQ #${boqItem.id}`;
        const prefix = `boq-${boqItem.id}-`;

        const newEntries: Notification[] = list.map((a: any, idx: number) => {
            const alertObj = typeof a === 'string' ? { message: a } : (a || {});
            const ts = normalizeNotificationTimestamp(alertObj.created_at || alertObj.timestamp || nowIso);
            const msg = alertObj.message || alertObj.description || alertObj.detail || `Alert triggered for ${itemLabel}`;
            const alertKind = alertObj.alert_type || alertObj.type || alertObj.severity || "BOQ Alert";
            return {
                id: `${prefix}${alertObj.id ?? idx}`,
                title: `BOQ Alert: ${itemLabel}`,
                description: String(msg),
                details: `${alertKind}: ${msg}${boqItem.project_name ? ` (Project: ${boqItem.project_name})` : ''}`,
                type: "Alert",
                timestamp: ts,
                created_at: ts,
                read: false,
                role_target: "All",
                source: "general",
                status: String(alertObj.severity || alertObj.status || "Warning"),
                project_id: alertObj.project_id ?? boqItem.project_id ?? null,
                project_name: alertObj.project_name ?? boqItem.project_name ?? null,
            };
        });

        const existing = getStoredBoqNotifications().filter(n => !String(n.id).startsWith(prefix));
        const merged = [...newEntries, ...existing].slice(0, 100);
        localStorage.setItem(BOQ_ALERTS_STORAGE_KEY, JSON.stringify(merged));

        // Clear any old read/deleted markers for freshly fetched alert IDs
        const newIds = new Set(newEntries.map(n => String(n.id)));
        try {
            const readIds = JSON.parse(localStorage.getItem('infrapilot_alerts_read_ids') || '[]');
            if (Array.isArray(readIds)) {
                localStorage.setItem('infrapilot_alerts_read_ids', JSON.stringify(readIds.filter((id: string) => !newIds.has(String(id)))));
            }
            const deletedIds = JSON.parse(localStorage.getItem('infrapilot_alerts_deleted_ids') || '[]');
            if (Array.isArray(deletedIds)) {
                localStorage.setItem('infrapilot_alerts_deleted_ids', JSON.stringify(deletedIds.filter((id: string) => !newIds.has(String(id)))));
            }
        } catch {
            // ignore storage cleanup errors
        }

        emitNotificationUpdate();
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('infrapilot-open-notifications'));
        }
        return newEntries.length;
    },

    async createAlert(data: { project_id: number; alert_type: string; message: string; user_id: number }): Promise<any> {
        const response = await api.post('/alerts', data);
        emitNotificationUpdate();
        return response.data;
    },

    async markAlertRead(id: number | string, source = "general"): Promise<any> {
        return this.markAsRead(id, source);
    },

    async deleteAlert(id: number | string): Promise<void> {
        const idStr = String(id);
        if (idStr.startsWith('sys-')) {
            // System notification — use DELETE /api/v1/notifications/{id}
            const numericId = idStr.replace('sys-', '');
            if (!isNaN(Number(numericId))) {
                await api.delete(`/notifications/${numericId}`);
            }
        } else if (idStr.startsWith('boq-')) {
            const existing = getStoredBoqNotifications().filter(n => String(n.id) !== idStr);
            localStorage.setItem(BOQ_ALERTS_STORAGE_KEY, JSON.stringify(existing));
        } else if (!idStr.includes('proj-') && !idStr.includes('task-') && !idStr.includes('.')) {
            // General alert — use DELETE /api/v1/alerts/{id}
            await api.delete(`/alerts/${id}`);
        } else {
            // Virtual deletion for project/task alerts (no backend delete endpoint)
            const deletedIdsStr = localStorage.getItem('infrapilot_alerts_deleted_ids');
            const deletedIds = deletedIdsStr ? JSON.parse(deletedIdsStr) : [];
            if (!deletedIds.includes(idStr)) {
                deletedIds.push(idStr);
                if (deletedIds.length > 500) deletedIds.shift();
                localStorage.setItem('infrapilot_alerts_deleted_ids', JSON.stringify(deletedIds));
            }
        }
        emitNotificationUpdate();
    },

    /**
     * GET /api/v1/notifications/unread-count
     * Returns the number of unread notifications for the current user.
     */
    async getUnreadCount(): Promise<number> {
        try {
            const response = await api.get('/notifications/unread-count');
            return response.data?.count ?? response.data?.unread_count ?? response.data ?? 0;
        } catch (error) {
            console.warn('Failed to fetch unread notification count:', error);
            return 0;
        }
    },

    /**
     * Fetch from the new /notifications endpoint
     * GET /api/v1/notifications?limit=50&offset=0
     */
    getNotificationsOverview: async (limit = 50, offset = 0): Promise<Notification[]> => {
        try {
            const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 50);
            const safeOffset = Math.max(Number(offset) || 0, 0);
            let response: any;
            try {
                response = await api.get('/notifications', { params: { limit: safeLimit, offset: safeOffset } });
            } catch {
                try {
                    response = await api.get(`/notifications?limit=${safeLimit}&offset=${safeOffset}`);
                } catch {
                    response = await api.get('/notifications');
                }
            }
            const rawItems = Array.isArray(response.data)
                ? response.data
                : (response.data?.items || response.data?.data || response.data?.notifications || []);

            if (!Array.isArray(rawItems)) return [];

            const readIdsStr = localStorage.getItem('infrapilot_notifications_read_ids') || localStorage.getItem('infrapilot_alerts_read_ids');
            const readIds = readIdsStr ? JSON.parse(readIdsStr) : [];
            const unreadIdsStr = localStorage.getItem('infrapilot_notifications_unread_ids');
            const unreadIds = unreadIdsStr ? JSON.parse(unreadIdsStr) : [];

            return rawItems.map((item: any) => {
                const strId = String(item.id || item.notification_id);
                let isRead = item.is_read !== undefined ? !!item.is_read : (item.read !== undefined ? !!item.read : item.status === 'read');
                if (unreadIds.includes(strId)) {
                    isRead = false;
                } else if (readIds.includes(strId)) {
                    isRead = true;
                }

                return {
                    id: item.id || item.notification_id,
                    title: item.title || item.alert_type || "Notification",
                    description: item.message || item.description || item.details || "",
                    details: item.message || item.details || item.content || item.description || "",
                    type: (item.type || "Info") as any,
                    timestamp: normalizeNotificationTimestamp(item.created_at || item.timestamp),
                    created_at: normalizeNotificationTimestamp(item.created_at || item.timestamp),
                    read: isRead,
                    role_target: (item.role_target || "All") as any,
                    source: "direct" as const
                };
            });
        } catch (error) {
            console.error("Failed to fetch notifications from /notifications:", error);
            return [];
        }
    }
};
