// Kept apart from form-context.ts so the field components can import the contexts without a cycle.
import { createFormHook } from "@tanstack/react-form";
import { CheckboxField } from "./checkbox-field";
import { CheckboxGroupField } from "./checkbox-group-field";
import { fieldContext, formContext } from "./form-context";
import { NumberField } from "./number-field";
import { PasswordField } from "./password-field";
import { SelectField } from "./select-field";
import { SubmitButton } from "./submit-button";
import { TagsField } from "./tags-field";
import { TextareaField } from "./textarea-field";
import { TextField } from "./text-field";

export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField, PasswordField, NumberField, SelectField, TextareaField, TagsField, CheckboxField, CheckboxGroupField },
  formComponents: { SubmitButton },
});
