import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  FileText,
  Globe2,
  Link2,
  Lock,
  Network,
  Plus,
  Search,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { toast } from "../../stores/toast";
import type { NoteListItem } from "../../types/api";
import {
  createNote,
  listNotes,
  listPublicNotes,
  listTags,
} from "./api";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function NoteCard({
  note,
  showAuthor,
  onOpen,
}: {
  note: NoteListItem;
  showAuthor: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-[172px] flex-col gap-2.5 rounded-2xl border border-border bg-card p-4 text-left shadow-card transition-colors hover:border-accent/50"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-base font-semibold leading-snug line-clamp-2">
          {note.title}
        </h3>
        {note.visibility === "public" ? (
          <Globe2 className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-label="Публичная" />
        ) : (
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-label="Приватная" />
        )}
      </div>
      <p className="text-sm text-muted line-clamp-3">
        {note.excerpt || "Пустая заметка"}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-1.5">
        {note.tags.slice(0, 3).map((tag) => (
          <span
            key={tag}
            className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent"
          >
            #{tag}
          </span>
        ))}
        {note.tags.length > 3 ? (
          <span className="text-[11px] text-muted">+{note.tags.length - 3}</span>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
        <span>{showAuthor ? `@${note.author_username}` : formatDate(note.updated_at)}</span>
        {note.links_count > 0 ? (
          <span className="inline-flex items-center gap-1">
            <Link2 className="h-3 w-3" />
            {note.links_count}
          </span>
        ) : null}
      </div>
    </button>
  );
}

export function NotesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const autoCreated = useRef(false);

  const [tab, setTab] = useState<"mine" | "public">("mine");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [sort, setSort] = useState<"updated" | "created" | "title">("updated");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(handle);
  }, [search]);

  const createAndOpen = async () => {
    setCreating(true);
    try {
      const note = await createNote({
        title: "Новая заметка",
        content: "",
        visibility: "private",
        tags: [],
      });
      queryClient.invalidateQueries({ queryKey: ["notes"] });
      queryClient.invalidateQueries({ queryKey: ["note-tags"] });
      queryClient.invalidateQueries({ queryKey: ["note-graph"] });
      navigate(`/app/notes/${note.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось создать заметку");
    } finally {
      setCreating(false);
    }
  };

  useEffect(() => {
    if (searchParams.get("new") === "1" && !autoCreated.current) {
      autoCreated.current = true;
      setSearchParams({}, { replace: true });
      void createAndOpen();
    }
    // Создание запускается один раз при переходе с параметром new=1.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const tagsQuery = useQuery({
    queryKey: ["note-tags"],
    queryFn: listTags,
    enabled: tab === "mine",
  });

  const notesQuery = useQuery({
    queryKey: ["notes", { tab, search: debouncedSearch, tag, sort }],
    queryFn: () =>
      tab === "mine"
        ? listNotes({
            search: debouncedSearch || undefined,
            tag: tag ?? undefined,
            sort,
          })
        : listPublicNotes({
            search: debouncedSearch || undefined,
            tag: tag ?? undefined,
          }),
  });

  const switchTab = (next: "mine" | "public") => {
    setTab(next);
    setTag(null);
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">База знаний</h1>
          <p className="mt-1 text-sm text-muted">
            Заметки, теги и связи. Стройте граф своих знаний.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            icon={<Network className="h-4 w-4" />}
            onClick={() => navigate("/app/notes/graph")}
          >
            Граф знаний
          </Button>
          <Button
            icon={<Plus className="h-4 w-4" />}
            loading={creating}
            onClick={createAndOpen}
          >
            Создать заметку
          </Button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-surface p-1">
          <button
            type="button"
            onClick={() => switchTab("mine")}
            className={
              tab === "mine"
                ? "rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white"
                : "rounded-lg px-3 py-1.5 text-xs text-muted transition-colors hover:text-fg"
            }
          >
            Мои заметки
          </button>
          <button
            type="button"
            onClick={() => switchTab("public")}
            className={
              tab === "public"
                ? "rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white"
                : "rounded-lg px-3 py-1.5 text-xs text-muted transition-colors hover:text-fg"
            }
          >
            Публичные
          </button>
        </div>

        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по заметкам"
            className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-accent"
          />
        </label>

        {tab === "mine" ? (
          <select
            value={sort}
            onChange={(e) =>
              setSort(e.target.value as "updated" | "created" | "title")
            }
            className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-fg outline-none focus:border-accent"
          >
            <option value="updated">Сначала изменённые</option>
            <option value="created">Сначала новые</option>
            <option value="title">По алфавиту</option>
          </select>
        ) : null}
      </div>

      {tab === "mine" && tagsQuery.data && tagsQuery.data.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted">Теги:</span>
          <button
            type="button"
            onClick={() => setTag(null)}
            className={
              tag === null
                ? "rounded-md bg-accent px-2 py-1 text-[11px] font-medium text-white"
                : "rounded-md border border-border px-2 py-1 text-[11px] text-muted hover:text-fg"
            }
          >
            все
          </button>
          {tagsQuery.data.map((item) => (
            <button
              key={item.name}
              type="button"
              onClick={() => setTag(tag === item.name ? null : item.name)}
              className={
                tag === item.name
                  ? "rounded-md bg-accent px-2 py-1 text-[11px] font-medium text-white"
                  : "rounded-md border border-border px-2 py-1 text-[11px] text-muted hover:text-fg"
              }
            >
              #{item.name} · {item.count}
            </button>
          ))}
        </div>
      ) : null}

      {notesQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-44 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : notesQuery.isError ? (
        <EmptyState
          title="Не удалось загрузить заметки"
          description={
            notesQuery.error instanceof Error
              ? notesQuery.error.message
              : "Проверьте соединение с сервером."
          }
          action={
            <Button variant="secondary" onClick={() => notesQuery.refetch()}>
              Повторить
            </Button>
          }
        />
      ) : notesQuery.data && notesQuery.data.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {notesQuery.data.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              showAuthor={tab === "public"}
              onOpen={() => navigate(`/app/notes/${note.id}`)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={tab === "mine" ? <BookOpen className="h-6 w-6" /> : <FileText className="h-6 w-6" />}
          title={
            tab === "mine"
              ? tag || debouncedSearch
                ? "Ничего не найдено"
                : "Заметок пока нет"
              : "Публичных заметок пока нет"
          }
          description={
            tab === "mine"
              ? "Создайте первую заметку — она автоматически сохраняется по мере ввода."
              : "Опубликуйте свою заметку, чтобы она появилась в общем каталоге."
          }
          action={
            tab === "mine" ? (
              <Button icon={<Plus className="h-4 w-4" />} onClick={createAndOpen}>
                Создать заметку
              </Button>
            ) : undefined
          }
        />
      )}
    </div>
  );
}
