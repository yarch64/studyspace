import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Globe2,
  Loader2,
  Lock,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Button, Spinner } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ApiError } from "../../lib/api";
import { useAuthStore } from "../../stores/auth";
import { toast } from "../../stores/toast";
import type { NoteDetail } from "../../types/api";
import { deleteNote, getNote, updateNote } from "./api";
import { LinksPanel } from "./LinksPanel";
import { NoteEditor } from "./NoteEditor";

type SaveState = "saved" | "dirty" | "saving" | "error";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function SaveIndicator({ state }: { state: SaveState }) {
  const config = {
    saved: { label: "Сохранено", className: "text-success", icon: Check },
    dirty: { label: "Есть изменения", className: "text-muted", icon: Loader2 },
    saving: { label: "Сохранение…", className: "text-muted", icon: Loader2 },
    error: { label: "Ошибка сохранения", className: "text-danger", icon: TriangleAlert },
  }[state];
  const Icon = config.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs ${config.className}`}>
      <Icon className={`h-3.5 w-3.5 ${state === "saving" ? "animate-spin" : ""}`} />
      {config.label}
    </span>
  );
}

function NoteWorkspace({ note }: { note: NoteDetail }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);
  const owner = currentUser?.id === note.author_id;

  const [title, setTitle] = useState(note.title);
  const [tags, setTags] = useState<string[]>(note.tags);
  const [tagInput, setTagInput] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("saved");

  const pendingRef = useRef<{ title?: string; content?: string }>({});
  const versionRef = useRef(0);
  const timerRef = useRef<number | undefined>(undefined);
  const ownerRef = useRef(owner);
  useEffect(() => {
    ownerRef.current = owner;
  }, [owner]);

  useEffect(() => {
    return () => {
      window.clearTimeout(timerRef.current);
      const payload = pendingRef.current;
      if (ownerRef.current && Object.keys(payload).length > 0) {
        void updateNote(note.id, payload).catch(() => undefined);
      }
    };
  }, [note.id]);

  const flush = async (version: number) => {
    const payload = pendingRef.current;
    if (Object.keys(payload).length === 0) return;
    pendingRef.current = {};
    setSaveState("saving");
    try {
      const updated = await updateNote(note.id, payload);
      queryClient.setQueryData(["note", note.id], updated);
      queryClient.invalidateQueries({ queryKey: ["notes"] });
      queryClient.invalidateQueries({ queryKey: ["note-tags"] });
      if (version === versionRef.current) {
        setSaveState("saved");
      }
    } catch {
      setSaveState("error");
    }
  };

  const queueSave = (patch: { title?: string; content?: string }) => {
    if (!owner) return;
    pendingRef.current = { ...pendingRef.current, ...patch };
    const version = ++versionRef.current;
    setSaveState("dirty");
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      void flush(version);
    }, 900);
  };

  const persistTags = async (next: string[]) => {
    setTags(next);
    try {
      const updated = await updateNote(note.id, { tags: next });
      queryClient.setQueryData(["note", note.id], updated);
      queryClient.invalidateQueries({ queryKey: ["note-tags"] });
      queryClient.invalidateQueries({ queryKey: ["notes"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить теги");
    }
  };

  const addTag = () => {
    const name = tagInput.trim().toLowerCase();
    if (!name) return;
    if (tags.includes(name)) {
      setTagInput("");
      return;
    }
    if (tags.length >= 10) {
      toast.error("Не больше 10 тегов");
      return;
    }
    if (name.length > 30) {
      toast.error("Тег длиннее 30 символов");
      return;
    }
    void persistTags([...tags, name]);
    setTagInput("");
  };

  const toggleVisibility = async () => {
    const next = note.visibility === "public" ? "private" : "public";
    if (next === "private" && !window.confirm("Снять заметку с публикации?")) {
      return;
    }
    try {
      const updated = await updateNote(note.id, { visibility: next });
      queryClient.setQueryData(["note", note.id], updated);
      queryClient.invalidateQueries({ queryKey: ["notes"] });
      toast.success(
        next === "public" ? "Заметка опубликована" : "Заметка снова приватная",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось изменить доступ");
    }
  };

  const removeNote = async () => {
    if (!window.confirm("Удалить заметку? Действие необратимо.")) return;
    try {
      await deleteNote(note.id);
      toast.success("Заметка удалена");
      queryClient.invalidateQueries({ queryKey: ["notes"] });
      queryClient.invalidateQueries({ queryKey: ["note-tags"] });
      queryClient.invalidateQueries({ queryKey: ["note-graph"] });
      navigate("/app/notes");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось удалить заметку");
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
      <Link
        to="/app/notes"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="h-4 w-4" /> База знаний
      </Link>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          {owner ? (
            <input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                queueSave({ title: event.target.value });
              }}
              maxLength={200}
              placeholder="Заголовок заметки"
              className="w-full bg-transparent text-3xl font-semibold leading-tight text-fg outline-none placeholder:text-muted/60"
            />
          ) : (
            <h1 className="text-3xl font-semibold leading-tight">{title}</h1>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 ${
                note.visibility === "public"
                  ? "bg-accent-soft text-accent"
                  : "border border-border"
              }`}
            >
              {note.visibility === "public" ? (
                <Globe2 className="h-3 w-3" />
              ) : (
                <Lock className="h-3 w-3" />
              )}
              {note.visibility === "public" ? "Публичная" : "Приватная"}
            </span>
            <span>@{note.author_username}</span>
            <span>изменено {formatDate(note.updated_at)}</span>
            {note.visibility === "public" && note.published_at ? (
              <span>опубликовано {formatDate(note.published_at)}</span>
            ) : null}
            {owner ? <SaveIndicator state={saveState} /> : null}
          </div>
        </div>

        {owner ? (
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={
                note.visibility === "public" ? (
                  <Lock className="h-4 w-4" />
                ) : (
                  <Globe2 className="h-4 w-4" />
                )
              }
              onClick={toggleVisibility}
            >
              {note.visibility === "public" ? "Снять с публикации" : "Опубликовать"}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Trash2 className="h-4 w-4" />}
              onClick={removeNote}
            >
              Удалить
            </Button>
          </div>
        ) : (
          <span className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted">
            Только чтение
          </span>
        )}
      </header>

      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-2 py-1 text-[11px] font-medium text-accent"
          >
            #{tag}
            {owner ? (
              <button
                type="button"
                onClick={() => void persistTags(tags.filter((item) => item !== tag))}
                className="text-accent/70 transition-colors hover:text-accent"
                aria-label={`Удалить тег ${tag}`}
              >
                ×
              </button>
            ) : null}
          </span>
        ))}
        {owner ? (
          <input
            value={tagInput}
            onChange={(event) => setTagInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === ",") {
                event.preventDefault();
                addTag();
              }
            }}
            onBlur={addTag}
            maxLength={30}
            placeholder="+ тег"
            className="h-7 w-24 rounded-md border border-dashed border-border bg-transparent px-2 text-[11px] text-fg outline-none placeholder:text-muted/70 focus:border-accent"
          />
        ) : null}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
          <NoteEditor
            key={note.id}
            title={title}
            initialContent={note.content}
            editable={owner}
            onContentChange={(html) => queueSave({ content: html })}
          />
        </div>

        <aside className="flex flex-col gap-4">
          <section className="rounded-2xl border border-border bg-card p-4 text-xs text-muted shadow-card">
            <h2 className="mb-2 text-sm font-semibold text-fg">Информация</h2>
            <dl className="flex flex-col gap-1.5">
              <div className="flex justify-between gap-2">
                <dt>Создано</dt>
                <dd className="text-fg">{formatDate(note.created_at)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Изменено</dt>
                <dd className="text-fg">{formatDate(note.updated_at)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Связей</dt>
                <dd className="text-fg">{note.links_count}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>Тегов</dt>
                <dd className="text-fg">{tags.length}</dd>
              </div>
            </dl>
          </section>

          <LinksPanel noteId={note.id} canEdit={owner} />
        </aside>
      </div>
    </div>
  );
}

