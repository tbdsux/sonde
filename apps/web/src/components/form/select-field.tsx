import { Field, FieldError, FieldLabel } from "~/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useFieldContext } from "./form-context";

type SelectFieldProps = { label: string; options: readonly { value: string; label: string }[]; disabled?: boolean };

export function SelectField({ label, options, disabled }: SelectFieldProps) {
  const field = useFieldContext<string>();
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <Field invalid={isInvalid}>
      <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
      <Select
        name={field.name}
        value={field.state.value}
        disabled={disabled}
        items={options}
        onValueChange={(value) => {
          if (value !== null) {
            field.handleChange(value);
          }
        }}
      >
        <SelectTrigger id={field.name} className="w-full" onBlur={field.handleBlur} aria-invalid={isInvalid}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
    </Field>
  );
}
