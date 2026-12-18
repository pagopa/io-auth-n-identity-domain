import {
  AuthenticationError,
  GenericError,
  NonEmptyString,
  UseCase,
} from "@pagopa/hexagonal-core";
import { err, ok } from "neverthrow";

import { SessionBlacklistPort } from "../../domain/ports/outbound/session-blacklist.port.js";
import { SessionPort } from "../../domain/ports/outbound/session.port.js";
import { PositiveIntegerSchema } from "../../domain/value-objects/positive-integer.vo.js";

export type LogoutInput = {
  token: NonEmptyString;
};

export type LogoutDeps = {
  sessionBlacklistPort: SessionBlacklistPort;
  sessionPort: SessionPort;
};

export const makeLogoutUseCase =
  (
    deps: LogoutDeps,
  ): UseCase<LogoutInput, void, AuthenticationError | GenericError> =>
  async ({ token }) => {
    const checkResult = await deps.sessionPort.check(token);
    if (checkResult.isErr()) {
      return err(checkResult.error);
    }
    const { metadata } = checkResult.value;

    const blacklistedResult = await deps.sessionBlacklistPort.isBlacklisted(
      metadata.id,
    );
    if (blacklistedResult.isErr()) {
      return err(blacklistedResult.error);
    }
    if (blacklistedResult.value) {
      // Already logged out: keep the original entry and succeed (idempotent).
      return ok(undefined);
    }

    const remainingSeconds =
      metadata.expiresAtSeconds - Math.floor(Date.now() / 1000);
    const ttl = PositiveIntegerSchema.safeParse(remainingSeconds);
    if (!ttl.success) {
      // NOTE: Token expired between verification and now: nothing left to revoke.
      return err(new AuthenticationError());
    }

    return deps.sessionBlacklistPort.blacklist(metadata.id, ttl.data);
  };
