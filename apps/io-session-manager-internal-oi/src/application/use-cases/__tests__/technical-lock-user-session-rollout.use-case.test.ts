import { FiscalCodeSchema, GenericError } from "@pagopa/hexagonal-core";
import { err, ok } from "neverthrow";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createClient } from "../../../generated/io-session-manager-internal/client/index.js";
import type { TechnicalLockUserSessionUseCase } from "../technical-lock-user-session.use-case.js";
import { makeTechnicalLockUserSessionRolloutUseCase } from "../technical-lock-user-session-rollout.use-case.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");

const technicalLockUserSession = vi.fn<TechnicalLockUserSessionUseCase>();
const legacyFetch = vi.fn<typeof fetch>();

const useCase = makeTechnicalLockUserSessionRolloutUseCase({
  technicalLockUserSessionUseCase: technicalLockUserSession,
  sessionManagerInternalLegacyClient: createClient({
    baseUrl: "http://legacy.local",
    fetch: legacyFetch,
  }),
});

beforeEach(() => {
  vi.resetAllMocks();
  technicalLockUserSession.mockResolvedValue(ok(undefined));
});

describe("makeTechnicalLockUserSessionRolloutUseCase", () => {
  it("locks on legacy before locking on the current service", async () => {
    legacyFetch.mockResolvedValue(new Response(null, { status: 200 }));

    const result = await useCase({ fiscalCode });

    expect(result).toEqual(ok(undefined));
    expect(legacyFetch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        method: "POST",
        url: `http://legacy.local/sessions/${fiscalCode}/lock`,
      }),
    );
    expect(technicalLockUserSession).toHaveBeenCalledExactlyOnceWith({
      fiscalCode,
    });
    // Ensure the legacy lock happens before the current service lock
    expect(legacyFetch.mock.invocationCallOrder[0]).toBeLessThan(
      technicalLockUserSession.mock.invocationCallOrder[0],
    );
  });

  it("does not lock on the current service when the legacy lock fails", async () => {
    legacyFetch.mockResolvedValue(new Response(null, { status: 500 }));

    const result = await useCase({ fiscalCode });

    expect(result.isErr() && result.error).toBeInstanceOf(GenericError);
    expect(technicalLockUserSession).not.toHaveBeenCalled();
  });

  it("returns the current service error when its lock fails", async () => {
    const lockError = new GenericError("lock failed");
    legacyFetch.mockResolvedValue(new Response(null, { status: 200 }));
    technicalLockUserSession.mockResolvedValue(err(lockError));

    const result = await useCase({ fiscalCode });

    expect(result).toEqual(err(lockError));
  });
});
