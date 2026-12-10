import { FiscalCodeSchema, GenericError } from "@pagopa/hexagonal-core";
import type { InvalidatePreviousUserStateUseCase } from "@pagopa/io-session-manager-core";
import { err, ok } from "neverthrow";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { InvalidateSessionTokenCacheUseCase } from "../invalidate-session-token-cache.js";
import { makeSoftDeleteUserSessionUseCase } from "../soft-delete-user-session.use-case.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");
const invalidateSessionTokenCache = vi.fn<InvalidateSessionTokenCacheUseCase>();
const invalidatePreviousUserState = vi.fn<InvalidatePreviousUserStateUseCase>();
const softDeleteUserSession = makeSoftDeleteUserSessionUseCase({
  invalidateSessionTokenCacheUseCase: invalidateSessionTokenCache,
  invalidatePreviousUserStateUseCase: invalidatePreviousUserState,
});

beforeEach(() => {
  invalidateSessionTokenCache.mockReset().mockResolvedValue(ok(undefined));
  invalidatePreviousUserState.mockReset().mockResolvedValue(ok(undefined));
});

describe("makeSoftDeleteUserSessionUseCase", () => {
  it("invalidates the session token cache before invalidating user state", async () => {
    expect(await softDeleteUserSession({ fiscalCode })).toEqual(ok(undefined));

    expect(invalidateSessionTokenCache).toHaveBeenCalledExactlyOnceWith(
      fiscalCode,
    );
    expect(invalidatePreviousUserState).toHaveBeenCalledExactlyOnceWith(
      fiscalCode,
    );
    expect(invalidateSessionTokenCache).toHaveBeenCalledBefore(
      invalidatePreviousUserState,
    );
  });

  it("returns the cache error without invalidating user state", async () => {
    const error = new GenericError("cache invalidation failed");
    invalidateSessionTokenCache.mockResolvedValueOnce(err(error));

    expect(await softDeleteUserSession({ fiscalCode })).toEqual(err(error));
    expect(invalidatePreviousUserState).not.toHaveBeenCalled();
  });

  it("returns the user state invalidation error", async () => {
    const error = new GenericError("user state invalidation failed");
    invalidatePreviousUserState.mockResolvedValueOnce(err(error));

    expect(await softDeleteUserSession({ fiscalCode })).toEqual(err(error));
  });
});
