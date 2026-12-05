import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Copy,
  LogOut,
  Lock,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Button, Spinner } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { Input } from "../../components/ui/Input";
import { ApiError } from "../../lib/api";
import { useAuthStore } from "../../stores/auth";
import { toast } from "../../stores/toast";
import type { MemberStatus } from "../../types/api";
import { deleteRoom, getRoom, joinRoom, leaveRoom } from "./api";
import {
  CATEGORY_LABELS,
  ROLE_LABELS,
  STATUS_COLORS,
  STATUS_LABELS,
} from "./constants";
import { MembersPanel } from "./MembersPanel";
import { RoomTimerCard } from "./RoomTimerCard";
import { useRoomSocket } from "./useRoomSocket";

function PrivateRoomGate({
  roomId,
  onJoined,
}: {
  roomId: number;
  onJoined: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await joinRoom(roomId, code.trim());
      toast.success("Вы присоединились к комнате");
      onJoined();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.detail : "Не удалось войти в комнату",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
        <div className="mb-4 flex items-center gap-3">
          <div className="rounded-xl bg-accent-soft p-2 text-accent">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold">Приватная комната</h1>
            <p className="text-sm text-muted">Введите код приглашения от владельца.</p>
          </div>
        </div>
        <form className="flex flex-col gap-3" onSubmit={submit}>
          <Input
            label="Код приглашения"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Например: Xk3_pQ7a"
            autoFocus
          />
          {error ? (
            <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <Button type="submit" loading={busy} className="w-full">
            Войти
          </Button>
        </form>
        <Link
          to="/app/rooms"
          className="mt-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"
        >
          <ArrowLeft className="h-4 w-4" /> Все комнаты
        </Link>
      </div>
    </div>
  );
}

export function RoomPage() {
  const params = useParams();
  const roomId = Number(params.roomId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const [joining, setJoining] = useState(false);

  const validId = Number.isInteger(roomId) && roomId > 0;
  const roomQuery = useQuery({
    queryKey: ["room", roomId],
    queryFn: () => getRoom(roomId),
    enabled: validId,
    retry: false,
  });

  const isMember = Boolean(roomQuery.data?.my_role);
  const socket = useRoomSocket(roomId, validId && isMember);

  const refreshRoom = () => {
    queryClient.invalidateQueries({ queryKey: ["room", roomId] });
    queryClient.invalidateQueries({ queryKey: ["rooms"] });
  };

  if (!validId) {
    return <EmptyState title="Некорректная комната" description="Проверьте ссылку." />;
  }

  if (roomQuery.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (roomQuery.isError) {
    if (roomQuery.error instanceof ApiError && roomQuery.error.status === 403) {
      return <PrivateRoomGate roomId={roomId} onJoined={refreshRoom} />;
    }
    return (
      <EmptyState
        title="Не удалось открыть комнату"
        description={
          roomQuery.error instanceof Error
            ? roomQuery.error.message
            : "Проверьте соединение с сервером."
        }
        action={
          <Button variant="secondary" onClick={() => roomQuery.refetch()}>
            Повторить
          </Button>
        }
      />
    );
  }

  const room = roomQuery.data;
  if (!room) {
    return <EmptyState title="Комната не найдена" />;
  }

  const members = socket.members.length > 0 ? socket.members : room.members;
  const timer = socket.timer ?? room.timer;
  const myMember = members.find((member) => member.user_id === currentUser?.id);
  const myStatus: MemberStatus = myMember?.status ?? "studying";
  const canManage = room.my_role === "owner" || room.my_role === "moderator";

  const sendTimerAction = (message: Record<string, unknown>) => {
    if (!socket.send(message)) {
      toast.error("Нет соединения с комнатой");
    }
  };

  const changeStatus = (status: MemberStatus) => {
    if (!socket.send({ type: "status", status })) {
      toast.error("Нет соединения с комнатой");
    }
  };

  const copyInvite = async () => {
    if (!room.invite_code) return;
    try {
      await navigator.clipboard.writeText(room.invite_code);
      toast.success("Код приглашения скопирован");
    } catch {
      toast.error("Не удалось скопировать код");
    }
  };

  const handleLeave = async () => {
    if (!window.confirm("Выйти из комнаты?")) return;
    try {
      await leaveRoom(roomId);
      toast.info("Вы вышли из комнаты");
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      navigate("/app/rooms");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось выйти");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Удалить комнату? Действие необратимо.")) return;
    try {
      await deleteRoom(roomId);
      toast.success("Комната удалена");
      queryClient.invalidateQueries({ queryKey: ["rooms"] });
      navigate("/app/rooms");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось удалить");
    }
  };

  const handleJoin = async () => {
    setJoining(true);
    try {
      await joinRoom(roomId);
      toast.success("Вы присоединились к комнате");
      refreshRoom();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось присоединиться");
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/app/rooms"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="h-4 w-4" /> Все комнаты
      </Link>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold leading-tight">{room.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-md bg-accent-soft px-2 py-0.5 font-medium text-accent">
              {CATEGORY_LABELS[room.category]}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-muted">
              {room.visibility === "private" ? (
                <Lock className="h-3 w-3" />
              ) : null}
              {room.visibility === "private" ? "Приватная" : "Публичная"}
            </span>
            <span className="inline-flex items-center gap-1 text-muted">
              <Users className="h-3.5 w-3.5" />
              {members.length}/{room.max_members}
            </span>
            <span className="text-muted">владелец @{room.owner_username}</span>
            {room.my_role ? (
              <span className="rounded-md border border-border px-2 py-0.5 text-muted">
                {ROLE_LABELS[room.my_role]}
              </span>
            ) : null}
          </div>
          {room.description ? (
            <p className="mt-2 max-w-2xl text-sm text-muted">{room.description}</p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isMember ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${
                socket.connected
                  ? "border-success/40 text-success"
                  : "border-amber-400/40 text-amber-400"
              }`}
            >
              {socket.connected ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              {socket.connected ? "Синхронизировано" : "Переподключение…"}
            </span>
          ) : (
            <Button loading={joining} onClick={handleJoin}>
              Присоединиться
            </Button>
          )}

          {room.my_role === "owner" ? (
            <Button
              variant="secondary"
              size="sm"
              icon={<Trash2 className="h-4 w-4" />}
              onClick={handleDelete}
            >
              Удалить
            </Button>
          ) : isMember ? (
            <Button
              variant="secondary"
              size="sm"
              icon={<LogOut className="h-4 w-4" />}
              onClick={handleLeave}
            >
              Выйти
            </Button>
          ) : null}
        </div>
      </header>

      {room.invite_code && isMember ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm">
          <span className="text-muted">Код приглашения:</span>
          <code className="rounded-md bg-card px-2 py-1 font-mono text-sm">
            {room.invite_code}
          </code>
          <button
            type="button"
            onClick={copyInvite}
            className="inline-flex items-center gap-1.5 text-xs text-accent hover:underline"
          >
            <Copy className="h-3.5 w-3.5" /> Скопировать
          </button>
        </div>
      ) : null}

      {!isMember ? (
        <div className="rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">
          Вы просматриваете публичную комнату. Присоединитесь, чтобы видеть общий таймер
          и отмечать статус.
        </div>
      ) : null}

      {socket.error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {socket.error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="flex flex-col gap-4">
          {timer ? (
            <RoomTimerCard
              timer={timer}
              canManage={canManage}
              connected={socket.connected}
              onAction={sendTimerAction}
            />
          ) : null}

          {isMember ? (
            <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
              <h2 className="mb-3 text-base font-semibold">Мой статус</h2>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(STATUS_LABELS) as MemberStatus[]).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => changeStatus(status)}
                    disabled={!socket.connected}
                    className={
                      status === myStatus
                        ? "inline-flex items-center gap-2 rounded-xl border border-accent bg-accent-soft px-3 py-2 text-sm font-medium text-accent disabled:opacity-60"
                        : "inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-muted transition-colors hover:text-fg disabled:opacity-60"
                    }
                  >
                    <span className={`h-2 w-2 rounded-full ${STATUS_COLORS[status]}`} />
                    {STATUS_LABELS[status]}
                    {status === myStatus ? <Check className="h-3.5 w-3.5" /> : null}
                  </button>
                ))}
              </div>
              {!socket.connected ? (
                <p className="mt-2 text-xs text-muted">
                  Статус можно менять после восстановления соединения.
                </p>
              ) : null}
            </section>
          ) : null}
        </div>

        <MembersPanel members={members} />
      </div>
    </div>
  );
}
