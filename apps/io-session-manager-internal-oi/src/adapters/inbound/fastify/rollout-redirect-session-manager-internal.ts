import { FiscalCodeSchema } from "@pagopa/hexagonal-core";
import type { FastifyInstance } from "fastify";

import type { Config } from "../../../domain/value-objects/configs/index.js";
import { BASE_PATH } from "../base-path.js";
import { createClient } from "../../../generated/io-session-manager-internal/client/client.gen.js";
import {
  deleteUserSession,
  getSession,
  getUserSessionState,
  lockUserSession,
  unlockUserSession,
} from "../../../generated/io-session-manager-internal/sdk.gen.js";

const GET_SESSION_ENDPOINT: string = "GET ${BASE_PATH}/sessions/:fiscalCode";
const GET_USER_SESSION_STATE_ENDPOINT: string = "GET ${BASE_PATH}/sessions/:fiscalCode/state";
const LOCK_USER_SESSION_ENDPOINT: string = "POST ${BASE_PATH}/sessions/:fiscalCode/lock";
const UNLOCK_USER_SESSION_ENDPOINT: string = "DELETE ${BASE_PATH}/sessions/:fiscalCode/lock";
const LOGOUT_USER_SESSION_ENDPOINT: string = "POST ${BASE_PATH}/sessions/:fiscalCode/logout";

const legacyRoutePaths : Set<string> = new Set<string>([
  GET_SESSION_ENDPOINT,
  GET_USER_SESSION_STATE_ENDPOINT,
  LOCK_USER_SESSION_ENDPOINT,
  UNLOCK_USER_SESSION_ENDPOINT,
  LOGOUT_USER_SESSION_ENDPOINT
]);

type LegacyRedirectConfig = Pick<
  Config,
  | "SESSION_MANAGER_INTERNAL_LEGACY_BASE_URL"
  | "SESSION_MANAGER_INTERNAL_LEGACY_API_KEY"
  | "SESSION_MANAGER_INTERNAL_OI_FISCAL_CODES_WHITELIST"
>;

export const registerLegacySessionManagerRedirectForRollout = (
  server: FastifyInstance,
  config: LegacyRedirectConfig,
): void => {
  const client = createClient({
    baseUrl: config.SESSION_MANAGER_INTERNAL_LEGACY_BASE_URL.toString(),
    headers: {
      "X-Functions-Key": config.SESSION_MANAGER_INTERNAL_LEGACY_API_KEY, // TODO: try to use auth property instead of explicit header if possible
    },
  });
  const whitelist = new Set(
    config.SESSION_MANAGER_INTERNAL_OI_FISCAL_CODES_WHITELIST,
  );

  server.addHook("preHandler", async (request, reply) => {
    const routePath =
      legacyRoutePaths.has(`${request.method} ${request.routeOptions.url}`) 
    if (!routePath) {
      return;
    }

    const params = request.params;
    if (
      params === null ||
      typeof params !== "object" ||
      !("fiscalCode" in params)
    ) {
      return;
    }

    const fiscalCodeResult = FiscalCodeSchema.safeParse(params.fiscalCode);
    if (!fiscalCodeResult.success || whitelist.has(fiscalCodeResult.data)) {
      return;
    }

    let statusCode: number;

    let response: Response | undefined;
    let data: unknown;

    switch (`${request.method} ${request.routeOptions.url}`) {
      case GET_SESSION_ENDPOINT:
        ({ response, data } = await getSession({
          client,
          path: {
            fiscalCode: fiscalCodeResult.data,
          },
        }));
        break;

      case GET_USER_SESSION_STATE_ENDPOINT:
        ({ response, data } = await getUserSessionState({
          client,
          path: {
            fiscalCode: fiscalCodeResult.data,
          },
        }));
        break;

      case LOCK_USER_SESSION_ENDPOINT:
        ({ response, data } = await lockUserSession({
          client,
          path: {
            fiscalCode: fiscalCodeResult.data,
          },
        }));
        break;

      case UNLOCK_USER_SESSION_ENDPOINT:
        ({ response, data } = await unlockUserSession({
          client,
          path: {
            fiscalCode: fiscalCodeResult.data,
          },
        }));
        break;

      case LOGOUT_USER_SESSION_ENDPOINT:
        ({ response, data } = await deleteUserSession({
          client,
          path: {
            fiscalCode: fiscalCodeResult.data,
          },
        }));
        break;

      default:
        return;
    }

    if (!response) {
      statusCode = 502;
    } else {
      statusCode = response.status;
    }
    return reply.code(statusCode).send(data);
  });
};
