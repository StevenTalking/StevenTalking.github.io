import { useSyncExternalStore } from "react";

// The visitor's "reduce motion" setting. Unlike reading it during the first render,
// this starts as false on the server and in the first client render, then updates,
// so the HTML React hydrates always matches the HTML the server sent.
const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener?.("change", onChange);
  return () => mq.removeEventListener?.("change", onChange);
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  );
}
