import type { Context } from "hono";
import { z } from "zod";
import { TranslationService } from "../services/TranslationService";
import type { Env } from "../types/env";
import { requireOwnerId } from "../utils/owner";
import { ValidationError } from "../utils/errors";

const MAX_TOTAL_CHARS = 80_000;

const TranslateSchema = z
  .object({
    target: z.enum(["es", "en"]),
    texts: z.array(z.string().max(8000)).min(1).max(60),
  })
  .refine((v) => v.texts.reduce((n, t) => n + t.length, 0) <= MAX_TOTAL_CHARS, {
    message: "texts: total size too large",
  });

export class TranslateController {
  async translate(c: Context<{ Bindings: Env }>) {
    const body = await c.req.json().catch(() => null);
    const parsed = TranslateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
      );
    }

    const translations = await new TranslationService(c.env).translate(
      parsed.data.texts,
      parsed.data.target,
      requireOwnerId(c) // caché separada por navegador: nadie altera la de otro
    );

    return c.json({ success: true, data: { translations } });
  }
}
