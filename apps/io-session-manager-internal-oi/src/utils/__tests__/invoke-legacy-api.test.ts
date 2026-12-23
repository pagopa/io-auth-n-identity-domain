import { FiscalCodeSchema, GenericError } from "@pagopa/hexagonal-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createClient } from "../../generated/io-session-manager-internal/client/index.js";
import {
  lockUserSession,
  softDeleteUserSession,
  unlockUserSessionIdempotent,
} from "../../generated/io-session-manager-internal/index.js";
import {
  type FiscalCodePathParamLegacyOperation,
  invokeFiscalCodePathParamLegacyApi,
} from "../invoke-legacy-api.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");

const legacyFetch = vi.fn<typeof fetch>();

const legacyClient = createClient({
  baseUrl: "http://legacy.local",
  fetch: legacyFetch,
});

const legacyClientWithThrowOnError = createClient({
  baseUrl: "http://legacy.local",
  fetch: legacyFetch,
  throwOnError: true,
});

const operations: Array<{
  operation: FiscalCodePathParamLegacyOperation;
  readableName: string;
  method: string;
  endpoint: string;
  successStatus: number;
}> = [
  {
    operation: softDeleteUserSession,
    readableName: "soft delete",
    method: "POST",
    endpoint: `/sessions/${fiscalCode}/soft-delete`,
    successStatus: 204,
  },
  {
    operation: lockUserSession,
    readableName: "lock",
    method: "POST",
    endpoint: `/sessions/${fiscalCode}/lock`,
    successStatus: 200,
  },
  {
    operation: unlockUserSessionIdempotent,
    readableName: "unlock",
    method: "DELETE",
    endpoint: `/sessions/${fiscalCode}/lock-idempotent`,
    successStatus: 200,
  },
];

beforeEach(() => {
  vi.resetAllMocks();
});

describe("invokeFiscalCodePathParamLegacyApi", () => {
  it.each(operations)(
    "invokes the legacy $readableName API and accepts its success response",
    async ({ operation, method, endpoint, successStatus }) => {
      legacyFetch.mockResolvedValue(
        new Response(null, { status: successStatus }),
      );

      const result = await invokeFiscalCodePathParamLegacyApi(
        operation,
        fiscalCode,
        legacyClient,
      );

      expect(result.isOk()).toBe(true);
      expect(legacyFetch).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          method,
          url: new URL(endpoint, "http://legacy.local").href,
        }),
      );
    },
  );

  it.each(operations)(
    "includes the readable name for $readableName failures",
    async ({ operation, readableName }) => {
      legacyFetch.mockResolvedValue(new Response(null, { status: 500 }));

      const result = await invokeFiscalCodePathParamLegacyApi(
        operation,
        fiscalCode,
        legacyClient,
      );

      expect(result.isErr()).toBe(true);
      if (result.isErr()) {
        expect(result.error).toBeInstanceOf(GenericError);
        expect(result.error.message).toContain(`Cannot ${readableName}`);
      }
    },
  );

  it("returns an error when the legacy request fails without a response", async () => {
    legacyFetch.mockRejectedValue(new Error("network failure"));

    const result = await invokeFiscalCodePathParamLegacyApi(
      lockUserSession,
      fiscalCode,
      legacyClient,
    );

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.message).toContain("Cannot lock");
      expect(result.error.message).toContain("missing response");
    }
  });

  it("preserves the cause and readable operation name when the legacy client throws", async () => {
    const fetchError = new Error("network failure");
    legacyFetch.mockRejectedValue(fetchError);

    const result = await invokeFiscalCodePathParamLegacyApi(
      lockUserSession,
      fiscalCode,
      legacyClientWithThrowOnError,
    );

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error.message).toContain("Cannot lock");
      expect(result.error.message).toContain("unexpected error");
      expect(result.error.cause).toBe(fetchError);
    }
  });
});
