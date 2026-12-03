import {
  type FiscalCode,
  GenericError,
  type UseCase,
} from "@pagopa/hexagonal-core";
import type { AuthEvent } from "@pagopa/io-auth-n-identity-session";
import type { InvalidatePreviousUserStateUseCase } from "@pagopa/io-session-manager-core";
import { err } from "neverthrow";

import type { InvalidateSessionTokenCacheUseCase } from "./invalidate-session-token-cache.js";
import type { SendLogoutEventUseCase } from "./send-logout-event.js";

type LogoutUserSessionInput = {
  fiscalCode: FiscalCode;
};
type LogoutEvent = Extract<AuthEvent, { eventType: "logout" }>;

type LogoutUserSessionDeps = {
  invalidatePreviousUserStateUseCase: InvalidatePreviousUserStateUseCase;
  invalidateSessionTokenCacheUseCase: InvalidateSessionTokenCacheUseCase;
  sendLogoutEventUseCase: SendLogoutEventUseCase;
};

export type LogoutUserSessionUseCase = UseCase<
  LogoutUserSessionInput,
  void,
  GenericError
>;

export const makeLogoutUserSessionUseCase =
  (deps: LogoutUserSessionDeps): LogoutUserSessionUseCase =>
  async ({ fiscalCode }) => {
    const cacheResult =
      await deps.invalidateSessionTokenCacheUseCase(fiscalCode);
    if (cacheResult.isErr()) {
      return err(cacheResult.error);
    }

    const invalidationResult =
      await deps.invalidatePreviousUserStateUseCase(fiscalCode);
    if (invalidationResult.isErr()) {
      return err(invalidationResult.error);
    }

    const logoutEvent: LogoutEvent = {
      eventType: "logout",
      fiscalCode,
      scenario: "web",
      ts: new Date(),
    };
    return deps.sendLogoutEventUseCase(logoutEvent);
  };
