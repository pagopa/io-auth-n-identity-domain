import {
  defineRoute,
  FiscalCodeSchema,
  ProblemJson,
} from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { AnyRouteContract } from "@pagopa/hexagonal-openapi";
import type { FastifyInstance } from "fastify";
import z from "zod";

import type { LockUserSessionUseCase } from "../../../application/use-cases/lock-user-session.use-case.js";
import { BASE_PATH } from "../base-path.js";
import { LockUserSessionInputDto } from "../dtos/lock-user-session.dto.js";

import type { AuthorizationMiddleware } from "./middlewares/authorization.middleware.js";

const lockUserSessionContract = defineRoute({
  operationId: "authLock",
  summary: "Lock the user authentication for the IO app",
  description:
    "Locks the user for the IO app. This is intended to use with ioweb-profile lock functionality.",
  method: "post",
  path: `${BASE_PATH}/auth/{fiscalCode}/lock`,
  request: {
    path: z.object({ fiscalCode: FiscalCodeSchema }),
    body: LockUserSessionInputDto,
  },
  security: [{ ApiKeyAuth: [] }],
  response: {
    204: { description: "Lock created.", schema: z.void() },
    400: { description: "Bad request.", schema: ProblemJson },
    403: ProblemJson,
    409: {
      description: "The user lock has been already created.",
      schema: ProblemJson,
    },
    500: { description: "There was an error.", schema: ProblemJson },
  },
});

export const mountLockUserSessionHandler = (
  server: FastifyInstance,
  useCase: LockUserSessionUseCase,
  authorize: AuthorizationMiddleware,
): void => {
  mountFastifyRoute(server, {
    contract: lockUserSessionContract,
    middlewares: [authorize],
    inputMapper: ({ path: { fiscalCode }, body: { unlock_code } }) => ({
      fiscalCode,
      unlockCode: unlock_code,
    }),
    outputMapper: () => undefined,
    useCase,
  });
};

export const authLockRoute: AnyRouteContract = lockUserSessionContract;
