// Raft consensus (Ongaro & Ousterhout, 2014): leader election and log
// replication over a simulated network, the model behind the Raft lab.
// Times are in seconds of simulated time. Every rule here is the paper's,
// scaled to human speed: messages take a few hundred milliseconds so you can
// watch them fly, and election timeouts are a couple of seconds.

export type RaftRole = "follower" | "candidate" | "leader";

export type RaftEntry = { term: number; cmd: string };

export type RaftNode = {
  id: number;
  alive: boolean;
  role: RaftRole;
  /** latest term this server has seen (persistent) */
  term: number;
  /** who it voted for in `term` (persistent) */
  votedFor: number | null;
  /** the log, 1-based in the paper; index i here is entry i + 1 */
  log: RaftEntry[];
  /** highest log index known to be committed */
  commit: number;
  /** when a follower or candidate gives up waiting and starts an election */
  electionAt: number;
  /** when that timer was last reset, for drawing it */
  timerFrom: number;
  votes: Set<number>;
  /** leader only: next log index to send each follower, and the highest index each has confirmed */
  nextIndex: number[];
  matchIndex: number[];
  nextHeartbeat: number;
};

export type RaftMessage =
  | { kind: "vote-request"; term: number; lastIndex: number; lastTerm: number }
  | { kind: "vote"; term: number; granted: boolean }
  | { kind: "append"; term: number; prevIndex: number; prevTerm: number; entries: RaftEntry[]; leaderCommit: number }
  | { kind: "append-reply"; term: number; ok: boolean; match: number };

export type InFlight = { from: number; to: number; sentAt: number; arriveAt: number; msg: RaftMessage };

export type RaftEvent = { t: number; text: string };

export type RaftOptions = {
  electionMin: number;
  electionMax: number;
  heartbeat: number;
  latencyMin: number;
  latencyMax: number;
};

const DEFAULTS: RaftOptions = { electionMin: 1.6, electionMax: 3.2, heartbeat: 0.6, latencyMin: 0.18, latencyMax: 0.3 };

/**
 * A cluster of Raft servers on a simulated network. Election timeouts are
 * randomized so that one server usually times out first and wins before the
 * others try; a leader keeps followers from starting elections by sending
 * heartbeats (empty AppendEntries) more often than the shortest timeout.
 */
export class RaftCluster {
  nodes: RaftNode[];
  inFlight: InFlight[] = [];
  events: RaftEvent[] = [];
  t = 0;
  /** every server that has ever won each term, to check election safety */
  leadersByTerm = new Map<number, Set<number>>();
  readonly opts: RaftOptions;

  constructor(readonly size: number, private rand: () => number, opts: Partial<RaftOptions> = {}) {
    this.opts = { ...DEFAULTS, ...opts };
    this.nodes = Array.from({ length: size }, (_, id) => ({
      id, alive: true, role: "follower", term: 0, votedFor: null, log: [], commit: 0,
      electionAt: 0, timerFrom: 0, votes: new Set(), nextIndex: [], matchIndex: [], nextHeartbeat: 0,
    }));
    for (const n of this.nodes) this.resetTimer(n);
  }

  get majority() {
    return Math.floor(this.size / 2) + 1;
  }

  leader(): RaftNode | null {
    let best: RaftNode | null = null;
    for (const n of this.nodes) if (n.alive && n.role === "leader" && (!best || n.term > best.term)) best = n;
    return best;
  }

  private log(text: string) {
    this.events.push({ t: this.t, text });
    if (this.events.length > 40) this.events.shift();
  }

  private resetTimer(n: RaftNode) {
    const { electionMin, electionMax } = this.opts;
    n.timerFrom = this.t;
    n.electionAt = this.t + electionMin + this.rand() * (electionMax - electionMin);
  }

  private send(from: number, to: number, msg: RaftMessage) {
    const { latencyMin, latencyMax } = this.opts;
    this.inFlight.push({ from, to, sentAt: this.t, arriveAt: this.t + latencyMin + this.rand() * (latencyMax - latencyMin), msg });
  }

  private lastTerm(n: RaftNode) {
    return n.log.length ? n.log[n.log.length - 1].term : 0;
  }

  /** Any message with a newer term makes a server step down to follower (§5.1). */
  private observeTerm(n: RaftNode, term: number) {
    if (term > n.term) {
      if (n.role === "leader") this.log(`S${n.id + 1} saw term ${term} and stepped down`);
      n.term = term;
      n.votedFor = null;
      n.role = "follower";
    }
  }

  private startElection(n: RaftNode) {
    n.term++;
    n.role = "candidate";
    n.votedFor = n.id;
    n.votes = new Set([n.id]);
    this.resetTimer(n);
    this.log(`S${n.id + 1} timed out and asked for votes in term ${n.term}`);
    for (const p of this.nodes)
      if (p.id !== n.id) this.send(n.id, p.id, { kind: "vote-request", term: n.term, lastIndex: n.log.length, lastTerm: this.lastTerm(n) });
  }

  private becomeLeader(n: RaftNode) {
    n.role = "leader";
    n.nextIndex = this.nodes.map(() => n.log.length + 1);
    n.matchIndex = this.nodes.map((p) => (p.id === n.id ? n.log.length : 0));
    n.nextHeartbeat = this.t;
    if (!this.leadersByTerm.has(n.term)) this.leadersByTerm.set(n.term, new Set());
    this.leadersByTerm.get(n.term)!.add(n.id);
    this.log(`S${n.id + 1} won ${n.votes.size} votes and leads term ${n.term}`);
  }

