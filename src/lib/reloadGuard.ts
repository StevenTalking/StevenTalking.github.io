// When a new version of the site goes live, a visitor who loaded the old page can
// ask for a code file that no longer exists (or that hasn't reached their nearest
// server yet). Instead of an error screen, reload once to pick up the new version.
// The guard stops a reload loop if the file is genuinely missing.

export const RELOAD_KEY = "sb-reloaded-at";
export const RELOAD_WINDOW_MS = 15000;

// Messages browsers and Next.js use when a script or code chunk fails to load
export const CHUNK_ERROR =
  /ChunkLoadError|Loading (CSS )?chunk|dynamically imported module|Importing a module script failed|error loading dynamically imported/i;

export function isChunkError(err: unknown): boolean {
  if (!err) return false;
  const e = err as { name?: string; message?: string };
  return CHUNK_ERROR.test(`${e.name ?? ""} ${e.message ?? String(err)}`);
}

/** Reloads the page unless it already reloaded in the last few seconds. Returns true if it reloaded. */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < RELOAD_WINDOW_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return false; // storage blocked: don't risk a loop
  }
  window.location.reload();
  return true;
}

// The same logic as a tiny inline script, so it works even if the site's own code
// fails to load. Kept in sync with the functions above.
export const reloadGuardScript = `(function(){
var K=${JSON.stringify(RELOAD_KEY)},W=${RELOAD_WINDOW_MS},R=${CHUNK_ERROR.toString()};
function go(){try{var l=+(sessionStorage.getItem(K)||0);if(Date.now()-l<W)return;sessionStorage.setItem(K,String(Date.now()));}catch(e){return;}location.reload();}
addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="SCRIPT"&&/\\/_next\\//.test(t.src||""))go();else if(e.message&&R.test(e.message))go();},true);
addEventListener("unhandledrejection",function(e){var r=e.reason;if(r&&R.test((r.name||"")+" "+(r.message||r)))go();});
})();`;
