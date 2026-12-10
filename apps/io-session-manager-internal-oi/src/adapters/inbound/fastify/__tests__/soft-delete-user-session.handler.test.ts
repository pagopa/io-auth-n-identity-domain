import { FiscalCodeSchema, GenericError } from "@pagopa/hexagonal-core";
import fastify, { type FastifyInstance } from "fastify";
import { err, ok } from "neverthrow";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SoftDeleteUserSessionUseCase } from "../../../../application/use-cases/soft-delete-user-session.use-case.js";
import { mountSoftDeleteUserSessionHandler } from "../soft-delete-user-session.handler.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");
const url = `/api/auth/v2/sessions/${fiscalCode}/soft-delete`;
const useCase = vi.fn<SoftDeleteUserSessionUseCase>();
let server: FastifyInstance;

beforeEach(() => {
  useCase.mockReset().mockResolvedValue(ok(undefined));
  server = fastify();
  mountSoftDeleteUserSessionHandler(server, useCase, () =>
    Promise.resolve(ok({})),
  );
});

afterEach(async () => {
  await server.close();
});

describe("mountSoftDeleteUserSessionHandler", () => {
  it("passes the fiscal code to the use case and returns 200", async () => {
    const response = await server.inject({ method: "POST", url });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ message: "ok" });
    expect(useCase).toHaveBeenCalledExactlyOnceWith({ fiscalCode });
  });

  it("returns 400 for an invalid fiscal code without calling the use case", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/api/auth/v2/sessions/invalid/soft-delete",
    });

    expect(response.statusCode).toBe(400);
    expect(useCase).not.toHaveBeenCalled();
  });

  it("returns a 500 problem response when the use case fails", async () => {
    useCase.mockResolvedValueOnce(err(new GenericError("operation failed")));

    const response = await server.inject({ method: "POST", url });

    expect(response.statusCode).toBe(500);
    expect(response.headers["content-type"]).toContain(
      "application/problem+json",
    );
    expect(response.json()).toMatchObject({ status: 500 });
  });
});
