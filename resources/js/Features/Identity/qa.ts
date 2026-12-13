/**
 * Local/testing QA opt-in. Demo scenario, forced-state and expiration controls
 * only render with an explicit `?qa=tools` URL; the normal product UI stays clean.
 */
export function isQaMode(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return new URLSearchParams(window.location.search).get("qa") === "tools";
}
