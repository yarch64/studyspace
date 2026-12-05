import type { DocumentStatus } from "../../types/api";

export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, string> = {
  uploaded: "Загружен",
  processing: "Обработка",
  ready: "Готов",
  failed: "Ошибка",
};

export const DOCUMENT_STATUS_STYLES: Record<DocumentStatus, string> = {
  uploaded: "border-border bg-surface text-muted",
  processing: "border-amber-400/40 bg-amber-400/10 text-amber-500",
  ready: "border-success/40 bg-success/10 text-success",
  failed: "border-danger/40 bg-danger/10 text-danger",
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
