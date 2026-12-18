import {
  AuthenticationError,
  FiscalCode,
  GenericError,
  NonEmptyString,
} from "@pagopa/hexagonal-core";
import { err, ok } from "neverthrow";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VerifiedActiveSession } from "../../../domain/entitites/active-session.entity.js";
import { SessionBlacklistPort } from "../../../domain/ports/outbound/session-blacklist.port.js";
import { SessionPort } from "../../../domain/ports/outbound/session.port.js";
import { PositiveInteger } from "../../../domain/value-objects/positive-integer.vo.js";
import { makeLogoutUseCase } from "../logout.use-case.js";

const aToken = "a-token" as NonEmptyString;
const nowSeconds = 1_000_000;
const aVerifiedSession: VerifiedActiveSession = {
  metadata: {
    id: "a-jti" as NonEmptyString,
    expiresAtSeconds: (nowSeconds + 600) as PositiveInteger,
  },
  user: {
    name: "Mario" as NonEmptyString,
    family_name: "Rossi" as NonEmptyString,
    fiscal_number: "AAAAAA00A00A000A" as FiscalCode,
    spid_level: "https://www.spid.gov.it/SpidL2",
  },
};

const sessionPort = { create: vi.fn(), check: vi.fn() } satisfies SessionPort;
const sessionBlacklistPort = {
  blacklist: vi.fn(),
  isBlacklisted: vi.fn(),
} satisfies SessionBlacklistPort;

const logout = makeLogoutUseCase({ sessionPort, sessionBlacklistPort });

describe("logout use case", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(nowSeconds * 1000);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("blacklists the session for its remaining lifetime", async () => {
    sessionPort.check.mockResolvedValueOnce(ok(aVerifiedSession));
    sessionBlacklistPort.isBlacklisted.mockResolvedValueOnce(ok(false));
    sessionBlacklistPort.blacklist.mockResolvedValueOnce(ok(undefined));

    const result = await logout({ token: aToken });

    expect(result.isOk()).toBe(true);
    expect(sessionBlacklistPort.isBlacklisted).toHaveBeenCalledExactlyOnceWith(
      aVerifiedSession.metadata.id,
    );
    expect(sessionPort.check).toHaveBeenCalledExactlyOnceWith(aToken);
    expect(sessionBlacklistPort.blacklist).toHaveBeenCalledExactlyOnceWith(
      aVerifiedSession.metadata.id,
      600,
    );
  });

  it("returns the authentication error and does not blacklist for an invalid token", async () => {
    sessionPort.check.mockResolvedValueOnce(err(new AuthenticationError()));

    const result = await logout({ token: aToken });

    expect(result._unsafeUnwrapErr()).toBeInstanceOf(AuthenticationError);
    expect(sessionBlacklistPort.blacklist).not.toHaveBeenCalled();
  });

  it("succeeds without writing when the session is already blacklisted", async () => {
    sessionPort.check.mockResolvedValueOnce(ok(aVerifiedSession));
    sessionBlacklistPort.isBlacklisted.mockResolvedValueOnce(ok(true));

    const result = await logout({ token: aToken });

    expect(result.isOk()).toBe(true);
    expect(sessionBlacklistPort.blacklist).not.toHaveBeenCalled();
  });

  it("returns the error when the blacklist lookup fails", async () => {
    sessionPort.check.mockResolvedValueOnce(ok(aVerifiedSession));
    sessionBlacklistPort.isBlacklisted.mockResolvedValueOnce(
      err(new GenericError("error")),
    );

    const result = await logout({ token: aToken });

    expect(result._unsafeUnwrapErr()).toBeInstanceOf(GenericError);
    expect(sessionBlacklistPort.blacklist).not.toHaveBeenCalled();
  });

  it("returns an authentication error when no lifetime is left", async () => {
    sessionPort.check.mockResolvedValueOnce(
      ok({
        ...aVerifiedSession,
        metadata: {
          ...aVerifiedSession.metadata,
          expiresAtSeconds: nowSeconds as PositiveInteger,
        },
      }),
    );
    sessionBlacklistPort.isBlacklisted.mockResolvedValueOnce(ok(false));

    const result = await logout({ token: aToken });

    expect(result._unsafeUnwrapErr()).toBeInstanceOf(AuthenticationError);
    expect(sessionBlacklistPort.blacklist).not.toHaveBeenCalled();
  });

  it("returns the error when the blacklist fails", async () => {
    sessionPort.check.mockResolvedValueOnce(ok(aVerifiedSession));
    sessionBlacklistPort.isBlacklisted.mockResolvedValueOnce(ok(false));
    sessionBlacklistPort.blacklist.mockResolvedValueOnce(
      err(new GenericError("error")),
    );

    const result = await logout({ token: aToken });

    expect(result._unsafeUnwrapErr()).toBeInstanceOf(GenericError);
  });
});
