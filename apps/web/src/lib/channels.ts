// Maps between the channel form, notification_channels rows and the DTOs the alert procedures return.
import type { notificationChannels } from "@sonde/db";
import { CHANNEL_CONFIG_SCHEMAS, EMPTY_CHANNEL, toChannelConfig } from "@sonde/shared";
import type { ChannelInput } from "@sonde/shared";
import { decryptSecret, encryptSecret } from "@sonde/shared/crypto";

type ChannelRow = typeof notificationChannels.$inferSelect;

// The whole config (URL, token, password) is a secret: stored encrypted, never in a list.
export function toChannelColumns(input: ChannelInput) {
  return {
    name: input.name,
    type: input.type,
    isEnabled: input.isEnabled,
    configEncrypted: encryptSecret(JSON.stringify(toChannelConfig(input))),
  };
}

export function toChannelSummary(row: ChannelRow) {
  return { id: row.id, name: row.name, type: row.type, isEnabled: row.isEnabled, createdAt: row.createdAt };
}

// For the edit form only (admins, like monitor headers).
export function toChannelDetail(row: ChannelRow) {
  const config = CHANNEL_CONFIG_SCHEMAS[row.type].parse(JSON.parse(decryptSecret(row.configEncrypted)));
  const values: ChannelInput = { ...EMPTY_CHANNEL, name: row.name, type: row.type, isEnabled: row.isEnabled, ...config };

  return { ...toChannelSummary(row), values };
}
