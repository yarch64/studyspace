import { apiFetch } from "../../lib/api";
import type {
  AiStatus,
  DocumentDetail,
  DocumentItem,
  DocumentSummary,
  NoteDetail,
  SummaryUpdatePayload,
} from "../../types/api";

export function getAiStatus(): Promise<AiStatus> {
  return apiFetch<AiStatus>("/ai/status");
}

export function listDocuments(): Promise<DocumentItem[]> {
  return apiFetch<DocumentItem[]>("/documents");
}

export function uploadDocument(file: File): Promise<DocumentDetail> {
  const form = new FormData();
  form.append("file", file);
  return apiFetch<DocumentDetail>("/documents/upload", {
    method: "POST",
    body: form,
  });
}

export function getDocument(documentId: number): Promise<DocumentDetail> {
  return apiFetch<DocumentDetail>(`/documents/${documentId}`);
}

export function deleteDocument(documentId: number): Promise<void> {
  return apiFetch<void>(`/documents/${documentId}`, { method: "DELETE" });
}

export function generateSummary(documentId: number): Promise<DocumentDetail> {
  return apiFetch<DocumentDetail>(`/documents/${documentId}/generate-summary`, {
    method: "POST",
  });
}

export function getSummary(documentId: number): Promise<DocumentSummary> {
  return apiFetch<DocumentSummary>(`/documents/${documentId}/summary`);
}

export function updateSummary(
  documentId: number,
  payload: SummaryUpdatePayload,
): Promise<DocumentSummary> {
  return apiFetch<DocumentSummary>(`/documents/${documentId}/summary`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function summaryToNote(documentId: number): Promise<NoteDetail> {
  return apiFetch<NoteDetail>(`/documents/${documentId}/summary/to-note`, {
    method: "POST",
  });
}
