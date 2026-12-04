import { defineRoute, ProblemJson } from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { AnyRouteContract } from "@pagopa/hexagonal-openapi";
import type { FastifyInstance } from "fastify";

import type { GetSessionUseCase } from "../../../application/use-cases/get-session.use-case.js";
import { BASE_PATH } from "../base-path.js";
import {
  GetSessionInputDTO,
  GetSessionOutputDTO,
} from "../dtos/get-session.dto.js";

import type { AuthorizationMiddleware } from "./middlewares/authorization.middleware.js";

const GetSessionContract = defineRoute({
  operationId: "getSession",
  summary: "Get available user info from session",
  description:
    "Use this operation if you want to know the state of user session",
  method: "get",
  path: `${BASE_PATH}/sessions/{fiscalCode}`,
  request: {
    path: GetSessionInputDTO,
  },
  security: [{ ApiKeyAuth: [] }],
  response: {
    200: {
      description: "Session activity returned successfully.",
      schema: GetSessionOutputDTO,
    },
    400: {
      description: "Missing or invalid fiscal code.",
      schema: ProblemJson,
    },
    403: ProblemJson,
    500: {
      description: "Error retrieving session activity.",
      schema: ProblemJson,
    },
  },
});

export const mountGetSessionHandler = (
  server: FastifyInstance,
  useCase: GetSessionUseCase,
  authorize: AuthorizationMiddleware,
): void => {
  mountFastifyRoute(server, {
    contract: GetSessionContract,
    middlewares: [authorize],
    inputMapper: (req) => ({
      fiscalCode: req.path.fiscalCode,
    }),
    useCase,
  });
};

export const getSessionRoute: AnyRouteContract = GetSessionContract;
