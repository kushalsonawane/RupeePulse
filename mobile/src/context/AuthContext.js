import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  setAuthToken,
  apiLogin,
  apiRegister,
  initApiConfig,
  setAuthExpiredListener,
} from "../services/api";
import {
  saveUserSession,
  loadUserSession,
  clearUserSession,
} from "../services/localDB";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const logout = useCallback(async () => {
    setAuthToken(null);
    await clearUserSession();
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
    setAuthToken(userData.token);
    await saveUserSession(userData);
    setUser(userData);
    return userData;
  };

  const register = async (name, email, password) => {
    const res = await apiRegister(name, email, password);
    const userData = res.data;
    setAuthToken(userData.token);
    await saveUserSession(userData);
    setUser(userData);
    return userData;
  };

  const updateUserBudgets = (budgets) => {
    setUser((prev) => ({ ...prev, budgets }));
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
