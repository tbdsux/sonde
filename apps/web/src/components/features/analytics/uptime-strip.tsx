import { cn } from "cn";
import { barStatus, formatBucket } from "~/lib/analytics-format";
import type { BarStatus } from "~/lib/analytics-format";

interface Bar {
  start: number;
  total: number;
  down: number;
}

// Status colors (good / warning / critical); each bar's title names its state, so color never stands alone.
const BAR_CLASSES: Record<BarStatus, string> = {
  none: "bg-muted",
  up: "bg-[#0aac23]",
  partial: "bg-[#fbb315]",
  down: "bg-[#dc3c3d]",
};

function describe(bar: Bar, stepSeconds: number) {
  const label = formatBucket(bar.start, stepSeconds);

  if (bar.total === 0) {
    return `${label}: no data`;
  }

  return `${label}: ${String(bar.total - bar.down)}/${String(bar.total)} checks up`;
}

export function UptimeStrip({ bars, stepSeconds, className }: { bars: Bar[]; stepSeconds: number; className?: string }) {
  const downBars = bars.filter((bar) => bar.down > 0).length;

  return (
    <div
      role="img"
      aria-label={`${String(downBars)} of ${String(bars.length)} periods had downtime`}
      className={cn("flex h-8 items-stretch gap-px", className)}
    >
      {bars.map((bar) => (
        <div
          key={bar.start}
          title={describe(bar, stepSeconds)}
          className={cn("min-w-px flex-1 rounded-[2px] hover:opacity-70", BAR_CLASSES[barStatus(bar)])}
        />
      ))}
    </div>
  );
}

export function UptimeLegend() {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
      {(
        [
          ["up", "No downtime"],
          ["partial", "Some checks down"],
          ["down", "All checks down"],
          ["none", "No data"],
        ] as const
      ).map(([status, label]) => (
        <span key={status} className="flex items-center gap-1.5">
          <span className={cn("size-2.5 rounded-[2px]", BAR_CLASSES[status])} />
          {label}
        </span>
      ))}
    </div>
  );
}
