import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DoorOpen,
  Globe2,
  KeyRound,
  Lock,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { ApiError } from "../../lib/api";
import { toast } from "../../stores/toast";
import type {
  CreateRoomPayload,
  RoomCategory,
  RoomDetail,
  RoomListItem,
} from "../../types/api";
import { createRoom, joinByCode, listRooms } from "./api";
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  ROLE_LABELS,
} from "./constants";

function RoomCard({ room, onOpen }: { room: RoomListItem; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex min-h-[168px] flex-col gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-card transition-colors hover:border-accent/50"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-semibold leading-snug line-clamp-2">{room.title}</h3>
        {room.visibility === "private" ? (
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-label="Приватная" />
        ) : (
          <Globe2 className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-label="Публичная" />
        )}
      </div>
      <p className="text-sm text-muted line-clamp-2">
        {room.description ?? "Без описания"}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-md bg-accent-soft px-2 py-0.5 font-medium text-accent">
          {CATEGORY_LABELS[room.category]}
        </span>
        <span className="inline-flex items-center gap-1 text-muted">
          <Users className="h-3.5 w-3.5" />
          {room.members_count}/{room.max_members}
        </span>
        <span className="truncate text-muted">@{room.owner_username}</span>
        {room.my_role ? (
          <span className="ml-auto rounded-md border border-border px-2 py-0.5 text-muted">
            {ROLE_LABELS[room.my_role]}
          </span>
        ) : null}
      </div>
    </button>
  );
}

function CreateRoomForm({
  onSuccess,
  onCancel,
}: {
  onSuccess: (room: RoomDetail) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<CreateRoomPayload>({
    title: "",
    description: "",
    category: "programming",
    visibility: "public",
    max_members: 10,
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (form.title.trim().length < 3) {
      setError("Название — минимум 3 символа");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const room = await createRoom({
        ...form,
        title: form.title.trim(),
        description: form.description?.trim() || null,
      });
      toast.success("Комната создана");
      onSuccess(room);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось создать комнату");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <Input
        label="Название"
        value={form.title}
        onChange={(e) => setForm({ ...form, title: e.target.value })}
        placeholder="Подготовка к олимпиаде по алгоритмам"
        maxLength={120}
      />
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Описание</span>
        <textarea
          value={form.description ?? ""}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          rows={3}
          maxLength={1000}
          placeholder="Что изучаете и для кого комната"
          className="w-full resize-none rounded-xl border border-border bg-surface px-3 py-2 text-fg outline-none transition-colors placeholder:text-muted/70 focus:border-accent"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Категория</span>
          <select
            value={form.category}
            onChange={(e) =>
              setForm({ ...form, category: e.target.value as RoomCategory })
            }
            className="h-10 rounded-xl border border-border bg-surface px-3 text-fg outline-none focus:border-accent"
          >
            {CATEGORY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium">Доступ</span>
          <select
            value={form.visibility}
            onChange={(e) =>
              setForm({ ...form, visibility: e.target.value as "public" | "private" })
            }
            className="h-10 rounded-xl border border-border bg-surface px-3 text-fg outline-none focus:border-accent"
          >
            <option value="public">Публичная</option>
            <option value="private">Приватная (по коду)</option>
          </select>
        </label>
      </div>
      <Input
        label="Максимум участников"
        type="number"
        min={2}
        max={50}
        value={form.max_members}
        onChange={(e) =>
          setForm({ ...form, max_members: Number(e.target.value) || 2 })
        }
      />
      {error ? (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Отмена
        </Button>
        <Button type="submit" loading={submitting}>
          Создать
        </Button>
      </div>
    </form>
  );
}

function JoinByCodeForm({
  onSuccess,
  onCancel,
}: {
  onSuccess: (room: RoomDetail) => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code.trim()) {
      setError("Введите код приглашения");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const room = await joinByCode(code);
      toast.success(`Вы вошли в «${room.title}»`);
      onSuccess(room);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail);
      } else {
        setError("Не удалось войти по коду");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <Input
        label="Код приглашения"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Например: Xk3_pQ7a"
        autoFocus
      />
      <p className="text-xs text-muted">
        Код выдаёт владелец приватной комнаты. Для публичной комнаты просто откройте её
        в списке.
      </p>
      {error ? (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Отмена
        </Button>
        <Button type="submit" loading={submitting} icon={<KeyRound className="h-4 w-4" />}>
          Войти
        </Button>
      </div>
    </form>
  );
}

export function RoomsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState("");
  const [mine, setMine] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(handle);
  }, [search]);

  useEffect(() => {
    if (searchParams.get("create") === "1") {
      setCreateOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const roomsQuery = useQuery({
    queryKey: ["rooms", { category, search: debouncedSearch, mine }],
    queryFn: () =>
      listRooms({
        category: category || undefined,
        search: debouncedSearch || undefined,
        mine,
      }),
  });

  const openRoom = (room: RoomDetail) => {
    queryClient.invalidateQueries({ queryKey: ["rooms"] });
    setCreateOpen(false);
    setJoinOpen(false);
    navigate(`/app/rooms/${room.id}`);
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Учебные комнаты</h1>
          <p className="mt-1 text-sm text-muted">
            Занимайтесь вместе: общий Pomodoro, статусы и живые участники.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            icon={<KeyRound className="h-4 w-4" />}
            onClick={() => setJoinOpen(true)}
          >
            Войти по коду
          </Button>
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            Создать комнату
          </Button>
        </div>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по названию или описанию"
            className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-accent"
          />
        </label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-fg outline-none focus:border-accent"
        >
          <option value="">Все категории</option>
          {CATEGORY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setMine((value) => !value)}
          aria-pressed={mine}
          className={
            mine
              ? "h-10 rounded-xl border border-accent bg-accent-soft px-3 text-sm font-medium text-accent"
              : "h-10 rounded-xl border border-border bg-surface px-3 text-sm text-muted transition-colors hover:text-fg"
          }
        >
          Мои комнаты
        </button>
      </div>

      {roomsQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-44 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : roomsQuery.isError ? (
        <EmptyState
          title="Не удалось загрузить комнаты"
          description={
            roomsQuery.error instanceof Error
              ? roomsQuery.error.message
              : "Проверьте соединение с сервером."
          }
          action={
            <Button variant="secondary" onClick={() => roomsQuery.refetch()}>
              Повторить
            </Button>
          }
        />
      ) : roomsQuery.data && roomsQuery.data.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {roomsQuery.data.map((room) => (
            <RoomCard
              key={room.id}
              room={room}
              onOpen={() => navigate(`/app/rooms/${room.id}`)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<DoorOpen className="h-6 w-6" />}
          title={mine ? "Вы пока не состоите в комнатах" : "Комнат пока нет"}
          description={
            mine
              ? "Создайте свою комнату или присоединитесь по коду приглашения."
              : "Создайте первую комнату и пригласите друзей учиться вместе."
          }
          action={
            <Button
              icon={<Plus className="h-4 w-4" />}
              onClick={() => setCreateOpen(true)}
            >
              Создать комнату
            </Button>
          }
        />
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Новая учебная комната"
        description="Комната появится в списке, а вы станете её владельцем."
      >
        <CreateRoomForm onSuccess={openRoom} onCancel={() => setCreateOpen(false)} />
      </Modal>

      <Modal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        title="Вход по коду"
        description="Введите код приглашения от владельца комнаты."
      >
        <JoinByCodeForm onSuccess={openRoom} onCancel={() => setJoinOpen(false)} />
      </Modal>
    </div>
  );
}
