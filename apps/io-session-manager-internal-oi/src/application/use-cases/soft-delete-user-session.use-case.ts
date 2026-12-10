import type {
  FiscalCode,
  GenericError,
  UseCase,
} from "@pagopa/hexagonal-core";
import type { InvalidatePreviousUserStateUseCase } from "@pagopa/io-session-manager-core";
import { err } from "neverthrow";

import type { InvalidateSessionTokenCacheUseCase } from "./invalidate-session-token-cache.js";

type SoftDeleteUserSessionDeps = {
  invalidatePreviousUserStateUseCase: InvalidatePreviousUserStateUseCase;
  invalidateSessionTokenCacheUseCase: InvalidateSessionTokenCacheUseCase;
};

export type SoftDeleteUserSessionUseCase = UseCase<
  { fiscalCode: FiscalCode },
  void,
  GenericError
>;

export const makeSoftDeleteUserSessionUseCase =
  (deps: SoftDeleteUserSessionDeps): SoftDeleteUserSessionUseCase =>
  async ({ fiscalCode }) => {
    const cacheResult =
      await deps.invalidateSessionTokenCacheUseCase(fiscalCode);
    if (cacheResult.isErr()) {
      return err(cacheResult.error);
    }

    return deps.invalidatePreviousUserStateUseCase(fiscalCode);
  };
