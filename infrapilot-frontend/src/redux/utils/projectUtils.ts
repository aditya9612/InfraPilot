import type { ProjectStatus } from "../types/project";

// Normalize project status
export const normalizeProjectStatus = (rawStatus: any): ProjectStatus => {
    if (!rawStatus) return "Planned";

    const rawStatusStr = String(rawStatus)
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "_");

    if (rawStatusStr === "PLANNED") return "Planned";

    if (
        rawStatusStr === "ONGOING" ||
        rawStatusStr === "ACTIVE" ||
        rawStatusStr === "IN_PROGRESS"
    ) {
        return "Ongoing";
    }

    if (rawStatusStr === "COMPLETED") return "Completed";

    if (
        rawStatusStr === "ON_HOLD" ||
        rawStatusStr === "ONHOLD" ||
        rawStatusStr === "SUSPENDED" ||
        rawStatusStr === "PAUSED"
    ) {
        return "On Hold";
    }

    if (
        rawStatusStr === "DELAYED" ||
        rawStatusStr === "DELAY" ||
        rawStatusStr === "DELAY_ONGOING"
    ) {
        return "Delayed";
    }

    if (rawStatusStr === "ON_TRACK") return "On Track";

    if (rawStatusStr === "CANCELLED") return "Planned";

    return "Planned";
};