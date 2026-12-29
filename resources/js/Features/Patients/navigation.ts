import { ref } from "vue";

/** In-runtime synthetic recipient routes; no browser persistence is used. */
export const consentRouteToken = ref("");
export const marketingRouteToken = ref("");
export const manageRouteToken = ref("");

export function readPublicRoutes(): void {
  if (typeof window === "undefined") {
    return;
  }
  const params = new URLSearchParams(window.location.search);
  consentRouteToken.value = (params.get("consent") ?? "").trim();
  marketingRouteToken.value = (params.get("marketing") ?? "").trim();
  manageRouteToken.value = (params.get("manage") ?? "").trim();
}

type PublicRouteKey = "consent" | "marketing" | "manage";

function replaceQueryEntry(key: PublicRouteKey, token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  const url = new URL(window.location.href);
  url.searchParams.delete("consent");
  url.searchParams.delete("marketing");
  url.searchParams.delete("manage");
  url.searchParams.set(key, token);
  window.history.pushState({ [key]: token }, "", url.toString());
}

function clearRouteState(): void {
  consentRouteToken.value = "";
  marketingRouteToken.value = "";
  manageRouteToken.value = "";
}

export function openConsentRoute(token: string): void {
  clearRouteState();
  consentRouteToken.value = token;
  replaceQueryEntry("consent", token);
}

export function openMarketingRoute(token: string): void {
  clearRouteState();
  marketingRouteToken.value = token;
  replaceQueryEntry("marketing", token);
}

export function openManageRoute(token: string): void {
  clearRouteState();
  manageRouteToken.value = token;
  replaceQueryEntry("manage", token);
}

export function closeManageRoute(): void {
  manageRouteToken.value = "";
  if (typeof window !== "undefined") {
    const url = new URL(window.location.href);
    url.searchParams.delete("manage");
    window.history.pushState({}, "", url.toString());
  }
}

export function closePublicRoutes(): void {
  clearRouteState();
  if (typeof window !== "undefined") {
    const url = new URL(window.location.href);
    url.searchParams.delete("consent");
    url.searchParams.delete("marketing");
    url.searchParams.delete("manage");
    window.history.pushState({}, "", url.toString());
  }
}

export function reloadPublicRoutesFromLocation(): void {
  readPublicRoutes();
}
