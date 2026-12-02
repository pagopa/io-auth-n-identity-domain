import { ForbiddenError } from "@pagopa/hexagonal-core/domain/errors";
import { sendErrorResponse } from "@pagopa/hexagonal-fastify";
import type { onRequestAsyncHookHandler } from "fastify";

import type { AuthorizationConfig } from "../../../../domain/value-objects/configs/authorization.vo.js";

export const makeAuthorizationMiddleware = ({
  ALLOWED_API_KEYS,
}: AuthorizationConfig): onRequestAsyncHookHandler => {
  return async (request, reply) => {
    const providedApiKey = request.headers["x-functions-key"];
    if (
      typeof providedApiKey !== "string" ||
      !ALLOWED_API_KEYS.has(providedApiKey)
    ) {
      sendErrorResponse(reply, new ForbiddenError());
    }
  };
};
