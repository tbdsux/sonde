// Display helpers shared by the dashboard and the worker's alert texts. Client-safe.

// 3723 -> "1h 2m 3s"
export function formatDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);

  return [hours > 0 ? `${String(hours)}h` : "", minutes > 0 ? `${String(minutes)}m` : "", `${String(seconds)}s`].filter(Boolean).join(" ");
}
