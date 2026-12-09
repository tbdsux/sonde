import type { ReactNode } from "react";
import { Button } from "~/components/ui/button";
import { useFormContext } from "./form-context";

export function SubmitButton({ children }: { children: ReactNode }) {
  const form = useFormContext();

  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(isSubmitting) => (
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {children}
        </Button>
      )}
    </form.Subscribe>
  );
}
