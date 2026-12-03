import { defineRoute, ProblemJson } from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { AnyRouteContract } from "@pagopa/hexagonal-openapi";
import type { FastifyInstance } from "fastify";

import type { GetSessionStateUseCase } from "../../../application/use-cases/get-session-state.use-case.js";
import { BASE_PATH } from "../base-path.js";
import {
  GetSessionStateInputDTO,
  GetSessionStateOutputDTO,
} from "../dtos/get-session-state.dto.js";

import type { AuthorizationMiddleware } from "./middlewares/authorization.middleware.js";

const GetSessionStateContract = defineRoute({
  operationId: "getUserSessionState",
  summary: "Get User Session State on IO App",
  method: "get",
  path: `${BASE_PATH}/sessions/{fiscalCode}/state`,
  request: {
    path: GetSessionStateInputDTO,
  },
  security: [{ ApiKeyAuth: [] }],
  response: {
    200: {
      description: "User session state returned successfully.",
      schema: GetSessionStateOutputDTO,
    },
    400: {
      description: "Missing or invalid fiscal code.",
      schema: ProblemJson,
    },
    403: ProblemJson,
    500: {
      description: "Error retrieving user session state.",
      schema: ProblemJson,
    },
  },
});

export const mountGetSessionStateHandler = (
  server: FastifyInstance,
  useCase: GetSessionStateUseCase,
  authorize: AuthorizationMiddleware,
): void => {
  mountFastifyRoute(server, {
    contract: GetSessionStateContract,
    middlewares: [authorize],
    inputMapper: (req) => ({
      fiscalCode: req.path.fiscalCode,
    }),
    useCase,
  });
};

export const getSessionStateRoute: AnyRouteContract = GetSessionStateContract;
