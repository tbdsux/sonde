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

const nameSchema = z.string().trim().min(1, "Enter your name").max(100);
const emailSchema = z.email("Enter a valid email").max(254);
const newPasswordSchema = z.string().min(8, "Use at least 8 characters").max(128);

export const setupAdminInputSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: newPasswordSchema,
    confirmPassword: z.string().max(128),
    appName: z.string().trim().min(1, "Enter an instance name").max(100),
    defaultTimezone: z.string().max(64).refine(isTimeZone, "Unknown time zone, e.g. UTC or Europe/Berlin"),
  })
  .refine((input) => input.password === input.confirmPassword, {
    error: "Passwords don't match",
    path: ["confirmPassword"],
  });

export const updateProfileInputSchema = z.object({ name: nameSchema, email: emailSchema });

export const changePasswordInputSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(128),
    newPassword: newPasswordSchema,
    confirmPassword: z.string().max(128),
  })
  .refine((input) => input.newPassword === input.confirmPassword, {
    error: "Passwords don't match",
    path: ["confirmPassword"],
  });
