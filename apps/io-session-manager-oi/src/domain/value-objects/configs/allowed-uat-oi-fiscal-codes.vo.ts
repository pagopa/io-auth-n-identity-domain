import { z } from "zod";

export const allowedUatOiFiscalCodesSchema = z.object({
  ALLOWED_UAT_OI_FISCAL_CODES: z.string(),
});
