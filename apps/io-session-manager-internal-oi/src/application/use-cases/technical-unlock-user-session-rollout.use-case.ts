import { err } from "neverthrow";

import type { Client as SessionManagerInternalLegacyClient } from "../../generated/io-session-manager-internal/client/index.js";
import { unlockUserSessionIdempotent } from "../../generated/io-session-manager-internal/index.js";
import { invokeFiscalCodePathParamLegacyApi } from "../../utils/invoke-legacy-api.js";

import { TechnicalUnlockUserSessionUseCase } from "./technical-unlock-user-session.use-case.js";

export type TechnicalUnlockUserSessionRolloutDeps = {
  technicalUnlockUserSessionUseCase: TechnicalUnlockUserSessionUseCase;
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient;
};

export const makeTechnicalUnlockUserSessionRolloutUseCase =
  (
    deps: TechnicalUnlockUserSessionRolloutDeps,
  ): TechnicalUnlockUserSessionUseCase =>
  async ({ fiscalCode }) => {
    const legacyUnlockResult = await invokeFiscalCodePathParamLegacyApi(
      unlockUserSessionIdempotent,
      fiscalCode,
      deps.sessionManagerInternalLegacyClient,
    );
    if (legacyUnlockResult.isErr()) {
      return err(legacyUnlockResult.error);
    }

    return await deps.technicalUnlockUserSessionUseCase({ fiscalCode });
  };
