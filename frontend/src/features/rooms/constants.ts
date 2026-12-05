import type { MemberStatus, RoomCategory, RoomRole, TimerMode } from "../../types/api";

export const CATEGORY_LABELS: Record<RoomCategory, string> = {
  programming: "Программирование",
  math: "Математика",
  physics: "Физика",
  informatics: "Информатика",
  english: "Английский язык",
  other: "Другое",
};

export const CATEGORY_OPTIONS = (
  Object.keys(CATEGORY_LABELS) as RoomCategory[]
).map((value) => ({ value, label: CATEGORY_LABELS[value] }));

export const STATUS_LABELS: Record<MemberStatus, string> = {
  studying: "Учусь",
  break: "Перерыв",
  away: "Отошёл",
};

export const STATUS_COLORS: Record<MemberStatus, string> = {
  studying: "bg-success",
  break: "bg-amber-400",
  away: "bg-muted",
};

export const ROLE_LABELS: Record<RoomRole, string> = {
  owner: "Владелец",
  moderator: "Модератор",
  member: "Участник",
};

export const MODE_LABELS: Record<TimerMode, string> = {
  work: "Работа",
  break: "Перерыв",
  long_break: "Длинный перерыв",
};

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
