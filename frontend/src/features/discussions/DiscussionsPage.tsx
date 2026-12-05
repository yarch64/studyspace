import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  MessageCircle,
  MessageSquare,
  Plus,
  Search,
  ThumbsUp,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { Input } from "../../components/ui/Input";
import { Modal } from "../../components/ui/Modal";
import { toast } from "../../stores/toast";
import type { DiscussionDetail, RoomCategory } from "../../types/api";
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
} from "../rooms/constants";
import { createDiscussion, listDiscussions } from "./api";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

function CreateDiscussionForm({
  onSuccess,
  onCancel,
}: {
  onSuccess: (discussion: DiscussionDetail) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [question, setQuestion] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<RoomCategory>("other");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (title.trim().length < 3) {
      setError("Название — минимум 3 символа");
      return;
    }
    if (question.trim().length < 5) {
      setError("Основной вопрос — минимум 5 символов");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const discussion = await createDiscussion({
        title: title.trim(),
        main_question: question.trim(),
        description: description.trim() || null,
        category,
      });
      toast.success("Дискуссия создана");
      onSuccess(discussion);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось создать дискуссию");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <Input
        label="Название"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="ИИ в образовании"
        maxLength={200}
      />
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Основной вопрос</span>
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder="Нужно ли использовать ИИ в обучении?"
          className="w-full resize-none rounded-xl border border-border bg-surface px-3 py-2 text-fg outline-none transition-colors placeholder:text-muted/70 focus:border-accent"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Описание</span>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Контекст и рамки обсуждения"
          className="w-full resize-none rounded-xl border border-border bg-surface px-3 py-2 text-fg outline-none transition-colors placeholder:text-muted/70 focus:border-accent"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Категория</span>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as RoomCategory)}
          className="h-10 rounded-xl border border-border bg-surface px-3 text-fg outline-none focus:border-accent"
        >
          {CATEGORY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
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

export function DiscussionsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState<RoomCategory | "">("");
  const [sort, setSort] = useState<"recent" | "popular">("recent");
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const handle = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(handle);
  }, [search]);

  const discussionsQuery = useQuery({
    queryKey: ["discussions", { search: debouncedSearch, category, sort }],
    queryFn: () =>
      listDiscussions({
        search: debouncedSearch || undefined,
        category: category || undefined,
        sort,
      }),
  });

  const openDiscussion = (discussion: DiscussionDetail) => {
    queryClient.invalidateQueries({ queryKey: ["discussions"] });
    setCreateOpen(false);
    navigate(`/app/discussions/${discussion.id}`);
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Дискуссии</h1>
          <p className="mt-1 text-sm text-muted">
            Обсуждайте вопросы через аргументы и контраргументы, а не бесконечные сообщения.
          </p>
        </div>
        <Button
          icon={<Plus className="h-4 w-4" />}
          onClick={() => setCreateOpen(true)}
        >
          Создать дискуссию
        </Button>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по названию или вопросу"
            className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-fg outline-none placeholder:text-muted/70 focus:border-accent"
          />
        </label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as RoomCategory | "")}
          className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-fg outline-none focus:border-accent"
        >
          <option value="">Все категории</option>
          {CATEGORY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as "recent" | "popular")}
          className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-fg outline-none focus:border-accent"
        >
          <option value="recent">Сначала новые</option>
          <option value="popular">По голосам</option>
        </select>
      </div>

      {discussionsQuery.isLoading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : discussionsQuery.isError ? (
        <EmptyState
          title="Не удалось загрузить дискуссии"
          description={
            discussionsQuery.error instanceof Error
              ? discussionsQuery.error.message
              : "Проверьте соединение с сервером."
          }
          action={
            <Button variant="secondary" onClick={() => discussionsQuery.refetch()}>
              Повторить
            </Button>
          }
        />
      ) : discussionsQuery.data && discussionsQuery.data.length > 0 ? (
        <div className="flex flex-col gap-3">
          {discussionsQuery.data.map((discussion) => (
            <button
              key={discussion.id}
              type="button"
              onClick={() => navigate(`/app/discussions/${discussion.id}`)}
              className="group flex flex-col gap-2 rounded-2xl border border-border bg-card p-4 text-left shadow-card transition-colors hover:border-accent/50"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-base font-semibold leading-snug">
                  {discussion.title}
                </h2>
                <span className="rounded-md bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                  {CATEGORY_LABELS[discussion.category]}
                </span>
              </div>
              <p className="text-sm text-muted">{discussion.main_question}</p>
              <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-muted">
                <span>@{discussion.author_username}</span>
                <span>{formatDate(discussion.created_at)}</span>
                <span className="inline-flex items-center gap-1">
                  <MessageCircle className="h-3.5 w-3.5" />
                  {discussion.arguments_count}
                </span>
                <span className="inline-flex items-center gap-1">
                  <ThumbsUp className="h-3.5 w-3.5" />
                  {discussion.votes_count}
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          title="Дискуссий пока нет"
          description="Создайте первую дискуссию и пригласите участников к аргументированному обсуждению."
          action={
            <Button
              icon={<Plus className="h-4 w-4" />}
              onClick={() => setCreateOpen(true)}
            >
              Создать дискуссию
            </Button>
          }
        />
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Новая дискуссия"
        description="Сформулируйте вопрос — участники добавят аргументы за и против."
      >
        <CreateDiscussionForm
          onSuccess={openDiscussion}
          onCancel={() => setCreateOpen(false)}
        />
      </Modal>
    </div>
  );
}