  /** AppendEntries to one follower: everything from its nextIndex on, or nothing as a heartbeat. */
  private replicate(n: RaftNode, to: number) {
    const prevIndex = n.nextIndex[to] - 1;
    const prevTerm = prevIndex > 0 ? n.log[prevIndex - 1].term : 0;
    this.send(n.id, to, { kind: "append", term: n.term, prevIndex, prevTerm, entries: n.log.slice(prevIndex), leaderCommit: n.commit });
  }

  /** A leader commits the highest index stored on a majority, but only from its own term (§5.4.2). */
  private advanceCommit(n: RaftNode) {
    for (let i = n.log.length; i > n.commit; i--) {
      if (n.log[i - 1].term !== n.term) break;
      const copies = n.matchIndex.filter((m) => m >= i).length;
      if (copies >= this.majority) {
        this.log(`Entry ${i} (${n.log[i - 1].cmd}) is on ${copies} of ${this.size} servers: committed`);
        n.commit = i;
        break;
      }
    }
  }

  private receive({ from, to, msg }: InFlight) {
    const n = this.nodes[to];
    if (!n.alive) return; // a stopped server drops everything
    this.observeTerm(n, msg.term);

    switch (msg.kind) {
      case "vote-request": {
        // grant if we haven't voted this term and the candidate's log is at least as up to date as ours (§5.4.1)
        const upToDate = msg.lastTerm > this.lastTerm(n) || (msg.lastTerm === this.lastTerm(n) && msg.lastIndex >= n.log.length);
        const granted = msg.term === n.term && (n.votedFor === null || n.votedFor === from) && upToDate;
        if (granted) {
          n.votedFor = from;
          this.resetTimer(n);
        }
        this.send(to, from, { kind: "vote", term: n.term, granted });
        break;
      }
      case "vote": {
        if (n.role !== "candidate" || msg.term !== n.term || !msg.granted) break;
        n.votes.add(from);
        if (n.votes.size >= this.majority) this.becomeLeader(n);
        break;
      }
      case "append": {
        if (msg.term < n.term) {
          this.send(to, from, { kind: "append-reply", term: n.term, ok: false, match: 0 });
          break;
        }
        // a valid leader for this term exists: follow it and reset the election timer
        n.role = "follower";
        this.resetTimer(n);
        // the entry before the new ones must match, or the leader backs up and retries (§5.3)
        if (msg.prevIndex > n.log.length || (msg.prevIndex > 0 && n.log[msg.prevIndex - 1].term !== msg.prevTerm)) {
          this.send(to, from, { kind: "append-reply", term: n.term, ok: false, match: 0 });
          break;
        }
        // drop any conflicting suffix, then append what we don't have
        msg.entries.forEach((e, k) => {
          const i = msg.prevIndex + k; // 0-based slot
          if (i < n.log.length && n.log[i].term !== e.term) n.log.length = i;
          if (i >= n.log.length) n.log.push({ ...e });
        });
        const match = msg.prevIndex + msg.entries.length;
        if (msg.leaderCommit > n.commit) n.commit = Math.min(msg.leaderCommit, match);
        this.send(to, from, { kind: "append-reply", term: n.term, ok: true, match });
        break;
      }
      case "append-reply": {
        if (n.role !== "leader" || msg.term !== n.term) break;
        if (msg.ok) {
          n.matchIndex[from] = Math.max(n.matchIndex[from], msg.match);
          n.nextIndex[from] = n.matchIndex[from] + 1;
          this.advanceCommit(n);
        } else {
          n.nextIndex[from] = Math.max(1, n.nextIndex[from] - 1);
        }
        break;
      }
    }
  }

  /** A client write goes to the leader, which appends it and replicates it. Returns false with no leader. */
  write(cmd: string): boolean {
    const n = this.leader();
    if (!n) return false;
    n.log.push({ term: n.term, cmd });
    n.matchIndex[n.id] = n.log.length;
    for (const p of this.nodes) if (p.id !== n.id) this.replicate(n, p.id);
    n.nextHeartbeat = this.t + this.opts.heartbeat;
    return true;
  }

  /** Stops a server: it stops sending, and drops whatever reaches it. Its term and log survive (they're on disk). */
  stop(id: number) {
    const n = this.nodes[id];
    if (!n.alive) return;
    n.alive = false;
    this.log(`S${id + 1} stopped${n.role === "leader" ? ", taking the leader down with it" : ""}`);
    n.role = "follower";
  }

  restart(id: number) {
    const n = this.nodes[id];
    if (n.alive) return;
    n.alive = true;
    n.role = "follower";
    this.resetTimer(n);
    this.log(`S${id + 1} restarted as a follower`);
  }

  /** Advances the simulation by dt seconds, in small ticks so message order stays realistic. */
  advance(dt: number) {
    const end = this.t + dt;
    while (this.t < end) {
      this.t = Math.min(end, this.t + 0.02);
      const due = this.inFlight.filter((m) => m.arriveAt <= this.t);
      if (due.length) {
        this.inFlight = this.inFlight.filter((m) => m.arriveAt > this.t);
        due.sort((a, b) => a.arriveAt - b.arriveAt).forEach((m) => this.receive(m));
      }
      for (const n of this.nodes) {
        if (!n.alive) continue;
        if (n.role === "leader") {
          if (this.t >= n.nextHeartbeat) {
            for (const p of this.nodes) if (p.id !== n.id) this.replicate(n, p.id);
            n.nextHeartbeat = this.t + this.opts.heartbeat;
          }
        } else if (this.t >= n.electionAt) {
          this.startElection(n);
        }
      }
    }
  }
}
