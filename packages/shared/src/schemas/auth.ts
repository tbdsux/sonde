// Shared by the oRPC auth procedures and their forms.
import { z } from "zod";

function isTimeZone(value: string) {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: value }).resolvedOptions().timeZone !== "";
  } catch {
    return false;
  }
}

// Who may change monitors, channels and status pages. An allowlist, so an unknown role gets read-only access.
export function canManage(role: string) {
  return role === "superadmin" || role === "admin";
}

// Bounded: public input that is hashed (scrypt) and used as a rate-limit key.
export const loginInputSchema = z.object({
  email: z.email("Enter a valid email").max(254),
  password: z.string().min(1, "Enter your password").max(128),
});

export const setupAdminInputSchema = z
  .object({
    name: z.string().trim().min(1, "Enter your name").max(100),
    email: z.email("Enter a valid email").max(254),
    password: z.string().min(8, "Use at least 8 characters").max(128),
    confirmPassword: z.string().max(128),
    appName: z.string().trim().min(1, "Enter an instance name").max(100),
    defaultTimezone: z.string().max(64).refine(isTimeZone, "Unknown time zone, e.g. UTC or Europe/Berlin"),
  })
  .refine((input) => input.password === input.confirmPassword, {
    error: "Passwords don't match",
    path: ["confirmPassword"],
  });
