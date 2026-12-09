// Sends one alert to one channel. `config` is the decrypted JSON, validated here against the channel type
// (async, so a config that doesn't parse rejects like any other delivery failure).
import { CHANNEL_CONFIG_SCHEMAS } from "@sonde/shared";
import type { ChannelType } from "@sonde/shared";
import { sendDiscord } from "./discord";
import type { AlertMessage } from "./message";
import { sendEmail } from "./smtp";
import { sendTelegram } from "./telegram";
import { sendWebhook } from "./webhook";

export async function sendAlert(type: ChannelType, config: unknown, message: AlertMessage, { allowPrivate }: { allowPrivate: boolean }) {
  switch (type) {
    case "webhook":
      await sendWebhook(CHANNEL_CONFIG_SCHEMAS.webhook.parse(config), message, allowPrivate);
      break;
    case "discord":
      await sendDiscord(CHANNEL_CONFIG_SCHEMAS.discord.parse(config), message, allowPrivate);
      break;
    case "telegram":
      await sendTelegram(CHANNEL_CONFIG_SCHEMAS.telegram.parse(config), message, allowPrivate);
      break;
    case "smtp":
      await sendEmail(CHANNEL_CONFIG_SCHEMAS.smtp.parse(config), message, allowPrivate);
      break;
  }
}
