import { FiscalCodeSchema } from "@pagopa/hexagonal-core";
import { LollipopAssertionRefSchema } from "@pagopa/io-auth-n-identity-domain";
import { z } from "zod";

export const RolloutGetUserLollipopActivationInputDto = z.object({
  fiscalCode: FiscalCodeSchema,
});

export const RolloutGetUserLollipopActivationOutputDto = z.object({
  assertionRef: LollipopAssertionRefSchema,
});
