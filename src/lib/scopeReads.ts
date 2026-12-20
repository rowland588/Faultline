// Share overlapping IndexedDB reads between mounted useClientScope consumers.
// Nothing here holds the chosen client or a completed reading. The database
// advances its version before announcing changes, including cross-tab writes.
export function scopeReads<T>(
  version: () => number,
  onChange: (notify: () => void) => () => void,
  read: () => Promise<T>,
) {
  // Per-hook version markers prevent a newly mounted widget from
  // retriggering every existing screen's effects on an unchanged read.
  const listeners = new Map<(rows: T | null) => void, number | undefined>();
  let pending: { at: number } | undefined;
  let stop: (() => void) | undefined;

  function load() {
    const at = version();
    if (pending?.at === at) return;
    const ticket = { at };
    pending = ticket;
    const finish = (rows: T | null) => {
      // A newer request or the final unmount retired this operation.
      if (pending !== ticket) return;
      pending = undefined;
      // Never publish a pre-write snapshot, even before the batched change
      // notification runs. The subscription is installed before the read.
      if (version() !== at) return;
      for (const [receive, seen] of listeners) {
        if (seen === at) continue;
        listeners.set(receive, rows === null ? undefined : at);
        receive(rows);
      }
    };
    void read().then(finish, () => finish(null));
  }

  return (receive: (rows: T | null) => void) => {
    listeners.set(receive, undefined);
    stop ??= onChange(load);
    load();
    return () => {
      listeners.delete(receive);
      if (listeners.size) return;
      pending = undefined;
      stop?.();
      stop = undefined;
    };
  };
}
