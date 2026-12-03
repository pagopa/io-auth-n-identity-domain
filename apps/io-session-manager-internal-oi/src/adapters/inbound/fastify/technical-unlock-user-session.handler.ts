import {
  defineRoute,
  FiscalCodeSchema,
  ProblemJson,
} from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { AnyRouteContract } from "@pagopa/hexagonal-openapi";
import type { FastifyInstance } from "fastify";
import z from "zod";

import type { TechnicalUnlockUserSessionUseCase } from "../../../application/use-cases/technical-unlock-user-session.use-case.js";
import { BASE_PATH } from "../base-path.js";
import { TechnicalUnlockUserSessionOutputDto } from "../dtos/technical-unlock-user-session.dto.js";

import type { AuthorizationMiddleware } from "./middlewares/authorization.middleware.js";

const technicalUnlockUserSessionContract = defineRoute({
  operationId: "unlockUserSession",
  summary: "Remove a lock to a user session",
  description:
    "Use this operation if you want to unblock a user and re-allow to login. The operation succeed if the user wasn't blocked",
  method: "delete",
  path: `${BASE_PATH}/sessions/{fiscalCode}/lock`,
  request: { path: z.object({ fiscalCode: FiscalCodeSchema }) },
  security: [{ ApiKeyAuth: [] }],
  response: {
    200: {
      description: "Lock removed.",
      schema: TechnicalUnlockUserSessionOutputDto,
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

export const mountTechnicalUnlockUserSessionHandler = (
  server: FastifyInstance,
  useCase: TechnicalUnlockUserSessionUseCase,
  authorize: AuthorizationMiddleware,
): void => {
  mountFastifyRoute(server, {
    contract: technicalUnlockUserSessionContract,
    middlewares: [authorize],
    inputMapper: ({ path: { fiscalCode } }) => ({ fiscalCode }),
    outputMapper: () => ({ message: "ok" as const }),
    useCase,
  });
};

export const technicalUnlockRoute: AnyRouteContract =
  technicalUnlockUserSessionContract;
