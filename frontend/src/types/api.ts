export interface User {
  id: number;
  username: string;
  email: string;
  avatar_url: string | null;
  bio: string | null;
  created_at: string;
  updated_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface DailyActivity {
  day: string;
  minutes: number;
}

export interface ActivityItem {
  activity_type: string;
  created_at: string;
}

export interface DashboardOverview {
  user: User;
  stats: {
    study_minutes_week: number;
    sessions_week: number;
    notes_count: number;
    rooms_count: number;
  };
  activity: DailyActivity[];
  recent_notes: Array<Record<string, unknown>>;
  active_rooms: Array<Record<string, unknown>>;
  recent_activity: ActivityItem[];
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  password_confirm: string;
}
