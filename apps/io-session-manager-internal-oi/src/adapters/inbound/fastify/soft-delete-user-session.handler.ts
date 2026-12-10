import {
  defineRoute,
  FiscalCodeSchema,
  ProblemJson,
} from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { AnyRouteContract } from "@pagopa/hexagonal-openapi";
import type { FastifyInstance } from "fastify";
import z from "zod";

import type { SoftDeleteUserSessionUseCase } from "../../../application/use-cases/soft-delete-user-session.use-case.js";
import { BASE_PATH } from "../base-path.js";
import { SoftDeleteUserSessionOutputDto } from "../dtos/soft-delete-user-session.dto.js";

import type { AuthorizationMiddleware } from "./middlewares/authorization.middleware.js";

const softDeleteUserSessionContract = defineRoute({
  operationId: "softDeleteUserSession",
  summary: "Delete user session and invalidate lollipop data",
  description:
    "Invalidate the user session and disable the lollipop params to prevent Fast Login token refresh, without emitting a logout event.",
  method: "post",
  path: `${BASE_PATH}/sessions/{fiscalCode}/soft-delete`,
  request: { path: z.object({ fiscalCode: FiscalCodeSchema }) },
  security: [{ ApiKeyAuth: [] }],
  response: {
    200: {
      description: "User session deleted and lollipop data invalidated.",
      schema: SoftDeleteUserSessionOutputDto,
    },
    400: {
      description: "Bad request.",
      schema: ProblemJson,
    },
    403: {
      description: "Operation forbidden.",
      schema: ProblemJson,
    },
    500: {
      description: "There was an error.",
      schema: ProblemJson,
    },
  },
});

export const mountSoftDeleteUserSessionHandler = (
  server: FastifyInstance,
  useCase: SoftDeleteUserSessionUseCase,
  authorize: AuthorizationMiddleware,
): void => {
  mountFastifyRoute(server, {
    contract: softDeleteUserSessionContract,
    middlewares: [authorize],
    inputMapper: ({ path: { fiscalCode } }) => ({ fiscalCode }),
    outputMapper: () => ({ message: "ok" as const }),
    useCase,
  });
};

export const softDeleteUserSessionRoute: AnyRouteContract =
  softDeleteUserSessionContract;
