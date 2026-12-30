import { FiscalCodeSchema, NonEmptyStringSchema } from "@pagopa/hexagonal-core";
import { HttpUrlCodec } from "@pagopa/io-auth-n-identity-domain";
import {
  commaSeparatedSetOf,
  FeatureFlagEnum,
} from "@pagopa/io-auth-n-identity-domain";

import { z } from "zod";

export const RolloutRedirectSessionManagerConfigSchema = z.object({
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL: HttpUrlCodec,
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_KEY: NonEmptyStringSchema,
  FF_SM_PT4_ROLLOUT: z.enum(FeatureFlagEnum),
  IO_SESSION_MANAGER_INTERNAL_OI_FF_ALLOWED_FISCAL_CODES: commaSeparatedSetOf(
    FiscalCodeSchema,
  )
    .or(z.literal("").transform(() => undefined))
    .optional(),
});

export type RolloutRedirectSessionManagerConfig = z.infer<
  typeof RolloutRedirectSessionManagerConfigSchema
>;
