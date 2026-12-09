import { ANALYTICS_RANGES } from "@sonde/shared";
import type { AnalyticsRange } from "@sonde/shared";
import { Button } from "~/components/ui/button";

export function RangePicker({ value, onChange }: { value: AnalyticsRange; onChange: (range: AnalyticsRange) => void }) {
  return (
    <div role="group" aria-label="Time range" className="inline-flex gap-1">
      {ANALYTICS_RANGES.map((range) => (
        <Button
          key={range}
          size="sm"
          variant={range === value ? "default" : "outline"}
          aria-pressed={range === value}
          onClick={() => {
            onChange(range);
          }}
        >
          {range}
        </Button>
      ))}
    </div>
  );
}
