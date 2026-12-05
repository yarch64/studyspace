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

export type RoomCategory =
  | "programming"
  | "math"
  | "physics"
  | "informatics"
  | "english"
  | "other";

export type TimerMode = "work" | "break" | "long_break";
export type MemberStatus = "studying" | "break" | "away";
export type RoomRole = "owner" | "moderator" | "member";

export interface RoomMember {
  user_id: number;
  username: string;
  avatar_url: string | null;
  role: RoomRole;
  status: MemberStatus;
  joined_at: string;
  online: boolean;
}

export interface RoomTimer {
  mode: TimerMode;
  duration_seconds: number;
  remaining_seconds: number;
  is_running: boolean;
  ends_at: string | null;
  completed_work_sessions: number;
  work_seconds: number;
  break_seconds: number;
  long_break_seconds: number;
  server_time: string;
}

export interface RoomListItem {
  id: number;
  title: string;
  description: string | null;
  category: RoomCategory;
  visibility: "public" | "private";
  max_members: number;
  owner_id: number;
  owner_username: string;
  members_count: number;
  my_role: RoomRole | null;
  created_at: string;
}

export interface RoomDetail extends RoomListItem {
  invite_code: string | null;
  members: RoomMember[];
  timer: RoomTimer;
}

export interface CreateRoomPayload {
  title: string;
  description?: string | null;
  category: RoomCategory;
  visibility: "public" | "private";
  max_members: number;
}

export interface RoomHistoryItem {
  user_id: number;
  username: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
}
