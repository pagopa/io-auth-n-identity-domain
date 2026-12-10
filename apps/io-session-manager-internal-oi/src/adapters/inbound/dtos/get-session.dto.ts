import { FiscalCodeSchema } from "@pagopa/hexagonal-core";
import { z } from "zod";

export const GetSessionInputDTO = z
  .object({
    fiscalCode: FiscalCodeSchema,
  })
  .meta({
    id: "GetSessionInput",
    description: "Path parameters identifying the user whose session is read.",
  });

export const GetSessionOutputDTO = z
  .object({
    active: z.boolean(),
  })
  .meta({
    id: "GetSessionOutputResponse",
    description: "Boolean indicating whether the user has an active session.",
  });
