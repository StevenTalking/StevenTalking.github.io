// The system design sandbox: requests flow through a load balancer, a pool of
// app servers, an optional cache and a database. Each tier is a queue with a
// fixed capacity. Below capacity, waiting grows like an M/M/1 queue
// (ρ / (1 − ρ) service times); above it, the backlog grows until requests
// time out. That is the whole story of most outages: one tier past 100%.

export type SandboxConfig = {
  /** requests per second arriving from clients */
  rps: number;
  /** app servers behind the load balancer */
  servers: number;
  cache: boolean;
  /** keys the cache can hold, out of KEYS */
  cacheKeys: number;
  /** read replicas added to the primary database */
  replicas: number;
};

export const SANDBOX = {
  keys: 10_000,
  lbMs: 1,
  appMs: 20,
  appRps: 120, // per server
  cacheMs: 2,
  dbMs: 30,
  dbRps: 180, // per database instance
  timeoutS: 1.5, // per tier: a request queued longer than this fails
  warmS: 6, // a fresh cache fills over a few seconds
};

/**
 * Hit ratio of a cache holding the c most popular of n keys under Zipf(1)
 * traffic: H(c) / H(n), where H is the harmonic number. A few hundred keys
 * catch most requests because popularity is so skewed.
 */
export function zipfHitRatio(c: number, n = SANDBOX.keys): number {
  const H = (k: number) => {
    let s = 0;
    for (let i = 1; i <= k; i++) s += 1 / i;
    return s;
  };
  return c <= 0 ? 0 : H(Math.min(c, n)) / H(n);
}

/** Average time waiting in line at a tier running at utilization ρ (M/M/1), in multiples of the service time. */
export function queueFactor(rho: number): number {
  const r = Math.min(rho, 0.97);
  return r <= 0 ? 0 : r / (1 - r);
}

export type TierState = { util: number; queue: number; waitS: number };
export type PipelineMetrics = {
  served: number; // requests per second completed
  errors: number; // requests per second failed (timed out)
  errorRate: number; // share of arrivals that failed
  latencyMs: number; // average latency of completed requests
  hit: number; // cache hit ratio right now
  app: TierState;
  db: TierState;
  /** requests per second on each link, for drawing */
  flow: { toApp: number; toCache: number; toDb: number };
};

/**
 * A fluid model of the pipeline: queues hold fractional requests and drain at
 * each tier's capacity. Cheap enough to run every frame, accurate enough to
 * show where and why a design breaks.
 */
export class Pipeline {
  appQ = 0;
  dbQ = 0;
  cacheAge = 0;
  t = 0;

  step(cfg: SandboxConfig, dt: number, rps = cfg.rps): PipelineMetrics {
    const S = SANDBOX;
    this.t += dt;
    this.cacheAge = cfg.cache ? this.cacheAge + dt : 0;
    const hit = cfg.cache ? zipfHitRatio(cfg.cacheKeys) * Math.min(1, this.cacheAge / S.warmS) : 0;

    // app tier: arrivals join the queue, servers drain it
    const appCap = Math.max(1, cfg.servers) * S.appRps;
    const appIn = rps * dt;
    const appOut = Math.min(this.appQ + appIn, appCap * dt);
    this.appQ += appIn - appOut;
    const appMax = S.timeoutS * appCap;
    const appDropped = Math.max(0, this.appQ - appMax);
    this.appQ -= appDropped;

    // misses go to the database; hits are answered by the cache
    const dbCap = (1 + cfg.replicas) * S.dbRps;
    const dbIn = appOut * (1 - hit);
    const dbOut = Math.min(this.dbQ + dbIn, dbCap * dt);
    this.dbQ += dbIn - dbOut;
    const dbMax = S.timeoutS * dbCap;
    const dbDropped = Math.max(0, this.dbQ - dbMax);
    this.dbQ -= dbDropped;

    const appUtil = rps / appCap;
    const dbUtil = (rps * (1 - hit)) / dbCap;
    const appWait = this.appQ / appCap + (queueFactor(appUtil) * S.appMs) / 1000;
    const dbWait = this.dbQ / dbCap + (queueFactor(dbUtil) * S.dbMs) / 1000;
    const latencyMs =
      S.lbMs + appWait * 1000 + S.appMs + (cfg.cache ? S.cacheMs : 0) + (1 - hit) * (dbWait * 1000 + S.dbMs);

    const errors = (appDropped + dbDropped) / dt;
    return {
      served: (appOut - dbDropped) / dt,
      errors,
      errorRate: rps > 0 ? Math.min(1, errors / rps) : 0,
      latencyMs,
      hit,
      app: { util: appUtil, queue: this.appQ, waitS: appWait },
      db: { util: dbUtil, queue: this.dbQ, waitS: dbWait },
      flow: { toApp: rps, toCache: cfg.cache ? appOut / dt : 0, toDb: dbIn / dt },
    };
  }
}
