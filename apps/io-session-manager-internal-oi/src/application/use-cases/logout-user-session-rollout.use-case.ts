import { err } from "neverthrow";

import { Client as SessionManagerInternalLegacyClient } from "../../generated/io-session-manager-internal/client/index.js";
import { softDeleteUserSession } from "../../generated/io-session-manager-internal/sdk.gen.js";
import { invokeFiscalCodePathParamLegacyApi } from "../../utils/invoke-legacy-api.js";

import { LogoutUserSessionUseCase } from "./logout-user-session.use-case.js";

export type LogoutUserSessionRolloutDeps = {
  logoutUserSessionUseCase: LogoutUserSessionUseCase;
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient;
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
    const legacyLogoutResult = await invokeFiscalCodePathParamLegacyApi(
      softDeleteUserSession,
      fiscalCode,
      deps.sessionManagerInternalLegacyClient,
    );
    if (legacyLogoutResult.isErr()) {
      return err(legacyLogoutResult.error);
    }

    return await deps.logoutUserSessionUseCase({ fiscalCode });
  };
