export type NormalizedProgressStatus = "DELAY" | "COMPLETED" | "ON TRACK" | "NOT STARTED";

/**
 * Normalizes backend/frontend work-progress status variants to uniform display tokens:
 * "DELAY", "COMPLETED", "ON TRACK", or "NOT STARTED".
 */
export function normalizeProgressStatus(rawStatus: unknown): NormalizedProgressStatus {
  const upper = String(rawStatus || "ON_TRACK")
    .trim()
    .toUpperCase()
    .replace(/_/g, " ");

  if (upper === "DELAY" || upper === "DELAYED") return "DELAY";
  if (upper === "COMPLETED") return "COMPLETED";
  if (upper === "NOT STARTED") return "NOT STARTED";
  return "ON TRACK";
}

/**
 * Resolves the real-time activity status for an activity history record,
 * preferring the live activity status over historical log snapshots so PM and SE stay identical.
 */
export function resolveActivityHistoryStatus(entry: any, currentActivity?: any): NormalizedProgressStatus {
  const raw =
    currentActivity?.status ||
    entry?.activity?.status ||
    entry?.status ||
    entry?.new_value?.status ||
    "ON_TRACK";
  return normalizeProgressStatus(raw);
}

/**
 * Uniform badge classes across PM and SE screens for work-progress statuses.
 */
export function getProgressStatusBadgeClass(statusLabel: NormalizedProgressStatus | string): string {
  const normalized = normalizeProgressStatus(statusLabel);
  if (normalized === "COMPLETED") return "bg-emerald-50 text-emerald-700 border border-emerald-200";
  if (normalized === "DELAY") return "bg-rose-50 text-rose-700 border border-rose-200";
  if (normalized === "ON TRACK") return "bg-blue-50 text-blue-700 border border-blue-200";
  return "bg-slate-100 text-slate-600 border border-slate-200";
}

/**
 * Extracts a numeric epoch timestamp for sorting work-progress records consistently.
 */
export function getProgressRecordTimestamp(item: Record<string, any>): number {
  const raw = item?.created_at || item?.entry_date || item?.start_date || item?.updated_at;
  if (!raw) return 0;
  const ts = new Date(raw).getTime();
  return Number.isNaN(ts) ? 0 : ts;
}

/**
 * Sorts progress / history records latest-first (descending by timestamp, then id).
 */
export function sortProgressRecordsLatestFirst<T extends Record<string, any>>(records: T[]): T[] {
  return [...records].sort((a, b) => {
    const diff = getProgressRecordTimestamp(b) - getProgressRecordTimestamp(a);
    if (diff !== 0) return diff;
    return (Number(b?.id) || 0) - (Number(a?.id) || 0);
  });
}
