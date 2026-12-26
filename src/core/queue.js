'use strict';
// Tasks with the same key run one after another; different keys run in parallel.
class KeyedQueue {
  constructor({ concurrency = 4, maxPending = 500, timeoutMs = 30_000, onError = () => {} } = {}) {
    Object.assign(this, { concurrency, maxPending, timeoutMs, onError });
    this.lanes = new Map();
    this.busy = new Set();
    this.pending = 0;
  }

  push(key, task) {
    if (this.pending >= this.maxPending) return false;
    if (!this.lanes.has(key)) this.lanes.set(key, []);
    this.lanes.get(key).push(task);
    this.pending++;
    this.drain();
    return true;
  }

  drain() {
    for (const [key, lane] of this.lanes) {
      if (this.busy.size >= this.concurrency) return;
      if (this.busy.has(key)) continue;
      const task = lane.shift();
      this.pending--;
      this.busy.add(key);
      // Move the key to the back so one busy group cannot starve the others.
      this.lanes.delete(key);
      if (lane.length) this.lanes.set(key, lane);
      this.run(key, task);
    }
  }

  async run(key, task) {
    let timer;
    try {
      await Promise.race([
        Promise.resolve().then(task),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('task timeout')), this.timeoutMs);
        }),
      ]);
    } catch (error) {
      this.onError(error);
    } finally {
      clearTimeout(timer);
      this.busy.delete(key);
      this.drain();
    }
  }
}

// Sliding window: allows `limit` hits per `windowMs` for each key.
class RateLimiter {
  constructor(limit, windowMs) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.hits = new Map();
  }

  allow(key, now = Date.now()) {
    const recent = (this.hits.get(key) || []).filter((t) => now - t < this.windowMs);
    const allowed = recent.length < this.limit;
    if (allowed) recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) this.hits.delete(this.hits.keys().next().value);
    return allowed;
  }
}

module.exports = { KeyedQueue, RateLimiter };
