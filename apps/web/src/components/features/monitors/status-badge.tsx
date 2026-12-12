import { cn } from "cn";
import { Badge } from "~/components/ui/badge";

// Monitor states plus the check-level "degraded": [badge props, dot].
const STATUS_STYLES = {
  up: [{ tone: "success" }, "bg-success"],
  down: [{ tone: "destructive" }, "bg-destructive"],
  degraded: [{ tone: "warning" }, "bg-warning"],
  pending: [{ variant: "secondary" }, "bg-muted-foreground"],
  paused: [{ variant: "outline", className: "text-muted-foreground" }, "bg-muted-foreground/50"],
} as const;

export function StatusBadge({ status }: { status: keyof typeof STATUS_STYLES }) {
  const [badge, dot] = STATUS_STYLES[status];

  return (
    <Badge {...badge}>
      <span className="relative flex size-1.5">
        {/* Only "down" pings: motion is reserved for what needs attention. */}
        {status === "down" ? <span className={cn("absolute inset-0 rounded-full motion-safe:animate-ping", dot)} /> : null}
        <span className={cn("relative size-1.5 rounded-full", dot)} />
      </span>
      {status}
    </Badge>
  );
}
