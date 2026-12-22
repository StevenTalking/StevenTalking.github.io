"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * Reads one query parameter from the page address, for shareable links.
 * The static HTML renders with no parameter (null), and the browser fills it
 * in after hydration, so there is no hydration mismatch.
 */
export function useUrlParam(name: string): string | null {
  return useSyncExternalStore(
    noop,
    () => new URLSearchParams(window.location.search).get(name),
    () => null
  );
}

/** Reads a number parameter, clamped to [min, max]; null when absent or invalid. */
export function useUrlNumber(name: string, min: number, max: number): number | null {
  const raw = useUrlParam(name);
  if (raw === null || raw.trim() === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
}
