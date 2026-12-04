/**
 * Generate a UUID v4 compatible string using Web Crypto API.
 */
export function generateUuid(): string {
  return crypto.randomUUID();
}
