import {
  defineRoute,
  FiscalCodeSchema,
  ProblemJson,
} from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { AnyRouteContract } from "@pagopa/hexagonal-openapi";
import type { FastifyInstance } from "fastify";
import z from "zod";

import type { TechnicalLockUserSessionUseCase } from "../../../application/use-cases/technical-lock-user-session.use-case.js";
import { BASE_PATH } from "../base-path.js";
import { TechnicalLockUserSessionOutputDto } from "../dtos/technical-lock-user-session.dto.js";

import type { AuthorizationMiddleware } from "./middlewares/authorization.middleware.js";

const technicalLockUserSessionContract = defineRoute({
  operationId: "lockUserSession",
  summary: "Lock a user session and delete session data",
  description:
    "Use this operation if you want to block a user to log in. The operation succeed if the user is already blocked",
  method: "post",
  path: `${BASE_PATH}/sessions/{fiscalCode}/lock`,
  request: { path: z.object({ fiscalCode: FiscalCodeSchema }) },
  security: [{ ApiKeyAuth: [] }],
  response: {
    200: {
      description: "Lock created.",
      schema: TechnicalLockUserSessionOutputDto,
    },
    400: {
      description: "Bad request.",
      schema: ProblemJson,
    },
    403: ProblemJson,
    500: {
      description: "There was an error.",
      schema: ProblemJson,
    },
  },
});

export const mountTechnicalLockUserSessionHandler = (
  server: FastifyInstance,
  useCase: TechnicalLockUserSessionUseCase,
  authorize: AuthorizationMiddleware,
): void => {
  mountFastifyRoute(server, {
    contract: technicalLockUserSessionContract,
    middlewares: [authorize],
    inputMapper: ({ path: { fiscalCode } }) => ({ fiscalCode }),
    outputMapper: () => ({ message: "ok" as const }),
    useCase,
  });
};

export const technicalLockRoute: AnyRouteContract =
  technicalLockUserSessionContract;
