import { ORPCError } from "@orpc/server";
import { loginInputSchema } from "@sonde/shared";
import { logger } from "@sonde/shared/logger";
import { signIn } from "~/lib/auth";
import { createRateLimiter } from "~/lib/rate-limit";
import { publicProcedure } from "../../procedures";

// Per IP and email: slows guessing one account's password, without letting another IP lock its owner out.
const isAllowedForIp = createRateLimiter({ limit: 5, windowMs: 60_000 });
// Per email, looser: caps guessing across many IPs, or spoofed X-Real-IP headers when no nginx sets them.
const isAllowedForEmail = createRateLimiter({ limit: 30, windowMs: 60_000 });

export const login = publicProcedure.input(loginInputSchema).handler(async ({ input, context }) => {
  const email = input.email.toLowerCase();
  // nginx sets X-Real-IP (docker/nginx/snippets/sonde-proxy.conf); without a proxy every visitor shares one bucket.
  const ip = context.headers.get("x-real-ip") ?? "direct";
  // Audit trail; never log the password.
  const audit = { email, ip };

  // Short-circuit: attempts an IP is already blocked for don't count toward the email's ceiling.
  if (!isAllowedForIp(`${ip} ${email}`) || !isAllowedForEmail(email)) {
    logger.warn(audit, "login rate-limited");

    throw new ORPCError("TOO_MANY_REQUESTS", { message: "Too many attempts. Try again in a minute." });
  }

  const user = await signIn(input.email, input.password, context.headers, context.resHeaders);

  if (!user) {
    logger.warn(audit, "login failed");

    throw new ORPCError("UNAUTHORIZED", { message: "Invalid email or password" });
  }

  logger.info({ ...audit, userId: user.id }, "login succeeded");

  return { user };
});
