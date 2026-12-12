// Passkey procedures' input: what `credential.toJSON()` sends, capped. Unknown keys (rawId, extension results…) are
// dropped.
import { z } from "zod";

const base64url = (max: number) => z.string().max(max).regex(/^[\w-]*$/, "Expected base64url");
// @tbdhdev/auth-passkey rejects anything but "public-key".
const credentialType = z.string().max(32);

export const passkeyNameSchema = z.string().trim().min(1, "Name this passkey").max(64);

export const registerPasskeyInputSchema = z.object({
  challengeId: z.uuid(),
  name: passkeyNameSchema,
  response: z.object({
    id: base64url(1400),
    type: credentialType,
    response: z.object({
      clientDataJSON: base64url(4096),
      // Room for a packed attestation's certificates.
      attestationObject: base64url(16_384),
      transports: z.array(z.string().max(32)).max(10).optional(),
    }),
  }),
});

export const passkeyLoginInputSchema = z.object({
  challengeId: z.uuid(),
  response: z.object({
    id: base64url(1400),
    type: credentialType,
    response: z.object({
      clientDataJSON: base64url(4096),
      authenticatorData: base64url(4096),
      signature: base64url(1024),
      userHandle: base64url(128).nullish(),
    }),
  }),
});
