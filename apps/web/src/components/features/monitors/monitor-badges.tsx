import { CheckmarkBadge01Icon, Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Button } from "~/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "~/components/ui/input-group";
import { useMonitorDetail } from "~/contexts/monitor-detail-context";
import { useCanManage } from "~/lib/use-can-manage";
import { orpc } from "~/orpc/client";

const FORMATS = {
  markdown: { label: "Markdown", snippet: (url: string, alt: string) => `![${alt}](${url})` },
  html: { label: "HTML", snippet: (url: string, alt: string) => `<img src="${url}" alt="${alt}">` },
  url: { label: "URL", snippet: (url: string) => url },
};

type Format = keyof typeof FORMATS;

// Public status and uptime badges for READMEs and sites: turned on per monitor, then copied as a snippet.
export function MonitorBadges() {
  const { monitor, range } = useMonitorDetail();
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const [format, setFormat] = useState<Format>("markdown");
  const setBadge = useMutation(
    orpc.monitors.setBadge.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.analytics.overview.key() }),
    }),
  );
  const isOn = monitor.badgeUrl !== null;
  const badges = monitor.badgeUrl
    ? [
        { name: "Status", alt: "status", url: `${monitor.badgeUrl}/status` },
        { name: `Uptime (${range})`, alt: `${range} uptime`, url: `${monitor.badgeUrl}/uptime?range=${range}` },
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
          <div role="group" aria-label="Snippet format" className="inline-flex gap-1">
            {Object.entries(FORMATS).map(([key, { label }]) => (
              <Button
                key={key}
                size="sm"
                variant={key === format ? "default" : "outline"}
                aria-pressed={key === format}
                onClick={() => {
                  setFormat(key as Format);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        ) : null}
        {badges.map((badge) => (
          <div key={badge.name} className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="w-28 text-sm font-medium">{badge.name}</span>
              <img src={badge.url} alt={`${badge.name} badge`} height={20} className="h-5" />
            </div>
            <CopyField label={`${badge.name} badge ${FORMATS[format].label}`} value={FORMATS[format].snippet(badge.url, badge.alt)} />
          </div>
        ))}
      </CardContent>
    </Card>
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
