import { FiscalCodeSchema, NonEmptyStringSchema } from "@pagopa/hexagonal-core";
import { commaSeparatedSetOf, HttpUrlCodec } from "@pagopa/io-auth-n-identity-domain";
import { z } from "zod";


export const OneIdConfigSchema = z.object({
  ONEID_PROD_CLIENT_ID: NonEmptyStringSchema,
  ONEID_PROD_CLIENT_SECRET: NonEmptyStringSchema,
  ONEID_PROD_ISSUER: HttpUrlCodec,
  ONEID_PROD_REDIRECT_URI: HttpUrlCodec,

  ONEID_UAT_CLIENT_ID: NonEmptyStringSchema.optional(),
  ONEID_UAT_CLIENT_SECRET: NonEmptyStringSchema.optional(),
  ONEID_UAT_ISSUER: HttpUrlCodec.optional(),

  ONEID_UAT_ALLOWED_FISCAL_CODES: commaSeparatedSetOf(FiscalCodeSchema)
    .or(z.literal("").transform(() => undefined))
    .optional(),
});

export type OneIdConfig = z.infer<typeof OneIdConfigSchema>;
