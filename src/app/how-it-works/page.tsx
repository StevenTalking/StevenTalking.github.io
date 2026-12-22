import type { Metadata } from "next";
import Link from "next/link";

const REPO = "https://github.com/StevenTalking/StevenTalking.github.io";
const TITLE = "How the hero works | Steven Baran";
const DESCRIPTION =
  "The shortest-path search behind steventalking.github.io: the graph, the traffic costs, five searches, why A* stays optimal, and how it renders fast on a phone.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/how-it-works/" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/how-it-works/", images: ["/og.png"] },
};

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mb-4 text-2xl font-bold tracking-tight text-white">{title}</h2>
      <div className="space-y-4 text-[15px] leading-relaxed text-slate-300">{children}</div>
    </section>
  );
}

function Formula({ children }: { children: React.ReactNode }) {
  return (
    <pre className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[rgb(5,9,20)] px-4 py-3 font-mono text-[13px] leading-relaxed text-cyan-200">
      {children}
    </pre>
  );
}

const ALGOS = [
  { name: "Breadth-first search", key: "hops from the start", note: "Ignores cost. Finds the route with the fewest links." },
  { name: "Dijkstra", key: "g(v): cost from the start", note: "Optimal. Grows a ball of everything cheaper than the goal." },
  { name: "Bidirectional Dijkstra", key: "cost from its own end", note: "Optimal. Two half-size balls instead of one full one." },
  { name: "A*", key: "g(v) + h(v), h = straight line to the goal", note: "Optimal, because h never overestimates. Settles the fewest nodes of the exact three." },
  { name: "Greedy best-first", key: "h(v) alone", note: "Not optimal. Dives at the goal and gets fooled by traffic." },
];

