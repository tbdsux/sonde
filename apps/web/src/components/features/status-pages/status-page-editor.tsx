import { ArrowDown02Icon, ArrowLeft02Icon, ArrowUp02Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { AnalyticsRange, StatusPageInput } from "@sonde/shared";
import { statusPageInputSchema } from "@sonde/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useBlocker } from "@tanstack/react-router";
import { cn } from "cn";
import { useState } from "react";
import { QueryError } from "~/components/features/analytics/query-error";
import type { StatusPageEditSlots, StatusPageView } from "~/components/features/status-pages/status-page-body";
import { StatusPageBody } from "~/components/features/status-pages/status-page-body";
import { useAppForm } from "~/components/form/use-app-form";
import { Button, buttonVariants } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { FieldError } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { orpc } from "~/orpc/client";

// TanStack Form types array paths with a number index, which this lint rule rejects in templates.
// eslint-disable-next-line @typescript-eslint/restrict-template-expressions
const displayNamePath = (index: number) => `monitors[${index}].displayName` as const;

// Text edited in place: it looks like the page's own text, outlined on hover and focus.
const INLINE =
  "-mx-1.5 min-w-0 rounded-md bg-transparent px-1.5 outline-1 outline-transparent outline-dashed transition-[outline-color] placeholder:text-muted-foreground/60 hover:outline-muted-foreground/40 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-primary aria-invalid:outline-destructive";

// A component's look until its live data arrives.
const NO_DATA: Omit<StatusPageView["monitors"][number], "name"> = {
  status: "pending",
  uptime: { "24h": null, "7d": null, "30d": null, "90d": null },
  bars: [],
};

const isInvalid = (meta: { isTouched: boolean; isValid: boolean }) => meta.isTouched && !meta.isValid;

type StatusPageEditorProps = {
  defaultValues: StatusPageInput;
  // The page as stored, when the editor starts from something else (a monitor being added). Defaults to defaultValues.
  savedValues?: StatusPageInput;
  isEdit: boolean;
  error: Error | null;
  onSubmit: (values: StatusPageInput) => Promise<unknown>;
  // The monitor page the editor was opened from; Discard goes back there.
  monitorId: string;
};

// A website-style editor: the status page as visitors see it, its text edited in place over live data, with the
// address, visibility and save in a toolbar.
export function StatusPageEditor({ defaultValues, savedValues = defaultValues, isEdit, error, onSubmit, monitorId }: StatusPageEditorProps) {
  const monitors = useQuery(orpc.monitors.list.queryOptions());
  const monitorNames = new Map((monitors.data ?? []).map((monitor) => [monitor.id, monitor.name]));
  const form = useAppForm({
    defaultValues,
    validators: { onSubmit: statusPageInputSchema },
    onSubmit: async ({ value }) => {
      // The error is rendered from the `error` prop below.
      await onSubmit(value).catch(() => undefined);
    },
  });
  // Anything that differs from the stored page is unsaved. A save leaves through its own redirect, so it isn't asked.
  const hasUnsavedChanges = () => !form.state.isSubmitting && JSON.stringify(form.state.values) !== JSON.stringify(savedValues);

  useBlocker({
    shouldBlockFn: () => hasUnsavedChanges() && !window.confirm("Leave without saving? Your changes to this status page will be lost."),
    enableBeforeUnload: hasUnsavedChanges,
  });

  const editSlots = (values: StatusPageInput): StatusPageEditSlots => {
    const monitorNameAt = (index: number) => monitorNames.get(values.monitors[index]?.monitorId ?? "") ?? "this monitor";

    return {
      title: (
        <form.Field name="title">
          {(field) => (
            <div className="min-w-0 flex-1">
              <input
                aria-label="Page title"
                placeholder="Page title"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  field.handleChange(event.target.value);
                }}
                aria-invalid={isInvalid(field.state.meta)}
                className={cn(INLINE, "w-full text-3xl font-semibold tracking-tight")}
              />
              {isInvalid(field.state.meta) ? <FieldError errors={field.state.meta.errors} /> : null}
            </div>
          )}
        </form.Field>
      ),
      description: (
        <form.Field name="description">
          {(field) => (
            <div>
              <textarea
                aria-label="Description"
                placeholder="Add a description (optional)"
                rows={1}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  field.handleChange(event.target.value);
                }}
                aria-invalid={isInvalid(field.state.meta)}
                className={cn(INLINE, "field-sizing-content block w-full resize-none text-muted-foreground")}
              />
              {isInvalid(field.state.meta) ? <FieldError errors={field.state.meta.errors} /> : null}
            </div>
          )}
        </form.Field>
      ),
      componentName: (index) => {
        const monitorName = monitorNameAt(index);

        return (
          <form.Field name={displayNamePath(index)}>
            {(field) => (
              <div className="flex min-w-0 items-center gap-2">
                <input
                  aria-label={`Public name for ${monitorName}`}
                  title={`Monitor: ${monitorName}`}
                  placeholder="Public name"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                  aria-invalid={isInvalid(field.state.meta)}
                  className={cn(INLINE, "field-sizing-content min-w-12 font-medium")}
                />
                {isInvalid(field.state.meta) ? <FieldError className="text-xs" errors={field.state.meta.errors} /> : null}
              </div>
            )}
          </form.Field>
        );
      },
      componentControls: (index) => {
        const monitorName = monitorNameAt(index);

        return (
          <div className="flex text-muted-foreground">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`Move ${monitorName} up`}
              disabled={index === 0}
              onClick={() => {
                form.moveFieldValues("monitors", index, index - 1);
              }}
            >
              <HugeiconsIcon icon={ArrowUp02Icon} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`Move ${monitorName} down`}
              disabled={index === values.monitors.length - 1}
              onClick={() => {
                form.moveFieldValues("monitors", index, index + 1);
              }}
            >
              <HugeiconsIcon icon={ArrowDown02Icon} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`Remove ${monitorName}`}
              onClick={() => {
                void form.removeFieldValue("monitors", index);
              }}
            >
              <HugeiconsIcon icon={Cancel01Icon} />
            </Button>
          </div>
        );
      },
      addComponent: (
        <form.Field name="monitors" mode="array">
          {(field) => {
            const unselected = (monitors.data ?? []).filter((monitor) => !field.state.value.some((item) => item.monitorId === monitor.id));

            return (
              <div className="space-y-2">
                {unselected.length > 0 ? (
                  // Always empty: picking an option adds it to the page.
                  <Select<string>
                    value={null}
                    onValueChange={(id) => {
                      if (id !== null) {
                        field.pushValue({ monitorId: id, displayName: monitorNames.get(id) ?? "" });
                      }
                    }}
                  >
                    <SelectTrigger className="w-full border-dashed" aria-label="Add a monitor or resource">
                      <SelectValue placeholder="Add a monitor or resource…" />
                    </SelectTrigger>
                    <SelectContent>
                      {unselected.map((monitor) => (
                        <SelectItem key={monitor.id} value={monitor.id}>
                          {monitor.parentId === null ? monitor.name : `${monitorNames.get(monitor.parentId) ?? "?"} › ${monitor.name}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
                {monitors.isError ? <FieldError>Couldn't load monitors: {monitors.error.message}</FieldError> : null}
                {field.state.meta.errors.length > 0 ? <FieldError errors={field.state.meta.errors} /> : null}
              </div>
            );
          }}
        </form.Field>
      ),
    };
  };

  return (
    <>
      {/* Only the toolbar is a <form>: the page's own buttons (range, theme) would otherwise submit it. */}
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
        className="sticky top-16 z-30 flex flex-wrap items-center gap-x-5 gap-y-2 border-b bg-background/90 px-4 py-2 backdrop-blur-lg sm:px-8"
      >
        <Link to="/monitors/$monitorId/sharing" params={{ monitorId }} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <HugeiconsIcon icon={ArrowLeft02Icon} data-icon="inline-start" />
          Discard
        </Link>
        <span className="text-sm font-medium">{isEdit ? "Editing status page" : "New status page"}</span>
        <form.Field name="slug">
          {(field) => (
            <div className="flex items-center gap-1.5">
              <Label htmlFor="status-page-slug" className="font-mono text-xs font-normal text-muted-foreground">
                /status/
              </Label>
              <Input
                id="status-page-slug"
                placeholder="address"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  field.handleChange(event.target.value);
                }}
                aria-invalid={isInvalid(field.state.meta)}
                className="h-7 w-44 font-mono text-xs md:text-xs"
              />
              {isInvalid(field.state.meta) ? <FieldError className="text-xs" errors={field.state.meta.errors} /> : null}
            </div>
          )}
        </form.Field>
        <form.Field name="isPublished">
          {(field) => (
            <div className="flex items-center gap-2">
              <Checkbox
                id="status-page-published"
                checked={field.state.value}
                onCheckedChange={(checked) => {
                  field.handleChange(checked);
                }}
              />
              <Label htmlFor="status-page-published">Published</Label>
            </div>
          )}
        </form.Field>
        <div className="ml-auto flex items-center gap-3">
          {error ? <FieldError className="text-xs">{error.message}</FieldError> : null}
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button type="submit" size="sm" disabled={isSubmitting}>
                {isEdit ? "Save changes" : "Create status page"}
              </Button>
            )}
          </form.Subscribe>
        </div>
      </form>
      <div className="bg-glow min-h-[calc(100svh-7.5rem)]">
        <div className="mx-auto max-w-4xl space-y-6 p-6">
          <form.Subscribe selector={(state) => state.values}>
            {(values) => <LivePage values={values} edit={editSlots(values)} />}
          </form.Subscribe>
        </div>
      </div>
    </>
  );
}

// The form's unsaved values over the live health of the page's monitors.
function LivePage({ values, edit }: { values: StatusPageInput; edit: StatusPageEditSlots }) {
  const [range, setRange] = useState<AnalyticsRange>("90d");
  const live = useQuery(
    orpc.statusPages.preview.queryOptions({
      input: { monitorIds: values.monitors.map((monitor) => monitor.monitorId), range },
      placeholderData: keepPreviousData,
      refetchInterval: 60_000,
    }),
  );
  // Live data names components and incidents by monitor id, and may lag the form by a refetch.
  const names = new Map(values.monitors.map((monitor) => [monitor.monitorId, monitor.displayName]));
  const componentsById = new Map(live.data?.monitors.map((component) => [component.name, component]));
  const page: StatusPageView = {
    title: values.title,
    description: values.description,
    isPublished: values.isPublished,
    monitors: values.monitors.map(({ monitorId, displayName }) => ({ ...(componentsById.get(monitorId) ?? NO_DATA), name: displayName })),
    incidents: (live.data?.incidents ?? []).flatMap((incident) => {
      const name = names.get(incident.monitorName);

      return name === undefined ? [] : [{ ...incident, monitorName: name }];
    }),
  };

  return (
    <>
      {live.isError ? (
        <QueryError
          error={live.error}
          onRetry={() => {
            void live.refetch();
          }}
        />
      ) : null}
      <StatusPageBody page={page} range={range} onRangeChange={setRange} edit={edit} />
    </>
  );
}
