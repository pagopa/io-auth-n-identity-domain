import z from "zod";

export const LogoutUserSessionOutputDto = z
  .object({
    message: z.literal("ok"),
  })
  .meta({
    id: "LogoutUserSessionOutputResponse",
    description: "User session logout operation succeeded.",
  });
