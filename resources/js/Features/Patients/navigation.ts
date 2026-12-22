import { ref } from "vue";

/** In-runtime synthetic recipient routes; no browser persistence is used. */
export const consentRouteToken = ref("");
export const marketingRouteToken = ref("");

export function readPublicRoutes(): void {
  if (typeof window === "undefined") {
    return;
  }
  const params = new URLSearchParams(window.location.search);
  consentRouteToken.value = (params.get("consent") ?? "").trim();
  marketingRouteToken.value = (params.get("marketing") ?? "").trim();
}

function replaceQueryEntry(key: "consent" | "marketing", token: string): void {
  if (typeof window === "undefined") {
    return;
  }
  const url = new URL(window.location.href);
  url.searchParams.delete("consent");
  url.searchParams.delete("marketing");
  url.searchParams.set(key, token);
  window.history.pushState({ [key]: token }, "", url.toString());
}

export function openConsentRoute(token: string): void {
  consentRouteToken.value = token;
  marketingRouteToken.value = "";
  replaceQueryEntry("consent", token);
}

export function openMarketingRoute(token: string): void {
  marketingRouteToken.value = token;
  consentRouteToken.value = "";
  replaceQueryEntry("marketing", token);
}

export function closePublicRoutes(): void {
  consentRouteToken.value = "";
  marketingRouteToken.value = "";
  if (typeof window !== "undefined") {
    const url = new URL(window.location.href);
    url.searchParams.delete("consent");
    url.searchParams.delete("marketing");
    window.history.pushState({}, "", url.toString());
  }
}

export function reloadPublicRoutesFromLocation(): void {
  readPublicRoutes();
}
