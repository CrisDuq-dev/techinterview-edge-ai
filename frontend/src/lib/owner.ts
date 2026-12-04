/**
 * Identificador anónimo de este navegador.
 * El backend lo usa para que cada navegador vea solo SUS entrevistas.
 * No es un inicio de sesión: si borras los datos del navegador, pierdes el acceso a tu historial.
 */
const STORAGE_KEY = "techinterview-owner";

let memoryId: string | null = null;

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Contextos no seguros (http fuera de localhost) no tienen randomUUID.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function getOwnerId(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return saved;
    const fresh = generateId();
    localStorage.setItem(STORAGE_KEY, fresh);
    return fresh;
  } catch {
    // localStorage bloqueado: se usa un id válido solo mientras la pestaña siga abierta.
    memoryId ??= generateId();
    return memoryId;
  }
}

/**
 * Genera un identificador nuevo para este navegador. Se usa al cerrar sesión: así, quien use
 * este equipo después no ve las entrevistas que quedaron ligadas al identificador anterior.
 */
export function rotateOwnerId(): string {
  const fresh = generateId();
  memoryId = fresh;
  try {
    localStorage.setItem(STORAGE_KEY, fresh);
  } catch {
    /* sin localStorage se usa el de memoria */
  }
  return fresh;
}
