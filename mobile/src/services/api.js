import axios from "axios";
import { getApiSettings } from "./localDB";

// Environment presets
export const API_PRESETS = {
  production: "https://rupeepulse-backend.vercel.app",
  emulator: "http://10.0.2.2:5000",
};

let currentBaseUrl = API_PRESETS.production;
let authExpiredListener = null;

export const resolveBaseUrl = (settings) => {
  if (!settings) return API_PRESETS.production;

  switch (settings.active_env) {
    case "emulator":
      return API_PRESETS.emulator;
    case "lan":
      return `http://${settings.lan_ip || "192.168.1.100"}:${settings.lan_port || "5000"}`;
    case "custom":
      return settings.custom_url || API_PRESETS.production;
    case "production":
    default:
      return API_PRESETS.production;
  }
};

const api = axios.create({
  baseURL: currentBaseUrl,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

/**
 * Initialize Base URL from stored settings
 */
export const initApiConfig = async () => {
  try {
    const settings = await getApiSettings();
    currentBaseUrl = resolveBaseUrl(settings);
    api.defaults.baseURL = currentBaseUrl;
  } catch (e) {
    console.log("Error initializing API config:", e);
  }
};

/**
 * Switch active API endpoint dynamically
 */
export const updateApiBaseUrl = (newUrl) => {
  currentBaseUrl = newUrl;
  api.defaults.baseURL = newUrl;
};

export const getCurrentBaseUrl = () => currentBaseUrl;

/**
 * Register auth expiration listener
 */
export const setAuthExpiredListener = (callback) => {
  authExpiredListener = callback;
};

// Response interceptor to catch 401 token expiration
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const errData = error.response.data;
      if (errData?.error === "TOKEN_EXPIRED" || errData?.error === "INVALID_TOKEN") {
        if (typeof authExpiredListener === "function") {
          authExpiredListener();
        }
      }
    }
    return Promise.reject(error);
  }
);

// Attach JWT token to requests
export const setAuthToken = (token) => {
  if (token) {
    api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common["Authorization"];
  }
};

// ─── Auth Endpoints ──────────────────────────────────────────────────
export const apiRegister = (name, email, password) =>
  api.post("/api/auth/register", { name, email, password });

export const apiLogin = (email, password) =>
  api.post("/api/auth/login", { email, password });

export const apiGetMe = () => api.get("/api/auth/me");

export const apiUpdateBudgets = (budgets) =>
  api.put("/api/auth/budgets", budgets);

export const apiUpdateProfile = (profileData) =>
  api.put("/api/auth/profile", profileData);

// ─── Transactions Endpoints ──────────────────────────────────────────
export const apiSyncTransactions = (transactions) =>
  api.post("/api/transactions/sync", { transactions });

export const apiGetTransactions = (params = {}) =>
  api.get("/api/transactions", { params });

export const apiUpdateTransaction = (id, fields) =>
  api.put(`/api/transactions/${id}`, fields);

export const apiDeleteTransaction = (id) =>
  api.delete(`/api/transactions/${id}`);

export const apiGetMonthlySummary = (month, year) =>
  api.get("/api/transactions/summary", { params: { month, year } });

export default api;
