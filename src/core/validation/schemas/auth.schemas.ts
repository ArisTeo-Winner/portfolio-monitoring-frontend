import { z } from "zod";

// Messages are catalog keys in `validation.*` (ADR-0048), rendered by
// useErrorMessages().zod(); length limits come from the issue itself.
export const loginSchema = z.object({
  email: z.string().email("emailInvalid"),
  password: z.string().min(1, "passwordRequired"),
});

export const registerSchema = z.object({
  firstName: z
    .string()
    .min(2, "minChars")
    .max(60, "maxChars")
    .regex(/^[a-zA-ZÀ-ÿ\s'-]+$/, "lettersOnly"),
  lastName: z
    .string()
    .min(2, "minChars")
    .max(60, "maxChars")
    .regex(/^[a-zA-ZÀ-ÿ\s'-]+$/, "lettersOnly"),
  username: z
    .string()
    .min(4, "minChars")
    .max(50, "maxChars")
    .regex(/^[a-zA-Z0-9_]+$/, "usernameChars"),
  email: z.string().email("emailInvalid"),
  password: z
    .string()
    .min(8, "minChars")
    .regex(/[A-Z]/, "needsUppercase")
    .regex(/[a-z]/, "needsLowercase")
    .regex(/[0-9]/, "needsNumber")
    .regex(/[@#$%^&+=!]/, "needsSymbol"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
