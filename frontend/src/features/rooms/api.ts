import { apiFetch } from "../../lib/api";
import type {
  CreateRoomPayload,
  RoomDetail,
  RoomHistoryItem,
  RoomListItem,
} from "../../types/api";

export interface RoomFilters {
  category?: string;
  search?: string;
  mine?: boolean;
}

export function listRooms(filters: RoomFilters): Promise<RoomListItem[]> {
  const params = new URLSearchParams();
  if (filters.category) params.set("category", filters.category);
  if (filters.search) params.set("search", filters.search);
  if (filters.mine) params.set("mine", "true");
  const query = params.toString();
  return apiFetch<RoomListItem[]>(`/rooms${query ? `?${query}` : ""}`);
}

export function getRoom(roomId: number): Promise<RoomDetail> {
  return apiFetch<RoomDetail>(`/rooms/${roomId}`);
}

export function createRoom(payload: CreateRoomPayload): Promise<RoomDetail> {
  return apiFetch<RoomDetail>("/rooms", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function joinRoom(roomId: number, inviteCode?: string): Promise<RoomDetail> {
  return apiFetch<RoomDetail>(`/rooms/${roomId}/join`, {
    method: "POST",
    body: JSON.stringify({ invite_code: inviteCode ?? null }),
  });
}

export function joinByCode(inviteCode: string): Promise<RoomDetail> {
  return apiFetch<RoomDetail>("/rooms/join-by-code", {
    method: "POST",
    body: JSON.stringify({ invite_code: inviteCode.trim() }),
  });
}

export function leaveRoom(roomId: number): Promise<void> {
  return apiFetch<void>(`/rooms/${roomId}/leave`, { method: "POST" });
}

export function deleteRoom(roomId: number): Promise<void> {
  return apiFetch<void>(`/rooms/${roomId}`, { method: "DELETE" });
}

export function getRoomHistory(roomId: number): Promise<RoomHistoryItem[]> {
  return apiFetch<RoomHistoryItem[]>(`/rooms/${roomId}/history`);
}
