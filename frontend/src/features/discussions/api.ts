import { apiFetch } from "../../lib/api";
import type {
  ArgumentNode,
  ArgumentPayload,
  ArgumentSource,
  DiscussionDetail,
  DiscussionListItem,
  RoomCategory,
  VoteResult,
} from "../../types/api";

export interface DiscussionFilters {
  search?: string;
  category?: RoomCategory | "";
  sort?: "recent" | "popular";
}

export function listDiscussions(
  filters: DiscussionFilters = {},
): Promise<DiscussionListItem[]> {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.category) params.set("category", filters.category);
  if (filters.sort) params.set("sort", filters.sort);
  const query = params.toString();
  return apiFetch<DiscussionListItem[]>(
    `/discussions${query ? `?${query}` : ""}`,
  );
}

export function createDiscussion(payload: {
  title: string;
  main_question: string;
  description?: string | null;
  category: RoomCategory;
}): Promise<DiscussionDetail> {
  return apiFetch<DiscussionDetail>("/discussions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function getDiscussion(
  discussionId: number,
  sort: "popularity" | "time" | "replies" = "popularity",
): Promise<DiscussionDetail> {
  return apiFetch<DiscussionDetail>(
    `/discussions/${discussionId}?sort=${sort}`,
  );
}

export function deleteDiscussion(discussionId: number): Promise<void> {
  return apiFetch<void>(`/discussions/${discussionId}`, { method: "DELETE" });
}

export function createArgument(
  discussionId: number,
  payload: ArgumentPayload,
): Promise<ArgumentNode> {
  return apiFetch<ArgumentNode>(`/discussions/${discussionId}/arguments`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function replyToArgument(
  argumentId: number,
  payload: ArgumentPayload,
): Promise<ArgumentNode> {
  return apiFetch<ArgumentNode>(`/arguments/${argumentId}/reply`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateArgument(
  argumentId: number,
  payload: { content?: string; stance?: string },
): Promise<ArgumentNode> {
  return apiFetch<ArgumentNode>(`/arguments/${argumentId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteArgument(argumentId: number): Promise<void> {
  return apiFetch<void>(`/arguments/${argumentId}`, { method: "DELETE" });
}

export function voteArgument(argumentId: number): Promise<VoteResult> {
  return apiFetch<VoteResult>(`/arguments/${argumentId}/vote`, {
    method: "POST",
  });
}

export function unvoteArgument(argumentId: number): Promise<void> {
  return apiFetch<void>(`/arguments/${argumentId}/vote`, {
    method: "DELETE",
  });
}

export function addArgumentSource(
  argumentId: number,
  payload: { url: string; title?: string | null },
): Promise<ArgumentSource> {
  return apiFetch<ArgumentSource>(`/arguments/${argumentId}/sources`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function removeArgumentSource(
  argumentId: number,
  sourceId: number,
): Promise<void> {
  return apiFetch<void>(`/arguments/${argumentId}/sources/${sourceId}`, {
    method: "DELETE",
  });
}
