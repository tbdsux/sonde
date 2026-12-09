// Server-only AES-256-GCM for secrets at rest. Import it as @sonde/shared/crypto.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { z } from "zod";

const { APP_ENCRYPTION_KEY } = z
  .object({ APP_ENCRYPTION_KEY: z.hex().length(64, "APP_ENCRYPTION_KEY must be 32 bytes of hex (openssl rand -hex 32)") })
  .parse(process.env);

const KEY = Buffer.from(APP_ENCRYPTION_KEY, "hex");
const IV_BYTES = 12;
const TAG_BYTES = 16;

// Output: base64(iv | auth tag | ciphertext).
export function encryptSecret(plaintext: string) {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", KEY, iv, { authTagLength: TAG_BYTES });
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);

  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64");
}

// Throws if the payload was tampered with or encrypted under another key.
export function decryptSecret(payload: string) {
  const bytes = Buffer.from(payload, "base64");

  if (bytes.length < IV_BYTES + TAG_BYTES) {
    throw new Error("Invalid encrypted payload");
  }

  // A fixed tag length: GCM would otherwise accept a truncated (forgeable) 4-byte tag.
  const decipher = createDecipheriv("aes-256-gcm", KEY, bytes.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });

  decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));

  return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
}
