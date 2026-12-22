export interface Pick {
  gifId: string;
  title: string;
  description: string;
}

export type Outcome = { pick: Pick } | { pick?: undefined; reason: 'not opened' | 'timed out' | 'closed' | 'replaced' | 'full' };

interface Wait {
  settle(outcome: Outcome): void;
  opened(): void;
}

const MAX_WAITS = 200;

/**
 * Holds pick_gif calls open until the picker reports a choice.
 * Waits live in this process, so the picker's calls must reach the same replica.
 */
export class PendingPicks {
  readonly #waits = new Map<string, Wait>();
  readonly #openMs: number;
  readonly #pickMs: number;

  /** Claude ends a tool call after 240 seconds, so the defaults finish before that. */
  constructor(openMs = 10_000, pickMs = 200_000) {
    this.#openMs = openMs;
    this.#pickMs = pickMs;
  }

  wait(requestId: string, signal: AbortSignal): Promise<Outcome> {
    this.#waits.get(requestId)?.settle({ reason: 'replaced' });
    if (this.#waits.size >= MAX_WAITS) return Promise.resolve({ reason: 'full' });

    return new Promise((resolve) => {
      const onAbort = () => wait.settle({ reason: 'closed' });
      let timer = setTimeout(() => wait.settle({ reason: 'not opened' }), this.#openMs);
      const wait: Wait = {
        settle: (outcome) => {
          clearTimeout(timer);
          signal.removeEventListener('abort', onAbort);
          if (this.#waits.get(requestId) === wait) this.#waits.delete(requestId);
          resolve(outcome);
        },
        opened: () => {
          clearTimeout(timer);
          timer = setTimeout(() => wait.settle({ reason: 'timed out' }), this.#pickMs);
        },
      };
      this.#waits.set(requestId, wait);
      if (signal.aborted) onAbort();
      else signal.addEventListener('abort', onAbort);
    });
  }

  /** Tells the server that a picker is on screen. Returns whether a call is waiting for it. */
  opened(requestId: string): boolean {
    const wait = this.#waits.get(requestId);
    wait?.opened();
    return Boolean(wait);
  }

  /** Returns whether a waiting call took the choice. */
  pick(requestId: string, pick: Pick): boolean {
    const wait = this.#waits.get(requestId);
    wait?.settle({ pick });
    return Boolean(wait);
  }

  close() {
    for (const wait of [...this.#waits.values()]) wait.settle({ reason: 'closed' });
  }
}
