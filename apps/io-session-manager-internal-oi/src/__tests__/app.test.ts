import type { Logger } from "@pagopa/hexagonal-core/domain/ports";
import {
  FiscalCodeSchema,
  GenericError,
  NotFoundError,
} from "@pagopa/hexagonal-core";
import { LollipopAssertionRefSchema } from "@pagopa/io-auth-n-identity-domain";
import {
  LollipopActivationCosmosAdapter,
  SessionCosmosAdapter,
  SessionIdSchema,
} from "@pagopa/io-auth-n-identity-session";
import { FeatureFlagEnum } from "@pagopa/io-auth-n-identity-domain";
import type { PackageInfo } from "@pagopa/io-package-info";
import type { FastifyInstance } from "fastify";
import {
  AuthEventServiceBusAdapter,
  LockedProfilesDataTableAdapter,
  LollipopRevocationQueueAdapter,
  NotificationStorageQueueAdapter,
  TechnicalLockedProfilesDataTableAdapter,
} from "@pagopa/io-session-manager-core";
import { err, ok, okAsync } from "neverthrow";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mountHealthCheckHandler } from "../adapters/inbound/fastify/health-check.handler.js";
import { createApp } from "../app.js";
import { ConfigSchema } from "../domain/value-objects/configs/index.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");

vi.mock(
  "../adapters/inbound/fastify/health-check.handler.js",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("../adapters/inbound/fastify/health-check.handler.js")
      >();
    return {
      mountHealthCheckHandler: vi.fn(actual.mountHealthCheckHandler),
    };
  },
);

const config = ConfigSchema.parse({
  ALLOWED_API_KEYS: "primary-test-key,secondary-test-key",
  HOST: "0.0.0.0",
  PORT: "8080",
  NODE_ENV: "development",
  PLATFORM_PROXY_API_URL: "http://localhost:3009",
  PLATFORM_PROXY_API_BASE_PATH: "/api/platform-internal/v1",
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL: "http://legacy-session-manager:7071",
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_KEY: "local-functions-key",
  FF_SM_PT4_ROLLOUT: FeatureFlagEnum.ALL,
  IO_SESSION_MANAGER_INTERNAL_OI_FF_ALLOWED_FISCAL_CODES:
    "ISPXNB32R82Y766D",
  AUTH_SESSIONS_TOPIC_NAME: "auth-sessions",
  SERVICE_BUS_CONNECTION_STRING:
    "Endpoint=sb://localhost/;SharedAccessKeyName=Root;SharedAccessKey=key",
  COSMOSDB_NAME: "io-auth-SM",
  COSMOSDB_CONNECTION_STRING:
    "AccountEndpoint=https://localhost:8081/;AccountKey=Zm9v;",
  COSMOSDB_SESSION_TOKEN_CONTAINER_NAME: "session-tokens",
  COSMOSDB_ACTIVE_SESSION_CONTAINER_NAME: "active-sessions",
  COSMOSDB_LOLLIPOP_ACTIVATION_CONTAINER_NAME: "lollipop-activations",
  LOLLIPOP_REVOCATION_QUEUE_NAME: "pubkeys-revoke",
  LOLLIPOP_REVOCATION_QUEUE_STORAGE_CONNECTION_STRING:
    "UseDevelopmentStorage=true",
  PUSH_NOTIFICATIONS_QUEUE_NAME: "push-notifications",
  PUSH_NOTIFICATIONS_STORAGE_CONNECTION_STRING: "UseDevelopmentStorage=true",
  TECHNICAL_LOCKED_PROFILES_TABLE_NAME: "technical-locked-profiles",
  TECHNICAL_LOCKED_PROFILES_STORAGE_CONNECTION_STRING:
    "UseDevelopmentStorage=true",
  LOCKED_PROFILES_TABLE_NAME: "locked-profiles",
  LOCKED_PROFILES_STORAGE_CONNECTION_STRING: "UseDevelopmentStorage=true",
});
const packageInfo: PackageInfo = {
  name: "io-session-manager-internal-oi",
  version: "0.0.0",
};

const logger = { trackEvent: vi.fn() } as unknown as Logger;
const createTestApp = (appConfig: typeof config = config) =>
  createApp(appConfig, packageInfo, logger);
const authorizationHeaders = { "x-functions-key": "primary-test-key" };
const rolloutActivationUrl = `/api/auth/v2/lollipop/${fiscalCode}/activation`;
const softDeleteUrl = `/api/auth/v2/sessions/${fiscalCode}/soft-delete`;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ active: false }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    ),
  );
  vi.spyOn(
    SessionCosmosAdapter.prototype,
    "findActiveSession",
  ).mockResolvedValue(
    err(new NotFoundError("ActiveSession", "ActiveSession not found")),
  );
  vi.spyOn(
    LockedProfilesDataTableAdapter.prototype,
    "isLocked",
  ).mockResolvedValue(ok(false));
});

