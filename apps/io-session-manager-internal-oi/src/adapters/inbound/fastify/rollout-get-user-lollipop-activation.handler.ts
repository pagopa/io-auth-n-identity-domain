import { defineRoute, ProblemJson } from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { AnyRouteContract } from "@pagopa/hexagonal-openapi";
import type { FastifyInstance } from "fastify";

import type { RolloutGetUserLollipopActivationUseCase } from "../../../application/use-cases/rollout-get-user-lollipop-activation.use-case.js";
import { BASE_PATH } from "../base-path.js";
import {
  RolloutGetUserLollipopActivationInputDto,
  RolloutGetUserLollipopActivationOutputDto,
} from "../dtos/rollout-get-user-lollipop-activation.dto.js";

import type { AuthorizationMiddleware } from "./middlewares/authorization.middleware.js";

const rolloutGetUserLollipopActivationContract = defineRoute({
  operationId: "getUserLollipopActivation",
  summary: "Get User Lollipop Activation (Data Model utility endpoint)",
  method: "get",
  path: `${BASE_PATH}/lollipop/{fiscalCode}/activation`,
  request: { path: RolloutGetUserLollipopActivationInputDto },
  security: [{ ApiKeyAuth: [] }],
  response: {
    200: {
      description: "Lollipop assertion reference returned successfully.",
      schema: RolloutGetUserLollipopActivationOutputDto,
    },
    400: { description: "Bad request.", schema: ProblemJson },
    403: { description: "Operation forbidden.", schema: ProblemJson },
    404: { description: "Activation not found.", schema: ProblemJson },
    500: { description: "There was an error.", schema: ProblemJson },
  },
});

export const mountRolloutGetUserLollipopActivationHandler = (
  server: FastifyInstance,
  useCase: RolloutGetUserLollipopActivationUseCase,
  authorize: AuthorizationMiddleware,
): void => {
  mountFastifyRoute(server, {
    contract: rolloutGetUserLollipopActivationContract,
    middlewares: [authorize],
    inputMapper: ({ path }) => path,
    useCase,
  });
};

export const rolloutGetUserLollipopActivationRoute: AnyRouteContract =
  rolloutGetUserLollipopActivationContract;
