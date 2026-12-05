import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  MessageCircle,
  MessageSquare,
  Pencil,
  Reply,
  Send,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Button, Spinner } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { toast } from "../../stores/toast";
import { useAuthStore } from "../../stores/auth";
import type {
  ArgumentNode,
  ArgumentPayload,
  ArgumentStance,
  DiscussionDetail,
} from "../../types/api";
import { CATEGORY_LABELS } from "../rooms/constants";
import {
  createArgument,
  deleteArgument,
  deleteDiscussion,
  getDiscussion,
  replyToArgument,
  unvoteArgument,
  updateArgument,
  voteArgument,
} from "./api";
import {
  formatDate,
  MAX_ARGUMENT_DEPTH,
  STANCE_LABELS,
  STANCE_STYLES,
} from "./constants";

function SourceEditor({
  url,
  title,
  onUrl,
  onTitle,
}: {
  url: string;
  title: string;
  onUrl: (value: string) => void;
  onTitle: (value: string) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_180px]">
      <input
        value={url}
        onChange={(event) => onUrl(event.target.value)}
        placeholder="Ссылка на источник (необязательно)"
        className="h-9 rounded-lg border border-border bg-surface px-3 text-xs text-fg outline-none placeholder:text-muted/70 focus:border-accent"
      />
      <input
        value={title}
        onChange={(event) => onTitle(event.target.value)}
        placeholder="Название источника"
        className="h-9 rounded-lg border border-border bg-surface px-3 text-xs text-fg outline-none placeholder:text-muted/70 focus:border-accent"
      />
    </div>
  );
}

function buildSources(
  url: string,
  title: string,
): ArgumentPayload["sources"] {
  const trimmed = url.trim();
  if (!trimmed) return [];
  if (!/^https?:\/\//i.test(trimmed)) {
    toast.error("Ссылка должна начинаться с http:// или https://");
    return undefined;
  }
  return [{ url: trimmed, title: title.trim() || null }];
}

