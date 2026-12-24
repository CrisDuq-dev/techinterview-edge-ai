import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import app from "../node_modules/.cache/app.mjs";

// D1 simulado sobre SQLite en memoria e IA falsa: no toca tus datos ni gasta IA.
const db = new DatabaseSync(":memory:");
for (const f of readdirSync("migrations").sort()) db.exec(readFileSync(`migrations/${f}`, "utf8"));
const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  first: async () => db.prepare(sql).get(...args) ?? null,
  all: async () => ({ results: db.prepare(sql).all(...args) }),
  run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
});
let fail = false;
const env = {
  DB: { prepare: (s) => stmt(s), batch: async (l) => Promise.all(l.map((s) => s.all())) },
  AI: {
    run: async () => {
      if (fail) throw new Error("detalle-secreto");
      return { response: { question_text: "q", question_topic: "t", expected_concepts: ["secreto"],
        score_technical_accuracy: 5, score_depth_clarity: 5, score_edge_cases: 5,
        feedback_strengths: "a", feedback_gaps: "b", ideal_reference_answer: "c" } };
    },
  },
};
const post = async (path, body) => {
  const res = await app.fetch(new Request(`http://localhost/api/v1${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Id": crypto.randomUUID().replace(/^.{8}/, "aaaaaaaa").slice(0, 8) + "-1111-4111-8111-111111111111" },
    body: JSON.stringify(body),
  }), env);
  return { status: res.status, json: await res.json() };
};

test("oculta la clave, no se traba si la IA falla y no permite doble respuesta", async () => {
  const created = await post("/sessions", { candidate_name: "Ana", role_track: "Frontend React", difficulty: "Junior", total_questions: 3 });
  assert.equal(created.status, 201);
  const { session, current_turn } = created.json.data;
  assert.equal(current_turn.expected_concepts_json, "[]");

  const url = `/sessions/${session.id}/turns/${current_turn.id}/answer`;
  const answer = { candidate_answer: "una respuesta suficientemente larga" };
  fail = true;
  const failed = await post(url, answer);
  assert.equal(failed.status, 500);
  assert.ok(!JSON.stringify(failed.json).includes("detalle-secreto"));
  fail = false;
  assert.equal((await post(url, answer)).status, 200);
  assert.equal((await post(url, answer)).status, 409);
});
