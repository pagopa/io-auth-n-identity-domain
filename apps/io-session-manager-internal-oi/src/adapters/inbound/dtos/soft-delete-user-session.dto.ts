import z from "zod";

export const SoftDeleteUserSessionOutputDto = z
  .object({
    message: z.literal("ok"),
  })
  .meta({
    id: "SoftDeleteUserSessionOutputResponse",
    description: "User session soft-delete operation succeeded.",
  });
