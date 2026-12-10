import { FiscalCodeSchema, GenericError } from "@pagopa/hexagonal-core";
import { err, ok } from "neverthrow";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createClient } from "../../../generated/io-session-manager-internal/client/index.js";
import type { LogoutUserSessionUseCase } from "../logout-user-session.use-case.js";
import { makeLogoutUserSessionRolloutUseCase } from "../logout-user-session-rollout.use-case.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");

const logoutUserSession = vi.fn<LogoutUserSessionUseCase>();
const legacyFetch = vi.fn<typeof fetch>();

const useCase = makeLogoutUserSessionRolloutUseCase({
  logoutUserSessionUseCase: logoutUserSession,
  sessionManagerInternalLegacyClient: createClient({
    baseUrl: "http://legacy.local",
    fetch: legacyFetch,
  }),
});

const legacyOkResponse = () => new Response(null, { status: 204 });

beforeEach(() => {
  vi.resetAllMocks();
  logoutUserSession.mockResolvedValue(ok(undefined));
});

describe("makeLogoutUserSessionRolloutUseCase", () => {
  it("soft deletes on the legacy service before logging out on the current one", async () => {
    legacyFetch.mockResolvedValue(legacyOkResponse());

    const result = await useCase({ fiscalCode });

    expect(result).toEqual(ok(undefined));
    expect(legacyFetch).toHaveBeenCalledOnce();
    const [legacyRequest] = legacyFetch.mock.calls[0] as [Request];
    expect(legacyRequest.method).toBe("POST");
    expect(legacyRequest.url).toBe(
      `http://legacy.local/sessions/${fiscalCode}/soft-delete`,
    );
    expect(logoutUserSession).toHaveBeenCalledExactlyOnceWith({ fiscalCode });
    expect(legacyFetch.mock.invocationCallOrder[0]).toBeLessThan(
      logoutUserSession.mock.invocationCallOrder[0],
    );
  });

  it("returns the current service error when its logout fails", async () => {
    const logoutError = new GenericError("logout failed");
    legacyFetch.mockResolvedValue(legacyOkResponse());
    logoutUserSession.mockResolvedValue(err(logoutError));

    const result = await useCase({ fiscalCode });

    expect(result).toEqual(err(logoutError));
  });

  it("does not log out on the current service when legacy responds with a non-204 status", async () => {
    legacyFetch.mockResolvedValue(new Response(null, { status: 500 }));

    const result = await useCase({ fiscalCode });

    expect(result.isErr() && result.error).toBeInstanceOf(GenericError);
    expect(logoutUserSession).not.toHaveBeenCalled();
  });

  it("does not log out on the current service when the legacy call fails", async () => {
    legacyFetch.mockRejectedValue(new Error("network"));

    const result = await useCase({ fiscalCode });

    expect(result.isErr() && result.error).toBeInstanceOf(GenericError);
    expect(logoutUserSession).not.toHaveBeenCalled();
  });
});
