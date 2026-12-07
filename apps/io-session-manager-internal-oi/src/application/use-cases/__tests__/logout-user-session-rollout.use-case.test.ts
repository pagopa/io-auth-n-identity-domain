import {
  FiscalCodeSchema,
  GenericError,
  NotFoundError,
} from "@pagopa/hexagonal-core";
import type {
  LollipopActivationPort,
  SessionPort,
} from "@pagopa/io-auth-n-identity-session";
import type { InvalidatePreviousUserStateUseCase } from "@pagopa/io-session-manager-core";
import { err, ok } from "neverthrow";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createClient } from "../../../generated/io-session-manager-internal/client/index.js";
import type { LogoutUserSessionUseCase } from "../logout-user-session.use-case.js";
import { makeLogoutUserSessionRolloutUseCase } from "../logout-user-session-rollout.use-case.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");

const logoutUserSession = vi.fn<LogoutUserSessionUseCase>();
const invalidatePreviousUserState = vi.fn<InvalidatePreviousUserStateUseCase>();
const getActivation = vi.fn<LollipopActivationPort["getByFiscalCode"]>();
const findActiveSession = vi.fn<SessionPort["findActiveSession"]>();
const legacyFetch = vi.fn<typeof fetch>();

const useCase = makeLogoutUserSessionRolloutUseCase({
  logoutUserSessionUseCase: logoutUserSession,
  invalidatePreviousUserStateUseCase: invalidatePreviousUserState,
  lollipopActivationPort: { getByFiscalCode: getActivation },
  sessionPort: { findActiveSession },
  sessionManagerInternalLegacyClient: createClient({
    baseUrl: "http://legacy.local",
    fetch: legacyFetch,
  }),
});

beforeEach(() => {
  vi.resetAllMocks();
});

describe("makeLogoutUserSessionRolloutUseCase", () => {
  it("logs out on the current service when an active session exists", async () => {
    findActiveSession.mockResolvedValue(ok({} as never));
    logoutUserSession.mockResolvedValue(ok(undefined));

    const result = await useCase({ fiscalCode });

    expect(result).toEqual(ok(undefined));
    expect(logoutUserSession).toHaveBeenCalledExactlyOnceWith({ fiscalCode });
    expect(legacyFetch).not.toHaveBeenCalled();
  });

  describe("when no active session is found", () => {
    beforeEach(() => {
      invalidatePreviousUserState.mockResolvedValue(ok(undefined));
      getActivation.mockResolvedValue(ok({} as never));
      findActiveSession.mockResolvedValue(
        err(new NotFoundError("Session", "not found")),
      );
    });

    it("cleans up the local user state before calling the legacy service", async () => {
      legacyFetch.mockResolvedValue(
        new Response(JSON.stringify({ message: "ok" }), {
          headers: { "content-type": "application/json" },
          status: 200,
        }),
      );

      await useCase({ fiscalCode });

      expect(invalidatePreviousUserState).toHaveBeenCalledExactlyOnceWith(
        fiscalCode,
      );
      expect(
        invalidatePreviousUserState.mock.invocationCallOrder[0],
      ).toBeLessThan(legacyFetch.mock.invocationCallOrder[0]);
    });

    it("skips the cleanup when there is no previous lollipop activation", async () => {
      getActivation.mockResolvedValue(
        err(new NotFoundError("Activation", "x")),
      );
      legacyFetch.mockResolvedValue(
        new Response(JSON.stringify({ message: "ok" }), {
          headers: { "content-type": "application/json" },
          status: 200,
        }),
      );

      const result = await useCase({ fiscalCode });

      expect(result).toEqual(ok(undefined));
      expect(invalidatePreviousUserState).not.toHaveBeenCalled();
      expect(legacyFetch).toHaveBeenCalledOnce();
    });

    it("returns an error without calling legacy when the activation check fails", async () => {
      getActivation.mockResolvedValue(err(new GenericError("boom")));

      const result = await useCase({ fiscalCode });

      expect(result.isErr() && result.error).toBeInstanceOf(GenericError);
      expect(invalidatePreviousUserState).not.toHaveBeenCalled();
      expect(legacyFetch).not.toHaveBeenCalled();
    });

    it("returns the cleanup error without calling the legacy service", async () => {
      const cleanupError = new GenericError("cleanup failed");
      invalidatePreviousUserState.mockResolvedValue(err(cleanupError));

      const result = await useCase({ fiscalCode });

      expect(result).toEqual(err(cleanupError));
      expect(legacyFetch).not.toHaveBeenCalled();
      expect(logoutUserSession).not.toHaveBeenCalled();
    });

    it("logs out on the legacy service", async () => {
      legacyFetch.mockResolvedValue(
        new Response(JSON.stringify({ message: "ok" }), {
          headers: { "content-type": "application/json" },
          status: 200,
        }),
      );

      const result = await useCase({ fiscalCode });

      expect(result).toEqual(ok(undefined));
      expect(logoutUserSession).not.toHaveBeenCalled();
      expect(legacyFetch).toHaveBeenCalledOnce();
    });

    it("returns an error when the legacy service responds with a non-200 status", async () => {
      legacyFetch.mockResolvedValue(new Response(null, { status: 500 }));

      const result = await useCase({ fiscalCode });

      expect(result.isErr() && result.error).toBeInstanceOf(GenericError);
    });

    it("returns an error when the legacy call fails", async () => {
      legacyFetch.mockRejectedValue(new Error("network"));

      const result = await useCase({ fiscalCode });

      expect(result.isErr() && result.error).toBeInstanceOf(GenericError);
    });
  });

  it("returns an error without calling legacy when the session lookup fails", async () => {
    findActiveSession.mockResolvedValue(err(new GenericError("boom")));

    const result = await useCase({ fiscalCode });

    expect(result.isErr() && result.error).toBeInstanceOf(GenericError);
    expect(logoutUserSession).not.toHaveBeenCalled();
    expect(legacyFetch).not.toHaveBeenCalled();
  });
});
