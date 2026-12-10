import { GenericError } from "@pagopa/hexagonal-core";
import { err, ok, Result } from "neverthrow";

import { Client as SessionManagerInternalLegacyClient } from "../../generated/io-session-manager-internal/client/index.js";
import { softDeleteUserSession } from "../../generated/io-session-manager-internal/index.js";

import { LogoutUserSessionUseCase } from "./logout-user-session.use-case.js";

export type LogoutUserSessionRolloutDeps = {
  logoutUserSessionUseCase: LogoutUserSessionUseCase;
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient;
};

const softDeleteUserSessionOnLegacy = async (
  fiscalCode: string,
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient,
): Promise<Result<void, GenericError>> => {
  try {
    const { response } = await softDeleteUserSession({
      client: sessionManagerInternalLegacyClient,
      path: {
        fiscalCode,
      },
    });

    if (!response) {
      const genericError = new GenericError(
        "Cannot soft delete user session on legacy service due to missing response.",
      );
      return err(genericError);
    }

    if (response.status === 204) {
      return ok(undefined);
    }

    // The legacy API may document 400 and 403 responses, but they are not
    // expected here: both services expose the same contract, so this service
    // rejects an invalid request (400) before reaching the legacy one, and the
    // same API key strategy rejects an unauthorized caller (403) up front.
    // Any non-204 status is therefore treated as an unexpected error.
    const genericError = new GenericError(
      `Cannot soft delete user session on legacy service, unexpected status code: ${response.status}.`,
    );
    return err(genericError);
  } catch (error) {
    const genericError = new GenericError(
      "Cannot soft delete user session on legacy service due to unexpected error.",
    );
    genericError.cause = error;
    return err(genericError);
  }
};

/**
 * Use case for logging out a user session during the rollout phase.
 *
 * During the rollout a user's session may live on either service, so the
 * session is invalidated on both: first with a soft delete on the legacy IO
 * Session Manager Internal service, then with a regular logout on the current
 * one. The legacy soft delete does not emit a logout event, so only the
 * current service emits one. The current service is called only if the legacy
 * soft delete succeeds, so a failure on either side is returned to the
 * caller, who can safely retry the whole operation.
 *
 * @param deps.logoutUserSessionUseCase Logout use case of the current service.
 * @param deps.sessionManagerInternalLegacyClient Client of the legacy service.
 * @returns A use case that, given a fiscal code, returns the outcome of the
 * combined logout operation.
 */
export const makeLogoutUserSessionRolloutUseCase =
  (deps: LogoutUserSessionRolloutDeps): LogoutUserSessionUseCase =>
  async ({ fiscalCode }) => {
    const legacyLogoutResult = await softDeleteUserSessionOnLegacy(
      fiscalCode,
      deps.sessionManagerInternalLegacyClient,
    );
    if (legacyLogoutResult.isErr()) {
      return err(legacyLogoutResult.error);
    }

    return await deps.logoutUserSessionUseCase({ fiscalCode });
  };
