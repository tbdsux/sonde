import { cn } from "cn";
import { Badge } from "~/components/ui/badge";

// Monitor states plus the check-level "degraded": [badge, dot].
const STATUS_CLASSES = {
  up: ["bg-emerald-500/15 text-emerald-700 dark:text-emerald-400", "bg-emerald-500"],
  down: ["bg-destructive/10 text-destructive", "bg-destructive"],
  degraded: ["bg-amber-500/15 text-amber-700 dark:text-amber-400", "bg-amber-500"],
  pending: ["bg-secondary text-secondary-foreground", "bg-muted-foreground"],
  paused: ["border-border text-muted-foreground", "bg-muted-foreground/50"],
} as const;

export function StatusBadge({ status }: { status: keyof typeof STATUS_CLASSES }) {
  const [badge, dot] = STATUS_CLASSES[status];

  return (
    <Badge className={badge}>
      <span className="relative flex size-1.5">
        {/* Only "down" pings: motion is reserved for what needs attention. */}
        {status === "down" ? <span className={cn("absolute inset-0 rounded-full motion-safe:animate-ping", dot)} /> : null}
        <span className={cn("relative size-1.5 rounded-full", dot)} />
      </span>
      {status}
    </Badge>
  );
}
