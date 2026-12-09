import { Refresh01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "~/components/ui/button";

export function QueryError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="flex items-center gap-4 text-sm">
      <span className="text-destructive">{error.message}</span>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <HugeiconsIcon icon={Refresh01Icon} data-icon="inline-start" />
        Retry
      </Button>
    </div>
  );
}