export function NoteEditorPage() {
  const params = useParams();
  const noteId = Number(params.noteId);
  const validId = Number.isInteger(noteId) && noteId > 0;

  const noteQuery = useQuery({
    queryKey: ["note", noteId],
    queryFn: () => getNote(noteId),
    enabled: validId,
    retry: false,
  });

  if (!validId) {
    return <EmptyState title="Некорректная заметка" description="Проверьте ссылку." />;
  }

  if (noteQuery.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (noteQuery.isError) {
    if (noteQuery.error instanceof ApiError && noteQuery.error.status === 403) {
      return (
        <EmptyState
          title="Заметка приватная"
          description="Доступ к ней есть только у автора."
          action={
            <Link to="/app/notes" className="text-sm font-medium text-accent hover:underline">
              Вернуться в базу знаний
            </Link>
          }
        />
      );
    }
    return (
      <EmptyState
        title="Не удалось открыть заметку"
        description={
          noteQuery.error instanceof Error
            ? noteQuery.error.message
            : "Проверьте соединение с сервером."
        }
        action={
          <Button variant="secondary" onClick={() => noteQuery.refetch()}>
            Повторить
          </Button>
        }
      />
    );
  }

  if (!noteQuery.data) {
    return <EmptyState title="Заметка не найдена" />;
  }

  return <NoteWorkspace note={noteQuery.data} />;
}
