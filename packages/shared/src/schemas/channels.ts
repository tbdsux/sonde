// Notification channels: the flat form input and the per-type config that is stored encrypted.
// Client-safe: Zod only. Form field names match the config keys, so validation errors land on the right field.
import { z } from "zod";

export const CHANNEL_TYPES = ["webhook", "discord", "telegram", "smtp"] as const;

export type ChannelType = (typeof CHANNEL_TYPES)[number];

const httpsUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => URL.canParse(value) && new URL(value).protocol === "https:", "Enter an https:// URL");
const emailList = z
  .string()
  .trim()
  .max(1024)
  .refine(
    (value) => value.split(",").every((address) => z.email().safeParse(address.trim()).success),
    "Enter email addresses separated by commas",
  );

export const CHANNEL_CONFIG_SCHEMAS = {
  // Generic webhooks may be plain http on a LAN; the worker's SSRF guard decides what is reachable.
  webhook: z.object({
    url: z
      .string()
      .trim()
      .max(2048)
      .refine((value) => URL.canParse(value) && ["http:", "https:"].includes(new URL(value).protocol), "Enter an http:// or https:// URL"),
  }),
  discord: z.object({ url: httpsUrl }),
  telegram: z.object({
    botToken: z.string().trim().regex(/^\d+:[\w-]{20,}$/, "Enter the token from @BotFather, e.g. 123456:ABC…"),
    chatId: z.string().trim().regex(/^(-?\d+|@\w{4,})$/, "Enter a numeric chat id or @channelname"),
  }),
  smtp: z.object({
    host: z.string().trim().min(1, "Enter the SMTP host").max(255),
    port: z.number("Enter a number").int().min(1).max(65_535),
    // true: implicit TLS (usually port 465). false: STARTTLS when the server offers it (587/25).
    secure: z.boolean(),
    username: z.string().max(255),
    password: z.string().max(1024),
    from: z.email("Enter the sender address"),
    to: emailList,
  }),
} satisfies Record<ChannelType, z.ZodType>;

export const channelInputSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a name").max(100),
    type: z.enum(CHANNEL_TYPES),
    isEnabled: z.boolean(),
    url: z.string(),
    botToken: z.string(),
    chatId: z.string(),
    host: z.string(),
    // Checked by the smtp schema when that is the type; NaN (an emptied field) must not block saving another type.
    port: z.number().or(z.nan()),
    secure: z.boolean(),
    username: z.string(),
    password: z.string(),
    from: z.string(),
    to: z.string(),
  })
  .superRefine((input, ctx) => {
    for (const issue of CHANNEL_CONFIG_SCHEMAS[input.type].safeParse(input).error?.issues ?? []) {
      ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });
    }
  });

export type ChannelInput = z.infer<typeof channelInputSchema>;

export const EMPTY_CHANNEL: ChannelInput = {
  name: "",
  type: "webhook",
  isEnabled: true,
  url: "",
  botToken: "",
  chatId: "",
  host: "",
  port: 587,
  secure: false,
  username: "",
  password: "",
  from: "",
  to: "",
};

// The stored config: only the keys the type uses (z.object strips the rest).
export function toChannelConfig(input: ChannelInput) {
  return CHANNEL_CONFIG_SCHEMAS[input.type].parse(input);
}
