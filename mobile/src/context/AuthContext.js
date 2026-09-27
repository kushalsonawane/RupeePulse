import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  setAuthToken,
  apiLogin,
  apiRegister,
  apiGetMe,
  apiUpdateProfile,
  initApiConfig,
  setAuthExpiredListener,
} from "../services/api";
import {
  saveUserSession,
  loadUserSession,
  clearUserSession,
  clearAllLocalData,
} from "../services/localDB";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(async () => {
    setAuthToken(null);
    await clearAllLocalData(); // wipe all local data so new account starts clean
    setUser(null);
  }, []);

  // Initialize API config and listen for auth expiration
  useEffect(() => {
    initApiConfig();
    setAuthExpiredListener(() => {
      console.log("Session expired. Logging out...");
      logout();
    });
  }, [logout]);

  // On mount, restore session from local SQLite
  useEffect(() => {
    const restoreSession = async () => {
      try {
        const savedUser = await loadUserSession();
        if (savedUser && savedUser.token) {
          setAuthToken(savedUser.token);
          setUser(savedUser);
        }
      } catch (e) {
        console.log("Session restore error:", e);
      } finally {
        setLoading(false);
      }
    };
    restoreSession();
  }, []);

  const login = async (email, password) => {
    const res = await apiLogin(email, password);
    const userData = res.data;
    // Wipe local cache so fresh account doesn't see old account data
    await clearAllLocalData();
    setAuthToken(userData.token);
    await saveUserSession(userData);
    setUser(userData);
    return userData;
  };

  const register = async (name, email, password) => {
    const res = await apiRegister(name, email, password);
    const userData = res.data;
    // Wipe local cache so new account has clean slate
    await clearAllLocalData();
    setAuthToken(userData.token);
    await saveUserSession(userData);
    setUser(userData);
    return userData;
  };

  const updateUserBudgets = (budgets) => {
    setUser((prev) => ({ ...prev, budgets }));
  };

  const updateUserProfile = async (updates) => {
    try {
      await apiUpdateProfile(updates);
    } catch (e) {
      console.log("apiUpdateProfile sync error (offline or server):", e?.message || e);
    }
    const updatedUser = { ...user, ...updates };
    setUser(updatedUser);
    await saveUserSession(updatedUser);
    return updatedUser;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        login,
        register,
        logout,
        updateUserBudgets,
        updateUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
};
