import { FiscalCodeSchema, GenericError } from "@pagopa/hexagonal-core";
import type { InvalidatePreviousUserStateUseCase } from "@pagopa/io-session-manager-core";
import { err, ok, errAsync, okAsync } from "neverthrow";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { InvalidateSessionTokenCacheUseCase } from "../invalidate-session-token-cache.js";
import type { SendLogoutEventUseCase } from "../send-logout-event.js";
import { makeLogoutUserSessionUseCase } from "../logout-user-session.use-case.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");
const sendEvent = vi.fn<SendLogoutEventUseCase>();
const invalidatePreviousUserState = vi.fn<InvalidatePreviousUserStateUseCase>();
const invalidateSessionTokenCache = vi.fn<InvalidateSessionTokenCacheUseCase>();
const logoutUserSession = makeLogoutUserSessionUseCase({
  invalidateSessionTokenCacheUseCase: invalidateSessionTokenCache,
  sendLogoutEventUseCase: sendEvent,
  invalidatePreviousUserStateUseCase: invalidatePreviousUserState,
});

let callOrder: string[];

beforeEach(() => {
  callOrder = [];
  invalidateSessionTokenCache.mockReset().mockImplementation(async () => {
    callOrder.push("cache");
    return ok(undefined);
  });
  invalidatePreviousUserState.mockReset().mockImplementation(async () => {
    callOrder.push("state");
    return ok(undefined);
  });
  sendEvent.mockReset().mockImplementation(() => {
    callOrder.push("event");
    return okAsync(undefined);
  });
});

describe("makeLogoutUserSessionUseCase", () => {
  it("invalidates the token cache and user state before publishing a web logout event", async () => {
    const result = await logoutUserSession({ fiscalCode });

    expect(result).toEqual(ok(undefined));
    expect(invalidateSessionTokenCache).toHaveBeenCalledExactlyOnceWith(
      fiscalCode,
    );
    expect(invalidatePreviousUserState).toHaveBeenCalledExactlyOnceWith(
      fiscalCode,
    );
    expect(sendEvent).toHaveBeenCalledExactlyOnceWith({
      eventType: "logout",
      fiscalCode,
      scenario: "web",
      ts: expect.any(Date),
    });
    expect(callOrder).toEqual(["cache", "state", "event"]);
  });

  it("stops when the session token cache invalidation fails", async () => {
    const cacheError = new GenericError("cache down");
    invalidateSessionTokenCache.mockResolvedValueOnce(err(cacheError));

    expect(await logoutUserSession({ fiscalCode })).toEqual(err(cacheError));
    expect(invalidatePreviousUserState).not.toHaveBeenCalled();
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it("does not publish the logout event when state invalidation fails", async () => {
    const invalidationError = new GenericError("invalidation failed");
    invalidatePreviousUserState.mockResolvedValueOnce(err(invalidationError));

    expect(await logoutUserSession({ fiscalCode })).toEqual(
      err(invalidationError),
    );
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it("returns an error when publishing the logout event fails", async () => {
    const eventError = new GenericError("event publishing failed");
    sendEvent.mockReturnValueOnce(errAsync(eventError));

    expect(await logoutUserSession({ fiscalCode })).toEqual(err(eventError));
  });
});
