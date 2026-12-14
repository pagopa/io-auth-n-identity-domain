import { FiscalCodeSchema } from "@pagopa/hexagonal-core";
import type { FastifyInstance } from "fastify";

import type { RolloutRedirectSessionManagerConfig } from "../../../../domain/value-objects/configs/index.js";
import { BASE_PATH } from "../../base-path.js";
import { createClient } from "../../../../generated/io-session-manager-internal/client/client.gen.js";
import {
  deleteUserSession,
  getSession,
  getUserSessionState,
  lockUserSession,
  unlockUserSession,
} from "../../../../generated/io-session-manager-internal/sdk.gen.js";
import { Client } from "../../../../generated/io-session-manager-internal/client/index.js";

const GET_SESSION_ENDPOINT = `GET ${BASE_PATH}/sessions/:fiscalCode`;
const GET_USER_SESSION_STATE_ENDPOINT = `GET ${BASE_PATH}/sessions/:fiscalCode/state`;
const LOCK_USER_SESSION_ENDPOINT = `POST ${BASE_PATH}/sessions/:fiscalCode/lock`;
const UNLOCK_USER_SESSION_ENDPOINT = `DELETE ${BASE_PATH}/sessions/:fiscalCode/lock`;
const LOGOUT_USER_SESSION_ENDPOINT = `POST ${BASE_PATH}/sessions/:fiscalCode/logout`;

const legacyRoutePaths: Set<string> = new Set<string>([
  GET_SESSION_ENDPOINT,
  GET_USER_SESSION_STATE_ENDPOINT,
  LOCK_USER_SESSION_ENDPOINT,
  UNLOCK_USER_SESSION_ENDPOINT,
  LOGOUT_USER_SESSION_ENDPOINT,
]);

export const registerLegacySessionManagerRedirectForRollout = (
  server: FastifyInstance,
  config: RolloutRedirectSessionManagerConfig,
  sessionManagerInternalLegacyClient: Client
): void => {
  const whitelist = new Set(
    config.IO_SESSION_MANAGER_INTERNAL_OI_FF_ALLOWED_FISCAL_CODES,
  );

  server.addHook("preHandler", async (request, reply) => {
    const routePath = legacyRoutePaths.has(
      `${request.method} ${request.routeOptions.url}`,
    );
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
    let error: unknown;

    switch (`${request.method} ${request.routeOptions.url}`) {
      case GET_SESSION_ENDPOINT:
        ({ response, data, error } = await getSession({
          client: sessionManagerInternalLegacyClient,
          path: {
            fiscalCode: fiscalCodeResult.data,
          },
        }));
        break;

      case GET_USER_SESSION_STATE_ENDPOINT:
        ({ response, data, error } = await getUserSessionState({
          client: sessionManagerInternalLegacyClient,
          path: {
            fiscalCode: fiscalCodeResult.data,
          },
        }));
        break;

      case LOCK_USER_SESSION_ENDPOINT:
        ({ response, data, error } = await lockUserSession({
          client: sessionManagerInternalLegacyClient,
          path: {
            fiscalCode: fiscalCodeResult.data,
          },
        }));
        break;

      case UNLOCK_USER_SESSION_ENDPOINT:
        ({ response, data, error } = await unlockUserSession({
          client: sessionManagerInternalLegacyClient,
          path: {
            fiscalCode: fiscalCodeResult.data,
          },
        }));
        break;

      case LOGOUT_USER_SESSION_ENDPOINT:
        ({ response, data, error } = await deleteUserSession({
          client: sessionManagerInternalLegacyClient,
          path: {
            fiscalCode: fiscalCodeResult.data,
          },
        }));
        break;

      default:
        return;
    }

    return reply.code(response?.status ?? 502).send(data ?? error);
  });
};
