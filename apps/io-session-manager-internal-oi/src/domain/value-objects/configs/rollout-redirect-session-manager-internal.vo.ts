import { FiscalCodeSchema, NonEmptyStringSchema } from "@pagopa/hexagonal-core";
import { HttpUrlCodec } from "@pagopa/io-auth-n-identity-domain";
import { commaSeparatedSetOf } from "@pagopa/io-auth-n-identity-domain";

import { z } from "zod";

export const RolloutRedirectSessionManagerConfigSchema = z.object({
  SESSION_MANAGER_INTERNAL_LEGACY_BASE_URL: HttpUrlCodec,
  SESSION_MANAGER_INTERNAL_LEGACY_API_KEY: NonEmptyStringSchema,
  SESSION_MANAGER_INTERNAL_OI_FF_ALLOWED_FISCAL_CODES: commaSeparatedSetOf(
    FiscalCodeSchema,
  )
    .or(z.literal("").transform(() => undefined))
    .optional(),
});

export type RolloutRedirectSessionManagerConfig = z.infer<
  typeof RolloutRedirectSessionManagerConfigSchema
>;
