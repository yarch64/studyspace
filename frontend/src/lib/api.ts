import { tokenStore } from "./token";
import type { TokenResponse } from "../types/api";

const API_BASE = import.meta.env.VITE_API_URL ?? "/api/v1";

export function resolveWebSocketUrl(roomId: number): string {
  const explicit = import.meta.env.VITE_WS_URL as string | undefined;
  if (explicit) {
    return `${explicit.replace(/\/$/, "")}/ws/rooms/${roomId}`;
  }
  if (/^https?:\/\//i.test(API_BASE)) {
    const url = new URL(API_BASE);
    const protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const path = url.pathname.replace(/\/$/, "");
    return `${protocol}//${url.host}${path}/ws/rooms/${roomId}`;
  }
  const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${window.location.host}/api/v1/ws/rooms/${roomId}`;
}

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

async function parseError(response: Response): Promise<ApiError> {
  let detail = `Ошибка запроса (${response.status})`;
  try {
    const body = await response.json();
    if (typeof body.detail === "string") {
      detail = body.detail;
    } else if (Array.isArray(body.detail) && body.detail.length > 0) {
      detail = body.detail[0]?.msg ?? detail;
    }
  } catch {
    // Тело ответа не JSON — оставляем общий текст.
  }
  return new ApiError(response.status, detail);
}

export async function refreshSession(): Promise<TokenResponse | null> {
  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) {
    tokenStore.set(null);
    return null;
  }
  const data = (await response.json()) as TokenResponse;
  tokenStore.set(data.access_token);
  return data;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  allowRetry = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const token = tokenStore.get();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  if (response.status === 401 && allowRetry && !path.startsWith("/auth/")) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return apiFetch<T>(path, options, false);
    }
  }

  if (!response.ok) {
    throw await parseError(response);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}
