import { NonEmptyStringSchema } from "@pagopa/hexagonal-core";
import { z } from "zod";

export const LogoutInputDTO = {
  body: z.object({
    token: NonEmptyStringSchema.meta({
      description: "The session token to invalidate.",
    }),
  }),
};