describe("createApp", () => {
  it.each([
    ["GET", `/api/auth/v2/sessions/${fiscalCode}`],
    ["GET", `/api/auth/v2/sessions/${fiscalCode}/state`],
    ["GET", rolloutActivationUrl],
    ["POST", `/api/auth/v2/sessions/${fiscalCode}/lock`],
    ["DELETE", `/api/auth/v2/sessions/${fiscalCode}/lock`],
    ["POST", `/api/auth/v2/auth/${fiscalCode}/lock`],
    ["POST", `/api/auth/v2/auth/${fiscalCode}/release-lock`],
    ["POST", `/api/auth/v2/sessions/${fiscalCode}/logout`],
    ["POST", softDeleteUrl],
  ] as const)("protects %s %s", async (method, url) => {
    const { server } = await createTestApp();
    try {
      for (const headers of [{}, { "x-functions-key": "invalid-test-key" }]) {
        const response = await server.inject({ method, url, headers });

        expect(response.statusCode).toBe(403);
        expect(response.headers["content-type"]).toContain(
          "application/problem+json",
        );
        expect(response.json()).toMatchObject({ status: 403 });
      }
    } finally {
      await server.close();
    }
  });

  it("returns only the assertion reference for a rollout activation lookup", async () => {
    const assertionRef = LollipopAssertionRefSchema.parse(
      `sha256-${"a".repeat(43)}`,
    );
    const lookup = vi
      .spyOn(LollipopActivationCosmosAdapter.prototype, "getByFiscalCode")
      .mockResolvedValue(
        ok({ assertionRef, fiscalCode, expirationDate: new Date() }),
      );
    const { server } = await createTestApp();
    try {
      const response = await server.inject({
        method: "GET",
        url: rolloutActivationUrl,
        headers: authorizationHeaders,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ assertionRef });
      expect(lookup).toHaveBeenCalledExactlyOnceWith(fiscalCode);
    } finally {
      await server.close();
    }
  });

  it.each([
    [new NotFoundError("LollipopActivation", "Activation not found"), 404],
    [new GenericError("Cosmos unavailable"), 500],
  ] as const)(
    "maps a rollout activation lookup error to %s (%i)",
    async (error, statusCode) => {
      vi.spyOn(
        LollipopActivationCosmosAdapter.prototype,
        "getByFiscalCode",
      ).mockResolvedValue(err(error));
      const { server } = await createTestApp();
      try {
        const response = await server.inject({
          method: "GET",
          url: rolloutActivationUrl,
          headers: authorizationHeaders,
        });

        expect(response.statusCode).toBe(statusCode);
      } finally {
        await server.close();
      }
    },
  );

  it("rejects an invalid fiscal code before looking up the activation", async () => {
    const lookup = vi.spyOn(
      LollipopActivationCosmosAdapter.prototype,
      "getByFiscalCode",
    );
    const { server } = await createTestApp();
    try {
      const response = await server.inject({
        method: "GET",
        url: "/api/auth/v2/lollipop/invalid/activation",
        headers: authorizationHeaders,
      });

      expect(response.statusCode).toBe(400);
      expect(lookup).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it.each(["primary-test-key", "secondary-test-key"])(
    "allows requests with configured key %s",
    async (key) => {
      const { server } = await createTestApp();
      try {
        const response = await server.inject({
          method: "GET",
          url: `/api/auth/v2/sessions/${fiscalCode}`,
          headers: { "X-Functions-Key": key },
        });

        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({ active: false });
      } finally {
        await server.close();
      }
    },
  );

  it("rejects repeated keys before validating the parsed request body", async () => {
    const { server } = await createTestApp();
    try {
      const response = await server.inject({
        method: "POST",
        url: `/api/auth/v2/auth/${fiscalCode}/lock`,
        headers: {
          "content-type": "application/json",
          "x-functions-key": ["primary-test-key", "secondary-test-key"],
        },
        payload: {},
      });

      expect(response.statusCode).toBe(403);
    } finally {
      await server.close();
    }
  });

  it("returns 400 for malformed JSON before running authorization", async () => {
    const { server } = await createTestApp();
    try {
      const response = await server.inject({
        method: "POST",
        url: `/api/auth/v2/auth/${fiscalCode}/lock`,
        headers: { "content-type": "application/json" },
        payload: "{",
      });

      expect(response.statusCode).toBe(400);
    } finally {
      await server.close();
    }
  });

  it("mounts liveness without checking outbound adapters", async () => {
    const { server } = await createTestApp();
    try {
      const response = await server.inject({
        method: "GET",
        url: "/api/auth/v2/health/liveness",
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual(packageInfo);
    } finally {
      await server.close();
    }
  });

  it.each([
    { queueResult: ok(undefined), statusCode: 200 },
    { queueResult: err(new GenericError("queue down")), statusCode: 500 },
  ])(
    "mounts readiness checking outbound adapters ($statusCode)",
    async ({ queueResult, statusCode }) => {
      for (const adapter of [
        LockedProfilesDataTableAdapter,
        TechnicalLockedProfilesDataTableAdapter,
        AuthEventServiceBusAdapter,
        SessionCosmosAdapter,
        LollipopActivationCosmosAdapter,
        NotificationStorageQueueAdapter,
      ]) {
        vi.spyOn(adapter.prototype, "healthcheck").mockResolvedValue(
          ok(undefined),
        );
      }
      vi.spyOn(
        LollipopRevocationQueueAdapter.prototype,
        "healthcheck",
      ).mockResolvedValue(queueResult);
      const { server } = await createTestApp();
      try {
        const response = await server.inject({
          method: "GET",
          url: "/api/auth/v2/health/readiness",
        });
        expect(response.statusCode).toBe(statusCode);
      } finally {
        await server.close();
      }
    },
  );

  it("mounts the technical lock routes and validates fiscal codes", async () => {
    const { server } = await createTestApp();
    try {
      const lockResponse = await server.inject({
        method: "POST",
        url: "/api/auth/v2/sessions/invalid/lock",
        headers: authorizationHeaders,
      });
      const unlockResponse = await server.inject({
        method: "DELETE",
        url: "/api/auth/v2/sessions/invalid/lock",
        headers: authorizationHeaders,
      });

      expect(lockResponse.statusCode).toBe(400);
      expect(unlockResponse.statusCode).toBe(400);
    } finally {
      await server.close();
    }
  });

  it("mounts the logout route and validates fiscal codes", async () => {
    const { server } = await createTestApp();
    try {
      const response = await server.inject({
        method: "POST",
        url: "/api/auth/v2/sessions/invalid/logout",
        headers: authorizationHeaders,
      });

      expect(response.statusCode).toBe(400);
    } finally {
      await server.close();
    }
  });

  it("soft-deletes the session and invalidates Lollipop data without publishing a logout event", async () => {
    vi.spyOn(
      LollipopActivationCosmosAdapter.prototype,
      "getByFiscalCode",
    ).mockResolvedValue(
      err(
        new NotFoundError("LollipopActivation", "Lollipop activation not found"),
      ),
    );
    const revokeActivation = vi
      .spyOn(LollipopActivationCosmosAdapter.prototype, "revokeByFiscalCode")
      .mockResolvedValue(ok(undefined));
    const invalidateSession = vi
      .spyOn(SessionCosmosAdapter.prototype, "invalidatePreviousSession")
      .mockResolvedValue(ok(undefined));
    const sendEvent = vi
      .spyOn(AuthEventServiceBusAdapter.prototype, "sendEvent")
      .mockReturnValue(okAsync(undefined));
    const { server } = await createTestApp();
    try {
      const response = await server.inject({
        method: "POST",
        url: softDeleteUrl,
        headers: authorizationHeaders,
      });

      expect(response.statusCode).toBe(200);
      expect(revokeActivation).toHaveBeenCalledExactlyOnceWith(fiscalCode);
      expect(invalidateSession).toHaveBeenCalledExactlyOnceWith(fiscalCode);
      expect(sendEvent).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it("returns only the active flag for a valid fiscal code", async () => {
    vi.mocked(
      SessionCosmosAdapter.prototype.findActiveSession,
    ).mockResolvedValue(
      ok({
        fiscalCode,
        loginType: "LV",
        sessionId: SessionIdSchema.parse("test-session-id"),
        createdAt: new Date("2025-01-01T00:00:00.000Z"),
        expirationDate: new Date(Date.now() + 60_000),
        _rid: "rid",
        _ts: 1,
        _self: "self",
        _etag: "etag",
      }),
    );
    const { server } = await createTestApp({
      ...config,
      FF_SM_PT4_ROLLOUT: FeatureFlagEnum.BETA,
    });
    try {
      const response = await server.inject({
        method: "GET",
        url: `/api/auth/v2/sessions/${fiscalCode}`,
        headers: authorizationHeaders,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ active: true });
    } finally {
      await server.close();
    }
  });

  it("returns active false when there is no session", async () => {
    const { server } = await createTestApp({
      ...config,
      FF_SM_PT4_ROLLOUT: FeatureFlagEnum.BETA,
    });
    try {
      const response = await server.inject({
        method: "GET",
        url: `/api/auth/v2/sessions/${fiscalCode}`,
        headers: authorizationHeaders,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ active: false });
    } finally {
      await server.close();
    }
  });

  it("returns the complete session state for a valid fiscal code", async () => {
    vi.mocked(
      SessionCosmosAdapter.prototype.findActiveSession,
    ).mockResolvedValue(
      ok({
        fiscalCode,
        loginType: "LV",
        sessionId: SessionIdSchema.parse("test-session-id"),
        createdAt: new Date("2025-01-01T00:00:00.000Z"),
        expirationDate: new Date(Date.now() + 60_000),
        _rid: "rid",
        _ts: 1,
        _self: "self",
        _etag: "etag",
      }),
    );
    vi.mocked(
      LockedProfilesDataTableAdapter.prototype.isLocked,
    ).mockResolvedValue(ok(true));
    const { server } = await createTestApp({
      ...config,
      FF_SM_PT4_ROLLOUT: FeatureFlagEnum.BETA,
    });
    try {
      const response = await server.inject({
        method: "GET",
        url: `/api/auth/v2/sessions/${fiscalCode}/state`,
        headers: authorizationHeaders,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        access_enabled: false,
        session_info: {
          active: true,
          expiration_date: expect.any(String),
          type: "LV",
        },
      });
    } finally {
      await server.close();
    }
  });

  it("returns 400 for an invalid fiscal code", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { server } = await createTestApp();
    try {
      const response = await server.inject({
        method: "GET",
        url: "/api/auth/v2/sessions/invalid",
        headers: authorizationHeaders,
      });

      expect(response.statusCode).toBe(400);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it.each([
    {
      method: "GET",
      path: `/api/auth/v2/sessions/AAAAAA00A00A000A`,
      legacyPath: "/sessions/AAAAAA00A00A000A",
    },
    {
      method: "GET",
      path: `/api/auth/v2/sessions/AAAAAA00A00A000A/state`,
      legacyPath: "/sessions/AAAAAA00A00A000A/state",
    },
    {
      method: "POST",
      path: `/api/auth/v2/sessions/AAAAAA00A00A000A/lock`,
      legacyPath: "/sessions/AAAAAA00A00A000A/lock",
    },
    {
      method: "DELETE",
      path: `/api/auth/v2/sessions/AAAAAA00A00A000A/lock`,
      legacyPath: "/sessions/AAAAAA00A00A000A/lock",
    },
    {
      method: "POST",
      path: `/api/auth/v2/sessions/AAAAAA00A00A000A/logout`,
      legacyPath: "/sessions/AAAAAA00A00A000A/logout",
    },
  ] as const)(
    "forwards a non-whitelisted $method request to the legacy service",
    async ({ method, path, legacyPath }) => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ detail: "legacy error" }), {
          status: 418,
          headers: { "content-type": "application/problem+json" },
        }),
      );
      vi.stubGlobal("fetch", fetchMock);
      const { server } = await createTestApp({
        ...config,
        FF_SM_PT4_ROLLOUT: FeatureFlagEnum.BETA,
      });
      try {
        const response = await server.inject({
          method,
          url: path,
          headers: authorizationHeaders,
        });

        expect(fetchMock).toHaveBeenCalledExactlyOnceWith(expect.any(Request));
        const legacyRequest = fetchMock.mock.calls[0]?.[0];
        if (!(legacyRequest instanceof Request)) {
          throw new Error("Expected the legacy SDK to call fetch with a Request");
        }
        expect(legacyRequest.url).toBe(
          new URL(legacyPath, "http://legacy-session-manager:7071").href,
        );
        expect(legacyRequest.method).toBe(method);
        expect(legacyRequest.headers.get("x-functions-key")).toBe(
          "local-functions-key",
        );
        expect(response.statusCode).toBe(418);
        expect(response.json()).toEqual({ detail: "legacy error" });
      } finally {
        await server.close();
      }
    },
  );

  it("serves whitelisted fiscal codes from the new service", async () => {
    vi.mocked(
      SessionCosmosAdapter.prototype.findActiveSession,
    ).mockResolvedValue(
      ok({
        fiscalCode,
        loginType: "LV",
        sessionId: SessionIdSchema.parse("test-session-id"),
        createdAt: new Date("2025-01-01T00:00:00.000Z"),
        expirationDate: new Date(Date.now() + 60_000),
        _rid: "rid",
        _ts: 1,
        _self: "self",
        _etag: "etag",
      }),
    );
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ active: false }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { server } = await createTestApp({
      ...config,
      FF_SM_PT4_ROLLOUT: FeatureFlagEnum.BETA,
    });
    try {
      const response = await server.inject({
        method: "GET",
        url: `/api/auth/v2/sessions/${fiscalCode}`,
        headers: authorizationHeaders,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ active: true });
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  });

  it("returns a bad gateway when the legacy service request fails", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error("timeout"), { name: "TimeoutError" }));
    vi.stubGlobal("fetch", fetchMock);
    const { server } = await createTestApp({
      ...config,
      FF_SM_PT4_ROLLOUT: FeatureFlagEnum.BETA,
    });
    try {
      const response = await server.inject({
        method: "GET",
        url: "/api/auth/v2/sessions/AAAAAA00A00A000A",
        headers: authorizationHeaders,
      });

      expect(response.statusCode).toBe(502);
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally {
      await server.close();
    }
  });

  it("returns 404 when the fiscal code is missing", async () => {
    const { server } = await createTestApp();
    try {
      const response = await server.inject({
        method: "GET",
        url: "/api/auth/v2/sessions",
      });

      expect(response.statusCode).toBe(404);
    } finally {
      await server.close();
    }
  });

  it("returns 500 when reading the session fails", async () => {
    vi.mocked(
      SessionCosmosAdapter.prototype.findActiveSession,
    ).mockResolvedValue(err(new GenericError("Cosmos unavailable")));
    const { server } = await createTestApp();
    try {
      const response = await server.inject({
        method: "GET",
        url: `/api/auth/v2/sessions/${fiscalCode}`,
        headers: authorizationHeaders,
      });

      expect(response.statusCode).toBe(500);
    } finally {
      await server.close();
    }
  });

  it("allows repeated shutdown without repeating close hooks", async () => {
    const { server } = await createTestApp();
    const onClose = vi.fn().mockResolvedValue(undefined);
    server.addHook("onClose", () => onClose());

    await server.ready();
    await Promise.all([server.close(), server.close()]);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes the server on startup failure and preserves the original error", async () => {
    const startupError = new Error("Failed to mount health checks");
    const captured: { server?: FastifyInstance } = {};
    const onClose = vi.fn().mockResolvedValue(undefined);
    vi.mocked(mountHealthCheckHandler).mockImplementationOnce(
      () => (server) => {
        captured.server = server;
        vi.spyOn(server, "close");
        server.addHook("onClose", () => onClose());
        throw startupError;
      },
    );

    await expect(createTestApp()).rejects.toBe(startupError);

    expect(captured.server?.close).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("logs server cleanup errors without masking the startup failure", async () => {
    const startupError = new Error("Failed to mount health checks");
    const cleanupError = new Error("Failed to close server");
    const captured: { server?: FastifyInstance } = {};
    vi.mocked(mountHealthCheckHandler).mockImplementationOnce(
      () => (server) => {
        captured.server = server;
        vi.spyOn(server.log, "warn");
        vi.spyOn(server, "close").mockRejectedValueOnce(cleanupError);
        throw startupError;
      },
    );

    try {
      await expect(createTestApp()).rejects.toBe(startupError);
      expect(captured.server?.log.warn).toHaveBeenCalledWith(
        { err: cleanupError },
        "Failed to clean up Fastify server",
      );
    } finally {
      await captured.server?.close();
    }
  });

  it("stops waiting for server cleanup after two seconds", async () => {
    vi.useFakeTimers();
    const startupError = new Error("Failed to mount health checks");
    const captured: { server?: FastifyInstance } = {};
    let finishClose: (() => void) | undefined;
    vi.mocked(mountHealthCheckHandler).mockImplementationOnce(
      () => (server) => {
        captured.server = server;
        vi.spyOn(server.log, "warn");
        server.addHook(
          "onClose",
          () =>
            new Promise<void>((resolve) => {
              finishClose = resolve;
            }),
        );
        throw startupError;
      },
    );

    try {
      const outcome = createTestApp().then(
        () => undefined,
        (error: unknown) => error,
      );
      await vi.advanceTimersByTimeAsync(1999);
      expect(captured.server?.log.warn).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await expect(outcome).resolves.toBe(startupError);
      expect(captured.server?.log.warn).toHaveBeenCalledWith(
        {
          err: expect.objectContaining({
            message: "Cleanup timed out for Fastify server",
          }),
        },
        "Failed to clean up Fastify server",
      );
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
      finishClose?.();
      await captured.server?.close();
    }
  });
});
