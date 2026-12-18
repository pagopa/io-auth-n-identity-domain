import { err } from "neverthrow";

import type { Client as SessionManagerInternalLegacyClient } from "../../generated/io-session-manager-internal/client/index.js";
import { lockUserSession } from "../../generated/io-session-manager-internal/index.js";
import { invokeFiscalCodePathParamLegacyApi } from "../../utils/invoke-legacy-api.js";

import { TechnicalLockUserSessionUseCase } from "./technical-lock-user-session.use-case.js";

export type TechnicalLockUserSessionRolloutDeps = {
  technicalLockUserSessionUseCase: TechnicalLockUserSessionUseCase;
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient;
};

export const makeTechnicalLockUserSessionRolloutUseCase =
  (
    deps: TechnicalLockUserSessionRolloutDeps,
  ): TechnicalLockUserSessionUseCase =>
  async ({ fiscalCode }) => {
    const legacyLockResult = await invokeFiscalCodePathParamLegacyApi(
      lockUserSession,
      fiscalCode,
      deps.sessionManagerInternalLegacyClient,
    );
    if (legacyLockResult.isErr()) {
      return err(legacyLockResult.error);
    }

    return await deps.technicalLockUserSessionUseCase({ fiscalCode });
  };
