import { z } from "zod";

export const AuthorizationConfigSchema = z.object({
  ALLOWED_API_KEYS: z
    .string()
    .transform((value) => value.split(",").map((key) => key.trim()))
    .pipe(
      z
        .array(z.string().regex(/^[!-~]+$/, "Expected a non-empty API key"))
        .min(1),
    )
    .transform((keys) => new Set(keys)),
});

export type AuthorizationConfig = z.infer<typeof AuthorizationConfigSchema>;
