import { ref } from "vue";

/** In-runtime synthetic recipient routes; no browser persistence is used. */
export const consentRouteToken = ref("");
export const marketingRouteToken = ref("");
export const manageRouteToken = ref("");
export const invalidPublicRoute = ref(false);

type PublicRouteKey = "consent" | "marketing" | "manage";
const PUBLIC_ROUTE_KEYS: PublicRouteKey[] = ["consent", "marketing", "manage"];

function applyRouteState(kind: PublicRouteKey | null, token = ""): void {
  consentRouteToken.value = kind === "consent" ? token : "";
  marketingRouteToken.value = kind === "marketing" ? token : "";
  manageRouteToken.value = kind === "manage" ? token : "";
  invalidPublicRoute.value = false;
}

function markInvalidPublicRoute(): void {
  applyRouteState(null);
  invalidPublicRoute.value = true;
}

export function readPublicRoutes(): void {
  if (typeof window === "undefined") {
    return;
  }
  const params = new URLSearchParams(window.location.search);
  const presentKeys = PUBLIC_ROUTE_KEYS.filter((key) => params.has(key));
  if (presentKeys.length === 0) {
    applyRouteState(null);
    return;
  }
  if (presentKeys.length !== 1) {
    markInvalidPublicRoute();
    return;
  }
  const key = presentKeys[0]!;
  const values = params.getAll(key);
  const token = values.length === 1 ? values[0]!.trim() : "";
  if (values.length !== 1 || !token) {
    markInvalidPublicRoute();
    return;
  }
  applyRouteState(key, token);
}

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
  applyRouteState(null);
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
  invalidPublicRoute.value = false;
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
