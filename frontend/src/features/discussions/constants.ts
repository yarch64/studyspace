import type { ArgumentStance } from "../../types/api";

export const MAX_ARGUMENT_DEPTH = 5;

export const STANCE_LABELS: Record<ArgumentStance, string> = {
  pro: "За",
  con: "Против",
  neutral: "Уточнение",
};

export const STANCE_STYLES: Record<ArgumentStance, string> = {
  pro: "border-success/40 bg-success/10 text-success",
  con: "border-danger/40 bg-danger/10 text-danger",
  neutral: "border-border bg-surface text-muted",
};

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
