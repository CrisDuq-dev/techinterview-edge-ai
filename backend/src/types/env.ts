/**
 * Cloudflare Worker environment bindings.
 */
export interface Env {
  DB: D1Database;
  AI: Ai;
  ASSETS: Fetcher;
  ENVIRONMENT: string;
  /** Opcional: orígenes extra permitidos por CORS, separados por coma. */
  ALLOWED_ORIGINS?: string;
  /** Opcional: tope diario de peticiones que usan IA (0 o vacío = sin tope). */
  AI_DAILY_LIMIT?: string;
}

/**
 * Typed AI binding for Workers AI.
 */
export interface Ai {
  run(
    model: string,
    options: {
      messages: Array<{ role: string; content: string }>;
      response_format?: {
        type: "json_schema";
        json_schema: {
          type: "object";
          properties: Record<string, unknown>;
          required?: string[];
          additionalProperties?: boolean;
        };
      };
      max_tokens?: number;
      temperature?: number;
    }
  ): Promise<{ response: string } | Record<string, unknown>>;
}
