import { defineRoute, ProblemJson } from "@pagopa/hexagonal-core";
import type { Logger } from "@pagopa/hexagonal-core/domain/ports";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { AnyRouteContract } from "@pagopa/hexagonal-openapi";
import { FastifyInstance } from "fastify";

import { GetUserForPagopaUseCase } from "../../../application/use-cases/get-user-for-pagopa.use-case.js";
import { AuthenticationMiddleware } from "../../../middlewares/authentication/index.js";
import { SSO_PAGOPA_BASE_PATH } from "../base-path.js";
import { SsoPagopaUserOutputDTO } from "../dtos/sso-pagopa-user.dto.js";

import { createCheckIpHook } from "./hooks/check-ip.hook.js";

const ssoPagopaUserContract = defineRoute({
  method: "get",
  operationId: "getUserForPagopa",
  path: `${SSO_PAGOPA_BASE_PATH}/user`,
  request: {},
  summary: "Return the Pagopa user for a session token",
  description:
    "Returns the Pagopa user identified by the token carried in the `Authorization: Bearer` header. Requests whose source IP is not within the configured allowlist are rejected with `401 Unauthorized`.",
  tags: ["sso"],
  response: {
    200: {
      description: "The Pagopa user for the provided session token",
      schema: SsoPagopaUserOutputDTO,
    },
    400: {
      description: "Bad request",
      schema: ProblemJson,
    },
    401: {
      description:
        "Missing/invalid `Authorization` header, unknown session, or source IP blocked by the allowlist.",
      schema: ProblemJson,
    },
    422: {
      description:
        "Unprocessable Content: the user has an unverified or missing email",
      schema: ProblemJson,
    },
    500: {
      description: "Internal error",
      schema: ProblemJson,
    },
  },
  security: [{ bearerAuth: [] }],
});

export type SsoPagopaUserHandlerDeps = {
  allowedIpSourceRange: ReadonlyArray<string>;
  middlewares: readonly [AuthenticationMiddleware<"pagopa">];
  useCase: GetUserForPagopaUseCase;
  logger: Logger;
};

export const mountSsoPagopaUserHandler = (
  server: FastifyInstance,
  deps: SsoPagopaUserHandlerDeps,
): void => {
  // Fastify plugin scope: the check-ip preHandler stays confined to this route.
  server.register((scope, _opts, done) => {
    scope.addHook("preHandler", createCheckIpHook(deps.allowedIpSourceRange));
    mountFastifyRoute(scope, {
      contract: ssoPagopaUserContract,
      logger: deps.logger,
      middlewares: deps.middlewares,
      inputMapper: (_, context) => ({
        session: context.session,
      }),
      useCase: deps.useCase,
    });
    done();
  });
};

// Widened for the OpenAPI generator: exporting the inferred contract type would
// leak the branded `unique symbol` of `SsoPagopaUserOutputDTO` (TS2527).
export const ssoPagopaUserRoute: AnyRouteContract = ssoPagopaUserContract;
