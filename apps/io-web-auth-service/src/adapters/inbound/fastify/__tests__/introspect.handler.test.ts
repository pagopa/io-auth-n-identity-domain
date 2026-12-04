import { AuthenticationError, GenericError } from "@pagopa/hexagonal-core";
import fastify from "fastify";
import { err, ok } from "neverthrow";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  introspectContract,
  type IntrospectHandlerDeps,
  mountIntrospectHandler,
} from "../introspect.handler.js";

describe("introspect handler", () => {
  const introspectionUseCase =
    vi.fn<IntrospectHandlerDeps["introspectionUseCase"]>();
  const server = fastify();
  mountIntrospectHandler(server, { introspectionUseCase });

  const inject = (payload: unknown) =>
    server.inject({
      method: "POST",
      url: introspectContract.path,
      payload: payload as object,
    });

  beforeEach(() => {
    introspectionUseCase.mockReset();
  });

  it("maps the body token to the use case input and returns the active response", async () => {
    introspectionUseCase.mockResolvedValueOnce(ok({ active: true }));

    const response = await inject({ token: "a-token" });

    expect(introspectionUseCase).toHaveBeenCalledExactlyOnceWith({
      token: "a-token",
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ active: true });
  });

  it("returns 401 with active=false for an authentication error", async () => {
    introspectionUseCase.mockResolvedValueOnce(err(new AuthenticationError()));

    const response = await inject({ token: "a-token" });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ status: 401, active: false });
  });

  it("returns 500 for a generic error", async () => {
    introspectionUseCase.mockResolvedValueOnce(err(new GenericError("boom")));

    const response = await inject({ token: "a-token" });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toMatchObject({ status: 500 });
  });

  it("returns 400 when the token is missing", async () => {
    const response = await inject({});

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ status: 400 });
    expect(introspectionUseCase).not.toHaveBeenCalled();
  });

  it("returns 400 when the token is an empty string", async () => {
    const response = await inject({ token: "" });

    expect(response.statusCode).toBe(400);
    expect(introspectionUseCase).not.toHaveBeenCalled();
  });
});