export default function HowItWorks() {
  return (
    <main className="min-h-screen bg-[rgb(3,7,18)]">
      <header className="border-b border-white/[0.05]">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-6">
          <Link href="/" className="font-mono text-lg font-bold tracking-tight text-white">
            <span className="text-cyan-400">{"<"}</span>SB<span className="text-cyan-400">{" />"}</span>
          </Link>
          <Link href="/" className="text-sm text-slate-400 transition-colors hover:text-white">
            ← Back to the site
          </Link>
        </div>
      </header>

      <article className="mx-auto max-w-3xl space-y-14 px-6 py-16">
        <div>
          <p className="mb-3 font-mono text-sm uppercase tracking-widest text-cyan-400">Write-up</p>
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">How the hero works</h1>
          <p className="mt-5 text-lg leading-relaxed text-slate-400">
            The background on the home page isn&apos;t a looping animation. Every lit edge is a node a real search settled,
            in the order it settled it, on a graph built for your screen when the page loads. Here is what runs, and why
            each piece is the way it is. The code is in{" "}
            <a href={`${REPO}/blob/main/src/lib/pathfinding.ts`} className="text-cyan-400 underline decoration-cyan-400/30 underline-offset-4 hover:decoration-cyan-400">
              pathfinding.ts
            </a>{" "}
            and{" "}
            <a
              href={`${REPO}/blob/main/src/components/PathfindingBackground.tsx`}
              className="text-cyan-400 underline decoration-cyan-400/30 underline-offset-4 hover:decoration-cyan-400"
            >
              PathfindingBackground.tsx
            </a>
            .
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/?step=1"
              className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-[rgb(3,7,18)] transition-colors hover:bg-cyan-300"
            >
              Step through it yourself
            </Link>
            <a href={`${REPO}/blob/main/tests/pathfinding.test.ts`} className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition-colors hover:bg-white/[0.05]">
              Read the tests
            </a>
          </div>
        </div>

        <Section id="graph" title="1. The graph">
          <p>
            Points come from Mitchell&apos;s best-candidate sampling: each new point is the best of 8 random candidates,
            the one farthest from every point already placed. That gives blue noise, an even spread with no grid pattern.
            The count scales with the screen, from 140 points on a phone to 540 on a wide monitor.
          </p>
          <p>
            Each point links to its 4 nearest neighbours, and the links are made two-way. A k-nearest-neighbour graph
            can still fall into separate islands, so a pass of breadth-first search labels the connected components and
            routes are only ever picked inside one.
          </p>
        </Section>

        <Section id="traffic" title="2. Traffic">
          <p>
            The warm patches are a congestion field: a few Gaussian bumps, kept away from the name so the best route
            tends to pass behind it. An edge costs its length times the congestion at its midpoint, which runs from 1
            to 3:
          </p>
          <Formula>w(u, v) = |uv| × c(midpoint),   1 ≤ c ≤ 3   so   w(u, v) ≥ |uv|</Formula>
          <p>
            That last inequality is the one everything else leans on. No edge is ever cheaper than the straight line
            it covers, so the straight line from any point to the goal is a lower bound on the true remaining cost.
          </p>
        </Section>

        <Section id="searches" title="3. Five searches, one queue">
          <p>
            All five are the same loop over one binary min-heap: pop the node with the smallest key, settle it, push its
            neighbours. Only the key changes. The heap uses lazy deletion, so a node can be pushed again with a better
            key and stale entries are skipped when they surface. That is O((V + E) log V) per search.
          </p>
          <div className="overflow-hidden rounded-xl border border-white/[0.06]">
            {ALGOS.map((a, i) => (
              <div key={a.name} className={`grid gap-1 px-4 py-3 sm:grid-cols-[12rem_1fr] ${i ? "border-t border-white/[0.05]" : ""}`}>
                <div className="font-semibold text-white">{a.name}</div>
                <div>
                  <div className="font-mono text-[13px] text-cyan-300">key = {a.key}</div>
                  <div className="text-sm text-slate-400">{a.note}</div>
                </div>
              </div>
            ))}
          </div>
          <p>
            BFS and greedy keep the first parent they find, as their textbook versions do, which is exactly why they can
            settle on a worse route. The panel shows each one&apos;s extra cost against the best route, and the background
            draws their route in rose over a dashed line of the true best one.
          </p>
        </Section>

        <Section id="astar" title="4. Why A* stays optimal">
          <p>A* settles nodes in order of f(v) = g(v) + h(v), with h the straight-line distance to the goal. Two properties make that safe:</p>
          <Formula>{`admissible:  h(v) ≤ true cost from v to the goal
consistent:  h(u) ≤ w(u, v) + h(v)   for every edge (u, v)`}</Formula>
          <p>
            Both follow from w(u, v) ≥ |uv|. Admissible, because any route to the goal is at least as long as the straight
            line. Consistent, by the triangle inequality: h(u) ≤ |uv| + h(v) ≤ w(u, v) + h(v). With a consistent heuristic,
            f never decreases along a path, so the first time A* settles a node its cost is final, and the first time it
            settles the goal, the route is optimal. It still settles far fewer nodes than Dijkstra, because the estimate
            steers it toward the goal.
          </p>
          <p>
            One detail the tests caught: the graph stores coordinates as 32-bit floats but first costed its edges from
            the 64-bit originals, so the estimate could overshoot an edge by a rounding error. Edges are now costed from the
            stored coordinates, so the inequality holds exactly.
          </p>
        </Section>

        <Section id="bidirectional" title="5. When to stop searching from both ends">
          <p>
            Bidirectional Dijkstra runs one search from the start and one from the goal, always advancing the side whose
            queue has the smaller top. Every edge that joins the two settled regions completes a route, and the cheapest
            such route so far is μ. Stopping when the two searches first touch is a classic bug, because the first route
            found isn&apos;t always the best one. The correct rule is:
          </p>
          <Formula>stop when  top(forward queue) + top(backward queue) ≥ μ</Formula>
          <p>
            Any route still undiscovered has to pass through a node not yet settled on both sides, and would cost at least
            the sum of the two queue tops. Once that sum reaches μ, nothing left can beat it. Stale heap entries are popped
            before the test, so the tops are true minimums. In step mode the panel shows μ next to both queues, so you can
            watch the rule fire.
          </p>
        </Section>

        <Section id="show" title="6. Picking routes for the show">
          <p>
            Random endpoints would often run along an edge of the screen, so the background prefers long routes whose
            straight line crosses behind the name, with both ends kept clear of the words, the menu and the panel. It
            also prefers routes where the three exact searches finish in their usual order (Dijkstra settles the most,
            A* the fewest), and where BFS and greedy visibly pay for ignoring traffic. That only picks which route to
            show. Every count on the panel is what the search actually did. Click two dots to pick your own route and
            see for yourself.
          </p>
        </Section>

        <Section id="speed" title="7. Keeping it fast on a phone">
          <ul className="list-disc space-y-2 pl-5">
            <li>The background loads in its own chunk after the page, and builds the graph in idle time, split into two slices, so it never delays the first paint.</li>
            <li>The haze and the hairline edges are drawn once to an offscreen canvas. Each frame copies that layer plus a trail layer, instead of redrawing hundreds of edges.</li>
            <li>Glows are pre-rendered sprites, the pixel ratio is capped at 1.5 and the frame rate at 40, and the loop stops when the hero is off screen or the tab is hidden.</li>
            <li>Phones, and anyone who has asked their device for less motion, get one finished frame instead of the animation.</li>
          </ul>
          <p>
            The site checks this on every push to the live site: a Lighthouse run on a simulated phone, three times,
            flagged if the median score drops below 95.
          </p>
        </Section>

        <Section id="tests" title="8. How it's tested">
          <p>
            Every push runs tests that check the searches against a slow but obviously correct reference (Bellman-Ford):
            the three exact searches must match its cost on every route, BFS must find the fewest hops, and BFS and greedy
            must never beat the optimum. The same suite covers the rate limiters, the LRU cache, consistent hashing and the
            load balancers. A failing test stops the deploy.
          </p>
        </Section>

        <div className="flex flex-wrap gap-3 border-t border-white/[0.06] pt-8">
          <Link href="/" className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-[rgb(3,7,18)] transition-colors hover:bg-cyan-300">
            Back to the site
          </Link>
          <a href={`${REPO}/blob/main/src/lib/pathfinding.ts`} className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition-colors hover:bg-white/[0.05]">
            Source on GitHub
          </a>
        </div>
      </article>
    </main>
  );
}
