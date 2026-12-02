import { FiscalCodeSchema } from "@pagopa/hexagonal-core";
import { describe, it, expect } from "vitest";
import z from "zod";

import { PositiveIntegerSchema } from "../../domain/value-objects/positive-integer.vo.js";
import { separatedSetOf } from "../set-from-separated-string.js";

describe("set-from-separated-string#separatedSetOf", () => {
  it.each`
    s      | value        | result
    ${","} | ${"a,b,c,d"} | ${["a", "b", "c", "d"]}
    ${"."} | ${"a.b.c.d"} | ${["a", "b", "c", "d"]}
    ${":"} | ${"a:b:c:d"} | ${["a", "b", "c", "d"]}
    ${"-"} | ${"a-b-c-d"} | ${["a", "b", "c", "d"]}
  `(
    "should split and parse a separated string (separator $s)",
    ({ s, value, result }) => {
      expect(separatedSetOf(s, z.string()).parse(value)).toEqual(
        new Set(result),
      );
    },
  );

  it("should deduplicate repeated values", () => {
    expect(separatedSetOf(",", z.string()).parse("a,b,a,b")).toEqual(
      new Set(["a", "b"]),
    );
  });

  it("should trim spaces", () => {
    const value = "a , b, c  ,   d  ";
    const expectedValue = new Set(["a", "b", "c", "d"]);

    expect(separatedSetOf(",", z.string()).parse(value)).toEqual(expectedValue);
  });

  it("should omit empty values", () => {
    const value = "a , b, c  ,  ";
    const expectedValue = new Set(["a", "b", "c"]);

    expect(separatedSetOf(",", z.string()).parse(value)).toEqual(expectedValue);
  });

  it.each`
    value
    ${""}
    ${"  "}
    ${" , ,"}
  `("should fail on empty input '$value' by default", ({ value }) => {
    expect(separatedSetOf(",", z.string()).safeParse(value).success).toBe(
      false,
    );
  });

  it.each`
    value
    ${""}
    ${"  "}
    ${" , ,"}
  `(
    "should fail on empty input '$value' when isNonEmpty is true",
    ({ value }) => {
      expect(
        separatedSetOf(",", z.string(), true).safeParse(value).success,
      ).toBe(false);
    },
  );

  it.each`
    value
    ${""}
    ${"  "}
    ${" , ,"}
  `(
    "should return empty set on empty input '$value' when isNonEmpty is false",
    ({ value }) => {
      expect(separatedSetOf(",", z.string(), false).parse(value)).toEqual(
        new Set(),
      );
    },
  );

  it("should fail on non-string input", () => {
    expect(separatedSetOf(",", z.string()).safeParse(42).success).toBe(false);
  });

  it.each`
    codecName            | itemSchema                 | value                                   | result
    ${"FiscalCode"}      | ${FiscalCodeSchema}        | ${"AAAAAA00A00A000A, BBBBBB00B00B000B"} | ${["AAAAAA00A00A000A", "BBBBBB00B00B000B"]}
    ${"number"}          | ${z.coerce.number()}       | ${"1, -2.5, 3, 3"}                      | ${[1, -2.5, 3]}
    ${"PositiveInteger"} | ${PositiveIntegerSchema}   | ${"1, 20, 300"}                         | ${[1, 20, 300]}
    ${"enum"}            | ${z.enum(["a", "b", "c"])} | ${"a, c"}                               | ${["a", "c"]}
    ${"IPv4"}            | ${z.ipv4()}                | ${"127.0.0.1, 10.0.0.1"}                | ${["127.0.0.1", "10.0.0.1"]}
  `(
    "should parse a set of valid $codecName items",
    ({ itemSchema, value, result }) => {
      expect(separatedSetOf(",", itemSchema).parse(value)).toEqual(
        new Set(result),
      );
    },
  );

  it.each`
    codecName            | itemSchema                 | value
    ${"FiscalCode"}      | ${FiscalCodeSchema}        | ${"AAAAAA00A00A000A,INVALID"}
    ${"number"}          | ${z.coerce.number()}       | ${"1,abc"}
    ${"PositiveInteger"} | ${PositiveIntegerSchema}   | ${"1,0"}
    ${"PositiveInteger"} | ${PositiveIntegerSchema}   | ${"1,-3"}
    ${"PositiveInteger"} | ${PositiveIntegerSchema}   | ${"1,2.5"}
    ${"enum"}            | ${z.enum(["a", "b", "c"])} | ${"a,x"}
    ${"IPv4"}            | ${z.ipv4()}                | ${"127.0.0.1,256.0.0.1"}
    ${"IPv4"}            | ${z.ipv4()}                | ${"127.0.0.1,::1"}
  `(
    "should fail on an invalid $codecName item in $value",
    ({ itemSchema, value }) => {
      expect(separatedSetOf(",", itemSchema).safeParse(value).success).toBe(
        false,
      );
    },
  );
});
