import { apiFetch } from "../../lib/api";
import type { SearchResponse } from "../../types/api";

export type SearchType = "all" | "notes" | "rooms" | "discussions" | "users";

export function globalSearch(
  query: string,
  type: SearchType = "all",
): Promise<SearchResponse> {
  const params = new URLSearchParams({ q: query, type });
  return apiFetch<SearchResponse>(`/search?${params.toString()}`);
}
