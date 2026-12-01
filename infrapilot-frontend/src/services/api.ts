import axios from "axios";
import { formatApiDetail } from "../utils/apiError";

// Ensure API_BASE_URL doesn't have double slashes when used with relative paths
export const API_BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 30000,
});

// Request interceptor for attaching tokens
api.interceptors.request.use(
  (config) => {
    const userString = localStorage.getItem("infrapilot_user");
    let token: string | null = null;
    if (userString) {
      try {
        const user = JSON.parse(userString);
        if (typeof user?.token === "string") {
          token = user.token;
        } else if (user?.token?.access_token && typeof user.token.access_token === "string") {
          token = user.token.access_token;
        } else if (user?.access_token && typeof user.access_token === "string") {
          token = user.access_token;
        } else if (user?.data?.token?.access_token && typeof user.data.token.access_token === "string") {
          token = user.data.token.access_token;
        } else if (user?.data?.access_token && typeof user.data.access_token === "string") {
          token = user.data.access_token;
        }
      } catch (e) {
        console.error("Auth Interceptor: Failed to parse user object", e);
      }
    }
    if (!token) {
      token = localStorage.getItem("token") || localStorage.getItem("access_token");
    }

    if (token && typeof token === "string") {
      const cleanToken = token.trim().replace(/^Bearer\s+/i, "");
      if (config.headers) {
        if (typeof (config.headers as any).set === "function") {
          (config.headers as any).set("Authorization", `Bearer ${cleanToken}`);
        } else {
          config.headers["Authorization"] = `Bearer ${cleanToken}`;
        }
      }
    }

    // When payload is FormData, remove preset Content-Type so Axios/browser sets multipart boundary
    if (typeof FormData !== "undefined" && config.data instanceof FormData) {
      if (config.headers) {
        if (typeof (config.headers as any).delete === "function") {
          (config.headers as any).delete("Content-Type");
          (config.headers as any).delete("content-type");
        }
        delete config.headers["Content-Type"];
        delete (config.headers as any)["content-type"];
      }
    }

    // Ensure the URL doesn't start with a slash if we want it to be relative to baseURL
    if (config.url?.startsWith('/')) {
      config.url = config.url.substring(1);
    }



    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor for global error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url ?? "";

    // Handle 502 Bad Gateway and 504 Gateway Timeout
    if (status === 502 || status === 504) {
      console.warn(`Gateway Error (${status}) on ${url}. The server might be restarting or unstable.`);
      // We don't logout for gateway errors as they are often temporary backend issues
      return Promise.reject(error);
    }

    if (status === 401) {
      // Ignore 401s from known buggy or sensitive endpoints to prevent aggressive logouts
      const isIgnored =
        url.includes("invoices") ||
        url.includes("communication") ||
        url.includes("alerts") ||
        url.includes("chats") ||
        url.includes("chat") ||
        url.includes("settings") ||
        url.includes("notifications") ||
        url.includes("dashboard") ||
        url.includes("billing") ||
        url.includes("contractors") ||
        url.includes("work-orders") ||
        url.includes("quotations") ||
        url.includes("measurements") ||
        url.includes("accountant/") ||
        url.includes("labour/payroll") ||
        url.includes("labour/attendance") ||
        url.includes("labour/wages") ||
        url.includes("projects/module-summary") ||
        url.includes("health-score") ||
        url.includes("resource-summary") ||
        url.includes("users/me");

      if (!isIgnored) {
        const path = window.location.pathname;
        // Don't logout if we're already on login or home
        if (path !== '/login' && path !== '/') {
          console.error("Auth Interceptor: 401 Unauthorized on endpoint:", url, " - Token expired. Logging out.");
          localStorage.removeItem('infrapilot_user');
          window.location.href = '/login?expired=true';
        }
      } else {
        console.warn("Auth Interceptor: 401 for ignored endpoint, skipping logout:", url);
      }
    }
    const rawDetail = error.response?.data?.detail;
    if (
      rawDetail &&
      typeof rawDetail === "object" &&
      !Array.isArray(rawDetail) &&
      ("missing" in rawDetail || "required" in rawDetail || typeof rawDetail.message === "string")
    ) {
      error.response.data.detail_raw = rawDetail;
      error.response.data.detail = formatApiDetail(rawDetail, "Request failed");
    }

    return Promise.reject(error);
  },
);


