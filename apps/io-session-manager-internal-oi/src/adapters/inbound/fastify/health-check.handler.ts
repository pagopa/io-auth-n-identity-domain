import { defineRoute, ProblemJson } from "@pagopa/hexagonal-core";
import { mountFastifyRoute } from "@pagopa/hexagonal-fastify";
import type { FastifyInstance } from "fastify";

import {
  getHealthCheckUseCase,
  HealthCheckOutputSchema,
} from "../../../application/use-cases/health-check.use-case.js";
import { BASE_PATH } from "../base-path.js";

type HealthCheckType = "liveness" | "readiness";
type HealthCheckContractTemplate = {
  description: string;
  path: string;
  operationId: string;
};

const healthCheckContractTemplates: Record<
  HealthCheckType,
  HealthCheckContractTemplate
> = {
  readiness: {
    description:
      "Check if the application is ready to serve requests. Returns the application name, version, and health status.",
    path: `${BASE_PATH}/health/readiness`,
    operationId: "getReadiness",
  },
  liveness: {
    description:
      "Check if the application is alive. Returns the application name and version.",
    path: `${BASE_PATH}/health/liveness`,
    operationId: "getLiveness",
  },
};

const healthcheckContract = (
  healthCheckContractTemplate: HealthCheckContractTemplate,
) =>
  defineRoute({
    operationId: healthCheckContractTemplate.operationId,
    method: "get",
    path: healthCheckContractTemplate.path,
    request: {},
    response: {
      200: {
        description: "Application info returned successfully.",
        schema: HealthCheckOutputSchema,
      },
      500: ProblemJson,
    },
  });

export const mountHealthCheckHandler =
  (type: HealthCheckType) =>
  (
    server: FastifyInstance,
    useCase: ReturnType<typeof getHealthCheckUseCase>,
  ): void => {
    mountFastifyRoute(server, {
      contract: healthcheckContract(healthCheckContractTemplates[type]),
      inputMapper: () => ({}),
      useCase,
    });
  };
