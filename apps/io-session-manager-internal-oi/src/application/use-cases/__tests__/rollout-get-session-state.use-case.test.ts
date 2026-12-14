import {
  FiscalCodeSchema,
  GenericError,
} from "@pagopa/hexagonal-core";
import { ok } from "neverthrow";
import { describe, expect, it, vi } from "vitest";

import { createClient } from "../../../generated/io-session-manager-internal/client/client.gen.js";
import type { GetSessionStateUseCase } from "../get-session-state.use-case.js";
import { makeRolloutGetSessionStateUseCase } from "../rollout-get-session-state.use-case.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");

const createUseCase = (
  fetch: typeof globalThis.fetch,
  getSessionStateUseCase: GetSessionStateUseCase = vi
    .fn<GetSessionStateUseCase>()
    .mockResolvedValue(
      ok({
        access_enabled: false,
        session_info: { active: false },
      }),
    ),
) =>
  makeRolloutGetSessionStateUseCase({
    getSessionStateUseCase,
    sessionManagerInternalLegacyClient: createClient({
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
    const getSessionStateUseCase = vi
      .fn<GetSessionStateUseCase>()
      .mockResolvedValue(
        ok({
          access_enabled: true,
          session_info: {
            active: true,
            expiration_date: "2099-01-01T00:00:00.000Z",
            type: "LV",
          },
        }),
      );

    const result = await createUseCase(fetch, getSessionStateUseCase)({
      fiscalCode,
    });

    expect(result.isOk()).toBe(true);
    expect(getSessionStateUseCase).toHaveBeenCalledExactlyOnceWith({
      fiscalCode,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
