import type { ChannelInput } from "@sonde/shared";
import { channelInputSchema } from "@sonde/shared";
import { useAppForm } from "~/components/form/use-app-form";
import { FieldDescription, FieldError, FieldGroup } from "~/components/ui/field";

const TYPE_OPTIONS = [
  { value: "webhook", label: "Webhook" },
  { value: "discord", label: "Discord" },
  { value: "telegram", label: "Telegram" },
  { value: "smtp", label: "Email (SMTP)" },
];

type ChannelFormProps = {
  defaultValues: ChannelInput;
  submitLabel: string;
  error: Error | null;
  onSubmit: (values: ChannelInput) => Promise<unknown>;
};

export function ChannelForm({ defaultValues, submitLabel, error, onSubmit }: ChannelFormProps) {
  const form = useAppForm({
    defaultValues,
    validators: { onSubmit: channelInputSchema },
    onSubmit: async ({ value }) => {
      // The error is rendered from the `error` prop below.
      await onSubmit(value).catch(() => undefined);
    },
  });

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.AppField name="name">{(field) => <field.TextField label="Name" placeholder="On-call" />}</form.AppField>
        <form.AppField name="type">{(field) => <field.SelectField label="Type" options={TYPE_OPTIONS} />}</form.AppField>
        <form.Subscribe selector={(state) => state.values.type}>
          {(type) => (
            <>
              {type === "webhook" ? (
                <form.AppField name="url">
                  {(field) => <field.TextField label="Webhook URL" type="url" placeholder="https://example.com/hooks/sonde" />}
                </form.AppField>
              ) : null}
              {type === "discord" ? (
                <form.AppField name="url">
                  {(field) => (
                    <field.TextField label="Discord webhook URL" type="url" placeholder="https://discord.com/api/webhooks/…" />
                  )}
                </form.AppField>
              ) : null}
              {type === "telegram" ? (
                <>
                  <form.AppField name="botToken">
                    {(field) => <field.TextField label="Bot token" type="password" autoComplete="off" placeholder="123456:ABC…" />}
                  </form.AppField>
                  <form.AppField name="chatId">
                    {(field) => <field.TextField label="Chat id" placeholder="-1001234567890 or @channel" />}
                  </form.AppField>
                </>
              ) : null}
              {type === "smtp" ? (
                <>
                  <form.AppField name="host">{(field) => <field.TextField label="SMTP host" placeholder="smtp.example.com" />}</form.AppField>
                  <form.AppField name="port">{(field) => <field.NumberField label="Port" min={1} max={65_535} />}</form.AppField>
                  <form.AppField name="secure">
                    {(field) => (
                      <field.CheckboxField label="Implicit TLS" description="Usually port 465. Off uses STARTTLS when the server offers it." />
                    )}
                  </form.AppField>
                  <form.AppField name="username">
                    {(field) => <field.TextField label="Username (optional)" autoComplete="off" />}
                  </form.AppField>
                  <form.AppField name="password">
                    {(field) => <field.TextField label="Password (optional)" type="password" autoComplete="new-password" />}
                  </form.AppField>
                  <form.AppField name="from">{(field) => <field.TextField label="From" type="email" placeholder="sonde@example.com" />}</form.AppField>
                  <form.AppField name="to">{(field) => <field.TextField label="To" placeholder="ops@example.com, me@example.com" />}</form.AppField>
                </>
              ) : null}
            </>
          )}
        </form.Subscribe>
        <form.AppField name="isEnabled">
          {(field) => <field.CheckboxField label="Enabled" description="Disabled channels get no alerts but can still be tested." />}
        </form.AppField>
        <FieldDescription>The URL, token and credentials are stored encrypted.</FieldDescription>
        {error ? <FieldError>{error.message}</FieldError> : null}
        <form.AppForm>
          <form.SubmitButton>{submitLabel}</form.SubmitButton>
        </form.AppForm>
      </FieldGroup>
    </form>
  );
}
