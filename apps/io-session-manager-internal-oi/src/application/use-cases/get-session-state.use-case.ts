import {
  type FiscalCode,
  GenericError,
  NotFoundError,
  type UseCase,
} from "@pagopa/hexagonal-core";
import type {
  LoginType,
  SessionPort,
} from "@pagopa/io-auth-n-identity-session";
import { LockedProfilesPort } from "@pagopa/io-session-manager-core";
import { err, ok } from "neverthrow";

export type GetSessionStateInput = {
  fiscalCode: FiscalCode;
};

type SessionInfo =
  | {
      active: false;
    }
  | {
      active: true;
      expiration_date: string;
      type: LoginType;
    };

export type GetSessionStateOutput = {
  access_enabled: boolean;
  session_info: SessionInfo;
};

export type GetSessionStateUseCase = UseCase<
  GetSessionStateInput,
  GetSessionStateOutput,
  GenericError
>;

export type GetSessionStateDeps = {
  sessionPort: Pick<SessionPort, "findActiveSession">;
  lockedProfilesPort: Pick<
    LockedProfilesPort,
    "isLocked"
  >;
};

export const makeGetSessionStateUseCase =
  (deps: GetSessionStateDeps): GetSessionStateUseCase =>
  async ({ fiscalCode }) => {
    const [activeSessionResult, lockResult] = await Promise.all([
      deps.sessionPort.findActiveSession(fiscalCode),
      deps.lockedProfilesPort.isLocked(fiscalCode),
    ]);

    if (lockResult.isErr()) {
      const error = new GenericError("Failed to retrieve user access status");
      error.cause = lockResult.error;
      return err(error);
    }

    const accessEnabled = !lockResult.value

    if (activeSessionResult.isErr()) {
      if (!(activeSessionResult.error instanceof NotFoundError)) {
        const error = new GenericError("Failed to retrieve active session");
        error.cause = activeSessionResult.error;
        return err(error);
      }

      return ok({
        access_enabled: accessEnabled,
        session_info: { active: false },
      });
    }

    const activeSession = activeSessionResult.value;
    if (activeSession.expirationDate.getTime() <= Date.now()) {
      return ok({
        access_enabled: accessEnabled,
        session_info: { active: false },
      });
    }

    return ok({
      access_enabled: accessEnabled,
      session_info: {
        active: true,
        expiration_date: activeSession.expirationDate.toISOString(),
        type: activeSession.loginType,
      },
    });
  };
