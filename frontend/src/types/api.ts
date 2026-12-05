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
  recent_notes: Array<{
    id: number;
    title: string;
    visibility: "private" | "public";
    updated_at: string;
  }>;
  active_rooms: Array<{
    id: number;
    title: string;
    role: string;
    members_count: number;
  }>;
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

export type NoteVisibility = "private" | "public";

export interface NoteListItem {
  id: number;
  title: string;
  excerpt: string;
  visibility: NoteVisibility;
  tags: string[];
  links_count: number;
  author_id: number;
  author_username: string;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface NoteDetail extends NoteListItem {
  content: string;
}

export interface NoteGraphNode {
  id: number;
  title: string;
  visibility: NoteVisibility;
}

export interface NoteGraphEdge {
  source: number;
  target: number;
}

export interface NoteGraph {
  nodes: NoteGraphNode[];
  edges: NoteGraphEdge[];
}

export interface TagCount {
  name: string;
  count: number;
}

export type ArgumentStance = "pro" | "con" | "neutral";

export interface ArgumentSource {
  id: number;
  url: string;
  title: string | null;
}

export interface ArgumentNode {
  id: number;
  parent_id: number | null;
  author_id: number;
  author_username: string;
  content: string;
  stance: ArgumentStance;
  depth: number;
  votes: number;
  my_vote: boolean;
  sources: ArgumentSource[];
  replies: ArgumentNode[];
  created_at: string;
  updated_at: string;
}

export interface DiscussionListItem {
  id: number;
  title: string;
  main_question: string;
  category: RoomCategory;
  author_id: number;
  author_username: string;
  arguments_count: number;
  votes_count: number;
  created_at: string;
  updated_at: string;
}

export interface DiscussionDetail extends DiscussionListItem {
  description: string | null;
  arguments: ArgumentNode[];
}

export interface VoteResult {
  argument_id: number;
  votes: number;
  my_vote: boolean;
}

export interface ArgumentPayload {
  content: string;
  stance: ArgumentStance;
  sources?: Array<{ url: string; title?: string | null }>;
}

export type DocumentStatus = "uploaded" | "processing" | "ready" | "failed";

export interface KeyConcept {
  term: string;
  explanation: string;
}

export interface Flashcard {
  question: string;
  answer: string;
}

export interface DocumentSummary {
  summary_content: string;
  key_concepts: KeyConcept[];
  main_points: string[];
  questions: string[];
  flashcards: Flashcard[];
  created_at: string;
  updated_at: string;
}

export interface DocumentItem {
  id: number;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  status: DocumentStatus;
  error_message: string | null;
  text_length: number;
  has_summary: boolean;
  created_at: string;
  updated_at: string;
}

export interface DocumentDetail extends DocumentItem {
  summary: DocumentSummary | null;
}

export interface SummaryUpdatePayload {
  summary_content?: string;
  key_concepts?: KeyConcept[];
  main_points?: string[];
  questions?: string[];
  flashcards?: Flashcard[];
}

export interface AiStatus {
  provider: string;
  configured: boolean;
  model: string;
}

export interface StatsOverview {
  total_seconds: number;
  today_seconds: number;
  week_seconds: number;
  month_seconds: number;
  sessions_count: number;
  sessions_week: number;
  average_seconds: number;
  notes_count: number;
  rooms_visited: number;
  discussions_count: number;
  documents_count: number;
}

export interface ActivityPoint {
  day: string;
  seconds: number;
}

export interface CategoryStat {
  category: RoomCategory;
  seconds: number;
}

export interface SessionItem {
  id: number;
  room_id: number;
  room_title: string;
  category: RoomCategory;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
}

export interface SearchNoteItem {
  id: number;
  title: string;
  excerpt: string;
  author_username: string;
}

export interface SearchRoomItem {
  id: number;
  title: string;
  description: string | null;
  category: RoomCategory;
  members_count: number;
}

export interface SearchDiscussionItem {
  id: number;
  title: string;
  main_question: string;
  category: RoomCategory;
  arguments_count: number;
}

export interface SearchUserItem {
  id: number;
  username: string;
  bio: string | null;
}

export interface SearchResponse {
  notes: SearchNoteItem[];
  rooms: SearchRoomItem[];
  discussions: SearchDiscussionItem[];
  users: SearchUserItem[];
}

export interface NotificationItem {
  id: number;
  type: string;
  payload: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface UnreadCount {
  count: number;
}
