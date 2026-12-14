import { NonEmptyStringSchema } from "@pagopa/hexagonal-core";
import { HttpUrlCodec } from "@pagopa/io-auth-n-identity-domain";
import { z } from "zod";

/**
 * The legacy IO Session Manager Internal API base URL (including its base
 * path) and API key.
 */
export const IoSessionManagerInternalLegacyConfigSchema = z.object({
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL: HttpUrlCodec,
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_KEY: NonEmptyStringSchema,
});
