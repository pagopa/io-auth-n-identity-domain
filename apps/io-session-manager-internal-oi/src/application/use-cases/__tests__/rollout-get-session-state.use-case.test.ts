import {
  FiscalCodeSchema,
  GenericError,
  NotFoundError,
} from "@pagopa/hexagonal-core";
import type { SessionPort } from "@pagopa/io-auth-n-identity-session";
import type { LockedProfilesPort } from "@pagopa/io-session-manager-core";
import { err, ok } from "neverthrow";
import { describe, expect, it, vi } from "vitest";

import { createClient } from "../../../generated/io-session-manager-internal/client/client.gen.js";
import { makeRolloutGetSessionStateUseCase } from "../rollout-get-session-state.use-case.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");

const createUseCase = (
  fetch: typeof globalThis.fetch,
  findActiveSession: SessionPort["findActiveSession"] = vi
    .fn<SessionPort["findActiveSession"]>()
    .mockResolvedValue(
      err(new NotFoundError("ActiveSession", "ActiveSession not found")),
    ),
) =>
  makeRolloutGetSessionStateUseCase({
    getSessionStateDeps: {
      sessionPort: { findActiveSession },
      lockedProfilesPort: {
        isLocked: vi.fn<LockedProfilesPort["isLocked"]>().mockResolvedValue(ok(false)),
      },
    },
    client: createClient({
      baseUrl: "https://legacy.test",
      fetch,
    }),
  });

describe("makeRolloutGetSessionStateUseCase", () => {
  it("returns the legacy session state when the internal service has no active session", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          access_enabled: false,
          session_info: {
            active: true,
            expiration_date: "2025-01-03T00:00:00.000Z",
            type: "LV",
          },
        }),
        {
          status: 200,
          headers: { "content-type": "application/json" },
        },
      ),
    );

    const result = await createUseCase(fetch)({ fiscalCode });

    expect(result).toEqual(
      ok({
        access_enabled: false,
        session_info: {
          active: true,
          expiration_date: "2025-01-03T00:00:00.000Z",
          type: "LV",
        },
      }),
    );
    expect(fetch).toHaveBeenCalledOnce();
    const request = fetch.mock.calls[0]?.[0];
    expect(request).toBeInstanceOf(Request);
    if (request instanceof Request) {
      expect(request.url).toBe(
        `https://legacy.test/sessions/${fiscalCode}/state`,
      );
    }
  });

  it("returns the legacy error as the cause when the request fails", async () => {
    const legacyError = {
      title: "Internal Server Error",
      status: 500,
    };
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      new Response(JSON.stringify(legacyError), {
        status: 500,
        headers: { "content-type": "application/problem+json" },
      }),
    );

    const result = await createUseCase(fetch)({ fiscalCode });

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error).toBeInstanceOf(GenericError);
      expect(result.error.cause).toEqual(legacyError);
    }
  });

  it("does not call legacy when the internal service returns an active session", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const findActiveSession = vi
      .fn<SessionPort["findActiveSession"]>()
      .mockResolvedValue(
        ok({
          fiscalCode,
          loginType: "LV",
          sessionId: "01J5M8K2W3R7A6B9C0D1E2F3G4",
          createdAt: new Date("2025-01-01T00:00:00.000Z"),
          expirationDate: new Date("2099-01-01T00:00:00.000Z"),
        }),
      );

    const result = await createUseCase(fetch, findActiveSession)({
      fiscalCode,
    });

    expect(result.isOk()).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
});
