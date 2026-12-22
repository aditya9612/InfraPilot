/**
 * Extracts clean user-friendly messages from raw FastAPI / Pydantic v2 error strings
 * (strips `[type=..., input_value=...]`, Pydantic docs links, and technical model prefixes).
 */
function sanitizeBackendErrorString(raw: string): string {
  const trimmed = raw
    .trim()
    .replace(/\s*\(\s*(?:user_id|labour_id)\s*=\s*[^)]*\)?/gi, "")
    .trim();
  if (!trimmed) return "";

  if (!/validation error|value_error|errors\.pydantic\.dev|\[type=/i.test(trimmed)) {
    return trimmed;
  }

  // Try extracting explicit "Value error, <message> [type=..." first
  const valueErrMatch = trimmed.match(/Value error,\s*([^[\n]+?)(?:\s*\[type=|$|\n)/i);
  if (valueErrMatch?.[1]?.trim()) {
    return valueErrMatch[1].trim();
  }

  // Fallback: strip technical Pydantic suffixes & prefixes
  const cleaned = trimmed
    .replace(/For further information visit https?:\/\/\S+/gi, "")
    .replace(/\[type=[^\]]*\]/gi, "")
    .replace(/^[^:\n]+:\s*\d+\s+validation errors?\s+for\s+[^\n:]+:?\s*/i, "")
    .replace(/^\d+\s+validation errors?\s+for\s+[^\n:]+:?\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned || trimmed;
}

/**
 * Formats a FastAPI / Axios `detail` value into a safe display string.
 * Prevents React error #31 when passing API errors (e.g. RBAC `{ message, required, missing }`)
 * to `toast.error(...)` or JSX.
 */
export function formatApiDetail(detail: unknown, fallback = "Something went wrong"): string {
  if (typeof detail === "string") {
    return sanitizeBackendErrorString(detail) || fallback;
  }

  if (Array.isArray(detail)) {
    const msgs = detail
      .map((item: any) => {
        if (typeof item === "string") return sanitizeBackendErrorString(item);
        if (item && typeof item === "object") {
          const loc = Array.isArray(item.loc)
            ? item.loc.filter((part: any) => part !== "body").join(".")
            : item.loc;
          const msg = sanitizeBackendErrorString(String(item.msg || item.message || "Validation error"));
          return loc ? `${String(loc).replace(/_/g, " ")}: ${msg}` : msg;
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
  if (typeof error === "string") return sanitizeBackendErrorString(error) || fallback;

  const data = error?.response?.data;
  if (data !== undefined && data !== null) {
    if (typeof data === "string" && data.trim()) return sanitizeBackendErrorString(data) || fallback;
    if (data.detail !== undefined && data.detail !== null) {
      return formatApiDetail(data.detail, fallback);
    }
    if (typeof data.message === "string" && data.message.trim()) {
      return sanitizeBackendErrorString(data.message) || fallback;
    }
    if (typeof data.error === "string" && data.error.trim()) {
      return sanitizeBackendErrorString(data.error) || fallback;
    }
  }

  if (typeof error?.message === "string" && error.message.trim()) {
    return sanitizeBackendErrorString(error.message) || fallback;
  }

  return fallback;
}
