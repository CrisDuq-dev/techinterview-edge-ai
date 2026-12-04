/**
 * Utilidades de criptografía con Web Crypto (disponible en Workers).
 *
 * Contraseñas: PBKDF2-SHA256 con sal aleatoria. 100.000 iteraciones es el MÁXIMO que permite
 * Cloudflare Workers; con más iteraciones la operación falla en producción (en local no avisa).
 */
const encoder = new TextEncoder();

export const PBKDF2_ITERATIONS = 100_000;

export interface PasswordRecord {
  hash: string;
  salt: string;
  iterations: number;
}

const toBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
};

const fromBase64 = (value: string): Uint8Array =>
  Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

/** Compara en tiempo constante (no revela en qué posición difieren). */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function derive(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    256
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<PasswordRecord> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, PBKDF2_ITERATIONS);
  return { hash: toBase64(hash), salt: toBase64(salt), iterations: PBKDF2_ITERATIONS };
}

export async function verifyPassword(
  password: string,
  record: PasswordRecord
): Promise<boolean> {
  const derived = await derive(password, fromBase64(record.salt), record.iterations);
  return constantTimeEqual(derived, fromBase64(record.hash));
}

/** Registro falso para gastar el mismo tiempo cuando el usuario no existe (evita adivinar usuarios por la demora). */
export const DUMMY_PASSWORD_RECORD: PasswordRecord = {
  hash: toBase64(new Uint8Array(32)),
  salt: toBase64(new Uint8Array(16)),
  iterations: PBKDF2_ITERATIONS,
};

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Token aleatorio de 256 bits para la cookie de sesión. */
export function randomToken(): string {
  return toBase64(crypto.getRandomValues(new Uint8Array(32)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// 32 símbolos (sin I ni O, que se confunden con 1 y 0) → 5 bits por carácter; 20 caracteres = 100 bits.
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Código de recuperación con formato XXXXX-XXXXX-XXXXX-XXXXX. */
export function generateRecoveryCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  // 256 es múltiplo de 32, así que `& 31` no introduce sesgo.
  const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b & 31]);
  return [0, 5, 10, 15].map((i) => chars.slice(i, i + 5).join("")).join("-");
}

/** Acepta mayúsculas/minúsculas, espacios y guiones al escribirlo. */
export function normalizeRecoveryCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** El código ya tiene 100 bits de entropía, por eso basta SHA-256 (rápido) y no PBKDF2. */
export function hashRecoveryCode(code: string): Promise<string> {
  return sha256Hex(`recovery:${normalizeRecoveryCode(code)}`);
}
