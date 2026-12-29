import { FiscalCode } from "@pagopa/io-functions-commons/dist/generated/definitions/FiscalCode";
import { RequiredHeaderMiddleware } from "@pagopa/io-functions-commons/dist/src/utils/middlewares/required_header";

export const USER_ID_HEADER = "x-pagopa-user-id";
export const FiscalCodeHeaderMiddleware = RequiredHeaderMiddleware(
  USER_ID_HEADER,
  FiscalCode,
);
