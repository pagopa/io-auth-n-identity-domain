import {
  defineRoute,
  FiscalCodeSchema,
  ProblemJson,
} from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { AnyRouteContract } from "@pagopa/hexagonal-openapi";
import type { FastifyInstance } from "fastify";
import z from "zod";

import type { ReleaseUserSessionLockUseCase } from "../../../application/use-cases/release-user-session-lock.use-case.js";
import { BASE_PATH } from "../base-path.js";
import { ReleaseUserSessionLockInputDto } from "../dtos/release-user-session-lock.dto.js";

import type { AuthorizationMiddleware } from "./middlewares/authorization.middleware.js";

const releaseUserSessionLockContract = defineRoute({
  operationId: "releaseAuthLock",
  summary: "Unlock a user for the IO app",
  description:
    "Release the user authentication lock for the IO app. This is intended to use with ioweb-profile unlock functionality.",
  method: "post",
  path: `${BASE_PATH}/auth/{fiscalCode}/release-lock`,
  request: {
    path: z.object({ fiscalCode: FiscalCodeSchema }),
    body: ReleaseUserSessionLockInputDto,
  },
  security: [{ ApiKeyAuth: [] }],
  response: {
    204: { description: "Lock successfully released.", schema: z.void() },
    400: { description: "Bad request.", schema: ProblemJson },
    403: { description: "Operation forbidden.", schema: ProblemJson },
    500: { description: "There was an error.", schema: ProblemJson },
  },
});

export const mountReleaseUserSessionLockHandler = (
  server: FastifyInstance,
  useCase: ReleaseUserSessionLockUseCase,
  authorize: AuthorizationMiddleware,
): void => {
  mountFastifyRoute(server, {
    contract: releaseUserSessionLockContract,
    middlewares: [authorize],
    inputMapper: ({ path: { fiscalCode }, body: { unlock_code } }) => ({
      fiscalCode,
      unlockCode: unlock_code,
    }),
    outputMapper: () => undefined,
    useCase,
  });
};

export const releaseAuthLockRoute: AnyRouteContract =
  releaseUserSessionLockContract;
