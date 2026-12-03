import type {
  EmptyHttpMiddlewareContext,
  HttpRequestMiddleware,
} from "@pagopa/hexagonal-core";
import { ForbiddenError } from "@pagopa/hexagonal-core/domain/errors";
import { err, ok } from "neverthrow";

import type { AuthorizationConfig } from "../../../../domain/value-objects/configs/authorization.vo.js";

export type AuthorizationMiddleware = HttpRequestMiddleware<
  EmptyHttpMiddlewareContext,
  EmptyHttpMiddlewareContext,
  ForbiddenError
>;

export const makeAuthorizationMiddleware =
  ({ ALLOWED_API_KEYS }: AuthorizationConfig): AuthorizationMiddleware =>
  ({ payload: { headers } }) => {
    const providedApiKey =
      typeof headers === "object" &&
      headers !== null &&
      "x-functions-key" in headers
        ? headers["x-functions-key"]
        : undefined;

    if (
      typeof providedApiKey === "string" &&
      ALLOWED_API_KEYS.has(providedApiKey)
    ) {
      return Promise.resolve(ok({}));
    }

    return Promise.resolve(err(new ForbiddenError()));
  };
