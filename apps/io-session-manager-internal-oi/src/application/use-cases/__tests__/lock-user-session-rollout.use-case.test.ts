import {
  FiscalCodeSchema,
  GenericError,
} from "@pagopa/hexagonal-core";
import { UnlockCodeSchema } from "@pagopa/io-session-manager-core";
import { err, ok } from "neverthrow";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createClient } from "../../../generated/io-session-manager-internal/client/index.js";
import { makeLockUserSessionRolloutUseCase } from "../lock-user-session-rollout.use-case.js";
import type { LockUserSessionUseCase } from "../lock-user-session.use-case.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");
const unlockCode = UnlockCodeSchema.parse("012345678");
const lockUserSession = vi.fn<LockUserSessionUseCase>();
const legacyFetch = vi.fn<typeof fetch>();

const useCase = makeLockUserSessionRolloutUseCase({
  lockUserSessionUseCase: lockUserSession,
  sessionManagerInternalLegacyClient: createClient({
    baseUrl: "http://legacy.local",
    fetch: legacyFetch,
  }),
});

beforeEach(() => {
  vi.resetAllMocks();
  lockUserSession.mockResolvedValue(ok(undefined));
});

describe("makeLockUserSessionRolloutUseCase", () => {
  it("soft deletes on legacy before locking on the current service", async () => {
    legacyFetch.mockResolvedValue(new Response(null, { status: 204 }));

    const result = await useCase({ fiscalCode, unlockCode });

    expect(result).toEqual(ok(undefined));
    expect(legacyFetch).toHaveBeenCalledOnce();
    const [legacyRequest] = legacyFetch.mock.calls[0] as [Request];
    expect(legacyRequest.method).toBe("POST");
    expect(legacyRequest.url).toBe(
      `http://legacy.local/sessions/${fiscalCode}/soft-delete`,
    );
    expect(lockUserSession).toHaveBeenCalledExactlyOnceWith({
      fiscalCode,
      unlockCode,
    });
    expect(legacyFetch.mock.invocationCallOrder[0]).toBeLessThan(
      lockUserSession.mock.invocationCallOrder[0],
    );
  });

  it("does not lock on the current service when legacy soft-delete fails", async () => {
    legacyFetch.mockResolvedValue(new Response(null, { status: 500 }));

    const result = await useCase({ fiscalCode, unlockCode });

    expect(result.isErr() && result.error).toBeInstanceOf(GenericError);
    expect(lockUserSession).not.toHaveBeenCalled();
  });

  it("returns the current service error when locking fails", async () => {
    const lockError = new GenericError("lock failed");
    legacyFetch.mockResolvedValue(new Response(null, { status: 204 }));
    lockUserSession.mockResolvedValue(err(lockError));

    const result = await useCase({ fiscalCode, unlockCode });

    expect(result).toEqual(err(lockError));
  });
});
