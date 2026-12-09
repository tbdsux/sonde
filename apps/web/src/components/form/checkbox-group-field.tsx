import { Checkbox } from "~/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "~/components/ui/field";
import { useFieldContext } from "./form-context";

type CheckboxGroupFieldProps = { label: string; options: readonly { value: string; label: string }[]; empty: string };

// A multi-select as a list of checkboxes; the value is the checked options' values.
export function CheckboxGroupField({ label, options, empty }: CheckboxGroupFieldProps) {
  const field = useFieldContext<string[]>();
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <FieldSet>
      <FieldLegend variant="label">{label}</FieldLegend>
      {options.length === 0 ? <FieldDescription>{empty}</FieldDescription> : null}
      {options.map((option) => {
        const id = `${field.name}-${option.value}`;

        return (
          <Field key={option.value} orientation="horizontal">
            <Checkbox
              id={id}
              checked={field.state.value.includes(option.value)}
              onBlur={field.handleBlur}
              onCheckedChange={(checked) => {
                field.handleChange(
                  checked === true ? [...field.state.value, option.value] : field.state.value.filter((value) => value !== option.value),
                );
              }}
            />
            <FieldLabel htmlFor={id} className="font-normal">
              {option.label}
            </FieldLabel>
          </Field>
        );
      })}
      {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
    </FieldSet>
  );
}
