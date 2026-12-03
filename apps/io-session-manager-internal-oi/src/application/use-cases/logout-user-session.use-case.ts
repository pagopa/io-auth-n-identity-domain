import {
  type FiscalCode,
  GenericError,
  type UseCase,
} from "@pagopa/hexagonal-core";
import type { AuthEvent } from "@pagopa/io-auth-n-identity-session";
import type {
  AuthEventPort,
  InvalidatePreviousUserStateUseCase,
} from "@pagopa/io-session-manager-core";
import { err, ok } from "neverthrow";

import type { InvalidateSessionTokenCacheUseCase } from "./invalidate-session-token-cache.js";

type LogoutUserSessionInput = {
  fiscalCode: FiscalCode;
};
type LogoutEvent = Extract<AuthEvent, { eventType: "logout" }>;

type LogoutUserSessionDeps = {
  authEventPort: AuthEventPort;
  invalidatePreviousUserStateUseCase: InvalidatePreviousUserStateUseCase;
  invalidateSessionTokenCacheUseCase: InvalidateSessionTokenCacheUseCase;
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
    const eventResult = await deps.authEventPort.sendEvent(logoutEvent);
    return eventResult.isErr() ? err(eventResult.error) : ok(undefined);
  };
