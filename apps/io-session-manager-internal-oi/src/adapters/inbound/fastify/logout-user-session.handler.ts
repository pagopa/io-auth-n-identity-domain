import {
  defineRoute,
  FiscalCodeSchema,
  ProblemJson,
} from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { FastifyInstance } from "fastify";
import z from "zod";

import type { LogoutUserSessionUseCase } from "../../../application/use-cases/logout-user-session.use-case.js";
import { BASE_PATH } from "../base-path.js";
import { LogoutUserSessionOutputDto } from "../dtos/logout-user-session.dto.js";

const logoutUserSessionContract = defineRoute({
  method: "post",
  path: `${BASE_PATH}/sessions/{fiscalCode}/logout`,
  request: { path: z.object({ fiscalCode: FiscalCodeSchema }) },
  response: {
    200: {
      description: "User session deleted and lollipop data invalidated.",
      schema: LogoutUserSessionOutputDto,
    },
    400: {
      description: "Bad request.",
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
): void => {
  mountFastifyRoute(server, {
    contract: logoutUserSessionContract,
    inputMapper: ({ path: { fiscalCode } }) => ({ fiscalCode }),
    outputMapper: () => ({ message: "ok" as const }),
    useCase,
  });
};
