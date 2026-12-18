import { defineRoute, ProblemJson } from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import { FastifyInstance } from "fastify";
import { z } from "zod";

import {
  LogoutInput,
  makeLogoutUseCase,
} from "../../../application/use-cases/logout.use-case.js";
import { LogoutInputDTO } from "../dtos/logout.dto.js";

export const logoutContract = defineRoute({
  method: "post",
  operationId: "logout",
  path: "/logout",
  request: LogoutInputDTO,
  summary: "Invalidate a session token",
  description:
    "Verifies the session token provided in the request body and blacklists it until its natural expiration, so that it is no longer accepted.",
  tags: ["session"],
  // The token to invalidate is the request payload itself.
  security: [],
  response: {
    204: {
      description: "The session token has been invalidated.",
      schema: z.null(),
    },
    400: {
      description: "Bad request",
      schema: ProblemJson,
    },
    401: {
      description: "The session token is invalid or expired.",
      schema: ProblemJson,
    },
    500: {
      description: "Internal error",
      schema: ProblemJson,
    },
  },
});

export type LogoutHandlerDeps = {
  logoutUseCase: ReturnType<typeof makeLogoutUseCase>;
};

export const mountLogoutHandler = (
  server: FastifyInstance,
  deps: LogoutHandlerDeps,
): void => {
  mountFastifyRoute(server, {
    contract: logoutContract,
    inputMapper: (req, _context): LogoutInput => ({
      token: req.body.token,
    }),
    outputMapper: () => null,
    useCase: deps.logoutUseCase,
  });
};
