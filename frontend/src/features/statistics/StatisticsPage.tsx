import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarDays,
  Clock3,
  DoorOpen,
  FileText,
  MessageCircle,
  Timer,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { Button, Spinner } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/EmptyState";
import { CATEGORY_LABELS } from "../rooms/constants";
import { getActivity, getCategories, getSessions, getStatsOverview } from "./api";

function formatDuration(seconds: number | null): string {
  const total = Math.max(0, Math.round(seconds ?? 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.round((total % 3600) / 60);
  if (hours > 0 && minutes > 0) return `${hours} ч ${minutes} мин`;
  if (hours > 0) return `${hours} ч`;
  return `${minutes} мин`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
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

export function StatisticsPage() {
  const navigate = useNavigate();
  const overviewQuery = useQuery({
    queryKey: ["stats-overview"],
    queryFn: getStatsOverview,
  });
  const activityQuery = useQuery({
    queryKey: ["stats-activity", 14],
    queryFn: () => getActivity(14),
  });
  const categoriesQuery = useQuery({
    queryKey: ["stats-categories"],
    queryFn: getCategories,
  });
  const sessionsQuery = useQuery({
    queryKey: ["stats-sessions"],
    queryFn: () => getSessions(50),
  });

  if (overviewQuery.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (overviewQuery.isError || !overviewQuery.data) {
    return (
      <EmptyState
        title="Не удалось загрузить статистику"
        description={
          overviewQuery.error instanceof Error
            ? overviewQuery.error.message
            : "Проверьте соединение с сервером."
        }
        action={
          <Button variant="secondary" onClick={() => overviewQuery.refetch()}>
            Повторить
          </Button>
        }
      />
    );
  }

  const overview = overviewQuery.data;
  const activity = activityQuery.data ?? [];
  const maxActivity = Math.max(...activity.map((point) => point.seconds), 1);
  const activityTotal = activity.reduce((sum, point) => sum + point.seconds, 0);
  const categories = categoriesQuery.data ?? [];
  const maxCategory = Math.max(...categories.map((item) => item.seconds), 1);

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <BarChart3 className="h-5 w-5 text-accent" />
          Статистика
        </h1>
        <p className="mt-1 text-sm text-muted">
          Учитываются только реальные учебные сессии в комнатах.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Clock3}
          label="Всего"
          value={formatDuration(overview.total_seconds)}
          hint={`${overview.sessions_count} сессий`}
        />
        <StatCard
          icon={CalendarDays}
          label="Сегодня"
          value={formatDuration(overview.today_seconds)}
        />
        <StatCard
          icon={Activity}
          label="За неделю"
          value={formatDuration(overview.week_seconds)}
          hint={`${overview.sessions_week} сессий`}
        />
        <StatCard
          icon={Timer}
          label="За месяц"
          value={formatDuration(overview.month_seconds)}
        />
        <StatCard
          icon={Timer}
          label="Средняя сессия"
          value={formatDuration(overview.average_seconds)}
        />
        <StatCard
          icon={DoorOpen}
          label="Посещено комнат"
          value={String(overview.rooms_visited)}
        />
        <StatCard
          icon={BookOpen}
          label="Заметок"
          value={String(overview.notes_count)}
        />
        <StatCard
          icon={MessageCircle}
          label="Дискуссий"
          value={String(overview.discussions_count)}
          hint={`${overview.documents_count} документов`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader
            title="Активность за 14 дней"
            subtitle="Учебное время по дням"
            action={
              <span className="rounded-lg bg-accent-soft px-2 py-1 text-xs font-medium text-accent">
                {formatDuration(activityTotal)}
              </span>
            }
          />
          {activityTotal === 0 ? (
            <EmptyState
              icon={<Activity className="h-6 w-6" />}
              title="Пока нет учебных сессий"
              description="Зайдите в комнату и запустите общий Pomodoro — время появится здесь."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate("/app/rooms")}
                >
                  Перейти в комнаты
                </Button>
              }
            />
          ) : (
            <div className="flex h-48 items-end gap-1.5">
              {activity.map((point) => {
                const date = new Date(`${point.day}T00:00:00`);
                return (
                  <div
                    key={point.day}
                    className="flex flex-1 flex-col items-center gap-1"
                    title={`${point.day}: ${formatDuration(point.seconds)}`}
                  >
                    <div className="flex h-36 w-full items-end">
                      <div
                        className="w-full rounded-t-md bg-accent/80"
                        style={{
                          height: `${Math.max((point.seconds / maxActivity) * 100, 3)}%`,
                        }}
                      />
                    </div>
                    <span className="text-[9px] text-muted">
                      {date.getDate()}.{String(date.getMonth() + 1).padStart(2, "0")}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="По категориям" subtitle="Распределение времени" />
          {categories.length === 0 ? (
            <EmptyState title="Нет данных" description="Пока нет завершённых сессий." />
          ) : (
            <ul className="flex flex-col gap-3">
              {categories.map((item) => (
                <li key={item.category}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span>{CATEGORY_LABELS[item.category]}</span>
                    <span className="text-muted">{formatDuration(item.seconds)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${(item.seconds / maxCategory) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="История сессий" subtitle="Последние 50 учебных занятий" />
        {sessionsQuery.isLoading ? (
          <div className="flex justify-center py-6 text-muted">
            <Spinner className="h-5 w-5" />
          </div>
        ) : sessionsQuery.data && sessionsQuery.data.length > 0 ? (
          <div className="flex flex-col divide-y divide-border">
            {sessionsQuery.data.map((session) => (
              <Link
                key={session.id}
                to={`/app/rooms/${session.room_id}`}
                className="flex flex-wrap items-center gap-2 py-2.5 text-sm transition-colors hover:bg-surface/60"
              >
                <DoorOpen className="h-4 w-4 shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {session.room_title}
                </span>
                <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] text-accent">
                  {CATEGORY_LABELS[session.category]}
                </span>
                <span className="text-xs text-muted">
                  {formatDate(session.started_at)}
                </span>
                <span className="w-20 text-right text-xs font-medium">
                  {session.ended_at
                    ? formatDuration(session.duration_seconds)
                    : "сейчас"}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="Сессий пока нет"
            description="Учебные сессии появятся после занятий в комнатах."
          />
        )}
      </Card>
    </div>
  );
}
