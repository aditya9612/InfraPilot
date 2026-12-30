import type { Project, ProjectStatus } from "../../../../types/project";

// Reads a list from an array or a wrapped response ({ items } or { data })
export const toList = (data: any): any[] =>
  Array.isArray(data) ? data : data?.items || data?.data || [];

// "On Hold", "on_hold" and "on hold" all become "ON_HOLD"
const toKey = (value: unknown) =>
  String(value || "").trim().toUpperCase().replace(/\s+/g, "_");

// Backend status -> UI status
const UI_STATUS: Record<string, ProjectStatus> = {
  ONGOING: "Ongoing", ACTIVE: "Ongoing", IN_PROGRESS: "Ongoing",
  COMPLETED: "Completed",
  ON_HOLD: "On Hold", ONHOLD: "On Hold", SUSPENDED: "On Hold", PAUSED: "On Hold",
  DELAYED: "Delayed", DELAY: "Delayed", DELAY_ONGOING: "Delayed",
  ON_TRACK: "On Track",
};

// Converts one backend project into the shape the UI uses
export const normalizeProject = (p: any): Project => {
  const id = p.project_id || p.id;
  return {
    ...p,
    id,
    name: p.name || p.project_name || `Project ${id}`,
    status: UI_STATUS[toKey(p.status || p.project_status || p.progress_status)] ?? "Planned",
  };
};

// UI status -> backend status
const toApiStatus = (value: unknown) => {
  const key = toKey(value);
  if (key === "IN_PROGRESS" || key === "ACTIVE") return "ONGOING";
  return key === "ONHOLD" ? "ON_HOLD" : key;
};

// Formats any supported date as YYYY-MM-DD
const toDateOnly = (value: unknown) => {
  if (!value) return null;
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(text);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  const date = new Date(text);
  if (isNaN(date.getTime())) return text.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

// Request body for creating a project
export const toCreatePayload = (data: any) =>
  data.status ? { ...data, status: toApiStatus(data.status) } : data;

// Fields the backend accepts on update
const UPDATE_KEYS = [
  "project_name", "description", "start_date", "end_date", "status", "type",
  "location_type", "site_address", "city", "state", "country", "pincode",
  "latitude", "longitude", "shift_start_time", "shift_end_time",
  "grace_period_minutes", "budget_amount",
];

const ALLOWED_STATUS = ["PLANNED", "ONGOING", "COMPLETED", "ON_HOLD", "DELAYED", "CANCELLED"];

// Request body for updating a project
export const toUpdatePayload = (data: any) => {
  const payload: any = {};
  UPDATE_KEYS.forEach((key) => {
    if (data[key] !== undefined) payload[key] = data[key];
  });

  ["start_date", "end_date"].forEach((key) => {
    if (key in payload) payload[key] = toDateOnly(payload[key]);
  });

  // Only change coordinates that were actually sent
  ["latitude", "longitude"].forEach((key) => {
    if (!(key in payload)) return;
    const n = Number(payload[key]);
    payload[key] = payload[key] === "" || payload[key] === null || isNaN(n) ? null : n;
  });

  if (payload.status) {
    const status = toApiStatus(payload.status);
    payload.status = ALLOWED_STATUS.includes(status) ? status : "PLANNED";
  }
  return payload;
};

// Checks whether a user is the client, owner, manager or a member of a project
export const isAssignedTo = (p: any, members: any[], userId: number) => {
  const same = (value: unknown) => value != null && Number(value) === userId;
  return (
    [p.client_id, p.client?.id, p.owner_id, p.project_manager_id, p.manager_id,
      p.assigned_manager_id, p.project_manager?.id, p.manager?.id].some(same) ||
    !!p.project_managers?.some?.((m: any) => same(m?.user_id ?? m?.id ?? m)) ||
    members.some((m) => [m?.user_id, m?.user?.id, m?.userId, m?.id].some(same))
  );
};