import { FiscalCodeSchema, GenericError } from "@pagopa/hexagonal-core";
import fastify, { type FastifyInstance } from "fastify";
import { err, ok } from "neverthrow";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TechnicalUnlockUserSessionUseCase } from "../../../../application/use-cases/technical-unlock-user-session.use-case.js";
import { mountTechnicalUnlockUserSessionHandler } from "../technical-unlock-user-session.handler.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");
const useCase = vi.fn<TechnicalUnlockUserSessionUseCase>();
let server: FastifyInstance;

beforeEach(() => {
  useCase.mockReset().mockResolvedValue(ok(undefined));
  server = fastify();
  mountTechnicalUnlockUserSessionHandler(server, useCase, () =>
    Promise.resolve(ok({})),
  );
});

afterEach(async () => {
  await server.close();
});

describe("mountTechnicalUnlockUserSessionHandler", () => {
  it("unlocks a session for a valid fiscal code", async () => {
    const response = await server.inject({
      method: "DELETE",
      url: `/api/auth/v2/sessions/${fiscalCode}/lock`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ message: "ok" });
    expect(useCase).toHaveBeenCalledExactlyOnceWith({ fiscalCode });
  });

  it("rejects an invalid fiscal code", async () => {
    const response = await server.inject({
      method: "DELETE",
      url: "/api/auth/v2/sessions/invalid/lock",
    });

    expect(response.statusCode).toBe(400);
    expect(useCase).not.toHaveBeenCalled();
  });

  it("returns 500 when the use case fails", async () => {
    useCase.mockResolvedValueOnce(err(new GenericError("operation failed")));

    const response = await server.inject({
      method: "DELETE",
      url: `/api/auth/v2/sessions/${fiscalCode}/lock`,
    });

    expect(response.statusCode).toBe(500);
  });
});
