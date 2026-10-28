"use client";
/**
 * Sign-in state for the whole website.
 *
 * `useAuth()` gives any component the signed-in user (or null) and the
 * login/register/logout actions. The user is loaded once on page load
 * from the saved token.
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { api, tokenStore } from "./api";
import type { Role, User } from "./types";

interface RegisterInput {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  role: Exclude<Role, "admin">;
}

interface AuthState {
  user: User | null;
  /** True until the saved token has been checked on first load. */
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => void;
  /** Reload the signed-in user, e.g. after a creator becomes a studio. */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/** Wraps the app so every page can read the signed-in user. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tokenStore.access) {
      setLoading(false);
      return;
    }
    api<User>("/api/v1/auth/me/")
      .then(setUser)
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const tokens = await api<{ access: string; refresh: string }>("/api/v1/auth/token/", {
      method: "POST",
      body: { email, password },
    });
    tokenStore.save(tokens.access, tokens.refresh);
    const me = await api<User>("/api/v1/auth/me/");
    setUser(me);
    return me;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const result = await api<{ user: User; access: string; refresh: string }>(
      "/api/v1/auth/register/",
      { method: "POST", body: input },
    );
    tokenStore.save(result.access, result.refresh);
    setUser(result.user);
    return result.user;
  }, []);

  const refresh = useCallback(async () => {
    setUser(await api<User>("/api/v1/auth/me/"));
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

/** The current sign-in state. Must be used inside <AuthProvider>. */
export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
