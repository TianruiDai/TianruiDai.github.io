import { useSyncExternalStore } from "react";

function subscribe(notify: () => void) {
  window.addEventListener("popstate", notify);
  window.addEventListener("ow-filter", notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener("ow-filter", notify);
  };
}

export function useFilters() {
  return useSyncExternalStore(subscribe, () => location.search, () => "");
}

export function filter(role: string, q: string) {
  const next = new URL(location.href);
  next.search = "";
  next.hash = "";
  if (role !== "all") next.searchParams.set("role", role);
  if (q) next.searchParams.set("q", q);
  history.replaceState(null, "", next);
  window.dispatchEvent(new Event("ow-filter"));
}
