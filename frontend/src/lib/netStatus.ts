import { useSyncExternalStore } from "react";

/**
 * Monitor de conexión de la app (singleton).
 *  - Latencia: un ping mínimo al servidor cada pocos segundos.
 *  - Bajada / subida: una prueba pequeña (≈300 KB / 100 KB) cada 5 minutos o al pedirla.
 *  - IA: el servidor la comprueba y comparte el resultado (máximo una vez cada 2 minutos en todo el sistema).
 * Todo se pausa o se espacia cuando la pestaña no está visible.
 */
export type ConnState = "online" | "slow" | "offline";
export type AiState = "unknown" | "ok" | "down";
export type NetEventKind = "offline" | "online" | "slow" | "ai-down" | "ai-up";

export interface NetSnapshot {
  state: ConnState;
  latencyMs: number | null;
  /** Mbps estimados (null = aún sin medir). */
  downMbps: number | null;
  upMbps: number | null;
  ai: AiState;
  measuring: boolean;
  /** Último cambio importante (para avisar con un mensaje breve). */
  lastEvent: { id: number; kind: NetEventKind } | null;
}

const BASE = "/api/v1/net";
const DOWN_BYTES = 300_000;
const UP_BYTES = 100_000;
const SPEED_EVERY_MS = 5 * 60_000;
const AI_EVERY_MS = 2 * 60_000;
const SLOW_LATENCY_MS = 1200;
const SLOW_DOWN_MBPS = 0.4;

let snap: NetSnapshot = {
  state: typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "online",
  latencyMs: null,
  downMbps: null,
  upMbps: null,
  ai: "unknown",
  measuring: false,
  lastEvent: null,
};
const listeners = new Set<() => void>();
let eventId = 0;
let started = false;
let timer: number | undefined;
let failures = 0;
let nextSpeedAt = 0;
let nextAiAt = 0;
let lastForcedAiAt = 0;

function set(patch: Partial<NetSnapshot>) {
  snap = { ...snap, ...patch };
  listeners.forEach((l) => l());
}
function emit(kind: NetEventKind) {
  set({ lastEvent: { id: ++eventId, kind } });
}

async function timedFetch(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const id = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, cache: "no-store", signal: ctrl.signal });
  } finally {
    window.clearTimeout(id);
  }
}

/** Latencia en ms, o null si no hubo respuesta. */
async function ping(): Promise<number | null> {
  const t0 = performance.now();
  try {
    const res = await timedFetch(`${BASE}/ping?_=${Date.now()}`, {}, 6000);
    if (!res.ok) return null;
    await res.arrayBuffer();
    return Math.round(performance.now() - t0);
  } catch {
    return null;
  }
}

function classify(latency: number | null, down: number | null): ConnState {
  if (latency !== null && latency > SLOW_LATENCY_MS) return "slow";
  if (down !== null && down < SLOW_DOWN_MBPS) return "slow";
  return "online";
}

/** Estado actual leído "en fresco" (evita que TypeScript asuma que no cambió tras un await). */
function currentState(): ConnState {
  return snap.state;
}

function markOffline() {
  if (snap.state === "offline") return;
  set({ state: "offline", latencyMs: null });
  emit("offline");
}

function markOnline(latency: number) {
  const before = snap.state;
  const next = classify(latency, snap.downMbps);
  set({ state: next, latencyMs: latency });
  if (before === "offline") {
    emit("online");
    nextSpeedAt = 0; // al volver la conexión, se vuelve a medir
    nextAiAt = 0;
  } else if (before === "online" && next === "slow") {
    emit("slow");
  }
}

const round1 = (n: number) => Math.round(Math.min(n, 999) * 10) / 10;

/** Estima Mbps; descuenta la latencia (en archivos pequeños pesa mucho) con un piso para no inflar. */
function mbps(bytes: number, elapsedMs: number, latencyMs: number): number {
  const elapsed = elapsedMs / 1000;
  const secs = Math.max(elapsed - (latencyMs / 1000) * 0.8, elapsed * 0.35, 0.02);
  return round1((bytes * 8) / secs / 1e6);
}

