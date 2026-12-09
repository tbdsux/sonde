import { PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ReactNode } from "react";
import { useState } from "react";
import { Button } from "~/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "~/components/ui/sheet";

// An Edit button that opens its form in a side sheet. The form mounts only while open, so each open loads fresh values
// into a fresh form; it gets `close` to call once saved.
export function EditSheet({ title, description, children }: { title: string; description: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {/* data-row-target: a click anywhere on a table row opens this sheet (see openRowLink). */}
        <Button variant="outline" size="sm" data-row-target>
          <HugeiconsIcon icon={PencilEdit02Icon} data-icon="inline-start" />
          Edit
        </Button>
      </SheetTrigger>
      <SheetContent className="gap-0 data-[side=right]:sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription className="truncate">{description}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4">
          {children(() => {
            setOpen(false);
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
}
