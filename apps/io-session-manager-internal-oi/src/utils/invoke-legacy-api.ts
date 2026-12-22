import { GenericError } from "@pagopa/hexagonal-core";
import { err, ok, type Result } from "neverthrow";

import type { Client as SessionManagerInternalLegacyClient } from "../generated/io-session-manager-internal/client/index.js";
import {
  lockUserSession,
  softDeleteUserSession,
  unlockUserSessionIdempotent,
} from "../generated/io-session-manager-internal/index.js";

export type FiscalCodePathParamLegacyOperation =
  | typeof softDeleteUserSession
  | typeof lockUserSession
  | typeof unlockUserSessionIdempotent;

const apiReadableNameMap = new Map<FiscalCodePathParamLegacyOperation, string>([
  [softDeleteUserSession, "soft delete"],
  [lockUserSession, "lock"],
  [unlockUserSessionIdempotent, "unlock"],
]);

const apiSuccessStatus = new Set([200, 204]);

/**
 * Invokes the legacy IO Session Manager Internal service to execute a fiscal code path parameter operation.
 * This function abstracts the invocation of different operations (soft delete, lock, unlock) on a user's session by fiscal code.
 * All operations are expected to return either a 200 or 204 status code to indicate success, without a response body.
 *
 * @param operation The operation to be executed on the legacy service.
 * @param fiscalCode The fiscal code of the user whose session is to be operated on.
 * @param sessionManagerInternalLegacyClient The client for interacting with the legacy IO Session Manager Internal service.
 * @returns A Result indicating the success or failure of the operation.
 */
export const invokeFiscalCodePathParamLegacyApi = async (
  operation: FiscalCodePathParamLegacyOperation,
  fiscalCode: string,
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient,
): Promise<Result<void, GenericError>> => {
  try {
    const { response } = await operation({
      client: sessionManagerInternalLegacyClient,
      path: {
        fiscalCode,
      },
    });

    if (!response) {
      const genericError = new GenericError(
        `Cannot ${apiReadableNameMap.get(operation)} user session on legacy service due to missing response.`,
      );
      return err(genericError);
    }

    if (apiSuccessStatus.has(response.status)) {
      return ok(undefined);
    }

    const genericError = new GenericError(
      `Cannot ${apiReadableNameMap.get(operation)} user session on legacy service, unexpected status code: ${response.status}.`,
    );
    return err(genericError);
  } catch (error) {
    const genericError = new GenericError(
      `Cannot ${apiReadableNameMap.get(operation)} user session on legacy service due to unexpected error.`,
    );
    genericError.cause = error;
    return err(genericError);
  }
};
