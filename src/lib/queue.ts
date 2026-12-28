// A message queue between producers and consumers, stepped in small ticks.
// It shows what happens when producers outrun consumers (the queue fills), what backpressure does about it,
// and how failed messages are retried with growing delays and finally parked in a dead-letter queue.
import { mulberry32 } from "./simulations";

export type QueueConfig = {
  produceRate: number; // messages per second the producers want to send
  consumers: number;
  serviceRate: number; // messages per second one consumer handles
  capacity: number; // messages the queue holds before it is full
  failRate: number; // share of attempts that fail for a passing reason (a timeout, say)
  poisonRate: number; // share of messages that fail every time (bad data)
  maxRetries: number;
  backpressure: boolean; // full queue slows producers (true) or drops messages (false)
};

export type Msg = { id: number; attempts: number; poison: boolean; readyAt: number };
export type QueueTotals = { sent: number; done: number; dropped: number; retried: number; dead: number; throttled: number };

export class MessageQueue {
  queue: Msg[] = [];
  waiting: Msg[] = []; // failed messages sitting out their retry delay
  dlq: Msg[] = [];
  busy: (Msg & { finishAt: number })[] = [];
  totals: QueueTotals = { sent: 0, done: 0, dropped: 0, retried: 0, dead: 0, throttled: 0 };
  t = 0;
  private due = 0;
  private nextId = 1;
  private rand: () => number;
  constructor(seed = 11) {
    this.rand = mulberry32(seed);
  }

  /** Retry delay doubles each attempt: 0.25 s, 0.5 s, 1 s, … */
  static backoff(attempt: number) {
    return 0.25 * 2 ** (attempt - 1);
  }

  step(cfg: QueueConfig, dt: number) {
    this.t += dt;
    // producers
    this.due += cfg.produceRate * dt;
    while (this.due >= 1) {
      this.due -= 1;
      if (this.queue.length >= cfg.capacity) {
        if (cfg.backpressure) {
          this.totals.throttled++; // producer told to wait: nothing is lost
          continue;
        }
        this.totals.dropped++;
        this.totals.sent++;
        continue;
      }
      this.totals.sent++;
      this.queue.push({ id: this.nextId++, attempts: 0, poison: this.rand() < cfg.poisonRate, readyAt: this.t });
    }
    // retries whose delay is over go back on the queue
    for (const m of this.waiting.filter((m) => m.readyAt <= this.t)) {
      this.waiting.splice(this.waiting.indexOf(m), 1);
      this.queue.push(m);
    }
    // consumers finish work
    for (const job of this.busy.filter((j) => j.finishAt <= this.t)) {
      this.busy.splice(this.busy.indexOf(job), 1);
      const failed = job.poison || this.rand() < cfg.failRate;
      if (!failed) {
        this.totals.done++;
      } else if (job.attempts > cfg.maxRetries) {
        this.dlq.push(job);
        this.totals.dead++;
      } else {
        this.totals.retried++;
        this.waiting.push({ id: job.id, attempts: job.attempts, poison: job.poison, readyAt: this.t + MessageQueue.backoff(job.attempts) });
      }
    }
    // idle consumers take the next message
    while (this.busy.length < cfg.consumers && this.queue.length) {
      const m = this.queue.shift()!;
      m.attempts++;
      this.busy.push({ ...m, finishAt: this.t + 1 / cfg.serviceRate });
    }
  }

  capacityPerSecond(cfg: QueueConfig) {
    return cfg.consumers * cfg.serviceRate;
  }
}