// ─── In-Flight & Short-Lived GET Request Deduplication Cache ─────────────────
interface CachedPromiseEntry {
  promise: Promise<any>;
  timestamp: number;
}

const inFlightGetCache = new Map<string, CachedPromiseEntry>();
const DEDUPE_TTL_MS = 5000; // 5-second short-lived deduplication cache

/**
 * Generate a cache key from URL and params
 */
const createCacheKey = (url: string, config?: any): string => {
  const cleanUrl = (url || "").replace(/^\//, "");
  let paramsPart = "";
  if (config?.params) {
    try {
      const sortedKeys = Object.keys(config.params).sort();
      const sortedParams: Record<string, any> = {};
      sortedKeys.forEach((k) => {
        if (config.params[k] !== undefined && config.params[k] !== null) {
          sortedParams[k] = config.params[k];
        }
      });
      paramsPart = JSON.stringify(sortedParams);
    } catch {
      paramsPart = String(config.params);
    }
  }
  return `GET:${cleanUrl}?${paramsPart}`;
};

/**
 * Invalidate cached GET requests when a mutation occurs (POST, PUT, DELETE, PATCH)
 */
export const clearApiCache = (urlPattern?: string) => {
  if (!urlPattern) {
    inFlightGetCache.clear();
    return;
  }
  const cleanPattern = urlPattern.replace(/^\//, "").split("?")[0].split("/")[0];
  for (const key of inFlightGetCache.keys()) {
    if (key.includes(cleanPattern)) {
      inFlightGetCache.delete(key);
    }
  }
};

// Wrap api.get for seamless request deduplication
const rawGet = api.get.bind(api);
api.get = function <T = any, R = any, D = any>(url: string, config?: any): Promise<R> {
  // If responseType is blob or buffer, or if explicitly requested to skip cache, bypass deduplication
  if (config?.responseType === "blob" || config?.responseType === "arraybuffer" || config?.skipCache) {
    return rawGet<T, R, D>(url, config);
  }

  const cacheKey = createCacheKey(url, config);
  const now = Date.now();
  const existing = inFlightGetCache.get(cacheKey);

  if (existing && (now - existing.timestamp < DEDUPE_TTL_MS)) {
    return existing.promise as Promise<R>;
  }

  const promise = rawGet<T, R, D>(url, config)
    .then((response) => {
      // Keep entry in cache until DEDUPE_TTL_MS expires, then clean up
      setTimeout(() => {
        if (inFlightGetCache.get(cacheKey)?.promise === promise) {
          inFlightGetCache.delete(cacheKey);
        }
      }, DEDUPE_TTL_MS);
      return response;
    })
    .catch((error) => {
      // Remove immediately on error so retries can occur without waiting
      inFlightGetCache.delete(cacheKey);
      throw error;
    });

  inFlightGetCache.set(cacheKey, { promise, timestamp: now });
  return promise as Promise<R>;
} as typeof api.get;

// Automatically invalidate matching GET cache on mutations
const rawPost = api.post.bind(api);
api.post = function <T = any, R = any, D = any>(url: string, data?: D, config?: any): Promise<R> {
  clearApiCache(url);
  return rawPost<T, R, D>(url, data, config);
} as typeof api.post;

const rawPut = api.put.bind(api);
api.put = function <T = any, R = any, D = any>(url: string, data?: D, config?: any): Promise<R> {
  clearApiCache(url);
  return rawPut<T, R, D>(url, data, config);
} as typeof api.put;

const rawDelete = api.delete.bind(api);
api.delete = function <T = any, R = any, D = any>(url: string, config?: any): Promise<R> {
  clearApiCache(url);
  return rawDelete<T, R, D>(url, config);
} as typeof api.delete;

const rawPatch = api.patch.bind(api);
api.patch = function <T = any, R = any, D = any>(url: string, data?: D, config?: any): Promise<R> {
  clearApiCache(url);
  return rawPatch<T, R, D>(url, data, config);
} as typeof api.patch;

export default api;
