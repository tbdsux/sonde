const MAX_KEYS = 10_000;

// Fixed-window counter. Returns false once `key` has been seen more than `limit` times in the window.
// shortcut: per-process memory, move it to Postgres if the dashboard ever runs as more than one instance.
export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  // A window is re-inserted when it starts, so the Map's insertion order is oldest window first.
  const windows = new Map<string, { count: number; resetAt: number }>();

  return (key: string, now = Date.now()) => {
    // Drop expired windows from the front, and the oldest live ones when a flood of new keys fills the Map:
    // memory stays bounded and each call does amortized O(1) work. A key already in the Map adds no entry.
    for (const [oldKey, window] of windows) {
      if (window.resetAt > now && (windows.size < MAX_KEYS || windows.has(key))) {
        break;
      }

      windows.delete(oldKey);
    }

    const window = windows.get(key);

    if (!window || window.resetAt <= now) {
      windows.delete(key);
      windows.set(key, { count: 1, resetAt: now + windowMs });

      return true;
    }

    window.count += 1;

    return window.count <= limit;
  };
}
