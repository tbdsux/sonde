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
import {
  BADGE_KINDS,
  BADGE_STATUSES,
  certBadge,
  defaultBadgeLabel,
  escapeXml,
  responseBadge,
  statusBadge,
  toBadgeColor,
  uptimeBadge,
} from "~/lib/badges";
import type { BadgeKind, BadgeOptions, BadgeStatus, BadgeStyle, StatusOverrides } from "~/lib/badges";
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

// The names of the colors statusBadge uses by default.
const STATUS_COLOR_NAMES: Record<BadgeStatus, string> = { up: "brightgreen", down: "red", paused: "lightgrey", pending: "lightgrey" };

const NO_OVERRIDES: Record<BadgeStatus, { message: string; color: string }> = {
  up: { message: "", color: "" },
  down: { message: "", color: "" },
  paused: { message: "", color: "" },
  pending: { message: "", color: "" },
};

type Format = keyof typeof FORMATS;

// Public badges for READMEs and sites: turned on per monitor, styled, then copied as a snippet.
export function MonitorBadges() {
  const { monitor, range } = useMonitorDetail();
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const [format, setFormat] = useState<Format>("markdown");
  const [style, setStyle] = useState<BadgeStyle>("flat");
  const [colors, setColors] = useState({ color: "", labelColor: "" });
  const [labels, setLabels] = useState<Record<BadgeKind, string>>({ status: "", uptime: "", response: "", cert: "" });
  const [perStatus, setPerStatus] = useState(NO_OVERRIDES);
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
  const overrides: StatusOverrides = {};
  const statusQuery: Record<string, string> = {};

  for (const status of BADGE_STATUSES) {
    const message = perStatus[status].message.trim();
    const statusColor = toBadgeColor(perStatus[status].color);

    if (message) {
      overrides[`${status}Message`] = message;
      statusQuery[`${status}Message`] = message;
    }

    if (statusColor) {
      overrides[`${status}Color`] = statusColor;
      statusQuery[`${status}Color`] = perStatus[status].color.trim();
    }
  }

  const names: Record<BadgeKind, string> = {
    status: "Status",
    uptime: `Uptime (${range})`,
    response: "Response time",
    cert: "Certificate",
  };
  const previews: Record<BadgeKind, (label: string) => string> = {
    status: (label) => statusBadge(monitor.status, label, options, overrides),
    uptime: (label) => uptimeBadge(monitor.uptime[range], label, options),
    response: (label) => responseBadge(monitor.avgResponseMs24h, label, options),
    cert: (label) => certBadge(monitor.sslExpiresAt, label, options),
  };
  // Heartbeats have no response time, and only https targets have a certificate.
  const hasCert = monitor.sslExpiresAt !== null || monitor.targetUrl?.startsWith("https:") === true;
  const kinds = BADGE_KINDS.filter((kind) => (kind === "cert" ? hasCert : kind !== "response" || monitor.type !== "heartbeat"));
  const badgeBase = monitor.badgeUrl;
  const badges = badgeBase
    ? kinds.map((kind) => {
        const custom = labels[kind].trim();
        const label = custom || defaultBadgeLabel(kind, range);
        const params = { ...(kind === "uptime" ? { range } : {}), label: custom, ...query, ...(kind === "status" ? statusQuery : {}) };

        return { kind, name: names[kind], label, url: badgeUrl(badgeBase, kind, params), svg: previews[kind](label) };
      })
    : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={CheckmarkBadge01Icon} />
          Badges
        </CardTitle>
        <CardDescription>
          Live status, uptime, response time and certificate images for a README, wiki or website. Anyone with a badge
          link can see them; they never show the monitor's name or target. The uptime badge follows the range picked
          above.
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
                placeholder="Set by the value"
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
                placeholder={defaultBadgeLabel(badge.kind, range)}
                maxLength={64}
                value={labels[badge.kind]}
                className="w-48"
                onChange={(event) => {
                  setLabels({ ...labels, [badge.kind]: event.target.value });
                }}
              />
              <BadgePreview svg={badge.svg} alt={`${badge.name} badge preview`} />
            </div>
            <CopyField
              label={`${badge.name} badge ${FORMATS[format].label}`}
              value={FORMATS[format].snippet(badge.url, badge.label)}
            />
            {badge.kind === "status" ? (
              <details className="rounded-lg border px-3 py-2">
                <summary className="cursor-pointer text-sm font-medium">Text and color per status</summary>
                <div className="mt-3 space-y-3">
                  {BADGE_STATUSES.map((status) => (
                    <div key={status} className="flex flex-wrap items-start gap-3">
                      <span className="w-16 pt-1.5 text-sm capitalize">{status}</span>
                      <Input
                        aria-label={`${status} text`}
                        placeholder={status}
                        maxLength={64}
                        value={perStatus[status].message}
                        className="w-40"
                        onChange={(event) => {
                          setPerStatus({ ...perStatus, [status]: { ...perStatus[status], message: event.target.value } });
                        }}
                      />
                      <ColorField
                        label={`${status} color`}
                        hideLabel
                        className="w-40"
                        placeholder={color ? colors.color.trim() : STATUS_COLOR_NAMES[status]}
                        value={perStatus[status].color}
                        onChange={(value) => {
                          setPerStatus({ ...perStatus, [status]: { ...perStatus[status], color: value } });
                        }}
                      />
                      <div className="pt-1">
                        <BadgePreview svg={statusBadge(status, badge.label, options, overrides)} alt={`Status badge when ${status}`} />
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            ) : null}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

// Drawn here from the page's data with the endpoint's own renderer: no request per keystroke.
function BadgePreview({ svg, alt }: { svg: string; alt: string }) {
  return <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt={alt} />;
}

// Empty values are left out, so the copied URL carries only what differs from the defaults.
function badgeUrl(base: string, kind: BadgeKind, params: Record<string, string>) {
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
  hideLabel = false,
  className,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  hideLabel?: boolean;
  className?: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const isInvalid = value.trim() !== "" && toBadgeColor(value) === null;

  return (
    <Field invalid={isInvalid} className={className}>
      <FieldLabel className={hideLabel ? "sr-only" : undefined}>{label}</FieldLabel>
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
