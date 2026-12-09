// Discord incoming webhook: one embed per alert.
import type { CHANNEL_CONFIG_SCHEMAS } from "@sonde/shared";
import type { z } from "zod";
import { postJson } from "./delivery";
import type { AlertEvent, AlertMessage } from "./message";

const COLORS: Record<AlertEvent, number> = {
  incident_opened: 0xdc2626,
  incident_resolved: 0x16a34a,
  ssl_expiry: 0xd97706,
  test: 0x2563eb,
};

// Discord's embed limits: 256 characters for the title, 4096 for the description.
export function discordPayload(message: AlertMessage) {
  return {
    username: "Sonde",
    // Monitor names are user text: never let one ping @everyone, a role or a user.
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: message.title.slice(0, 256),
        description: message.text.slice(0, 4096),
        color: COLORS[message.event],
        timestamp: message.occurredAt.toISOString(),
      },
    ],
  };
}

export function sendDiscord(config: z.infer<typeof CHANNEL_CONFIG_SCHEMAS.discord>, message: AlertMessage, allowPrivate: boolean) {
  return postJson(config.url, discordPayload(message), allowPrivate);
}
