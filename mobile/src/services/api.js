import axios from "axios";

// Change this to your backend URL
// During development on your local network, use your PC's local IP like: http://192.168.1.X:5000
// When deployed, replace with your production URL
const BASE_URL = "https://rupeepulse-backend.vercel.app"; // Production Vercel URL

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
    "Bypass-Tunnel-Reminder": "true",
  },
});

// Attach token to every request if available
export const setAuthToken = (token) => {
  if (token) {
    api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common["Authorization"];
  }
};

// ─── Auth ───────────────────────────────────────────────────────────────
export const apiRegister = (name, email, password) =>
  api.post("/api/auth/register", { name, email, password });

export const apiLogin = (email, password) =>
  api.post("/api/auth/login", { email, password });

export const apiGetMe = () => api.get("/api/auth/me");

export const apiUpdateBudgets = (budgets) =>
  api.put("/api/auth/budgets", budgets);

// ─── Transactions ────────────────────────────────────────────────────────
export const apiSyncTransactions = (transactions) =>
  api.post("/api/transactions/sync", { transactions });

export const apiGetTransactions = (params = {}) =>
  api.get("/api/transactions", { params });

export const apiGetMonthlySummary = (month, year) =>
  api.get("/api/transactions/summary", { params: { month, year } });

export const apiDeleteTransaction = (id) =>
  api.delete(`/api/transactions/${id}`);

export default api;
