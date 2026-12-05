import { create } from "zustand";

import { ApiError, apiFetch, refreshSession } from "../lib/api";
import { tokenStore } from "../lib/token";
import type { RegisterPayload, TokenResponse, User } from "../types/api";

type AuthStatus = "loading" | "authenticated" | "anonymous";

let bootstrapStarted = false;

interface AuthState {
  status: AuthStatus;
  user: User | null;
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: User) => void;
}

function messageOf(error: unknown): string {
  if (error instanceof ApiError) {
    return error.detail;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Неизвестная ошибка";
}

export const useAuthStore = create<AuthState>((set) => ({
  status: "loading",
  user: null,

  bootstrap: async () => {
    if (bootstrapStarted) {
      return;
    }
    bootstrapStarted = true;
    try {
      const data = await refreshSession();
      if (data) {
        set({ status: "authenticated", user: data.user });
      } else {
        set({ status: "anonymous", user: null });
      }
    } catch {
      set({ status: "anonymous", user: null });
    }
  },

  login: async (email, password) => {
    try {
      const data = await apiFetch<TokenResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      tokenStore.set(data.access_token);
      set({ status: "authenticated", user: data.user });
    } catch (error) {
      throw new Error(messageOf(error));
    }
  },

  register: async (payload) => {
    try {
      const data = await apiFetch<TokenResponse>("/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      tokenStore.set(data.access_token);
      set({ status: "authenticated", user: data.user });
    } catch (error) {
      throw new Error(messageOf(error));
    }
  },

  logout: async () => {
    try {
      await apiFetch<void>("/auth/logout", { method: "POST" });
    } catch {
      // Сессия всё равно очищается на клиенте.
    }
    tokenStore.set(null);
    set({ status: "anonymous", user: null });
  },

  setUser: (user) => set({ user }),
}));
