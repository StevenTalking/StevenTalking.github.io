// Phone speed check: serves the built site (out/) with gzip, as GitHub Pages
// does, runs Lighthouse's mobile performance audit a few times and fails if
// the median score is below SPEED_MIN (default 95). One run varies by a few
// points, so the median of several is what counts.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync, mkdtempSync } from "node:fs";
import { join, extname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { gzipSync } from "node:zlib";
import { spawn } from "node:child_process";

const ROOT = resolve("out");
const PORT = 8099;
const RUNS = Number(process.env.SPEED_RUNS ?? 3);
const MIN = Number(process.env.SPEED_MIN ?? 95);
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ico": "image/x-icon", ".txt": "text/plain", ".xml": "application/xml" };

const server = createServer((req, res) => {
  let file = join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  if (!file.startsWith(ROOT)) return res.writeHead(403).end();
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  else if (!existsSync(file) && existsSync(`${file}.html`)) file = `${file}.html`;
  if (!existsSync(file)) return res.writeHead(404).end();
  const type = TYPES[extname(file)] ?? "application/octet-stream";
  let body = readFileSync(file);
  const headers = { "Content-Type": type, "Cache-Control": "max-age=600" };
  if (/html|javascript|css|svg|xml|plain/.test(type) && /gzip/.test(req.headers["accept-encoding"] ?? "")) {
    headers["Content-Encoding"] = "gzip";
    body = gzipSync(body);
  }
  res.writeHead(200, headers).end(body);
}).listen(PORT);

const run = (cmd, args) =>
  new Promise((ok, fail) =>
    spawn(cmd, args, { stdio: "inherit" }).on("exit", (code) => (code === 0 ? ok() : fail(new Error(`${cmd} exited ${code}`))))
  );

const dir = mkdtempSync(join(tmpdir(), "speed-"));
const scores = [];
try {
  for (let i = 0; i < RUNS; i++) {
    const out = join(dir, `run-${i}.json`);
    // LIGHTHOUSE_BIN lets a local copy run it; CI fetches a pinned version
    const bin = process.env.LIGHTHOUSE_BIN;
    // run Lighthouse as a separate process without blocking, so this process keeps serving the site
    await run(
      bin ?? "npx",
      [...(bin ? [] : ["--yes", "lighthouse@12.8.2"]), `http://localhost:${PORT}/`, "--only-categories=performance", "--output=json", `--output-path=${out}`, "--quiet", "--chrome-flags=--headless=new --no-sandbox"],
    );
    const report = JSON.parse(readFileSync(out, "utf8"));
    const score = Math.round(report.categories.performance.score * 100);
    const a = report.audits;
    console.log(`run ${i + 1}: ${score} (LCP ${a["largest-contentful-paint"].displayValue}, TBT ${a["total-blocking-time"].displayValue}, CLS ${a["cumulative-layout-shift"].displayValue})`);
    scores.push(score);
  }
} finally {
  server.close();
}
scores.sort((a, b) => a - b);
const median = scores[Math.floor(scores.length / 2)];
console.log(`phone performance median ${median} over ${RUNS} runs (needs ${MIN})`);
if (median < MIN) process.exit(1);
