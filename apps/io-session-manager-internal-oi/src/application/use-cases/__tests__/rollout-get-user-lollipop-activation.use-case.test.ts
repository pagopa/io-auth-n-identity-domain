import {
  FiscalCodeSchema,
  GenericError,
  NotFoundError,
} from "@pagopa/hexagonal-core";
import { LollipopAssertionRefSchema } from "@pagopa/io-auth-n-identity-domain";
import type { LollipopActivationPort } from "@pagopa/io-auth-n-identity-session";
import { err, ok } from "neverthrow";
import { describe, expect, it, vi } from "vitest";

import { makeRolloutGetUserLollipopActivationUseCase } from "../rollout-get-user-lollipop-activation.use-case.js";

const fiscalCode = FiscalCodeSchema.parse("ISPXNB32R82Y766D");

describe("makeRolloutGetUserLollipopActivationUseCase", () => {
  it("looks up the activation by fiscal code and returns only its assertion reference", async () => {
    const assertionRef = LollipopAssertionRefSchema.parse(
      `sha256-${"a".repeat(43)}`,
    );
    const getByFiscalCode = vi
      .fn<LollipopActivationPort["getByFiscalCode"]>()
      .mockResolvedValue(
        ok({
          assertionRef,
          fiscalCode,
          expirationDate: new Date("2030-01-01T00:00:00.000Z"),
        }),
      );
    const useCase = makeRolloutGetUserLollipopActivationUseCase({
      lollipopActivationPort: { getByFiscalCode },
    });

    const result = await useCase({ fiscalCode });

    expect(getByFiscalCode).toHaveBeenCalledExactlyOnceWith(fiscalCode);
    expect(result).toEqual(ok({ assertionRef }));
  });

  it.each([
    [
      "not-found",
      new NotFoundError("LollipopActivation", "Activation not found"),
    ],
    ["storage", new GenericError("Cosmos unavailable")],
  ] as const)("propagates the %s error unchanged", async (_, error) => {
    const getByFiscalCode = vi
      .fn<LollipopActivationPort["getByFiscalCode"]>()
      .mockResolvedValue(err(error));
    const useCase = makeRolloutGetUserLollipopActivationUseCase({
      lollipopActivationPort: { getByFiscalCode },
    });

    const result = await useCase({ fiscalCode });

    expect(result.isErr() ? result.error : undefined).toBe(error);
  });
});
