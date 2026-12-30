/* eslint-disable @typescript-eslint/no-explicit-any */

import type { Project, ProjectStatus } from "../../../../types/project";

// Converts an API response into an array.
// Supports direct arrays and wrapped responses ({ items } or { data }).
export const toList = (data: any): any[] => {
    if (Array.isArray(data)) return data;

    return data?.items || data?.data || [];
};

// Normalizes status values into a consistent format.
// Examples: "On Hold", "on_hold", "on hold" -> "ON_HOLD".
const toKey = (value: unknown): string =>
    String(value || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "_");

// Maps backend statuses to UI statuses.
const UI_STATUS: Record<string, ProjectStatus> = {
    ONGOING: "Ongoing",
    ACTIVE: "Ongoing",
    IN_PROGRESS: "Ongoing",

    COMPLETED: "Completed",

    ON_HOLD: "On Hold",
    ONHOLD: "On Hold",
    SUSPENDED: "On Hold",
    PAUSED: "On Hold",

    DELAYED: "Delayed",
    DELAY: "Delayed",
    DELAY_ONGOING: "Delayed",

    ON_TRACK: "On Track",

    PLANNED: "Planned",
};

// Converts backend project data into the format used by the UI.
export const normalizeProject = (p: any): Project => {
    const id = p.project_id || p.id;

    return {
        ...p,
        id,
        name: p.name || p.project_name || `Project ${id}`,
        status:
            UI_STATUS[
                toKey(p.status || p.project_status || p.progress_status)
            ] ?? "Planned",
    };
};

// Converts UI status values into backend status values.
const toApiStatus = (value: unknown): string => {
    const key = toKey(value);

    if (key === "IN_PROGRESS" || key === "ACTIVE") {
        return "ONGOING";
    }

    if (key === "ONHOLD") {
        return "ON_HOLD";
    }

    return key;
};

// Converts supported date formats into YYYY-MM-DD.
const toDateOnly = (value: unknown): string | null => {
    if (!value) return null;

    const text = String(value).trim();

    // Already in YYYY-MM-DD format.
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
        return text.slice(0, 10);
    }

    // Supports DD/MM/YYYY, DD-MM-YYYY and DD.MM.YYYY.
    const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(text);

    if (dmy) {
        return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
    }

    const date = new Date(text);

    if (isNaN(date.getTime())) {
        return text.slice(0, 10);
    }

    const pad = (n: number) => String(n).padStart(2, "0");

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

// Prepares the request payload for creating a project.
export const toCreatePayload = (data: any) => {
    return data.status
        ? { ...data, status: toApiStatus(data.status) }
        : data;
};

// Fields accepted by the backend during project updates.
const UPDATE_KEYS = [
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
    "budget_amount",
];

// Status values accepted by the backend.
const ALLOWED_STATUS = [
    "PLANNED",
    "ONGOING",
    "COMPLETED",
    "ON_HOLD",
    "DELAYED",
    "CANCELLED",
];

// Prepares the request payload for updating a project.
export const toUpdatePayload = (data: any) => {
    const payload: any = {};

    // Include only fields accepted by the backend.
    UPDATE_KEYS.forEach((key) => {
        if (data[key] !== undefined) {
            payload[key] = data[key];
        }
    });

    // Normalize project dates.
    ["start_date", "end_date"].forEach((key) => {
        if (key in payload) {
            payload[key] = toDateOnly(payload[key]);
        }
    });

    // Convert coordinates into numbers or null.
    ["latitude", "longitude"].forEach((key) => {
        if (!(key in payload)) return;

        const n = Number(payload[key]);

        payload[key] =
            payload[key] === "" ||
            payload[key] === null ||
            isNaN(n)
                ? null
                : n;
    });

    // Normalize and validate status.
    if (payload.status) {
        const status = toApiStatus(payload.status);

        payload.status = ALLOWED_STATUS.includes(status)
            ? status
            : "PLANNED";
    }

    return payload;
};

// Checks whether a user is associated with a project
// as a client, owner, manager or project member.
export const isAssignedTo = (
    p: any,
    members: any[],
    userId: number
): boolean => {
    const same = (value: unknown) =>
        value != null && Number(value) === userId;

    return (
        [
            p.client_id,
            p.client?.id,
            p.owner_id,
            p.project_manager_id,
            p.manager_id,
            p.assigned_manager_id,
            p.project_manager?.id,
            p.manager?.id,
        ].some(same) ||
        !!p.project_managers?.some?.((m: any) =>
            same(m?.user_id ?? m?.id ?? m)
        ) ||
        members.some((m) =>
            [m?.user_id, m?.user?.id, m?.userId, m?.id].some(same)
        )
    );
};
