import { Field, FieldError, FieldLabel } from "~/components/ui/field";
import { PasswordInput } from "~/components/ui/password-input";
import { useFieldContext } from "./form-context";

export function PasswordField({ label, autoComplete, placeholder }: { label: string; autoComplete: "current-password" | "new-password"; placeholder?: string }) {
  const field = useFieldContext<string>();
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <Field invalid={isInvalid}>
      <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
      <PasswordInput
        id={field.name}
        name={field.name}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => {
          field.handleChange(event.target.value);
        }}
        aria-invalid={isInvalid}
      />
      {isInvalid ? <FieldError errors={field.state.meta.errors} /> : null}
    </Field>
  );
}
