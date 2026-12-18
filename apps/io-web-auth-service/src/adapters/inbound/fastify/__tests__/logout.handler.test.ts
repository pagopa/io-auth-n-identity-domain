import { AuthenticationError, GenericError } from "@pagopa/hexagonal-core";
import fastify from "fastify";
import { err, ok } from "neverthrow";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  logoutContract,
  type LogoutHandlerDeps,
  mountLogoutHandler,
} from "../logout.handler.js";

describe("logout handler", () => {
  const logoutUseCase = vi.fn<LogoutHandlerDeps["logoutUseCase"]>();
  const server = fastify();
  mountLogoutHandler(server, { logoutUseCase });

  const inject = (payload: unknown) =>
    server.inject({
      method: "POST",
      url: logoutContract.path,
      payload: payload as object,
    });

  beforeEach(() => {
    logoutUseCase.mockReset();
  });

  it("maps the body token to the use case input and returns 204", async () => {
    logoutUseCase.mockResolvedValueOnce(ok(undefined));

    const response = await inject({ token: "a-token" });

    expect(logoutUseCase).toHaveBeenCalledExactlyOnceWith({
      token: "a-token",
    });
    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
  });

  it("returns 401 for an authentication error", async () => {
    logoutUseCase.mockResolvedValueOnce(err(new AuthenticationError()));

    const response = await inject({ token: "a-token" });

    expect(response.statusCode).toBe(401);
  });

  it("returns 500 for a generic error", async () => {
    logoutUseCase.mockResolvedValueOnce(err(new GenericError("boom")));

    const response = await inject({ token: "a-token" });

    expect(response.statusCode).toBe(500);
  });

  it("returns 400 when the token is missing", async () => {
    const response = await inject({});

    expect(response.statusCode).toBe(400);
    expect(logoutUseCase).not.toHaveBeenCalled();
  });
});
