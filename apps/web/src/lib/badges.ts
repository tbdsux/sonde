// Shields-style "flat" SVG badges served by /api/badge. Pure, so client-safe.
import { formatUptime } from "./analytics-format";

type Status = "pending" | "up" | "down" | "paused";

export const BADGE_KINDS = ["status", "uptime"] as const;

export const GREY = "#9f9f9f";
const BRIGHT_GREEN = "#44cc11";
const GREEN = "#97ca00";
const YELLOW = "#dfb317";
const RED = "#e05d44";

const STATUS_COLORS: Record<Status, string> = { up: BRIGHT_GREEN, down: RED, paused: GREY, pending: GREY };

// Verdana 11px advance widths, roughly; anything else counts as 6.8. textLength fits the real glyphs to the total.
// shortcut: wide scripts (CJK, emoji) come out squeezed; use a real font table if non-Latin labels matter.
const CHAR_WIDTHS: [RegExp, number][] = [
  [/[ijlI.,:;|!'`]/, 3.2],
  [/[frt()[\]{} /\\"-]/, 4.4],
  [/[mwMW%@]/, 10.4],
  [/[A-Z]/, 7.6],
];

const XML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

export function textWidth(text: string) {
  let width = 0;

  for (const char of text) {
    width += CHAR_WIDTHS.find(([pattern]) => pattern.test(char))?.[1] ?? 6.8;
  }

  return Math.ceil(width);
}

function escapeXml(text: string) {
  return text.replace(/[&<>"']/g, (char) => XML_ESCAPES[char] ?? char);
}

function badgeText(center: number, length: number, text: string) {
  const attrs = `x="${String(center)}" textLength="${String(length)}"`;

  return `<text ${attrs} y="15" fill="#010101" fill-opacity=".3">${text}</text><text ${attrs} y="14">${text}</text>`;
}

export function renderBadge(label: string, message: string, color: string) {
  // The label comes from the query string. Control characters are invalid in XML: dropped, not escaped.
  const cleanLabel = label.replace(/\p{Cc}/gu, "");
  const cleanMessage = message.replace(/\p{Cc}/gu, "");
  const labelLength = textWidth(cleanLabel);
  const messageLength = textWidth(cleanMessage);
  const labelWidth = labelLength + 10;
  const width = labelWidth + messageLength + 10;
  const [labelText, messageText] = [escapeXml(cleanLabel), escapeXml(cleanMessage)];
  const title = `${labelText}: ${messageText}`;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="20" role="img" aria-label="${title}">`,
    `<title>${title}</title>`,
    `<clipPath id="r"><rect width="${String(width)}" height="20" rx="3" fill="#fff"/></clipPath>`,
    `<g clip-path="url(#r)"><rect width="${String(labelWidth)}" height="20" fill="#555"/>`,
    `<rect x="${String(labelWidth)}" width="${String(width - labelWidth)}" height="20" fill="${color}"/></g>`,
    `<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">`,
    badgeText(labelWidth / 2, labelLength, labelText),
    badgeText(labelWidth + (width - labelWidth) / 2, messageLength, messageText),
    `</g></svg>`,
  ].join("");
}

export function statusBadge(status: Status, label = "status") {
  return renderBadge(label, status, STATUS_COLORS[status]);
}

function uptimeColor(ratio: number) {
  if (ratio >= 0.999) {
    return BRIGHT_GREEN;
  }

  if (ratio >= 0.99) {
    return GREEN;
  }

  return ratio >= 0.95 ? YELLOW : RED;
}

// `ratio` is null without checks in the range.
export function uptimeBadge(ratio: number | null, label: string) {
  return ratio === null ? renderBadge(label, "no data", GREY) : renderBadge(label, formatUptime(ratio), uptimeColor(ratio));
}
