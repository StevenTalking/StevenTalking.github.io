"use client";

import { useEffect } from "react";
import { isChunkError, reloadOnce } from "@/lib/reloadGuard";

// Shown only if something fails badly enough to take the whole page down.
// A failed code download (the site was mid-update) reloads once on its own;
// anything else gets a calm message with a reload button instead of a bare error.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const chunk = isChunkError(error);
  useEffect(() => {
    if (chunk) reloadOnce();
  }, [chunk]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "rgb(3,7,18)",
          color: "#cbd5e1",
          fontFamily: "system-ui, -apple-system, sans-serif",
          textAlign: "center",
          padding: "24px",
        }}
      >
        <div>
          <p style={{ fontSize: 18, color: "#fff", margin: "0 0 8px" }}>
            {chunk ? "Loading the latest version…" : "Something went wrong loading this page."}
          </p>
          <p style={{ fontSize: 14, margin: "0 0 20px", color: "#94a3b8" }}>
            {chunk ? "The site just updated." : "A reload usually fixes it."}
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              background: "#22d3ee",
              color: "#030712",
              border: 0,
              borderRadius: 12,
              padding: "12px 24px",
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
