// Telegram Bot API sendMessage. Plain text (no parse_mode), so user text needs no escaping.
import type { CHANNEL_CONFIG_SCHEMAS } from "@sonde/shared";
import type { z } from "zod";
import { postJson } from "./delivery";
import type { AlertMessage } from "./message";

type TelegramConfig = z.infer<typeof CHANNEL_CONFIG_SCHEMAS.telegram>;

// Telegram caps a message at 4096 characters.
export function telegramPayload(config: TelegramConfig, message: AlertMessage) {
  return {
    chat_id: config.chatId,
    text: `${message.title}\n\n${message.text}`.slice(0, 4096),
    link_preview_options: { is_disabled: true },
  };
}

// The URL holds the bot token: never log it.
export function sendTelegram(config: TelegramConfig, message: AlertMessage, allowPrivate: boolean) {
  return postJson(`https://api.telegram.org/bot${config.botToken}/sendMessage`, telegramPayload(config, message), allowPrivate);
}
