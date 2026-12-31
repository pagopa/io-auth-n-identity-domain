import { AuthenticationError } from "@pagopa/hexagonal-core";
import { noopLogger } from "@pagopa/hexagonal-core/adapters/logger";
import type { Logger } from "@pagopa/hexagonal-core/domain/ports";
import fastify from "fastify";
import { err, ok } from "neverthrow";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  aBaseSession,
  aGenericError,
  aPlainSessionToken,
  aSessionId,
} from "../../../../__mocks__/session.mocks.js";
import type { LogoutUseCase } from "../../../../application/use-cases/logout.use-case.js";
import type { AuthenticationMiddleware } from "../../../../middlewares/authentication/index.js";
import { logoutRoute, mountLogoutHandler } from "../logout.handler.js";

describe("logout handler", () => {
  let server: ReturnType<typeof fastify>;
  const authenticate = vi.fn<AuthenticationMiddleware<"session">>();
  const logout = vi.fn<LogoutUseCase>();
  const scopedLogger = {
    ...noopLogger,
    trackException: vi.fn(),
    warn: vi.fn(),
  };
  const logger: Logger = {
    ...noopLogger,
    with: vi.fn(() => scopedLogger),
  };

  beforeEach(() => {
    authenticate.mockReset().mockResolvedValue(
      ok({
        session: aBaseSession,
        sessionId: aSessionId,
        sessionToken: aPlainSessionToken,
      }),
    );
    logout.mockReset().mockResolvedValue(ok(undefined));
    scopedLogger.trackException.mockReset();
    scopedLogger.warn.mockReset();
    server = fastify();
    mountLogoutHandler({
      middlewares: [authenticate],
      useCase: logout,
      logger,
    })(server);
  });

  afterEach(async () => {
    await server.close();
  });

  it("passes the authenticated session to the use case and returns success", async () => {
    const response = await server.inject({
      method: "POST",
      url: logoutRoute.path,
    });

    expect(logout).toHaveBeenCalledExactlyOnceWith({
      session: aBaseSession,
      sessionToken: aPlainSessionToken,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ message: "ok" });
  });

  it("rejects unauthenticated requests without calling logout", async () => {
    authenticate.mockResolvedValueOnce(err(new AuthenticationError()));

    const response = await server.inject({
      method: "POST",
      url: logoutRoute.path,
    });

    expect(response.statusCode).toBe(401);
    expect(logout).not.toHaveBeenCalled();
  });

  it("returns an internal error when logout fails", async () => {
    logout.mockResolvedValueOnce(err(aGenericError));

    const response = await server.inject({
      method: "POST",
      url: logoutRoute.path,
    });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toMatchObject({ status: 500 });
    expect(scopedLogger.trackException).toHaveBeenCalledWith(
      expect.objectContaining({
        error: aGenericError,
        properties: expect.objectContaining({ errorKind: aGenericError.kind }),
      }),
    );
    expect(logger.with).toHaveBeenCalledWith({ stage: "use-case" });
  });

  it("logs client errors as warnings", async () => {
    const error = new AuthenticationError();
    logout.mockResolvedValueOnce(err(error));

    const response = await server.inject({
      method: "POST",
      url: logoutRoute.path,
    });

    expect(response.statusCode).toBe(401);
    expect(scopedLogger.warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ errorKind: error.kind }),
    );
    expect(scopedLogger.trackException).not.toHaveBeenCalled();
    expect(logger.with).toHaveBeenCalledWith({ stage: "use-case" });
  });

  it("logs thrown use-case exceptions without changing the response", async () => {
    const error = new Error("unexpected failure");
    logout.mockRejectedValueOnce(error);

    const response = await server.inject({
      method: "POST",
      url: logoutRoute.path,
    });

    expect(response.statusCode).toBe(500);
    expect(scopedLogger.trackException).toHaveBeenCalledWith(
      expect.objectContaining({
        error,
      }),
    );
    expect(logger.with).toHaveBeenCalledWith({ stage: "use-case" });
  });
});
