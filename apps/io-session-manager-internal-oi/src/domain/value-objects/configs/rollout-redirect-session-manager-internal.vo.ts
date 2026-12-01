import {
  NonEmptyStringSchema,
} from "@pagopa/hexagonal-core";
import { HttpUrlCodec } from "@pagopa/io-auth-n-identity-domain";
import { z } from "zod";


export const RolloutRedirectSessionManagerConfigSchema = z.object({
  SESSION_MANAGER_INTERNAL_LEGACY_BASE_URL: HttpUrlCodec,
  SESSION_MANAGER_INTERNAL_LEGACY_API_KEY: NonEmptyStringSchema,
  SESSION_MANAGER_INTERNAL_OI_FISCAL_CODES_WHITELIST: z.string(),
});
