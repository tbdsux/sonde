import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Field, FieldDescription, FieldError, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { useFieldContext } from "./form-context";

// Enter or comma adds the typed tag; Backspace on an empty input removes the last one.
export function TagsField({ label }: { label: string }) {
  const field = useFieldContext<string[]>();
  const [draft, setDraft] = useState("");
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  function addDraft() {
    const tag = draft.trim();

    setDraft("");

    if (tag !== "" && !field.state.value.includes(tag)) {
      field.pushValue(tag);
    }
  }

  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
      {field.state.value.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {field.state.value.map((tag, index) => (
            <Badge key={tag} variant="secondary">
              {tag}
              <button
                type="button"
                aria-label={`Remove tag ${tag}`}
                onClick={() => {
                  field.removeValue(index);
                }}
              >
                <HugeiconsIcon icon={Cancel01Icon} />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}
      <Input
        id={field.name}
        value={draft}
        placeholder="Add a tag"
        // The schema's limit: a longer tag would fail on an array item this field can't show the error of.
        maxLength={32}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onBlur={() => {
          addDraft();
          field.handleBlur();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            addDraft();
          }

          if (event.key === "Backspace" && draft === "" && field.state.value.length > 0) {
            field.removeValue(field.state.value.length - 1);
          }
        }}
        aria-invalid={isInvalid}
      />
      <FieldDescription>Press Enter or comma to add.</FieldDescription>
      {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
    </Field>
  );
}
