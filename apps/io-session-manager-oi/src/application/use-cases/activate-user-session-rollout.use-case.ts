import { type FiscalCode, GenericError } from "@pagopa/hexagonal-core";
import { err, ok, type Result } from "neverthrow";

import type { Client as SessionManagerInternalLegacyClient } from "../../generated/io-session-manager-internal/client/index.js";
import { softDeleteUserSession } from "../../generated/io-session-manager-internal/sdk.gen.js";

import type { ActivateUserSessionUseCase } from "./activate-user-session.use-case.js";

export type ActivateUserSessionRolloutDeps = {
  activateUserSessionUseCase: ActivateUserSessionUseCase;
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient;
};

const softDeleteUserSessionOnLegacy = async (
  fiscalCode: FiscalCode,
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient,
): Promise<Result<void, GenericError>> => {
  try {
    const { response } = await softDeleteUserSession({
      client: sessionManagerInternalLegacyClient,
      path: { fiscalCode },
    });

    if (!response) {
      return err(
        new GenericError(
          "Cannot soft delete user session on legacy service due to missing response.",
        ),
      );
    }

    if (response.status === 204) {
      return ok(undefined);
    }

    return err(
      new GenericError(
        `Cannot soft delete user session on legacy service, unexpected status code: ${response.status}.`,
      ),
    );
  } catch (error) {
    const genericError = new GenericError(
      "Cannot soft delete user session on legacy service due to unexpected error.",
    );
    genericError.cause = error;
    return err(genericError);
  }
};

/**
 * During rollout, invalidate any legacy session without emitting any
 * events before activating a session on the current service. Only a
 * successful legacy soft delete allows the activation to proceed.
 */
export const makeActivateUserSessionRolloutUseCase =
  (deps: ActivateUserSessionRolloutDeps): ActivateUserSessionUseCase =>
  async (input) => {
    const legacySoftDeleteResult = await softDeleteUserSessionOnLegacy(
      input.sessionToken.fiscalCode,
      deps.sessionManagerInternalLegacyClient,
    );
    if (legacySoftDeleteResult.isErr()) {
      return err(legacySoftDeleteResult.error);
    }

    return await deps.activateUserSessionUseCase(input);
  };
