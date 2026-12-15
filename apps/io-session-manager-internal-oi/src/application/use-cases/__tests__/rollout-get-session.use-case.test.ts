import { FiscalCodeSchema, GenericError } from "@pagopa/hexagonal-core";
import { err, ok } from "neverthrow";
import { describe, expect, it, vi } from "vitest";

import { createClient } from "../../../generated/io-session-manager-internal/client/client.gen.js";
import type { GetSessionUseCase } from "../get-session.use-case.js";
import { makeRolloutGetSessionUseCase } from "../rollout-get-session.use-case.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");

const createUseCase = (
  fetch: typeof globalThis.fetch,
  getSessionUseCase: GetSessionUseCase = vi
    .fn<GetSessionUseCase>()
    .mockResolvedValue(ok({ active: false })),
) =>
  makeRolloutGetSessionUseCase({
    getSessionUseCase,
    sessionManagerInternalLegacyClient: createClient({
      baseUrl: "https://legacy.test",
      fetch,
    }),
  });

describe("makeRolloutGetSessionUseCase", () => {
  it("returns the legacy session when the internal service has no active session", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      new Response(JSON.stringify({ active: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const result = await createUseCase(fetch)({ fiscalCode });
    expect(result).toEqual(ok({ active: true }));
    expect(fetch).toHaveBeenCalledOnce();
    const request = fetch.mock.calls[0]?.[0];
    expect(request).toBeInstanceOf(Request);
    if (request instanceof Request) {
      expect(request.url).toBe(`https://legacy.test/sessions/${fiscalCode}`);
    }
  });

  it("returns the internal active session without calling legacy", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const getSessionUseCase = vi
      .fn<GetSessionUseCase>()
      .mockResolvedValue(ok({ active: true }));

    const result = await createUseCase(fetch, getSessionUseCase)({ fiscalCode });

    expect(result).toEqual(ok({ active: true }));
    expect(getSessionUseCase).toHaveBeenCalledExactlyOnceWith({ fiscalCode });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns the internal technical error without calling legacy", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const internalError = new GenericError("Cosmos unavailable");
    const getSessionUseCase = vi
      .fn<GetSessionUseCase>()
      .mockResolvedValue(err(internalError));

    const result = await createUseCase(fetch, getSessionUseCase)({ fiscalCode });

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error).toBe(internalError);
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns a GenericError with the legacy error as cause", async () => {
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
      expect(result.error.message).toContain(
        "Failed to retrieve user session from legacy",
      );
      expect(result.error.cause).toEqual(legacyError);
    }
  });

});
