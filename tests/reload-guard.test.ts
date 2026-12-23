// The self-reload for a page that loads while the site is mid-update.
import test from "node:test";
import assert from "node:assert/strict";
import { isChunkError, reloadGuardScript } from "../src/lib/reloadGuard";

test("recognizes failed code downloads from Next.js, Chrome, Firefox and Safari", () => {
  const e = new Error("Loading chunk 123 failed.");
  e.name = "ChunkLoadError";
  assert.ok(isChunkError(e));
  assert.ok(isChunkError(new TypeError("Failed to fetch dynamically imported module: https://x/_next/a.js")));
  assert.ok(isChunkError(new TypeError("error loading dynamically imported module")));
  assert.ok(isChunkError(new TypeError("Importing a module script failed.")));
  assert.ok(isChunkError(new Error("Loading CSS chunk 7 failed")));
});

test("leaves ordinary bugs alone, so they never trigger a reload", () => {
  assert.ok(!isChunkError(new TypeError("Cannot read properties of undefined (reading 'x')")));
  assert.ok(!isChunkError(null));
  assert.ok(!isChunkError(undefined));
});

test("the inline script is valid JavaScript", () => {
  assert.doesNotThrow(() => new Function(reloadGuardScript));
});

test("the inline script reloads once for a failed site script, then stops", () => {
  const store = new Map<string, string>();
  const handlers: Record<string, (e: unknown) => void> = {};
  let reloads = 0;
  const env = {
    sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
    location: { reload: () => reloads++ },
    addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn),
  };
  new Function("sessionStorage", "location", "addEventListener", reloadGuardScript)(
    env.sessionStorage,
    env.location,
    env.addEventListener
  );
  const failed = { target: { tagName: "SCRIPT", src: "https://site/_next/static/chunks/abc.js" } };
  handlers.error(failed);
  handlers.error(failed); // a second failure right away must not loop
  assert.equal(reloads, 1);
  handlers.error({ target: { tagName: "IMG", src: "https://site/photo.png" } }); // other files: ignored
  handlers.unhandledrejection({ reason: new TypeError("Cannot read x") }); // ordinary bug: ignored
  assert.equal(reloads, 1);
});
