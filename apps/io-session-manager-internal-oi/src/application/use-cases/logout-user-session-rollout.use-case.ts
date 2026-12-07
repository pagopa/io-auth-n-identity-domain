import { GenericError, NotFoundError } from "@pagopa/hexagonal-core";
import type {
  LollipopActivationPort,
  SessionPort,
} from "@pagopa/io-auth-n-identity-session";
import type { InvalidatePreviousUserStateUseCase } from "@pagopa/io-session-manager-core";
import { err, ok, Result } from "neverthrow";

import { Client as SessionManagerInternalLegacyClient } from "../../generated/io-session-manager-internal/client/index.js";
import { deleteUserSession } from "../../generated/io-session-manager-internal/index.js";

import { LogoutUserSessionUseCase } from "./logout-user-session.use-case.js";

export type LogoutUserSessionRolloutDeps = {
  logoutUserSessionUseCase: LogoutUserSessionUseCase;
  invalidatePreviousUserStateUseCase: InvalidatePreviousUserStateUseCase;
  lollipopActivationPort: Pick<LollipopActivationPort, "getByFiscalCode">;
  sessionPort: Pick<SessionPort, "findActiveSession">;
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient;
};

const logoutUserSessionOnLegacy = async (
  fiscalCode: string,
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient,
): Promise<Result<void, GenericError>> => {
  try {
    const { response } = await deleteUserSession({
      client: sessionManagerInternalLegacyClient,
      path: {
        fiscalCode,
      },
    });

    if (!response) {
      const genericError = new GenericError(
        "Cannot logout user session on legacy service due to missing response.",
      );
      return err(genericError);
    }

    if (response.status === 200) {
      return ok(undefined);
    }

    // The legacy API may document 400 and 403 responses, but they are not
    // expected here: both services expose the same contract, so this service
    // rejects an invalid request (400) before reaching the legacy one, and the
    // same API key strategy rejects an unauthorized caller (403) up front.
    // Any non-200 status is therefore treated as an unexpected error.
    const genericError = new GenericError(
      `Cannot logout user session on legacy service, unexpected status code: ${response.status}.`,
    );
    return err(genericError);
  } catch (error) {
    const genericError = new GenericError(
      "Cannot logout user session on legacy service due to unexpected error.",
    );
    genericError.cause = error;
    return err(genericError);
  }
};

/**
 * Use case for logging out a user session during the rollout phase.
 *
 * This use case attempts to log out a user session on the legacy
 * IO Session Manager Internal service if no active session is found
 * in the current system.
 *
 * @param fiscalCode The fiscal code of the user whose session is to be logged out.
 * @returns A result indicating the success or failure of the logout operation.
 */
export const makeLogoutUserSessionRolloutUseCase =
  (deps: LogoutUserSessionRolloutDeps): LogoutUserSessionUseCase =>
  async ({ fiscalCode }) => {
    const activeSessionResult =
      await deps.sessionPort.findActiveSession(fiscalCode);

    if (activeSessionResult.isOk()) {
      return await deps.logoutUserSessionUseCase({ fiscalCode });
    }

    switch (activeSessionResult.error.kind) {
      case "NotFoundError": {
        // A failed login can leave a Lollipop activation without a session:
        // clean it up locally before delegating to the legacy service.

        // Try to get the Lollipop activation for the user.
        const activationResult =
          await deps.lollipopActivationPort.getByFiscalCode(fiscalCode);
        // If a Lollipop activation exists, invalidate the previous user state.
        if (activationResult.isOk()) {
          const invalidationResult =
            await deps.invalidatePreviousUserStateUseCase(fiscalCode);
          if (invalidationResult.isErr()) {
            return err(invalidationResult.error);
          }
        } 
        // If an error occurred while checking for a Lollipop activation 
        // (other than NotFoundError which simply indicates no activation),
        // return a generic error.
        if ((activationResult.isErr() && !(activationResult.error instanceof NotFoundError))) {
          return err(
            new GenericError(
              `Cannot check previous lollipop activation: ${activationResult.error.message}`,
            ),
          );
        }

        return await logoutUserSessionOnLegacy(
          fiscalCode,
          deps.sessionManagerInternalLegacyClient,
        );
      }
      default: {
        const error = new GenericError(
          "Cannot logout user session due to an error while checking active session.",
        );
        error.cause = activeSessionResult.error;
        return err(error);
      }
    }
  };
