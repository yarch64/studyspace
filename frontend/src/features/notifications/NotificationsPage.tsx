import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AtSign,
  Bell,
  CheckCheck,
  MessageSquare,
  Reply,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button, Spinner } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { toast } from "../../stores/toast";
import type { NotificationItem } from "../../types/api";
import {
  deleteNotification,
  listNotifications,
  markNotificationsRead,
} from "./api";

const TYPE_LABELS: Record<string, string> = {
  discussion_reply: "Ответ в вашей дискуссии",
  argument_reply: "Ответ на ваш аргумент",
  argument_vote: "Голос за ваш аргумент",
  mention: "Упоминание",
};

const TYPE_ICONS: Record<string, typeof Bell> = {
  discussion_reply: MessageSquare,
  argument_reply: Reply,
  argument_vote: ThumbsUp,
  mention: AtSign,
};

function payloadString(payload: Record<string, unknown>, key: string): string {
  const value = payload[key];
  return typeof value === "string" ? value : "";
}

function payloadNumber(
  payload: Record<string, unknown>,
  key: string,
): number | null {
  const value = payload[key];
  return typeof value === "number" ? value : null;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const notificationsQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: () => listNotifications(false),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
    queryClient.invalidateQueries({ queryKey: ["notifications-unread"] });
  };

  const markAll = async () => {
    try {
      const result = await markNotificationsRead();
      toast.success(`Прочитано уведомлений: ${result.updated}`);
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось обновить");
    }
  };

  const openNotification = async (item: NotificationItem) => {
    const discussionId = payloadNumber(item.payload, "discussion_id");
    if (!item.is_read) {
      try {
        await markNotificationsRead([item.id]);
        refresh();
      } catch {
        // Переход важнее отметки; ошибку покажем только при удалении.
      }
    }
    if (discussionId) {
      navigate(`/app/discussions/${discussionId}`);
    }
  };

  const remove = async (item: NotificationItem) => {
    try {
      await deleteNotification(item.id);
      toast.info("Уведомление удалено");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось удалить");
    }
  };

  const unread = (notificationsQuery.data ?? []).filter((item) => !item.is_read).length;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Bell className="h-5 w-5 text-accent" />
            Уведомления
          </h1>
          <p className="mt-1 text-sm text-muted">
            Ответы, голоса и упоминания. Непрочитанных: {unread}.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={<CheckCheck className="h-4 w-4" />}
          disabled={unread === 0}
          onClick={markAll}
        >
          Прочитать все
        </Button>
      </header>

      {notificationsQuery.isLoading ? (
        <div className="flex min-h-[40vh] items-center justify-center text-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : notificationsQuery.isError ? (
        <EmptyState
          title="Не удалось загрузить уведомления"
          description={
            notificationsQuery.error instanceof Error
              ? notificationsQuery.error.message
              : "Проверьте соединение с сервером."
          }
          action={
            <Button variant="secondary" onClick={() => notificationsQuery.refetch()}>
              Повторить
            </Button>
          }
        />
      ) : notificationsQuery.data && notificationsQuery.data.length > 0 ? (
        <div className="flex flex-col gap-2">
          {notificationsQuery.data.map((item) => {
            const Icon = TYPE_ICONS[item.type] ?? Bell;
            const actor = payloadString(item.payload, "actor_username");
            const preview = payloadString(item.payload, "preview");
            return (
              <div
                key={item.id}
                className={`flex items-start gap-3 rounded-xl border p-3 shadow-card ${
                  item.is_read
                    ? "border-border bg-card"
                    : "border-accent/40 bg-accent-soft/40"
                }`}
              >
                <button
                  type="button"
                  onClick={() => openNotification(item)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                  <div className="rounded-lg bg-card p-2 text-accent">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {TYPE_LABELS[item.type] ?? item.type}
                      {actor ? ` · @${actor}` : ""}
                    </p>
                    {preview ? (
                      <p className="mt-0.5 text-xs text-muted line-clamp-2">
                        {preview}
                      </p>
                    ) : null}
                    <p className="mt-1 text-[11px] text-muted">
                      {formatDate(item.created_at)}
                    </p>
                  </div>
                  {!item.is_read ? (
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent" />
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={() => remove(item)}
                  className="rounded-md p-1.5 text-muted transition-colors hover:text-danger"
                  aria-label="Удалить уведомление"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="Уведомлений нет"
          description="Здесь появятся ответы на ваши аргументы, голоса и упоминания."
        />
      )}
    </div>
  );
}
