import { FiscalCodeSchema, GenericError } from "@pagopa/hexagonal-core";
import { err, ok } from "neverthrow";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createClient } from "../../../generated/io-session-manager-internal/client/index.js";
import { makeTechnicalUnlockUserSessionRolloutUseCase } from "../technical-unlock-user-session-rollout.use-case.js";
import type { TechnicalUnlockUserSessionUseCase } from "../technical-unlock-user-session.use-case.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");

const technicalUnlockUserSession = vi.fn<TechnicalUnlockUserSessionUseCase>();
const legacyFetch = vi.fn<typeof fetch>();

const useCase = makeTechnicalUnlockUserSessionRolloutUseCase({
  technicalUnlockUserSessionUseCase: technicalUnlockUserSession,
  sessionManagerInternalLegacyClient: createClient({
    baseUrl: "http://legacy.local",
    fetch: legacyFetch,
  }),
});

beforeEach(() => {
  vi.resetAllMocks();
  technicalUnlockUserSession.mockResolvedValue(ok(undefined));
});

describe("makeTechnicalUnlockUserSessionRolloutUseCase", () => {
  it("unlocks on legacy before unlocking on the current service", async () => {
    legacyFetch.mockResolvedValue(new Response(null, { status: 200 }));

    const result = await useCase({ fiscalCode });

    expect(result).toEqual(ok(undefined));
    expect(legacyFetch).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        method: "DELETE",
        url: `http://legacy.local/sessions/${fiscalCode}/lock-idempotent`,
      }),
    );
    expect(technicalUnlockUserSession).toHaveBeenCalledExactlyOnceWith({
      fiscalCode,
    });
    // Ensure the legacy unlock happens before the current service unlock
    expect(legacyFetch.mock.invocationCallOrder[0]).toBeLessThan(
      technicalUnlockUserSession.mock.invocationCallOrder[0],
    );
  });

  it("does not unlock on the current service when the legacy unlock fails", async () => {
    legacyFetch.mockResolvedValue(new Response(null, { status: 500 }));

    const result = await useCase({ fiscalCode });

    expect(result.isErr() && result.error).toBeInstanceOf(GenericError);
    expect(technicalUnlockUserSession).not.toHaveBeenCalled();
  });

  it("returns the current service error when its unlock fails", async () => {
    const unlockError = new GenericError("unlock failed");
    legacyFetch.mockResolvedValue(new Response(null, { status: 200 }));
    technicalUnlockUserSession.mockResolvedValue(err(unlockError));

    const result = await useCase({ fiscalCode });

    expect(result).toEqual(err(unlockError));
  });
});
