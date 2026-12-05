import { useQuery } from "@tanstack/react-query";
import {
  DoorOpen,
  FileText,
  MessageSquare,
  Search,
  UserRound,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { Button, Spinner } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { CATEGORY_LABELS } from "../rooms/constants";
import { globalSearch, type SearchType } from "./api";

const TABS: Array<{ value: SearchType; label: string }> = [
  { value: "all", label: "Всё" },
  { value: "notes", label: "Заметки" },
  { value: "rooms", label: "Комнаты" },
  { value: "discussions", label: "Дискуссии" },
  { value: "users", label: "Люди" },
];

function SectionHeader({
  icon: Icon,
  title,
  count,
}: {
  icon: typeof Search;
  title: string;
  count: number;
}) {
  return (
    <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
      <Icon className="h-4 w-4 text-accent" />
      {title}
      <span className="text-xs font-normal text-muted">({count})</span>
    </div>
  );
}

export function SearchPage() {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [type, setType] = useState<SearchType>("all");

  useEffect(() => {
    const handle = window.setTimeout(() => setDebounced(query.trim()), 350);
    return () => window.clearTimeout(handle);
  }, [query]);

  const enabled = debounced.length >= 2;
  const searchQuery = useQuery({
    queryKey: ["search", debounced, type],
    queryFn: () => globalSearch(debounced, type),
    enabled,
  });

  const data = searchQuery.data;
  const total = data
    ? data.notes.length +
      data.rooms.length +
      data.discussions.length +
      data.users.length
    : 0;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Search className="h-5 w-5 text-accent" />
          Глобальный поиск
        </h1>
        <p className="mt-1 text-sm text-muted">
          Публичные заметки, комнаты, дискуссии и пользователи.
        </p>
      </header>

      <div className="flex flex-col gap-3">
        <label className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Введите минимум 2 символа…"
            autoFocus
            className="h-11 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-accent"
          />
        </label>
        <div className="flex flex-wrap gap-1">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setType(tab.value)}
              className={
                type === tab.value
                  ? "rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white"
                  : "rounded-lg border border-border px-3 py-1.5 text-xs text-muted transition-colors hover:text-fg"
              }
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {!enabled ? (
        <EmptyState
          icon={<Search className="h-6 w-6" />}
          title="Начните вводить запрос"
          description="Поиск работает по публичным заметкам, комнатам, дискуссиям и именам пользователей."
        />
      ) : searchQuery.isLoading ? (
        <div className="flex min-h-[30vh] items-center justify-center text-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : searchQuery.isError ? (
        <EmptyState
          title="Поиск не удался"
          description={
            searchQuery.error instanceof Error
              ? searchQuery.error.message
              : "Проверьте соединение с сервером."
          }
          action={
            <Button variant="secondary" onClick={() => searchQuery.refetch()}>
              Повторить
            </Button>
          }
        />
      ) : total === 0 ? (
        <EmptyState
          title="Ничего не найдено"
          description={`По запросу «${debounced}» результатов нет.`}
        />
      ) : (
        <div className="flex flex-col gap-5">
          {data && data.notes.length > 0 ? (
            <section>
              <SectionHeader icon={FileText} title="Заметки" count={data.notes.length} />
              <div className="flex flex-col gap-2">
                {data.notes.map((note) => (
                  <Link
                    key={note.id}
                    to={`/app/notes/${note.id}`}
                    className="rounded-xl border border-border bg-card p-3 shadow-card transition-colors hover:border-accent/50"
                  >
                    <p className="text-sm font-medium">{note.title}</p>
                    <p className="mt-0.5 text-xs text-muted line-clamp-2">
                      {note.excerpt || "Пустая заметка"}
                    </p>
                    <p className="mt-1 text-[11px] text-muted">@{note.author_username}</p>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {data && data.rooms.length > 0 ? (
            <section>
              <SectionHeader icon={DoorOpen} title="Комнаты" count={data.rooms.length} />
              <div className="flex flex-col gap-2">
                {data.rooms.map((room) => (
                  <Link
                    key={room.id}
                    to={`/app/rooms/${room.id}`}
                    className="rounded-xl border border-border bg-card p-3 shadow-card transition-colors hover:border-accent/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{room.title}</p>
                      <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] text-accent">
                        {CATEGORY_LABELS[room.category]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted line-clamp-1">
                      {room.description ?? "Без описания"}
                    </p>
                    <p className="mt-1 text-[11px] text-muted">
                      участников: {room.members_count}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {data && data.discussions.length > 0 ? (
            <section>
              <SectionHeader
                icon={MessageSquare}
                title="Дискуссии"
                count={data.discussions.length}
              />
              <div className="flex flex-col gap-2">
                {data.discussions.map((discussion) => (
                  <Link
                    key={discussion.id}
                    to={`/app/discussions/${discussion.id}`}
                    className="rounded-xl border border-border bg-card p-3 shadow-card transition-colors hover:border-accent/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">{discussion.title}</p>
                      <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] text-accent">
                        {CATEGORY_LABELS[discussion.category]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted line-clamp-2">
                      {discussion.main_question}
                    </p>
                    <p className="mt-1 text-[11px] text-muted">
                      аргументов: {discussion.arguments_count}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {data && data.users.length > 0 ? (
            <section>
              <SectionHeader icon={UserRound} title="Люди" count={data.users.length} />
              <div className="flex flex-col gap-2">
                {data.users.map((user) => (
                  <div
                    key={user.id}
                    className="rounded-xl border border-border bg-card p-3 shadow-card"
                  >
                    <p className="text-sm font-medium">@{user.username}</p>
                    {user.bio ? (
                      <p className="mt-0.5 text-xs text-muted">{user.bio}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
