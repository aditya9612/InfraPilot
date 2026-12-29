import axios from "axios";

// Base API URL
// Keep only the backend domain here, NOT /api/v1.
export const API_BASE_URL = (import.meta.env.VITE_API_URL || "").replace(
  /\/$/,
  "",
);

// Create Axios instance
const api = axios.create({
  baseURL: "",
  timeout: 30000,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

// Request Interceptor
api.interceptors.request.use(
  (config) => {
    let token: string | null = null;

    // Get token from stored user information
    const userString = localStorage.getItem("infrapilot_user");

    if (userString) {
      try {
        const user = JSON.parse(userString);

        if (typeof user?.token === "string") {
          token = user.token;
        } else if (typeof user?.token?.access_token === "string") {
          token = user.token.access_token;
        } else if (typeof user?.access_token === "string") {
          token = user.access_token;
        } else if (typeof user?.data?.token?.access_token === "string") {
          token = user.data.token.access_token;
        } else if (typeof user?.data?.access_token === "string") {
          token = user.data.access_token;
        }
      } catch (error) {
        console.error("Failed to parse stored user information:", error);
      }
    }

    // Fallback token sources
    if (!token) {
      token =
        localStorage.getItem("token") || localStorage.getItem("access_token");
    }

    // Attach Authorization header
    if (token) {
      const cleanToken = token.trim().replace(/^Bearer\s+/i, "");
      config.headers.Authorization = `Bearer ${cleanToken}`;
    }

    // Remove Content-Type for FormData
    if (typeof FormData !== "undefined" && config.data instanceof FormData) {
      config.headers.delete?.("Content-Type");
      delete config.headers["Content-Type"];
    }

    // Ensure API requests always start from the website root
    if (config.url) {
      config.url = `/${config.url.replace(/^\/+/, "")}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response Interceptor
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;

    if (status === 401) {
      const path = window.location.pathname;

      if (path !== "/login" && path !== "/") {
        console.error("401 Unauthorized: Authentication failed.");

        localStorage.removeItem("infrapilot_user");

        window.location.href = "/login?expired=true";
      }
    }

    return Promise.reject(error);
  },
);

export default api;
