/**
 * Shared es-CL CLP formatting/parsing for visible amounts.
 * Values are persisted as integers; locale strings never enter persistence.
 */

export function formatClp(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  return `$${safe.toLocaleString("es-CL")}`;
}

/**
 * Parse user entry such as "$25.000", "25000", "25.000" or "$0".
 * Returns a nonnegative integer, or null for empty/invalid input.
 */
export function parseClp(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }
  // Accept plain digits or properly grouped thousands; reject decimals,
  // malformed groups (1.2.3, 25.0000) and other separators.
  if (!/^\$?\s*(?:\d{1,3}(?:\.\d{3})+|\d+)$/.test(trimmed)) {
    return null;
  }
  const digits = trimmed.replace(/[^\d]/g, "");
  if (!digits) {
    return null;
  }
  const value = Number(digits);
  if (!Number.isInteger(value) || value < 0) {
    return null;
  }
  return value;
}