async function speedTest() {
  if (snap.measuring || snap.state === "offline") return;
  set({ measuring: true });
  try {
    const lat = snap.latencyMs ?? 50;

    const d0 = performance.now();
    const res = await timedFetch(`${BASE}/down?bytes=${DOWN_BYTES}&_=${Date.now()}`, {}, 20000);
    const buf = await res.arrayBuffer();
    const down = mbps(buf.byteLength, performance.now() - d0, lat);

    const u0 = performance.now();
    await timedFetch(
      `${BASE}/up`,
      { method: "POST", body: new Uint8Array(UP_BYTES), headers: { "Content-Type": "application/octet-stream" } },
      20000
    );
    const up = mbps(UP_BYTES, performance.now() - u0, lat);

    set({ downMbps: down, upMbps: up });
    // Reclasifica con el dato de bajada (el estado pudo cambiar mientras se medía)
    const current = currentState();
    const next = classify(snap.latencyMs, down);
    if (current !== "offline" && next !== current) {
      set({ state: next });
      if (next === "slow") emit("slow");
    }
  } catch {
    /* si falla, el siguiente ping lo refleja */
  } finally {
    set({ measuring: false });
  }
}

async function checkAi(force = false) {
  if (snap.state === "offline") return;
  try {
    const res = await timedFetch(`${BASE}/ai${force ? "?force=1" : ""}`, {}, 15000);
    const json = (await res.json()) as { success: boolean; data?: { ok: boolean } };
    if (!json.success || typeof json.data?.ok !== "boolean") return;
    const prev = snap.ai;
    const ai: AiState = json.data.ok ? "ok" : "down";
    set({ ai });
    if (ai === "down" && prev !== "down") emit("ai-down");
    if (ai === "ok" && prev === "down") emit("ai-up");
  } catch {
    /* sin red: lo cubre el ping */
  }
}

function saveDataOn(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !!c?.saveData;
}

async function tick() {
  window.clearTimeout(timer);
  const latency = await ping();

  if (latency === null) {
    failures += 1;
    if (failures >= 2 || navigator.onLine === false) markOffline();
  } else {
    failures = 0;
    markOnline(latency);
    const now = Date.now();
    if (snap.state !== "offline") {
      if (now >= nextAiAt) {
        nextAiAt = now + AI_EVERY_MS;
        void checkAi();
      }
      if (now >= nextSpeedAt && !document.hidden && !saveDataOn()) {
        nextSpeedAt = now + SPEED_EVERY_MS;
        void speedTest();
      }
    }
  }

  const delay = snap.state === "offline" ? 4000 : document.hidden ? 60_000 : 20_000;
  timer = window.setTimeout(() => void tick(), delay);
}

/** Arranca el monitor (una sola vez). */
export function startNetMonitor() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("offline", () => markOffline());
  window.addEventListener("online", () => void tick());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void tick();
  });
  timer = window.setTimeout(() => void tick(), 800);
}

/** Pide una medición de velocidad ahora mismo. */
export function measureNow() {
  nextSpeedAt = Date.now() + SPEED_EVERY_MS;
  void ping().then((l) => {
    if (l !== null) {
      failures = 0;
      markOnline(l);
    }
    void speedTest();
  });
}

/**
 * Una petición real falló: acelera la comprobación.
 *  - NETWORK_ERROR → se verifica la conexión enseguida.
 *  - INTERNAL_ERROR → se pide al servidor comprobar la IA (como máximo cada 20 s).
 */
export function reportRequestFailure(code: string) {
  if (!started) return;
  if (code === "NETWORK_ERROR") {
    void tick();
  } else if (code === "INTERNAL_ERROR") {
    const now = Date.now();
    if (now - lastForcedAiAt > 20_000) {
      lastForcedAiAt = now;
      void checkAi(true);
    }
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useNetSnapshot(): NetSnapshot {
  return useSyncExternalStore(subscribe, () => snap, () => snap);
}