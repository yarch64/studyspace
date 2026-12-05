import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  File,
  FileText,
  Loader2,
  Sparkles,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button, Spinner } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { toast } from "../../stores/toast";
import type { DocumentItem } from "../../types/api";
import { getAiStatus, listDocuments, uploadDocument } from "./api";
import {
  DOCUMENT_STATUS_LABELS,
  DOCUMENT_STATUS_STYLES,
  formatBytes,
  formatDate,
} from "./constants";

const STATUS_ICONS = {
  uploaded: File,
  processing: Loader2,
  ready: CheckCircle2,
  failed: AlertTriangle,
};

function DocumentCard({
  document,
  onOpen,
}: {
  document: DocumentItem;
  onOpen: () => void;
}) {
  const StatusIcon = STATUS_ICONS[document.status];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 text-left shadow-card transition-colors hover:border-accent/50"
    >
      <div className="rounded-xl bg-accent-soft p-2.5 text-accent">
        {document.mime_type === "application/pdf" ? (
          <FileText className="h-5 w-5" />
        ) : (
          <File className="h-5 w-5" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{document.original_filename}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <span>{formatBytes(document.size_bytes)}</span>
          <span>{formatDate(document.created_at)}</span>
          <span>{document.text_length.toLocaleString("ru-RU")} символов</span>
        </p>
      </div>
      <span
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${DOCUMENT_STATUS_STYLES[document.status]}`}
      >
        <StatusIcon
          className={`h-3.5 w-3.5 ${document.status === "processing" ? "animate-spin" : ""}`}
        />
        {DOCUMENT_STATUS_LABELS[document.status]}
      </span>
    </button>
  );
}

export function DocumentsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const aiQuery = useQuery({ queryKey: ["ai-status"], queryFn: getAiStatus });
  const documentsQuery = useQuery({
    queryKey: ["documents"],
    queryFn: listDocuments,
  });

  const handleFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pdf") && !lower.endsWith(".txt")) {
      toast.error("Поддерживаются только файлы PDF и TXT");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Файл больше 20 МБ");
      return;
    }
    setUploading(true);
    try {
      const document = await uploadDocument(file);
      toast.success("Документ загружен");
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      navigate(`/app/ai/${document.id}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Не удалось загрузить документ",
      );
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <BrainCircuit className="h-5 w-5 text-accent" />
            AI-конспекты
          </h1>
          <p className="mt-1 text-sm text-muted">
            Загрузите PDF или TXT — GigaChat сделает краткое содержание, понятия,
            вопросы и карточки.
          </p>
        </div>
        {aiQuery.data ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
              aiQuery.data.configured
                ? "border-success/40 text-success"
                : "border-danger/40 text-danger"
            }`}
          >
            {aiQuery.data.configured ? "GigaChat подключён" : "GigaChat не настроен"}
            <span className="text-muted">· {aiQuery.data.model}</span>
          </span>
        ) : null}
      </header>

      {aiQuery.data && !aiQuery.data.configured ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          GigaChat не настроен на сервере — загрузка работает, но генерация конспектов
          будет недоступна.
        </div>
      ) : null}

      <section className="rounded-2xl border border-dashed border-border bg-card p-6 text-center shadow-card">
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.txt,application/pdf,text/plain"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleFile(file);
          }}
        />
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
          <Upload className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium">Загрузить учебный материал</p>
        <p className="mt-1 text-xs text-muted">PDF или TXT, до 20 МБ</p>
        <Button
          className="mt-4"
          loading={uploading}
          onClick={() => inputRef.current?.click()}
          icon={<Upload className="h-4 w-4" />}
        >
          Выбрать файл
        </Button>
      </section>

      {documentsQuery.isLoading ? (
        <div className="flex min-h-[30vh] items-center justify-center text-muted">
          <Spinner className="h-6 w-6" />
        </div>
      ) : documentsQuery.isError ? (
        <EmptyState
          title="Не удалось загрузить документы"
          description={
            documentsQuery.error instanceof Error
              ? documentsQuery.error.message
              : "Проверьте соединение с сервером."
          }
          action={
            <Button variant="secondary" onClick={() => documentsQuery.refetch()}>
              Повторить
            </Button>
          }
        />
      ) : documentsQuery.data && documentsQuery.data.length > 0 ? (
        <div className="flex flex-col gap-2">
          {documentsQuery.data.map((document) => (
            <DocumentCard
              key={document.id}
              document={document}
              onOpen={() => navigate(`/app/ai/${document.id}`)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="Документов пока нет"
          description="Загрузите первый PDF или TXT, чтобы получить структурированный конспект."
        />
      )}
    </div>
  );
}
