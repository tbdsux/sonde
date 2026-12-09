import { Pulse01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

// The slow sonar ring is the app's one ambient animation; it stops for reduced-motion users.
export function BrandMark() {
  return (
    <span className="relative grid size-7 shrink-0 place-items-center">
      <span aria-hidden className="absolute inset-0 rounded-lg bg-primary/40 motion-safe:animate-ping motion-safe:[animation-duration:2.8s]" />
      <span className="relative grid size-7 place-items-center rounded-lg bg-linear-to-br from-primary to-emerald-500 text-white shadow-md shadow-primary/30">
        <HugeiconsIcon icon={Pulse01Icon} className="size-4" strokeWidth={2.5} />
      </span>
    </span>
  );
}
