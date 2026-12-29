import { right } from "fp-ts/lib/Either";
import { describe, expect, it } from "vitest";

import { aFiscalCode } from "../../functions/__mocks__/mocks";
import { FiscalCodeHeaderMiddleware } from "../middleware";

type Request = Parameters<typeof FiscalCodeHeaderMiddleware>[0];
type MockRequest = Pick<Request, "headers"> & Partial<Pick<Request, "params">>;

const runMiddleware = (request: MockRequest) =>
  FiscalCodeHeaderMiddleware(request as Request);

describe("FiscalCodeHeaderMiddleware", () => {
  it("reads the fiscal code from x-pagopa-user-id", async () => {
    const result = await runMiddleware({
      headers: { "x-pagopa-user-id": aFiscalCode },
    });

    expect(result).toEqual(right(aFiscalCode));
  });

  it("does not fall back to the path when the header is missing", async () => {
    const result = await runMiddleware({
      headers: {},
      params: { fiscalcode: aFiscalCode },
    });

    expect(result).toMatchObject({
      _tag: "Left",
      left: { kind: "IResponseErrorValidation" },
    });
  });

  it.each(["", "invalid", `${aFiscalCode}, ${aFiscalCode}`])(
    "rejects an invalid x-pagopa-user-id value: %j",
    async (value) => {
      const result = await runMiddleware({
        headers: { "x-pagopa-user-id": value },
      });

      expect(result).toMatchObject({
        _tag: "Left",
        left: { kind: "IResponseErrorValidation" },
      });
    },
  );
});
