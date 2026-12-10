import { NonEmptyStringSchema } from "@pagopa/hexagonal-core";
import { HttpUrlCodec } from "@pagopa/io-auth-n-identity-domain";
import { z } from "zod";

/**
 * IO Session Manager Internal configuration schema for the legacy service.
 * Consists of the URL, base path, and API key for the IO Session Manager Internal legacy service.
 */
export const IoSessionManagerInternalLegacyConfigSchema = z.object({
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL: HttpUrlCodec,
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_KEY: NonEmptyStringSchema,
});
