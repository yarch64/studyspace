import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  BookOpen,
  BrainCircuit,
  DoorOpen,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Network,
  Search,
  Sun,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";

import { apiFetch } from "../../lib/api";
import { cn } from "../../lib/cn";
import { useAuthStore } from "../../stores/auth";
import { toast } from "../../stores/toast";
import { useThemeStore } from "../../stores/theme";

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  disabled?: boolean;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/app", label: "Дашборд", icon: LayoutDashboard, end: true },
  { to: "/app/rooms", label: "Учебные комнаты", icon: Users },
  { to: "/app/notes", label: "База знаний", icon: BookOpen, end: true },
  { to: "/app/notes/graph", label: "Граф знаний", icon: Network },
  { to: "/app/discussions", label: "Дискуссии", icon: MessageSquare },
  { to: "/app/ai", label: "AI-конспекты", icon: BrainCircuit },
  { to: "/app/search", label: "Поиск", icon: Search },
  { to: "/app/statistics", label: "Статистика", icon: BarChart3 },
  { to: "/app/notifications", label: "Уведомления", icon: Bell, end: true },
  { to: "/app/profile", label: "Профиль", icon: UserRound },
];

export function AppShell() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const theme = useThemeStore((state) => state.theme);
  const toggleTheme = useThemeStore((state) => state.toggle);
  const unreadQuery = useQuery({
    queryKey: ["notifications-unread"],
    queryFn: () => apiFetch<{ count: number }>("/notifications/unread-count"),
    refetchInterval: 30000,
  });
  const unreadCount = unreadQuery.data?.count ?? 0;

  const handleLogout = async () => {
    await logout();
    toast.info("Вы вышли из аккаунта");
  };

  const sidebar = (
    <div className="flex h-full flex-col gap-6 p-4">
      <div className="flex items-center gap-2 px-2">
        <GraduationCap className="h-6 w-6 text-accent" />
        <span className="text-sm font-semibold tracking-wide">STUDYSPACE</span>
      </div>

      <nav className="flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map((item) =>
          item.disabled ? (
            <div
              key={item.to}
              title="Раздел в разработке — появится на следующем этапе"
              className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted/50"
            >
              <item.icon className="h-4 w-4" />
              <span>{item.label}</span>
              <span className="ml-auto rounded-md bg-card px-1.5 py-0.5 text-[10px] uppercase tracking-wide">
                скоро
              </span>
            </div>
          ) : (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end ?? false}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                  isActive
                    ? "bg-accent-soft text-accent"
                    : "text-muted hover:bg-card hover:text-fg",
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
              {item.to === "/app/notifications" && unreadCount > 0 ? (
                <span className="ml-auto rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              ) : null}
            </NavLink>
          ),
        )}
      </nav>

      <div className="flex flex-col gap-1 border-t border-border pt-3">
        <div className="flex items-center gap-2.5 px-3 py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
            {user?.username.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">@{user?.username}</p>
            <p className="truncate text-xs text-muted">{user?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted transition-colors hover:bg-card hover:text-fg"
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {theme === "dark" ? "Светлая тема" : "Тёмная тема"}
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted transition-colors hover:bg-card hover:text-danger"
        >
          <LogOut className="h-4 w-4" />
          Выйти
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-bg">
      <aside className="hidden w-64 shrink-0 border-r border-border bg-surface lg:block">
        {sidebar}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label="Закрыть меню"
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute left-0 top-0 h-full w-72 border-r border-border bg-surface">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-muted hover:text-fg"
              aria-label="Закрыть"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-3 border-b border-border bg-surface px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-1.5 text-muted hover:text-fg"
            aria-label="Открыть меню"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="flex items-center gap-2 text-sm font-semibold">
            <DoorOpen className="h-4 w-4 text-accent" />
            STUDYSPACE
          </span>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
