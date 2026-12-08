/**
 * Domain types shared across layers.
 */

export type Difficulty = "Junior" | "Mid" | "Senior";
export type SessionStatus = "in_progress" | "completed" | "blocked" | "abandoned";
export type Language = "es" | "en";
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
  /** Idioma en el que se escribió executive_summary (null = datos antiguos). */
  summary_lang: Language | null;
  /** Cuenta dueña de la entrevista (null = hecha sin iniciar sesión). */
  user_id: string | null;
  /** Navegador dueño de la entrevista (null = datos anteriores a la migración 0003). */
  owner_id: string | null;
  /** 1 = sesión creada mediante enlace de invitación de un entrevistador. */
  via_invite: number;
  /** Infracciones de anti-trampa registradas (a la 2ª la sesión pasa a "blocked"). */
  cheat_warnings: number;
  created_at: string;
}

export interface InterviewTurn {
  id: string;
  session_id: string;
  turn_number: number;
  question_text: string;
  question_topic: string;
  /** Idioma en el que se generaron question_text y question_topic (null = datos antiguos). */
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
  /** Idioma del feedback y de la respuesta ideal (null = datos antiguos). */
  feedback_lang: Language | null;
  /** Cuándo se mostró la pregunta por primera vez (hora del servidor, UTC). */
  started_at: string | null;
  answered_at: string | null;
}

export interface GeneratedQuestion {
  question_text: string;
  question_topic: string;
  expected_concepts: string[];
}

export interface EvaluationResult {
  score_technical_accuracy: number;
  score_depth_clarity: number;
  score_edge_cases: number;
  feedback_strengths: string;
  feedback_gaps: string;
  ideal_reference_answer: string;
}

export interface SessionWithTurns {
  session: InterviewSession;
  turns: InterviewTurn[];
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

// ─── Cuentas ───────────────────────────────────────────

export type UserRole = "interviewer" | "practice";

/** Fila completa de la tabla users (incluye datos secretos: no se envía al navegador). */
export interface UserRow {
  id: string;
  username: string;
  display_name: string;
  role: UserRole;
  company: string | null;
  password_hash: string;
  password_salt: string;
  password_iterations: number;
  recovery_hash: string;
  created_at: string;
}

/** Lo único que se le muestra al navegador sobre una cuenta. */
export interface AuthUser {
  id: string;
  username: string;
  display_name: string;
  role: UserRole;
  company: string | null;
  created_at: string;
}

/** Quién hace la petición: el navegador (siempre) y la cuenta (si inició sesión). */
export interface Principal {
  ownerId: string;
  userId: string | null;
}

/** Información pública de un enlace de invitación. */
export interface InviteInfo {
  token: string;
  path: string;
  is_active: boolean;
  created_at: string;
}
