import { NonEmptyStringSchema } from "@pagopa/hexagonal-core";
import { HttpUrlCodec } from "@pagopa/io-auth-n-identity-domain";
import { z } from "zod";

/**
 * Legacy Session Manager Internal connection settings.
 * The API URL must include its base path (for example, http://legacy:7071/api/v1).
 * The API key is sent in the X-Functions-Key header.
 */
export const SessionManagerInternalConfigSchema = z.object({
  SESSION_MANAGER_INTERNAL_API_URL: HttpUrlCodec,
  SESSION_MANAGER_INTERNAL_API_KEY: NonEmptyStringSchema,
});
