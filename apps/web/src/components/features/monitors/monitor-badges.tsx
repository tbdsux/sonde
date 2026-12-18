import { CheckmarkBadge01Icon, Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Button } from "~/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Field, FieldError, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "~/components/ui/input-group";
import { useMonitorDetail } from "~/contexts/monitor-detail-context";
import { escapeXml, statusBadge, toBadgeColor, uptimeBadge } from "~/lib/badges";
import type { BadgeOptions, BadgeStyle } from "~/lib/badges";
import { useCanManage } from "~/lib/use-can-manage";
import { orpc } from "~/orpc/client";

const FORMATS = {
  markdown: { label: "Markdown", snippet: (url: string, alt: string) => `![${alt.replace(/[[\]\\]/g, "\\$&")}](${url})` },
  html: { label: "HTML", snippet: (url: string, alt: string) => `<img src="${escapeXml(url)}" alt="${escapeXml(alt)}">` },
  url: { label: "URL", snippet: (url: string) => url },
};

const STYLES: Record<BadgeStyle, { label: string }> = {
  flat: { label: "Flat" },
  "flat-square": { label: "Flat square" },
  "for-the-badge": { label: "For the badge" },
};

type Format = keyof typeof FORMATS;
type Kind = "status" | "uptime";

// Public status and uptime badges for READMEs and sites: turned on per monitor, styled, then copied as a snippet.
export function MonitorBadges() {
  const { monitor, range } = useMonitorDetail();
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const [format, setFormat] = useState<Format>("markdown");
  const [style, setStyle] = useState<BadgeStyle>("flat");
  const [colors, setColors] = useState({ color: "", labelColor: "" });
  const [labels, setLabels] = useState<Record<Kind, string>>({ status: "", uptime: "" });
  const setBadge = useMutation(
    orpc.monitors.setBadge.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.analytics.overview.key() }),
    }),
  );
  const isOn = monitor.badgeUrl !== null;
  const color = toBadgeColor(colors.color) ?? undefined;
  const labelColor = toBadgeColor(colors.labelColor) ?? undefined;
  const options: BadgeOptions = { style, color, labelColor };
  // Only valid values reach the URL, so a half-typed color never makes the copied badge say "invalid".
  const query = {
    style: style === "flat" ? "" : style,
    color: color ? colors.color.trim() : "",
    labelColor: labelColor ? colors.labelColor.trim() : "",
  };
  const statusLabel = labels.status.trim();
  const uptimeLabel = labels.uptime.trim();
  const badges = monitor.badgeUrl
    ? [
        {
          kind: "status" as const,
          name: "Status",
          label: statusLabel || "status",
          url: badgeUrl(monitor.badgeUrl, "status", { label: statusLabel, ...query }),
          svg: statusBadge(monitor.status, statusLabel || "status", options),
        },
        {
          kind: "uptime" as const,
          name: `Uptime (${range})`,
          label: uptimeLabel || `${range} uptime`,
          url: badgeUrl(monitor.badgeUrl, "uptime", { range, label: uptimeLabel, ...query }),
          svg: uptimeBadge(monitor.uptime[range], uptimeLabel || `${range} uptime`, options),
        },
      ]
    : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={CheckmarkBadge01Icon} />
          Badges
        </CardTitle>
        <CardDescription>
          Live status and uptime images for a README, wiki or website. Anyone with a badge link can see them; they never
          show the monitor's name or target. The uptime badge follows the range picked above.
        </CardDescription>
        {canManage ? (
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              disabled={setBadge.isPending}
              onClick={() => {
                if (!isOn || window.confirm("Turn off badges? Badges already embedded will show \"not found\".")) {
                  setBadge.mutate({ id: monitor.id, enabled: !isOn });
                }
              }}
            >
              {isOn ? "Turn off" : "Turn on"}
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {setBadge.error ? <p className="text-sm text-destructive">{setBadge.error.message}</p> : null}
        {isOn ? null : (
          <p className="text-sm text-muted-foreground">
            Badges are off. {canManage ? "Turn them on to get links anyone can embed." : "An admin can turn them on."}
          </p>
        )}
        {isOn ? (
          <>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <ChoiceGroup label="Badge style" options={STYLES} value={style} onChange={setStyle} />
              <ChoiceGroup label="Snippet format" options={FORMATS} value={format} onChange={setFormat} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <ColorField
                label="Message color"
                placeholder="By status or uptime"
                value={colors.color}
                onChange={(value) => {
                  setColors({ ...colors, color: value });
                }}
              />
              <ColorField
                label="Label color"
                placeholder="Dark grey"
                value={colors.labelColor}
                onChange={(value) => {
                  setColors({ ...colors, labelColor: value });
                }}
              />
            </div>
          </>
        ) : null}
        {badges.map((badge) => (
          <div key={badge.kind} className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-28 text-sm font-medium">{badge.name}</span>
              <Input
                aria-label={`${badge.name} badge label`}
                placeholder={badge.label}
                maxLength={64}
                value={labels[badge.kind]}
                className="w-48"
                onChange={(event) => {
                  setLabels({ ...labels, [badge.kind]: event.target.value });
                }}
              />
              {/* Drawn here from the page's data with the endpoint's own renderer: no request per keystroke. */}
              <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(badge.svg)}`} alt={`${badge.name} badge preview`} />
            </div>
            <CopyField
              label={`${badge.name} badge ${FORMATS[format].label}`}
              value={FORMATS[format].snippet(badge.url, badge.label)}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// Empty values are left out, so the copied URL carries only what differs from the defaults.
function badgeUrl(base: string, kind: Kind, params: Record<string, string>) {
  const url = new URL(`${base}/${kind}`);

  for (const [key, value] of Object.entries(params)) {
    if (value !== "") {
      url.searchParams.set(key, value);
    }
  }

  return url.href;
}

function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Record<T, { label: string }>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1">
      {(Object.keys(options) as T[]).map((key) => (
        <Button
          key={key}
          size="sm"
          variant={key === value ? "default" : "outline"}
          aria-pressed={key === value}
          onClick={() => {
            onChange(key);
          }}
        >
          {options[key].label}
        </Button>
      ))}
    </div>
  );
}

function ColorField({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const isInvalid = value.trim() !== "" && toBadgeColor(value) === null;

  return (
    <Field invalid={isInvalid}>
      <FieldLabel>{label}</FieldLabel>
      <Input
        placeholder={placeholder}
        value={value}
        aria-invalid={isInvalid}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      {isInvalid ? <FieldError errors={[{ message: "Use a hex color like 4c1 or ff8800, or a name like blue." }]} /> : null}
    </Field>
  );
}

// The Clipboard API needs a secure context (https or localhost): elsewhere the copy fails and the text gets selected.
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);

    return true;
  } catch {
    return false;
  }
}

function CopyField({ label, value }: { label: string; value: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  return (
    <InputGroup>
      <InputGroupInput
        ref={input}
        readOnly
        value={value}
        aria-label={label}
        className="font-mono text-xs"
        onFocus={(event) => {
          event.currentTarget.select();
        }}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          onClick={() => {
            void copyText(value).then((ok) => {
              if (!ok) {
                input.current?.focus();

                return;
              }

              setCopied(true);
              setTimeout(() => {
                setCopied(false);
              }, 2000);
            });
          }}
        >
          <HugeiconsIcon icon={copied ? Tick02Icon : Copy01Icon} />
          {copied ? "Copied" : "Copy"}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
