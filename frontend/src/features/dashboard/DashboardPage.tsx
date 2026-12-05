import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BookOpen,
  CalendarDays,
  Clock3,
  DoorOpen,
  FileText,
  Play,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button, Spinner } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { apiFetch } from "../../lib/api";
import { cn } from "../../lib/cn";
import type { DashboardOverview } from "../../types/api";

const WEEKDAYS = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];

const ACTIVITY_LABELS: Record<string, string> = {
  user_registered: "Регистрация в STUDYSPACE",
  user_logged_in: "Вход в аккаунт",
  note_created: "Создана заметка",
  discussion_created: "Создана дискуссия",
};

function formatMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} мин`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} ч` : `${hours} ч ${rest} мин`;
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return "Доброй ночи";
  if (hour < 12) return "Доброе утро";
  if (hour < 18) return "Добрый день";
  return "Добрый вечер";
}

function formatDate(): string {
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Clock3;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card className="flex items-start gap-3 p-4">
      <div className="rounded-xl bg-accent-soft p-2 text-accent">
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        <p className="mt-0.5 text-xl font-semibold">{value}</p>
        {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
      </div>
    </Card>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => apiFetch<DashboardOverview>("/dashboard/overview"),
  });

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <EmptyState
        title="Не удалось загрузить дашборд"
        description={error instanceof Error ? error.message : "Проверьте соединение с сервером."}
      />
    );
  }

  const totalMinutes = data.activity.reduce((sum, day) => sum + day.minutes, 0);
  const maxMinutes = Math.max(...data.activity.map((day) => day.minutes), 1);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm capitalize text-muted">{formatDate()}</p>
          <h1 className="mt-1 text-2xl font-semibold">
            {greeting()}, @{data.user.username}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate("/app/rooms?create=1")}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm text-muted transition-colors hover:text-fg"
          >
            <DoorOpen className="h-4 w-4" />
            Создать комнату
          </button>
          <button
            type="button"
            onClick={() => navigate("/app/notes?new=1")}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm text-muted transition-colors hover:text-fg"
          >
            <Plus className="h-4 w-4" />
            Создать заметку
          </button>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Clock3}
          label="Учебное время за неделю"
          value={formatMinutes(data.stats.study_minutes_week)}
        />
        <StatCard
          icon={CalendarDays}
          label="Сессии за неделю"
          value={String(data.stats.sessions_week)}
        />
        <StatCard icon={BookOpen} label="Заметок" value={String(data.stats.notes_count)} />
        <StatCard icon={Users} label="Посещено комнат" value={String(data.stats.rooms_count)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            title="Активность за 7 дней"
            subtitle="Учебные минуты по дням"
            action={
              <span className="rounded-lg bg-accent-soft px-2 py-1 text-xs font-medium text-accent">
                {formatMinutes(totalMinutes)}
              </span>
            }
          />
          {totalMinutes === 0 ? (
            <EmptyState
              icon={<Activity className="h-6 w-6" />}
              title="Пока нет учебных сессий"
              description="Время появится здесь после занятий в учебных комнатах."
            />
          ) : (
            <div className="flex h-44 items-end gap-2">
              {data.activity.map((day) => {
                const date = new Date(`${day.day}T00:00:00`);
                return (
                  <div key={day.day} className="flex flex-1 flex-col items-center gap-2">
                    <div className="flex h-32 w-full items-end">
                      <div
                        className="w-full rounded-t-lg bg-accent/80"
                        style={{ height: `${Math.max((day.minutes / maxMinutes) * 100, 4)}%` }}
                        title={`${day.minutes} мин`}
                      />
                    </div>
                    <span className="text-[11px] text-muted">{WEEKDAYS[date.getDay()]}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Недавняя активность" subtitle="Последние действия в аккаунте" />
          {data.recent_activity.length === 0 ? (
            <EmptyState title="Событий пока нет" description="Здесь появятся ваши действия." />
          ) : (
            <ul className="flex flex-col gap-2.5">
              {data.recent_activity.map((item, index) => (
                <li key={`${item.created_at}-${index}`} className="flex items-center gap-2.5 text-sm">
                  <span className={cn("h-1.5 w-1.5 rounded-full bg-accent")} />
                  <span className="flex-1">
                    {ACTIVITY_LABELS[item.activity_type] ?? item.activity_type}
                  </span>
                  <time className="text-xs text-muted">
                    {new Intl.DateTimeFormat("ru-RU", {
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(item.created_at))}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Последние заметки" subtitle="Недавно открытые материалы" />
          {data.recent_notes.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-6 w-6" />}
              title="Заметок пока нет"
              description="Создайте первую заметку — она сохраняется автоматически."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate("/app/notes?new=1")}
                >
                  Создать заметку
                </Button>
              }
            />
          ) : (
            <ul className="flex flex-col gap-1">
              {data.recent_notes.map((note) => (
                <li key={note.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/app/notes/${note.id}`)}
                    className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm transition-colors hover:bg-surface"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate">{note.title}</span>
                    <span className="shrink-0 text-[11px] text-muted">
                      {note.visibility === "public" ? "публичная" : "приватная"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Ваши комнаты" subtitle="Последние учебные пространства" />
          {data.active_rooms.length === 0 ? (
            <EmptyState
              icon={<Play className="h-6 w-6" />}
              title="Комнат пока нет"
              description="Создайте комнату и учитесь вместе с общим Pomodoro."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate("/app/rooms?create=1")}
                >
                  Создать комнату
                </Button>
              }
            />
          ) : (
            <ul className="flex flex-col gap-1">
              {data.active_rooms.map((room) => (
                <li key={room.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/app/rooms/${room.id}`)}
                    className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm transition-colors hover:bg-surface"
                  >
                    <DoorOpen className="h-4 w-4 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate">{room.title}</span>
                    <span className="shrink-0 text-[11px] text-muted">
                      {room.members_count} уч.
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
