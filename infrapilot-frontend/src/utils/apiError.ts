/**
 * Formats a FastAPI / Axios `detail` value into a safe display string.
 * Prevents React error #31 when passing API errors (e.g. RBAC `{ message, required, missing }`)
 * to `toast.error(...)` or JSX.
 */
export function formatApiDetail(detail: unknown, fallback = "Something went wrong"): string {
  if (typeof detail === "string") {
    return detail.trim() || fallback;
  }

  if (Array.isArray(detail)) {
    const msgs = detail
      .map((item: any) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object") {
          const loc = Array.isArray(item.loc)
            ? item.loc.filter((part: any) => part !== "body").join(".")
            : item.loc;
          const msg = item.msg || item.message || "Validation error";
          return loc ? `${String(loc).replace(/_/g, " ")}: ${msg}` : String(msg);
        }
        return "";
      })
      .filter(Boolean);
    if (msgs.length > 0) return msgs.join(", ");
  }

  if (detail && typeof detail === "object") {
    const obj = detail as Record<string, any>;
    const base =
      typeof obj.message === "string"
        ? obj.message
        : typeof obj.msg === "string"
          ? obj.msg
          : typeof obj.error === "string"
            ? obj.error
            : "";

    const missing =
      Array.isArray(obj.missing) && obj.missing.length > 0
        ? obj.missing.map((m: any) => String(m)).join(", ")
        : "";

    if (base && missing) {
      return `${base} (Missing permission: ${missing})`;
    }
    if (base) {
      return base;
    }

    try {
      return JSON.stringify(detail);
    } catch {
      return fallback;
    }
  }

  return fallback;
}

/**
 * Extracts a safe, human-readable error message from any Axios / JS error.
 */
export function formatApiError(error: any, fallback = "Something went wrong"): string {
  if (!error) return fallback;
  if (typeof error === "string") return error;

  const data = error?.response?.data;
  if (data !== undefined && data !== null) {
    if (typeof data === "string" && data.trim()) return data;
    if (data.detail !== undefined && data.detail !== null) {
      return formatApiDetail(data.detail, fallback);
    }
    if (typeof data.message === "string" && data.message.trim()) {
      return data.message;
    }
    if (typeof data.error === "string" && data.error.trim()) {
      return data.error;
    }
  }

  if (typeof error?.message === "string" && error.message.trim()) {
    return error.message;
  }

  return fallback;
}
