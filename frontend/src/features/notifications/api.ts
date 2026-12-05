import { apiFetch } from "../../lib/api";
import type { NotificationItem, UnreadCount } from "../../types/api";

export function listNotifications(
  unreadOnly = false,
): Promise<NotificationItem[]> {
  return apiFetch<NotificationItem[]>(
    `/notifications?unread_only=${unreadOnly}`,
  );
}

export function getUnreadCount(): Promise<UnreadCount> {
  return apiFetch<UnreadCount>("/notifications/unread-count");
}

export function markNotificationsRead(ids?: number[]): Promise<{ updated: number }> {
  return apiFetch<{ updated: number }>("/notifications/read", {
    method: "POST",
    body: JSON.stringify({ ids: ids ?? null }),
  });
}

export function deleteNotification(id: number): Promise<void> {
  return apiFetch<void>(`/notifications/${id}`, { method: "DELETE" });
}
