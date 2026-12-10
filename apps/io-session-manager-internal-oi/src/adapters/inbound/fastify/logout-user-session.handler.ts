import {
  defineRoute,
  FiscalCodeSchema,
  ProblemJson,
} from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { AnyRouteContract } from "@pagopa/hexagonal-openapi";
import type { FastifyInstance } from "fastify";
import z from "zod";

import type { LogoutUserSessionUseCase } from "../../../application/use-cases/logout-user-session.use-case.js";
import { BASE_PATH } from "../base-path.js";
import { LogoutUserSessionOutputDto } from "../dtos/logout-user-session.dto.js";

import type { AuthorizationMiddleware } from "./middlewares/authorization.middleware.js";

const logoutUserSessionContract = defineRoute({
  operationId: "deleteUserSession",
  summary: "Delete user session and invalidate lollipop data",
  description:
    "Use this operation to invalidate the user session and disable the lollipop params to prevent Fast Login token refresh. This is intended to use with ioweb-profile logout functionality.",
  method: "post",
  path: `${BASE_PATH}/sessions/{fiscalCode}/logout`,
  request: { path: z.object({ fiscalCode: FiscalCodeSchema }) },
  security: [{ ApiKeyAuth: [] }],
  response: {
    200: {
      description: "User session deleted and lollipop data invalidated.",
      schema: LogoutUserSessionOutputDto,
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

export const mountLogoutUserSessionHandler = (
  server: FastifyInstance,
  useCase: LogoutUserSessionUseCase,
  authorize: AuthorizationMiddleware,
): void => {
  mountFastifyRoute(server, {
    contract: logoutUserSessionContract,
    middlewares: [authorize],
    inputMapper: ({ path: { fiscalCode } }) => ({ fiscalCode }),
    outputMapper: () => ({ message: "ok" as const }),
    useCase,
  });
};

export const logoutUserSessionRoute: AnyRouteContract =
  logoutUserSessionContract;
