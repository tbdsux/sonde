import type { MonitorInput } from "@sonde/shared";
import { HTTP_METHODS, monitorInputSchema } from "@sonde/shared";
import { useQuery } from "@tanstack/react-query";
import { useAppForm } from "~/components/form/use-app-form";
import { Field, FieldError, FieldGroup, FieldLabel } from "~/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { orpc } from "~/orpc/client";

const TYPE_OPTIONS = [
  { value: "http", label: "HTTP(S)" },
  { value: "tcp", label: "TCP port" },
  { value: "heartbeat", label: "Heartbeat (push)" },
  { value: "group", label: "Group of monitors" },
];
// Select items can't have an empty value, so "no group" needs a stand-in for null.
const NO_GROUP = "none";
const METHOD_OPTIONS = HTTP_METHODS.map((method) => ({ value: method, label: method }));

export const EMPTY_MONITOR: MonitorInput = {
  name: "",
  type: "http",
  targetUrl: "",
  method: "GET",
  headers: "",
  body: "",
  expectedStatusCodes: "200-299",
  keyword: "",
  intervalSeconds: 300,
  timeoutMs: 10_000,
  tags: [],
  retryCount: 2,
  sslAlertThresholdDays: "14, 7",
  channelIds: [],
  parentId: null,
};

type MonitorFormProps = {
  defaultValues: MonitorInput;
  isEdit: boolean;
  error: Error | null;
  onSubmit: (values: MonitorInput) => Promise<unknown>;
};

export function MonitorForm({ defaultValues, isEdit, error, onSubmit }: MonitorFormProps) {
  const channels = useQuery(orpc.alerts.listChannels.queryOptions({ enabled: isEdit }));
  const monitors = useQuery(orpc.monitors.list.queryOptions({ enabled: isEdit }));
  const groups = (monitors.data ?? []).filter((monitor) => monitor.type === "group");
  const channelOptions = (channels.data ?? []).map((channel) => ({
    value: channel.id,
    label: `${channel.name} (${channel.type}${channel.isEnabled ? "" : ", disabled"})`,
  }));
  const form = useAppForm({
    defaultValues,
    validators: { onSubmit: monitorInputSchema },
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
        <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
        <form.AppField
          name="type"
          listeners={{
            // A group hides the interval field: an invalid value left in it would block saving with no visible error.
            onChange: ({ value }) => {
              if (value === "group") {
                form.resetField("intervalSeconds");
              }
            },
          }}
        >
          {(field) => <field.SelectField label="Type" options={TYPE_OPTIONS} disabled={isEdit} />}
        </form.AppField>
        <form.Subscribe selector={(state) => state.values.type}>
          {(type) => (
            <>
              {type === "group" ? (
                <p className="text-sm text-muted-foreground">
                  A group isn't checked itself. Add monitors to it from their own form; the group is down when any of them is.
                </p>
              ) : null}
              {type !== "group" && isEdit && groups.length > 0 ? (
                <form.Field name="parentId">
                  {(field) => (
                    <Field>
                      <FieldLabel htmlFor={field.name}>Group</FieldLabel>
                      <Select
                        value={field.state.value ?? NO_GROUP}
                        items={[{ value: NO_GROUP, label: "No group" }, ...groups.map((group) => ({ value: group.id, label: group.name }))]}
                        onValueChange={(value) => {
                          field.handleChange(value === NO_GROUP ? null : value);
                        }}
                      >
                        <SelectTrigger id={field.name} className="w-full" onBlur={field.handleBlur}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NO_GROUP}>No group</SelectItem>
                          {groups.map((group) => (
                            <SelectItem key={group.id} value={group.id}>
                              {group.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                </form.Field>
              ) : null}
              {type === "http" ? (
                <>
                  <form.AppField name="targetUrl">
                    {(field) => <field.TextField label="URL" type="url" placeholder="https://example.com/health" />}
                  </form.AppField>
                  {isEdit ? (
                    <>
                      <form.AppField name="method">
                        {(field) => <field.SelectField label="Method" options={METHOD_OPTIONS} />}
                      </form.AppField>
                      <form.AppField name="expectedStatusCodes">
                        {(field) => <field.TextField label="Expected status codes" placeholder="200-299,301" />}
                      </form.AppField>
                      <form.AppField name="keyword">
                        {(field) => <field.TextField label="Keyword (optional)" placeholder="Text the body must contain" />}
                      </form.AppField>
                      <form.AppField name="headers">
                        {(field) => (
                          <field.TextareaField
                            label="Headers (optional)"
                            placeholder="Authorization: Bearer …"
                            description="One per line. Stored encrypted."
                          />
                        )}
                      </form.AppField>
                      <form.AppField name="body">{(field) => <field.TextareaField label="Body (optional)" />}</form.AppField>
                      <form.AppField name="sslAlertThresholdDays">
                        {(field) => (
                          <field.TextField
                            label="SSL expiry alerts (days before expiry)"
                            placeholder="14, 7"
                            description="HTTPS only. Each threshold alerts once per certificate. Leave empty to turn off."
                          />
                        )}
                      </form.AppField>
                    </>
                  ) : null}
                </>
              ) : null}
              {type === "tcp" ? (
                <form.AppField name="targetUrl">
                  {(field) => <field.TextField label="Host and port" placeholder="db.example.com:5432" />}
                </form.AppField>
              ) : null}
              {type === "group" ? null : (
                <>
                  <form.AppField name="intervalSeconds">
                    {(field) => (
                      <field.NumberField
                        label={type === "heartbeat" ? "Expected ping every (seconds)" : "Check every (seconds)"}
                        min={type === "heartbeat" ? 30 : 1}
                        max={86_400}
                      />
                    )}
                  </form.AppField>
                  {isEdit && type !== "heartbeat" ? (
                    <form.AppField name="timeoutMs">
                      {(field) => <field.NumberField label="Timeout (ms)" min={1000} max={60_000} step={500} />}
                    </form.AppField>
                  ) : null}
                  {isEdit ? (
                    <>
                      <form.AppField name="retryCount">
                        {(field) => (
                          <field.NumberField
                            label="Retries before alerting"
                            min={0}
                            max={10}
                            description={
                              type === "heartbeat"
                                ? "Extra minutes a ping may be late before the monitor goes down."
                                : "A failed check is re-run this many times, 5–10 seconds apart, before the monitor goes down."
                            }
                          />
                        )}
                      </form.AppField>
                      <form.AppField name="channelIds">
                        {(field) => (
                          <field.CheckboxGroupField
                            label="Alert channels"
                            options={channelOptions}
                            empty={channels.isPending ? "Loading channels…" : "No notification channels yet. Add one under Alerts."}
                          />
                        )}
                      </form.AppField>
                    </>
                  ) : null}
                </>
              )}
            </>
          )}
        </form.Subscribe>
        {isEdit ? <form.AppField name="tags">{(field) => <field.TagsField label="Tags" />}</form.AppField> : null}
        {error ? <FieldError>{error.message}</FieldError> : null}
        <form.AppForm>
          <form.SubmitButton>{isEdit ? "Save changes" : "Create"}</form.SubmitButton>
        </form.AppForm>
      </FieldGroup>
    </form>
  );
}
