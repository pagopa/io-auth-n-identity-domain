import { err } from "neverthrow";

import type { Client as SessionManagerInternalLegacyClient } from "../../generated/io-session-manager-internal/client/index.js";
import { softDeleteUserSession } from "../../generated/io-session-manager-internal/sdk.gen.js";
import { invokeFiscalCodePathParamLegacyApi } from "../../utils/invoke-legacy-api.js";

import type { LockUserSessionUseCase } from "./lock-user-session.use-case.js";


export type LockUserSessionRolloutDeps = {
  lockUserSessionUseCase: LockUserSessionUseCase;
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient;
};

/**
 * Invalidates the legacy session without writing the shared lock table or
 * emitting a logout event. Only then does the current service clean up its
 * state, persist the lock, and emit the auth-lock logout event.
 */
export const makeLockUserSessionRolloutUseCase =
  (deps: LockUserSessionRolloutDeps): LockUserSessionUseCase =>
  async ({ fiscalCode, unlockCode }) => {
    const legacySoftDeleteResult = await invokeFiscalCodePathParamLegacyApi(
      softDeleteUserSession,
      fiscalCode,
      deps.sessionManagerInternalLegacyClient,
    );
    if (legacySoftDeleteResult.isErr()) {
      return err(legacySoftDeleteResult.error);
    }

    return await deps.lockUserSessionUseCase({ fiscalCode, unlockCode });
  };
