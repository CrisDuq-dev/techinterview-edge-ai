import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "./types/env";
import { errorHandler } from "./middleware/errorHandler";
import { sessionsRouter } from "./routes/sessions";
import { translateRouter } from "./routes/translate";
import { authRouter } from "./routes/auth";
import { invitesRouter } from "./routes/invites";
import { chatRouter } from "./routes/chat";
import { netRouter } from "./routes/net";

/**
 * TechInterview Edge AI — Cloudflare Worker entry point.
 * Serves /api/v1/* and falls through to SPA assets for everything else.
 */
const app = new Hono<{ Bindings: Env }>();

app.onError(errorHandler);

// La app y la API salen del mismo dominio, así que en producción no hace falta CORS.
// Solo se permiten los orígenes de desarrollo local y los que se listen en ALLOWED_ORIGINS.
const DEV_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:8787",
  "http://127.0.0.1:8787",
];

app.use(
  "/api/*",
  cors({
    origin: (origin, c) => {
      const extra = (c.env.ALLOWED_ORIGINS ?? "")
        .split(",")
        .map((o: string) => o.trim())
        .filter(Boolean);
      const isLocal = ["localhost", "127.0.0.1"].includes(new URL(c.req.url).hostname);
      return [...(isLocal ? DEV_ORIGINS : []), ...extra].includes(origin) ? origin : null;
    },
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "X-Owner-Id"],
    exposeHeaders: ["Retry-After"],
  })
);

app.get("/api/health", (c) =>
  c.json({ success: true, data: { status: "ok", service: "techinterview-edge-ai" } })
);

app.route("/api/v1/sessions", sessionsRouter);
app.route("/api/v1/translate", translateRouter);
app.route("/api/v1/auth", authRouter);
app.route("/api/v1/invites", invitesRouter);
app.route("/api/v1/chat", chatRouter);
app.route("/api/v1/net", netRouter);

// SPA fallback: let Cloudflare Assets handle non-API routes
app.all("*", async (c) => {
  // If ASSETS binding is available (production / wrangler with assets), proxy to it
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.json(
    { success: false, error: { code: "NOT_FOUND", message: "Route not found" } },
    404
  );
});

export default app;
