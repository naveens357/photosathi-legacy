/**
 * Sign-in state for the mobile app (D-032).
 *
 * `useAuth()` gives every screen the signed-in user and the sign-in,
 * sign-up and sign-out actions. Tokens are stored encrypted by api.ts.
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { api, tokens } from "./api";
import type { User } from "./types";

export type SignUpRole = "client" | "creator" | "studio" | "influencer" | "business";

interface RegisterInput {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  role: SignUpRole;
  business_name?: string;
  /** For a business sign-up (D-070). */
  business_type?: string;
}

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // On launch: if a token is saved, find out who it belongs to.
  useEffect(() => {
    tokens
      .access()
      .then((access) => (access ? api<User>("/api/v1/auth/me/").then(setUser) : undefined))
      .catch(() => tokens.clear())
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await api<{ access: string; refresh: string }>("/api/v1/auth/token/", {
      method: "POST",
      body: { email: email.trim().toLowerCase(), password },
    });
    await tokens.save(result.access, result.refresh);
    const me = await api<User>("/api/v1/auth/me/");
    setUser(me);
    return me;
  }, []);

  const register = useCallback(async ({ role, business_name, business_type, ...input }: RegisterInput) => {
    // A studio is a creator account with kind "studio" (D-025); an
    // influencer a creator who makes content, and a business a client
    // with a business name (D-070).
    const apiRole = role === "studio" || role === "influencer" ? "creator" : role === "business" ? "client" : role;
    const result = await api<{ user: User; access: string; refresh: string }>("/api/v1/auth/register/", {
      method: "POST",
      body: { ...input, role: apiRole },
    });
    await tokens.save(result.access, result.refresh);
    if (role === "studio") {
      await api("/api/v1/creators/me/", {
        method: "PATCH",
        body: { kind: "studio", business_name },
      });
    }
    if (role === "influencer") {
      await api("/api/v1/creators/me/", {
        method: "PATCH",
        body: { offers_content: true, offers_photo: false },
      });
    }
    if (role === "business") {
      await api("/api/v1/auth/me/", { method: "PATCH", body: { business_name, business_type } });
    }
    const me = await api<User>("/api/v1/auth/me/");
    setUser(me);
    return me;
  }, []);

  const logout = useCallback(async () => {
    // Revoke the refresh token on the server first (D-051), so a copy of
    // it can't sign back in; signing out locally works even if offline.
    const refresh = await tokens.refresh();
    if (refresh) {
      await api("/api/v1/auth/logout/", { method: "POST", body: { refresh } }).catch(() => {});
    }
    await tokens.clear();
    setUser(null);
  }, []);

  const refresh = useCallback(async () => {
    setUser(await api<User>("/api/v1/auth/me/"));
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}