function ArgumentCard({
  argument,
  currentUserId,
  onChanged,
}: {
  argument: ArgumentNode;
  currentUserId?: number;
  onChanged: () => void;
}) {
  const isOwn = argument.author_id === currentUserId;
  const canReply = argument.depth < MAX_ARGUMENT_DEPTH;

  const [replyOpen, setReplyOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [content, setContent] = useState("");
  const [stance, setStance] = useState<ArgumentStance>(
    argument.stance === "pro" ? "con" : argument.stance === "con" ? "pro" : "neutral",
  );
  const [editContent, setEditContent] = useState(argument.content);
  const [editStance, setEditStance] = useState<ArgumentStance>(argument.stance);
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [busy, setBusy] = useState(false);

  const toggleVote = async () => {
    if (isOwn) return;
    setBusy(true);
    try {
      if (argument.my_vote) {
        await unvoteArgument(argument.id);
      } else {
        await voteArgument(argument.id);
      }
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось проголосовать");
    } finally {
      setBusy(false);
    }
  };

  const submitReply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!content.trim()) return;
    const sources = buildSources(sourceUrl, sourceTitle);
    if (sources === undefined) return;
    setBusy(true);
    try {
      await replyToArgument(argument.id, {
        content: content.trim(),
        stance,
        sources,
      });
      setContent("");
      setSourceUrl("");
      setSourceTitle("");
      setReplyOpen(false);
      toast.success("Ответ добавлен");
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось ответить");
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editContent.trim()) return;
    setBusy(true);
    try {
      await updateArgument(argument.id, {
        content: editContent.trim(),
        stance: editStance,
      });
      setEditing(false);
      toast.success("Аргумент обновлён");
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (
      !window.confirm(
        "Удалить аргумент? Все ответы на него также будут удалены.",
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await deleteArgument(argument.id);
      toast.success("Аргумент удалён");
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось удалить");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <article className="rounded-xl border border-border bg-card p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <span
            className={`rounded-md border px-2 py-0.5 font-medium ${STANCE_STYLES[argument.stance]}`}
          >
            {STANCE_LABELS[argument.stance]}
          </span>
          <span className="font-medium text-fg">@{argument.author_username}</span>
          {isOwn ? <span>это вы</span> : null}
          <span>{formatDate(argument.created_at)}</span>
          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={toggleVote}
              disabled={isOwn || busy}
              title={isOwn ? "Нельзя голосовать за свой аргумент" : "Голосовать"}
              className={
                argument.my_vote
                  ? "inline-flex items-center gap-1 rounded-lg border border-accent bg-accent-soft px-2 py-1 text-accent"
                  : "inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-muted transition-colors hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
              }
            >
              <ThumbsUp className="h-3.5 w-3.5" />
              {argument.votes}
            </button>
          </div>
        </div>

        {editing ? (
          <div className="mt-2 flex flex-col gap-2">
            <textarea
              value={editContent}
              onChange={(event) => setEditContent(event.target.value)}
              rows={4}
              maxLength={4000}
              className="w-full resize-none rounded-lg border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
            />
            <div className="flex items-center gap-2">
              <select
                value={editStance}
                onChange={(event) =>
                  setEditStance(event.target.value as ArgumentStance)
                }
                className="h-8 rounded-lg border border-border bg-surface px-2 text-xs text-fg outline-none"
              >
                {(Object.keys(STANCE_LABELS) as ArgumentStance[]).map((value) => (
                  <option key={value} value={value}>
                    {STANCE_LABELS[value]}
                  </option>
                ))}
              </select>
              <Button size="sm" loading={busy} onClick={saveEdit} icon={<Check className="h-3.5 w-3.5" />}>
                Сохранить
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEditing(false);
                  setEditContent(argument.content);
                  setEditStance(argument.stance);
                }}
                icon={<X className="h-3.5 w-3.5" />}
              >
                Отмена
              </Button>
            </div>
          </div>
        ) : (
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
            {argument.content}
          </p>
        )}

        {argument.sources.length > 0 ? (
          <ul className="mt-2 flex flex-wrap gap-2">
            {argument.sources.map((source) => (
              <li key={source.id}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-muted transition-colors hover:text-accent"
                >
                  <ExternalLink className="h-3 w-3" />
                  {source.title || source.url}
                </a>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
          {canReply ? (
            <button
              type="button"
              onClick={() => setReplyOpen((value) => !value)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted transition-colors hover:text-fg"
            >
              <Reply className="h-3.5 w-3.5" /> Ответить
            </button>
          ) : (
            <span className="text-[11px] text-muted">Достигнута максимальная глубина</span>
          )}
          {isOwn ? (
            <>
              <button
                type="button"
                onClick={() => setEditing((value) => !value)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted transition-colors hover:text-fg"
              >
                <Pencil className="h-3.5 w-3.5" /> Изменить
              </button>
              <button
                type="button"
                onClick={remove}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted transition-colors hover:text-danger"
              >
                <Trash2 className="h-3.5 w-3.5" /> Удалить
              </button>
            </>
          ) : null}
        </div>

        {replyOpen ? (
          <form
            className="mt-2 flex flex-col gap-2 rounded-lg border border-border bg-surface p-2"
            onSubmit={submitReply}
          >
            <textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={3}
              maxLength={4000}
              placeholder="Ваш ответ или контраргумент"
              className="w-full resize-none rounded-lg border border-border bg-card px-3 py-2 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-accent"
            />
            <SourceEditor
              url={sourceUrl}
              title={sourceTitle}
              onUrl={setSourceUrl}
              onTitle={setSourceTitle}
            />
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={stance}
                onChange={(event) =>
                  setStance(event.target.value as ArgumentStance)
                }
                className="h-8 rounded-lg border border-border bg-card px-2 text-xs text-fg outline-none"
              >
                {(Object.keys(STANCE_LABELS) as ArgumentStance[]).map((value) => (
                  <option key={value} value={value}>
                    {STANCE_LABELS[value]}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                type="submit"
                loading={busy}
                disabled={!content.trim()}
                icon={<Send className="h-3.5 w-3.5" />}
              >
                Отправить
              </Button>
              <Button
                size="sm"
                type="button"
                variant="ghost"
                onClick={() => setReplyOpen(false)}
              >
                Отмена
              </Button>
            </div>
          </form>
        ) : null}
      </article>

      {argument.replies.length > 0 ? (
        <div className="ml-2 flex flex-col gap-2 border-l border-border pl-2 sm:ml-6 sm:pl-4">
          {argument.replies.map((child) => (
            <ArgumentCard
              key={child.id}
              argument={child}
              currentUserId={currentUserId}
              onChanged={onChanged}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function DiscussionPage() {
  const params = useParams();
  const discussionId = Number(params.discussionId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);

  const [sort, setSort] = useState<"popularity" | "time" | "replies">(
    "popularity",
  );
  const [content, setContent] = useState("");
  const [stance, setStance] = useState<ArgumentStance>("pro");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const validId = Number.isInteger(discussionId) && discussionId > 0;
  const discussionQuery = useQuery({
    queryKey: ["discussion", discussionId, sort],
    queryFn: () => getDiscussion(discussionId, sort),
    enabled: validId,
    retry: false,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["discussion", discussionId] });
    queryClient.invalidateQueries({ queryKey: ["discussions"] });
  };

  if (!validId) {
    return <EmptyState title="Некорректная дискуссия" description="Проверьте ссылку." />;
  }

  if (discussionQuery.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (discussionQuery.isError || !discussionQuery.data) {
    return (
      <EmptyState
        title="Не удалось открыть дискуссию"
        description={
          discussionQuery.error instanceof Error
            ? discussionQuery.error.message
            : "Проверьте соединение с сервером."
        }
        action={
          <Button variant="secondary" onClick={() => discussionQuery.refetch()}>
            Повторить
          </Button>
        }
      />
    );
  }

  const discussion: DiscussionDetail = discussionQuery.data;
  const isAuthor = discussion.author_id === currentUser?.id;

  const submitRoot = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!content.trim()) return;
    const sources = buildSources(sourceUrl, sourceTitle);
    if (sources === undefined) return;
    setSubmitting(true);
    try {
      await createArgument(discussion.id, {
        content: content.trim(),
        stance,
        sources,
      });
      setContent("");
      setSourceUrl("");
      setSourceTitle("");
      toast.success("Аргумент добавлен");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось добавить аргумент");
    } finally {
      setSubmitting(false);
    }
  };

  const removeDiscussion = async () => {
    if (!window.confirm("Удалить дискуссию со всеми аргументами?")) return;
    try {
      await deleteDiscussion(discussion.id);
      toast.success("Дискуссия удалена");
      queryClient.invalidateQueries({ queryKey: ["discussions"] });
      navigate("/app/discussions");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось удалить");
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <Link
        to="/app/discussions"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="h-4 w-4" /> Дискуссии
      </Link>

      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-md bg-accent-soft px-2 py-0.5 font-medium text-accent">
                {CATEGORY_LABELS[discussion.category]}
              </span>
              <span className="text-muted">@{discussion.author_username}</span>
              <span className="text-muted">{formatDate(discussion.created_at)}</span>
            </div>
            <h1 className="mt-2 text-2xl font-semibold leading-tight">
              {discussion.title}
            </h1>
          </div>
          {isAuthor ? (
            <Button
              variant="secondary"
              size="sm"
              icon={<Trash2 className="h-4 w-4" />}
              onClick={removeDiscussion}
            >
              Удалить
            </Button>
          ) : null}
        </div>

        <div className="rounded-2xl border border-accent/30 bg-accent-soft p-4">
          <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-accent">
            <MessageCircle className="h-3.5 w-3.5" /> Основной вопрос
          </p>
          <p className="mt-1 text-lg font-medium leading-snug">
            {discussion.main_question}
          </p>
          {discussion.description ? (
            <p className="mt-2 text-sm text-muted">{discussion.description}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            аргументов: {discussion.arguments_count} · голосов:{" "}
            {discussion.votes_count}
          </span>
          <label className="flex items-center gap-2">
            Сортировка:
            <select
              value={sort}
              onChange={(event) =>
                setSort(event.target.value as "popularity" | "time" | "replies")
              }
              className="h-8 rounded-lg border border-border bg-surface px-2 text-xs text-fg outline-none focus:border-accent"
            >
              <option value="popularity">По популярности</option>
              <option value="time">По времени</option>
              <option value="replies">По числу ответов</option>
            </select>
          </label>
        </div>
      </header>

      <form
        className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4 shadow-card"
        onSubmit={submitRoot}
      >
        <h2 className="text-sm font-semibold">Добавить аргумент</h2>
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          rows={3}
          maxLength={4000}
          placeholder="Сформулируйте позицию или аргумент"
          className="w-full resize-none rounded-xl border border-border bg-surface px-3 py-2 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-accent"
        />
        <SourceEditor
          url={sourceUrl}
          title={sourceTitle}
          onUrl={setSourceUrl}
          onTitle={setSourceTitle}
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={stance}
            onChange={(event) => setStance(event.target.value as ArgumentStance)}
            className="h-9 rounded-lg border border-border bg-surface px-2 text-xs text-fg outline-none focus:border-accent"
          >
            {(Object.keys(STANCE_LABELS) as ArgumentStance[]).map((value) => (
              <option key={value} value={value}>
                {STANCE_LABELS[value]}
              </option>
            ))}
          </select>
          <Button
            type="submit"
            size="sm"
            loading={submitting}
            disabled={!content.trim()}
            icon={<Send className="h-3.5 w-3.5" />}
          >
            Добавить
          </Button>
        </div>
      </form>

      {discussion.arguments.length > 0 ? (
        <div className="flex flex-col gap-3">
          {discussion.arguments.map((argument) => (
            <ArgumentCard
              key={argument.id}
              argument={argument}
              currentUserId={currentUser?.id}
              onChanged={refresh}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          title="Аргументов пока нет"
          description="Начните обсуждение: добавьте первую позицию за или против."
        />
      )}
    </div>
  );
}
