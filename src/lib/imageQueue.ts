/**
 * Downloads images a few at a time, always taking the one that matters most
 * next. Asking for everything at once splits the connection so that no picture
 * finishes early, and makes Wikimedia answer 429.
 */
interface Job {
  /** lower goes first; asked again each time a slot frees up */
  rank: () => number;
  run: () => Promise<void>;
}

const PARALLEL = 6;
const waiting = new Set<Job>();
let ceiling = Infinity;
let running = 0;

function next() {
  while (running < PARALLEL && waiting.size) {
    let best: Job | null = null;
    let bestRank = Infinity;
    for (const job of waiting) {
      const rank = job.rank();
      if (rank > ceiling) continue;
      if (!best || rank < bestRank) {
        best = job;
        bestRank = rank;
      }
    }
    if (!best) return;
    waiting.delete(best);
    running++;
    best.run().finally(() => {
      running--;
      next();
    });
  }
}

/** Queues a download; the returned function takes it out again if it has not started. */
export function enqueue(job: Job) {
  waiting.add(job);
  // let everything mounted in the same commit join before the first pick
  queueMicrotask(next);
  return () => void waiting.delete(job);
}

/** Leaves everything ranked above the limit waiting, to keep the connection free. */
export function onlyUpTo(limit: number) {
  ceiling = limit;
  next();
}

const warmed = new Set<string>();
/** Fetches an image into the browser cache ahead of its use. */
export function warmImage(url: string | undefined) {
  if (!url || warmed.has(url)) return;
  warmed.add(url);
  new Image().src = url;
}
