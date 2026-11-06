/**
 * PhotoSathi API client for the mobile app (D-032).
 *
 * The app uses the same Django API as the website (D-001). Unlike the
 * website, it can't rely on browser cookies, so it uses the app route of
 * D-029: tokens from `/auth/token/` sent as `Authorization: Bearer ...`.
 * Tokens are kept in the phone's encrypted storage (Keychain/Keystore via
 * expo-secure-store), never in plain storage.
 */
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Where the API is. Set EXPO_PUBLIC_API_URL to your computer's LAN address
 * (e.g. http://192.168.1.20:8000) to use a real phone. Defaults: the
 * Android emulator reaches the computer at 10.0.2.2; iOS simulator and
 * web preview use localhost.
 */
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === "android" ? "http://10.0.2.2:8000" : "http://localhost:8000");

const ACCESS = "photosathi.access";
const REFRESH = "photosathi.refresh";

/**
 * Encrypted token storage. SecureStore isn't available in the web preview,
 * so there (development only) the tokens live in memory.
 */
const memory = new Map<string, string>();
const store = {
  get: (key: string) =>
    Platform.OS === "web" ? Promise.resolve(memory.get(key) ?? null) : SecureStore.getItemAsync(key),
  set: (key: string, value: string) =>
    Platform.OS === "web"
      ? Promise.resolve(void memory.set(key, value))
      : SecureStore.setItemAsync(key, value),
  remove: (key: string) =>
    Platform.OS === "web" ? Promise.resolve(void memory.delete(key)) : SecureStore.deleteItemAsync(key),
};

export const tokens = {
  access: () => store.get(ACCESS),
  async save(access: string, refresh?: string) {
    await store.set(ACCESS, access);
    if (refresh) await store.set(REFRESH, refresh);
  },
  /** The stored refresh token, e.g. to revoke it on logout. */
  refresh: () => store.get(REFRESH),
  async clear() {
    await store.remove(ACCESS);
    await store.remove(REFRESH);
  },
};

/** An error response from the API, with the parsed JSON body. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public data: unknown,
  ) {
    super(errorText(data) || `Request failed (${status})`);
  }
}

/** Turn a DRF error body into one readable sentence. */
export function errorText(data: unknown): string {
  if (!data) return "";
  if (typeof data === "string") return data;
  if (Array.isArray(data)) return data.map(errorText).join(" ");
  if (typeof data === "object") {
    return Object.entries(data as Record<string, unknown>)
      .map(([field, value]) => {
        const text = errorText(value);
        return field === "detail" || field === "non_field_errors" ? text : `${field}: ${text}`;
      })
      .join(" ");
  }
  return String(data);
}

/** Split a DRF error into per-field messages; general ones go under `form`. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) {
    return { form: "We couldn't reach PhotoSathi. Check your connection and try again." };
  }
  const data = error.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { form: errorText(data) || error.message };
  }
  const result: Record<string, string> = {};
  for (const [field, value] of Object.entries(data as Record<string, unknown>)) {
    result[field === "detail" || field === "non_field_errors" ? "form" : field] = errorText(value);
  }
  return result;
}

/** Turn `/media/x.webp` into a full URL the phone can load. */
export function mediaUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return path.startsWith("http") ? path : `${API_URL}${path}`;
}

/** Swap the refresh token for a new access token. False if signed out. */
async function refreshAccess(): Promise<boolean> {
  const refresh = await store.get(REFRESH);
  if (!refresh) return false;
  const response = await fetch(`${API_URL}/api/v1/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
    credentials: "omit",
  });
  if (!response.ok) {
    await tokens.clear();
    return false;
  }
  // The API rotates refresh tokens (D-051): keep the new one, as the old
  // one no longer works.
  const data = (await response.json()) as { access: string; refresh?: string };
  await tokens.save(data.access, data.refresh);
  return true;
}

interface RequestOptions {
  method?: string;
  /** A plain object is sent as JSON; FormData is sent as multipart (uploads). */
  body?: unknown;
}

/**
 * Call the API and return the parsed JSON. Refreshes the access token once
 * on a 401 and retries.
 *
 * @throws ApiError on any non-2xx response.
 */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const send = async (): Promise<Response> => {
    const headers: Record<string, string> = { Accept: "application/json" };
    const access = await tokens.access();
    if (access) headers.Authorization = `Bearer ${access}`;
    let body: BodyInit | undefined;
    if (options.body instanceof FormData) {
      body = options.body;
    } else if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.body);
    }
    // Never send cookies: the app authenticates with the Bearer header only,
    // so the website's cookie and CSRF rules (D-029) never apply to it.
    return fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      body,
      credentials: "omit",
    });
  };

  let response = await send();
  if (response.status === 401 && (await refreshAccess())) response = await send();
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, data);
  return data as T;
}

/** A fresh access token for the chat WebSocket (`?token=`), or null. */
export async function freshAccessToken(): Promise<string | null> {
  try {
    await api("/api/v1/auth/me/");
  } catch {
    return null;
  }
  return tokens.access();
}

/**
 * How long to wait before reconnect number `attempt` (0-based), in ms
 * (D-076): 1 s, 2 s, 4 s ... up to 30 s, each with up to a third added at
 * random. A fixed 3 s retry had every open app hammer a restarting server
 * at the same moment; growing, spread-out waits let it come back.
 */
export function reconnectDelay(attempt: number): number {
  const base = Math.min(30_000, 1000 * 2 ** attempt);
  return base + Math.random() * (base / 3);
}
