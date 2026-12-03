import {
  ConflictError,
  FiscalCodeSchema,
  ForbiddenError,
  GenericError,
  NonEmptyStringSchema,
  NotFoundError,
} from "@pagopa/hexagonal-core";
import { ok } from "neverthrow";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LegacySessionManagerInternalPort } from "../../../domain/ports/outbound/legacy-session-manager-internal.port.js";
import { createIoSessionManagerInternalAdapter } from "../io-session-manager-internal.adapter.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");
const fetchMock = vi.fn<typeof fetch>();
let adapter: LegacySessionManagerInternalPort;

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  adapter = createIoSessionManagerInternalAdapter({
    baseUrl: new URL("https://legacy.example/api/v1"),
    apiKey: NonEmptyStringSchema.parse("test-key"),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createIoSessionManagerInternalAdapter", () => {
  const operations = [
    {
      name: "getSession",
      call: () => adapter.getSession(fiscalCode),
      method: "GET",
      path: `/sessions/${fiscalCode}`,
      status: 200,
      response: { active: true },
    },
    {
      name: "authLock",
      call: () => adapter.authLock(fiscalCode, { unlock_code: "123456789" }),
      method: "POST",
      path: `/auth/${fiscalCode}/lock`,
      body: { unlock_code: "123456789" },
      status: 204,
      response: undefined,
    },
    {
      name: "releaseAuthLock",
      call: () => adapter.releaseAuthLock(fiscalCode, {}),
      method: "POST",
      path: `/auth/${fiscalCode}/release-lock`,
      body: {},
      status: 204,
      response: undefined,
    },
    {
      name: "lockUserSession",
      call: () => adapter.lockUserSession(fiscalCode),
      method: "POST",
      path: `/sessions/${fiscalCode}/lock`,
      status: 200,
      response: { message: "ok" },
    },
    {
      name: "unlockUserSession",
      call: () => adapter.unlockUserSession(fiscalCode),
      method: "DELETE",
      path: `/sessions/${fiscalCode}/lock`,
      status: 200,
      response: { message: "ok" },
    },
    {
      name: "deleteUserSession",
      call: () => adapter.deleteUserSession(fiscalCode),
      method: "POST",
      path: `/sessions/${fiscalCode}/logout`,
      status: 200,
      response: { message: "ok" },
    },
    {
      name: "softDeleteUserSession",
      call: () => adapter.softDeleteUserSession(fiscalCode),
      method: "POST",
      path: `/sessions/${fiscalCode}/soft-delete`,
      status: 204,
      response: undefined,
    },
    {
      name: "getUserSessionState",
      call: () => adapter.getUserSessionState(fiscalCode),
      method: "GET",
      path: `/sessions/${fiscalCode}/state`,
      status: 200,
      response: {
        access_enabled: true,
        session_info: {
          active: true,
          expiration_date: "2026-12-02T17:00:00.000Z",
          type: "LV",
        },
      },
    },
    {
      name: "getUserLollipopActivation",
      call: () => adapter.getUserLollipopActivation(fiscalCode),
      method: "GET",
      path: `/lollipop/${fiscalCode}/activation`,
      status: 200,
      response: { assertion_ref: `sha256-${"a".repeat(43)}` },
    },
  ];

  it.each(operations)(
    "$name sends an authenticated request and returns its validated response",
    async ({ call, method, path, body, status, response }) => {
      fetchMock.mockResolvedValueOnce(
        status === 204
          ? new Response(null, { status })
          : Response.json(response, { status }),
      );

      expect(await call()).toEqual(ok(response));
      expect(fetchMock).toHaveBeenCalledOnce();
      const request = fetchMock.mock.calls[0]?.[0];
      expect(request).toBeInstanceOf(Request);
      if (!(request instanceof Request)) {
        throw new Error("Expected the generated client to send a Request");
      }
      expect(request.url).toBe(`https://legacy.example/api/v1${path}`);
      expect(request.method).toBe(method);
      expect(request.headers.get("X-Functions-Key")).toBe("test-key");
      if (body !== undefined) {
        expect(await request.json()).toEqual(body);
      }
    },
  );

  it.each([
    { status: 400, errorClass: GenericError },
    { status: 401, errorClass: GenericError },
    { status: 403, errorClass: ForbiddenError },
    { status: 404, errorClass: NotFoundError },
    { status: 409, errorClass: ConflictError },
    { status: 429, errorClass: GenericError },
    { status: 500, errorClass: GenericError },
    { status: 502, errorClass: GenericError },
  ])("returns an error for HTTP $status", async ({ status, errorClass }) => {
    fetchMock.mockResolvedValueOnce(Response.json({}, { status }));

    const result = await adapter.getSession(fiscalCode);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(errorClass);
    if (status !== 403) {
      expect(result._unsafeUnwrapErr().message).toContain(`HTTP ${status}`);
    }
  });

  it("returns an explicit error on network failure instead of rejecting", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));

    const result = await adapter.getSession(fiscalCode);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(GenericError);
    expect(result._unsafeUnwrapErr().message).toContain("fetch failed");
  });

  it.each([
    { call: () => adapter.getSession(fiscalCode), response: { active: "yes" } },
    {
      call: () => adapter.getUserLollipopActivation(fiscalCode),
      response: { assertion_ref: "invalid" },
    },
    {
      call: () => adapter.getUserSessionState(fiscalCode),
      response: {
        access_enabled: true,
        session_info: {
          active: true,
          expiration_date: "not-a-date",
          type: "LV",
        },
      },
    },
  ])("rejects malformed success bodies", async ({ call, response }) => {
    fetchMock.mockResolvedValueOnce(Response.json(response));

    const result = await call();

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr().message).toContain(
      "Invalid io-session-manager-internal",
    );
  });

  it("rejects unexpected successful HTTP statuses", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ active: true }, { status: 201 }));

    const result = await adapter.getSession(fiscalCode);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr().message).toContain("HTTP 201");
  });

  it("returns an error for malformed JSON", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("{invalid", {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const result = await adapter.getSession(fiscalCode);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(GenericError);
  });
});
