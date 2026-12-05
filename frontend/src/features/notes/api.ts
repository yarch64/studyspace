import { apiFetch } from "../../lib/api";
import type {
  NoteDetail,
  NoteGraph,
  NoteListItem,
  NoteVisibility,
  TagCount,
} from "../../types/api";

export interface NoteFilters {
  search?: string;
  tag?: string;
  sort?: "updated" | "created" | "title";
}

function buildQuery(filters: NoteFilters): string {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.tag) params.set("tag", filters.tag);
  if (filters.sort) params.set("sort", filters.sort);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function listNotes(filters: NoteFilters = {}): Promise<NoteListItem[]> {
  return apiFetch<NoteListItem[]>(`/notes${buildQuery(filters)}`);
}

export function listPublicNotes(
  filters: Pick<NoteFilters, "search" | "tag"> = {},
): Promise<NoteListItem[]> {
  return apiFetch<NoteListItem[]>(`/notes/public${buildQuery(filters)}`);
}

export function getNote(noteId: number): Promise<NoteDetail> {
  return apiFetch<NoteDetail>(`/notes/${noteId}`);
}

export function createNote(payload: {
  title: string;
  content?: string;
  visibility?: NoteVisibility;
  tags?: string[];
}): Promise<NoteDetail> {
  return apiFetch<NoteDetail>("/notes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateNote(
  noteId: number,
  payload: {
    title?: string;
    content?: string;
    visibility?: NoteVisibility;
    tags?: string[];
  },
): Promise<NoteDetail> {
  return apiFetch<NoteDetail>(`/notes/${noteId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteNote(noteId: number): Promise<void> {
  return apiFetch<void>(`/notes/${noteId}`, { method: "DELETE" });
}

export function publishNote(noteId: number): Promise<NoteDetail> {
  return apiFetch<NoteDetail>(`/notes/${noteId}/publish`, { method: "POST" });
}

export function listNoteLinks(noteId: number): Promise<NoteListItem[]> {
  return apiFetch<NoteListItem[]>(`/notes/${noteId}/links`);
}

export function addNoteLink(
  noteId: number,
  targetNoteId: number,
): Promise<NoteListItem> {
  return apiFetch<NoteListItem>(`/notes/${noteId}/links`, {
    method: "POST",
    body: JSON.stringify({ target_note_id: targetNoteId }),
  });
}

export function removeNoteLink(
  noteId: number,
  targetNoteId: number,
): Promise<void> {
  return apiFetch<void>(`/notes/${noteId}/links/${targetNoteId}`, {
    method: "DELETE",
  });
}

export function getNoteGraph(): Promise<NoteGraph> {
  return apiFetch<NoteGraph>("/notes/graph");
}

export function listTags(): Promise<TagCount[]> {
  return apiFetch<TagCount[]>("/notes/tags");
}
