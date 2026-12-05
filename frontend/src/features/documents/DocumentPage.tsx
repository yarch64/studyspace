import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Pencil,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Button, Spinner } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { toast } from "../../stores/toast";
import type {
  DocumentDetail,
  DocumentSummary,
  Flashcard,
  KeyConcept,
} from "../../types/api";
import {
  deleteDocument,
  generateSummary,
  getAiStatus,
  getDocument,
  summaryToNote,
  updateSummary,
} from "./api";
import {
  DOCUMENT_STATUS_LABELS,
  DOCUMENT_STATUS_STYLES,
  formatBytes,
  formatDate,
} from "./constants";

function parsePairs<T>(
  text: string,
  make: (left: string, right: string) => T | null,
): T[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const index = line.indexOf("|");
      if (index === -1) return null;
      const left = line.slice(0, index).trim();
      const right = line.slice(index + 1).trim();
      if (!left || !right) return null;
      return make(left, right);
    })
    .filter((item): item is T => item !== null);
}

function summaryToMarkdown(filename: string, summary: DocumentSummary): string {
  const lines = [
    `# Конспект: ${filename}`,
    "",
    "## Краткое содержание",
    summary.summary_content,
    "",
  ];
  if (summary.key_concepts.length > 0) {
    lines.push("## Ключевые понятия", "");
    for (const concept of summary.key_concepts) {
      lines.push(`- **${concept.term}** — ${concept.explanation}`);
    }
    lines.push("");
  }
  if (summary.main_points.length > 0) {
    lines.push("## Основные тезисы", "");
    for (const point of summary.main_points) {
      lines.push(`- ${point}`);
    }
    lines.push("");
  }
  if (summary.questions.length > 0) {
    lines.push("## Вопросы для самопроверки", "");
    summary.questions.forEach((question, index) => {
      lines.push(`${index + 1}. ${question}`);
    });
    lines.push("");
  }
  if (summary.flashcards.length > 0) {
    lines.push("## Карточки", "");
    for (const card of summary.flashcards) {
      lines.push(`- **${card.question}** — ${card.answer}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

function SummarySection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function ReadOnlySummary({
  summary,
  onEdit,
}: {
  summary: DocumentSummary;
  onEdit: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">Конспект</h2>
        <Button
          size="sm"
          variant="secondary"
          icon={<Pencil className="h-3.5 w-3.5" />}
          onClick={onEdit}
        >
          Редактировать
        </Button>
      </div>

      <SummarySection title="Краткое содержание">
        <p className="whitespace-pre-wrap text-sm leading-relaxed">
          {summary.summary_content}
        </p>
      </SummarySection>

      {summary.key_concepts.length > 0 ? (
        <SummarySection title="Ключевые понятия">
          <ul className="flex flex-col gap-1.5">
            {summary.key_concepts.map((concept) => (
              <li key={concept.term} className="text-sm">
                <span className="font-medium">{concept.term}</span>
                <span className="text-muted"> — {concept.explanation}</span>
              </li>
            ))}
          </ul>
        </SummarySection>
      ) : null}

      {summary.main_points.length > 0 ? (
        <SummarySection title="Основные тезисы">
          <ul className="list-disc pl-5 text-sm">
            {summary.main_points.map((point, index) => (
              <li key={index} className="mb-1">
                {point}
              </li>
            ))}
          </ul>
        </SummarySection>
      ) : null}

      {summary.questions.length > 0 ? (
        <SummarySection title="Вопросы для самопроверки">
          <ol className="list-decimal pl-5 text-sm">
            {summary.questions.map((question, index) => (
              <li key={index} className="mb-1">
                {question}
              </li>
            ))}
          </ol>
        </SummarySection>
      ) : null}

      {summary.flashcards.length > 0 ? (
        <SummarySection title="Карточки">
          <div className="grid gap-2 sm:grid-cols-2">
            {summary.flashcards.map((card, index) => (
              <div
                key={index}
                className="rounded-xl border border-border bg-surface p-3 text-sm"
              >
                <p className="font-medium">{card.question}</p>
                <p className="mt-1 text-muted">{card.answer}</p>
              </div>
            ))}
          </div>
        </SummarySection>
      ) : null}
    </div>
  );
}

function SummaryEditor({
  summary,
  onCancel,
  onSaved,
  documentId,
}: {
  summary: DocumentSummary;
  documentId: number;
  onCancel: () => void;
  onSaved: (summary: DocumentSummary) => void;
}) {
  const [summaryText, setSummaryText] = useState(summary.summary_content);
  const [conceptsText, setConceptsText] = useState(
    summary.key_concepts
      .map((concept) => `${concept.term} | ${concept.explanation}`)
      .join("\n"),
  );
  const [pointsText, setPointsText] = useState(summary.main_points.join("\n"));
  const [questionsText, setQuestionsText] = useState(summary.questions.join("\n"));
  const [cardsText, setCardsText] = useState(
    summary.flashcards
      .map((card) => `${card.question} | ${card.answer}`)
      .join("\n"),
  );
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!summaryText.trim()) {
      toast.error("Краткое содержание не может быть пустым");
      return;
    }
    const keyConcepts: KeyConcept[] = parsePairs(conceptsText, (term, explanation) => ({
      term,
      explanation,
    }));
    const flashcards: Flashcard[] = parsePairs(cardsText, (question, answer) => ({
      question,
      answer,
    }));
    setSaving(true);
    try {
      const updated = await updateSummary(documentId, {
        summary_content: summaryText.trim(),
        key_concepts: keyConcepts,
        main_points: pointsText.split("\n").map((line) => line.trim()).filter(Boolean),
        questions: questionsText.split("\n").map((line) => line.trim()).filter(Boolean),
        flashcards,
      });
      toast.success("Конспект обновлён");
      onSaved(updated);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">Редактирование конспекта</h2>

      <label className="flex flex-col gap-1 text-xs text-muted">
        Краткое содержание
        <textarea
          value={summaryText}
          onChange={(event) => setSummaryText(event.target.value)}
          rows={4}
          className="resize-none rounded-xl border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent"
        />
      </label>

      <label className="flex flex-col gap-1 text-xs text-muted">
        Ключевые понятия — по одному на строку: термин | объяснение
        <textarea
          value={conceptsText}
          onChange={(event) => setConceptsText(event.target.value)}
          rows={4}
          className="resize-none rounded-xl border border-border bg-surface px-3 py-2 font-mono text-xs text-fg outline-none focus:border-accent"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs text-muted">
          Основные тезисы — по одному на строку
          <textarea
            value={pointsText}
            onChange={(event) => setPointsText(event.target.value)}
            rows={4}
            className="resize-none rounded-xl border border-border bg-surface px-3 py-2 text-xs text-fg outline-none focus:border-accent"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Вопросы — по одному на строку
          <textarea
            value={questionsText}
            onChange={(event) => setQuestionsText(event.target.value)}
            rows={4}
            className="resize-none rounded-xl border border-border bg-surface px-3 py-2 text-xs text-fg outline-none focus:border-accent"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-xs text-muted">
        Карточки — по одной на строку: вопрос | ответ
        <textarea
          value={cardsText}
          onChange={(event) => setCardsText(event.target.value)}
          rows={4}
          className="resize-none rounded-xl border border-border bg-surface px-3 py-2 font-mono text-xs text-fg outline-none focus:border-accent"
        />
      </label>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} icon={<X className="h-4 w-4" />}>
          Отмена
        </Button>
        <Button loading={saving} onClick={save} icon={<Save className="h-4 w-4" />}>
          Сохранить
        </Button>
      </div>
    </div>
  );
}

export function DocumentPage() {
  const params = useParams();
  const documentId = Number(params.documentId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  const validId = Number.isInteger(documentId) && documentId > 0;
  const documentQuery = useQuery({
    queryKey: ["document", documentId],
    queryFn: () => getDocument(documentId),
    enabled: validId,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.status === "processing" ? 2500 : false,
  });
  const aiQuery = useQuery({ queryKey: ["ai-status"], queryFn: getAiStatus });

  if (!validId) {
    return <EmptyState title="Некорректный документ" description="Проверьте ссылку." />;
  }

  if (documentQuery.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  if (documentQuery.isError || !documentQuery.data) {
    return (
      <EmptyState
        title="Не удалось открыть документ"
        description={
          documentQuery.error instanceof Error
            ? documentQuery.error.message
            : "Проверьте соединение с сервером."
        }
        action={
          <Button variant="secondary" onClick={() => documentQuery.refetch()}>
            Повторить
          </Button>
        }
      />
    );
  }

  const doc: DocumentDetail = documentQuery.data;
  const summary = doc.summary;
  const configured = aiQuery.data?.configured ?? true;

  const regenerate = async () => {
    setBusy(true);
    try {
      await generateSummary(doc.id);
      toast.success("Генерация конспекта запущена");
      queryClient.invalidateQueries({ queryKey: ["document", doc.id] });
      queryClient.invalidateQueries({ queryKey: ["documents"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось запустить генерацию");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Удалить документ и его конспект?")) return;
    try {
      await deleteDocument(doc.id);
      toast.success("Документ удалён");
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      navigate("/app/ai");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось удалить");
    }
  };

  const toNote = async () => {
    setSavingNote(true);
    try {
      const note = await summaryToNote(doc.id);
      toast.success("Заметка создана");
      queryClient.invalidateQueries({ queryKey: ["notes"] });
      navigate(`/app/notes/${note.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось создать заметку");
    } finally {
      setSavingNote(false);
    }
  };

  const exportMarkdown = () => {
    if (!summary) return;
    const markdown = summaryToMarkdown(doc.original_filename, summary);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement("a");
    const safe = doc.original_filename.replace(/\.[^.]+$/, "").slice(0, 80) || "summary";
    link.href = url;
    link.download = `${safe}-summary.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <Link
        to="/app/ai"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="h-4 w-4" /> AI-конспекты
      </Link>

      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <FileText className="h-5 w-5 shrink-0 text-accent" />
            <span className="truncate">{doc.original_filename}</span>
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 ${DOCUMENT_STATUS_STYLES[doc.status]}`}
            >
              {doc.status === "processing" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : doc.status === "ready" ? (
                <CheckCircle2 className="h-3 w-3" />
              ) : doc.status === "failed" ? (
                <AlertTriangle className="h-3 w-3" />
              ) : null}
              {DOCUMENT_STATUS_LABELS[doc.status]}
            </span>
            <span>{formatBytes(doc.size_bytes)}</span>
            <span>{formatDate(doc.created_at)}</span>
            <span>{doc.text_length.toLocaleString("ru-RU")} символов</span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            loading={busy}
            disabled={doc.status === "processing" || !configured}
            onClick={regenerate}
            icon={<RefreshCw className="h-4 w-4" />}
          >
            {summary ? "Перегенерировать" : "Создать конспект"}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={remove}
            icon={<Trash2 className="h-4 w-4" />}
          >
            Удалить
          </Button>
        </div>
      </header>

      {!configured ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          GigaChat не настроен на сервере — генерация конспектов недоступна.
        </div>
      ) : null}

      {doc.status === "processing" ? (
        <section className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-8 text-center shadow-card">
          <Loader2 className="h-8 w-8 animate-spin text-accent" />
          <p className="text-sm font-medium">GigaChat обрабатывает документ…</p>
          <p className="max-w-sm text-xs text-muted">
            Большие документы обрабатываются по частям, это может занять несколько минут.
            Страница обновится автоматически.
          </p>
        </section>
      ) : null}

      {doc.status === "failed" ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          {doc.error_message ?? "Не удалось создать конспект"}
        </div>
      ) : null}

      {summary ? (
        <section className="rounded-2xl border border-border bg-card p-5 shadow-card">
          {editing ? (
            <SummaryEditor
              summary={summary}
              documentId={doc.id}
              onCancel={() => setEditing(false)}
              onSaved={(updated) => {
                queryClient.setQueryData(["document", doc.id], {
                  ...doc,
                  summary: updated,
                  status: "ready",
                });
                queryClient.invalidateQueries({ queryKey: ["documents"] });
                setEditing(false);
              }}
            />
          ) : (
            <>
              <ReadOnlySummary summary={summary} onEdit={() => setEditing(true)} />
              <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-border pt-3">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={exportMarkdown}
                  icon={<Download className="h-4 w-4" />}
                >
                  Экспорт .md
                </Button>
                <Button
                  size="sm"
                  loading={savingNote}
                  onClick={toNote}
                  icon={<BookOpen className="h-4 w-4" />}
                >
                  Сохранить в заметки
                </Button>
              </div>
            </>
          )}
        </section>
      ) : doc.status !== "processing" ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="Конспект ещё не создан"
          description="Нажмите «Создать конспект», и GigaChat подготовит краткое содержание, понятия, тезисы, вопросы и карточки."
          action={
            <Button
              loading={busy}
              disabled={!configured}
              onClick={regenerate}
              icon={<Sparkles className="h-4 w-4" />}
            >
              Создать конспект
            </Button>
          }
        />
      ) : null}
    </div>
  );
}
