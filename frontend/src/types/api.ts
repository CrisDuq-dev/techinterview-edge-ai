export type Language = "es" | "en";
export type Difficulty = "Junior" | "Mid" | "Senior";
export type SessionStatus = "in_progress" | "completed" | "blocked" | "abandoned";
export type RoleTrack =
  | "Backend Node.js"
  | "SQL & Bases de Datos"
  | "Frontend React"
  | "Arquitectura Cloud & Edge"
  | "Python & Data Engineering"
  | "QA & Pruebas de Software";

export interface InterviewSession {
  id: string;
  candidate_name: string;
  role_track: RoleTrack;
  difficulty: Difficulty;
  time_limit_seconds: number | null;
  total_questions: number;
  current_question_index: number;
  status: SessionStatus;
  overall_score: number | null;
  executive_summary: string | null;
  /** Idioma en el que se escribió el resumen (null = datos antiguos). */
  summary_lang: Language | null;
  /** 1 = creada mediante enlace de invitación. */
  via_invite?: number;
  created_at: string;
}

export interface InterviewTurn {
  id: string;
  session_id: string;
  turn_number: number;
  question_text: string;
  question_topic: string;
  /** Idioma en el que se generó la pregunta (null = datos antiguos). */
  question_lang: Language | null;
  expected_concepts_json: string;
  candidate_answer: string | null;
  time_taken_seconds: number | null;
  score_technical_accuracy: number | null;
  score_depth_clarity: number | null;
  score_edge_cases: number | null;
  turn_average_score: number | null;
  feedback_strengths: string | null;
  feedback_gaps: string | null;
  ideal_reference_answer: string | null;
  /** Idioma del feedback y la respuesta ideal (null = datos antiguos). */
  feedback_lang: Language | null;
  /** Cuándo se mostró la pregunta por primera vez (hora del servidor). */
  started_at: string | null;
  answered_at: string | null;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiErrorBody;

// ─── Cuentas ───────────────────────────────────────────

export type UserRole = "interviewer" | "practice";

export interface AuthUser {
  id: string;
  username: string;
  display_name: string;
  role: UserRole;
  /** null = "Sin empresa" (cuenta de práctica). */
  company: string | null;
  created_at: string;
}

/** Configuración de la prueba fijada por el entrevistador. */
export interface InviteConfig {
  role_track: RoleTrack;
  difficulty: Difficulty;
  total_questions: 3 | 5 | 7;
  time_limit_seconds: 180 | 300 | null;
}

/** Enlace de invitación del entrevistador. */
export interface InviteInfo {
  token: string;
  path: string;
  is_active: boolean;
  created_at: string;
  /** Caducidad del enlace (SQLite datetime). null = legado. */
  expires_at: string | null;
  /** true si ya pasó expires_at. */
  is_expired: boolean;
  /** Minutos de validez (p. ej. 30). */
  ttl_minutes: number;
  /** null = aún no configurado. */
  config: InviteConfig | null;
}

// ─── Chat TECHI ───

export type ChatStatus = "requested" | "active" | "declined" | "expired" | "closed";

export interface ChatMessage {
  id: number;
  sender: "participant" | "interviewer";
  body: string;
  created_at: string;
}

/** Hilo visto por el participante. */
export interface ChatThreadView {
  id: string;
  status: ChatStatus;
  interviewer_name: string;
}

export interface ChatPollResult {
  status: ChatStatus;
  interviewer_name: string;
  messages: ChatMessage[];
}

/** Conversación pendiente o activa en la bandeja del entrevistador. */
export interface InboxThread {
  id: string;
  participant_name: string;
  status: "requested" | "active";
  created_at: string;
  unread: number;
  last_message_id: number | null;
}
