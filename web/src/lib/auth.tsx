"use client";
/**
 * Sign-in state for the whole website.
 *
 * `useAuth()` gives any component the signed-in user (or null) and the
 * login/register/Google/logout actions. Tokens are httpOnly cookies the
 * page never sees (D-029); this context only keeps the user's details.
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { api, ApiError, ensureCsrf } from "./api";
import type { Role, User } from "./types";

interface RegisterInput {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  role: Exclude<Role, "admin">;
}

/** Choices a first-time Google user makes (D-030). */
export interface GoogleSignUp {
  role: "client" | "creator" | "studio";
  business_name?: string;
}

interface AuthState {
  user: User | null;
  /** True until the session cookie has been checked on first load. */
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  /**
   * Sign in with a Google credential. Returns the user, or "role_required"
   * when a new person must first choose client, creator or studio.
   */
  googleSignIn: (credential: string, signUp?: GoogleSignUp) => Promise<User | "role_required">;
  logout: () => Promise<void>;
  /** Reload the signed-in user, e.g. after a creator becomes a studio. */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/** Wraps the app so every page can read the signed-in user. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // On load: get the CSRF cookie, then ask who is signed in (if anyone).
  useEffect(() => {
    ensureCsrf()
      .then(() => api<User>("/api/v1/auth/me/"))
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await api<{ user: User }>("/api/v1/auth/login/", {
      method: "POST",
      body: { email, password },
    });
    setUser(result.user);
    return result.user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const result = await api<{ user: User }>("/api/v1/auth/register/", {
      method: "POST",
      body: input,
    });
    setUser(result.user);
    return result.user;
  }, []);

  const googleSignIn = useCallback(async (credential: string, signUp?: GoogleSignUp) => {
    try {
      const result = await api<{ user: User }>("/api/v1/auth/google/", {
        method: "POST",
        body: { credential, ...signUp },
      });
      setUser(result.user);
      return result.user;
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.data as { code?: string } | null)?.code === "role_required"
      ) {
        return "role_required" as const;
      }
      throw error;
    }
  }, []);

  const refresh = useCallback(async () => {
    setUser(await api<User>("/api/v1/auth/me/"));
  }, []);

  const logout = useCallback(async () => {
    await api("/api/v1/auth/logout/", { method: "POST" }).catch(() => {});
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, googleSignIn, logout, refresh }}>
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
