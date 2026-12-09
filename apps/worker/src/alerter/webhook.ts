// Generic webhook: POSTs the alert as JSON.
import type { CHANNEL_CONFIG_SCHEMAS } from "@sonde/shared";
import type { z } from "zod";
import { postJson } from "./delivery";
import type { AlertMessage } from "./message";

export function webhookPayload(message: AlertMessage) {
  return {
    event: message.event,
    title: message.title,
    text: message.text,
    monitor: message.monitor,
    incidentId: message.incidentId,
    occurredAt: message.occurredAt.toISOString(),
  };
}

export function sendWebhook(config: z.infer<typeof CHANNEL_CONFIG_SCHEMAS.webhook>, message: AlertMessage, allowPrivate: boolean) {
  return postJson(config.url, webhookPayload(message), allowPrivate);
}
