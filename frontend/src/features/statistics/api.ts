import { apiFetch } from "../../lib/api";
import type {
  ActivityPoint,
  CategoryStat,
  SessionItem,
  StatsOverview,
} from "../../types/api";

export function getStatsOverview(): Promise<StatsOverview> {
  return apiFetch<StatsOverview>("/statistics/overview");
}

export function getActivity(days: number): Promise<ActivityPoint[]> {
  return apiFetch<ActivityPoint[]>(`/statistics/activity?days=${days}`);
}

export function getCategories(): Promise<CategoryStat[]> {
  return apiFetch<CategoryStat[]>("/statistics/categories");
}

export function getSessions(limit = 50): Promise<SessionItem[]> {
  return apiFetch<SessionItem[]>(`/statistics/sessions?limit=${limit}`);
}
