import type { MonitorInput } from "@sonde/shared";
import { HTTP_METHODS, monitorInputSchema } from "@sonde/shared";
import { useQuery } from "@tanstack/react-query";
import { useAppForm } from "~/components/form/use-app-form";
import { FieldError, FieldGroup } from "~/components/ui/field";
import { orpc } from "~/orpc/client";

// A monitor is a "group" row and has only a name and tags; these are the resources checked under it.
const TYPE_OPTIONS = [
  { value: "http", label: "HTTP(S)" },
  { value: "tcp", label: "TCP port" },
  { value: "heartbeat", label: "Heartbeat (push)" },
];
const METHOD_OPTIONS = HTTP_METHODS.map((method) => ({ value: method, label: method }));
// A new resource asks for headers and body only with these; the edit sheet always shows them.
const BODY_METHODS = new Set<MonitorInput["method"]>(["POST", "PUT", "PATCH"]);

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
  const isMonitor = defaultValues.type === "group";
  // Alert channels live on the monitor: its resources alert them.
  const channels = useQuery(orpc.alerts.listChannels.queryOptions({ enabled: isMonitor }));
  const channelOptions = (channels.data ?? []).map((channel) => ({
    value: channel.id,
    label: `${channel.name} (${channel.type}${channel.isEnabled ? "" : ", disabled"})`,
  }));
  const form = useAppForm({
    defaultValues,
    validators: { onSubmit: monitorInputSchema },
    onSubmit: async ({ value }) => {
      // Headers and body typed before switching to a method that hides them on create aren't sent unseen.
      const submitted = isEdit || BODY_METHODS.has(value.method) ? value : { ...value, headers: "", body: "" };

      // The error is rendered from the `error` prop below.
      await onSubmit(submitted).catch(() => undefined);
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
        {isMonitor ? null : (
          <form.AppField name="type">{(field) => <field.SelectField label="Type" options={TYPE_OPTIONS} disabled={isEdit} />}</form.AppField>
        )}
        <form.Subscribe selector={(state) => state.values.type}>
          {(type) => (
            <>
              {type === "http" ? (
                <>
                  <form.AppField name="targetUrl">
                    {(field) => <field.TextField label="URL" type="url" placeholder="https://example.com/health" />}
                  </form.AppField>
                  <form.AppField name="method">
                    {(field) => <field.SelectField label="Method" options={METHOD_OPTIONS} />}
                  </form.AppField>
                  {isEdit ? (
                    <>
                      <form.AppField name="expectedStatusCodes">
                        {(field) => <field.TextField label="Expected status codes" placeholder="200-299,301" />}
                      </form.AppField>
                      <form.AppField name="keyword">
                        {(field) => <field.TextField label="Keyword (optional)" placeholder="Text the body must contain" />}
                      </form.AppField>
                    </>
                  ) : null}
                  <form.Subscribe selector={(state) => state.values.method}>
                    {(method) =>
                      isEdit || BODY_METHODS.has(method) ? (
                        <>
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
                        </>
                      ) : null
                    }
                  </form.Subscribe>
                  {isEdit ? (
                    <>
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
                                ? "Extra minutes a ping may be late before the resource goes down."
                                : "A failed check is re-run this many times, 5–10 seconds apart, before the resource goes down."
                            }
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
        {isMonitor ? (
          <form.AppField name="channelIds">
            {(field) => (
              <field.CheckboxGroupField
                label="Alert channels"
                options={channelOptions}
                empty={channels.isPending ? "Loading channels…" : "No notification channels yet. Add one under Alerts."}
              />
            )}
          </form.AppField>
        ) : null}
        {isEdit ? <form.AppField name="tags">{(field) => <field.TagsField label="Tags" />}</form.AppField> : null}
        {error ? <FieldError>{error.message}</FieldError> : null}
        <form.AppForm>
          <form.SubmitButton>{isEdit ? "Save changes" : "Create"}</form.SubmitButton>
        </form.AppForm>
      </FieldGroup>
    </form>
  );
}
