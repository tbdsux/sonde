// SMTP email through nodemailer, SSRF-guarded like the HTTP channels: a relay on the LAN needs
// ALLOW_PRIVATE_NETWORK_PROBES, and cloud metadata addresses are never reachable.
import { isIP } from "node:net";
import type { CHANNEL_CONFIG_SCHEMAS } from "@sonde/shared";
import { createTransport } from "nodemailer";
import type { NodemailerError } from "nodemailer";
import type { z } from "zod";
import { SsrfBlockedError, resolveTarget } from "../probers/ssrf-guard";
import { DeliveryError } from "./delivery";
import type { AlertMessage } from "./message";

type SmtpConfig = z.infer<typeof CHANNEL_CONFIG_SCHEMAS.smtp>;

export function emailPayload(config: SmtpConfig, message: AlertMessage) {
  return {
    from: config.from,
    to: config.to,
    subject: `[Sonde] ${message.title}`,
    text: `${message.text}\n\nSent by Sonde at ${message.occurredAt.toISOString()}`,
  };
}

async function resolveRelay(host: string, allowPrivate: boolean) {
  try {
    return (await resolveTarget(host, allowPrivate)).address;
  } catch (error) {
    throw new DeliveryError(error instanceof Error ? error.message : String(error), error instanceof SsrfBlockedError);
  }
}

export async function sendEmail(config: SmtpConfig, message: AlertMessage, allowPrivate: boolean) {
  const hasAuth = config.username !== "";
  const transport = createTransport({
    // Connect to the address the guard checked; TLS still verifies the certificate against the configured name.
    // An IP literal gets no SNI (RFC 6066), so the certificate is checked against the IP, as nodemailer would.
    host: await resolveRelay(config.host, allowPrivate),
    servername: isIP(config.host) === 0 ? config.host : undefined,
    port: config.port,
    secure: config.secure,
    // Credentials never go out in cleartext: without implicit TLS, a server that doesn't offer STARTTLS is refused.
    requireTLS: hasAuth && !config.secure,
    auth: hasAuth ? { user: config.username, pass: config.password } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });

  try {
    await transport.sendMail(emailPayload(config, message));
  } catch (error) {
    const { message: reason, permanent } = error as NodemailerError;

    // nodemailer sets `permanent` from the SMTP reply class (5xx); connection errors stay retryable.
    throw new DeliveryError(reason, permanent === true);
  } finally {
    transport.close();
  }
}
