import * as E from "fp-ts/Either";
import { afterEach, describe, expect, test, vi } from "vitest";
import { FiscalCode } from "@pagopa/ts-commons/lib/strings";
import { OidcConfigurationEnvEnum } from "../../generated/backend/OidcConfigurationEnv";

const anAllowedFiscalCode = "GRBGPP87L04L741X" as FiscalCode;
const anotherAllowedFiscalCode = "ISPXNB32R82Y766D" as FiscalCode;
const aNotAllowedFiscalCode = "AAABBB00A00A000A" as FiscalCode;

const loadOneIdConfig = async (allowedFiscalCodes: string | undefined) => {
  vi.resetModules();
  vi.stubEnv("ONEID_UAT_ALLOWED_FISCAL_CODES", allowedFiscalCodes);
  return import("../one-id.js");
};

describe("Config#one-id", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test.each`
    env                              | fiscalCode                  | expected
    ${OidcConfigurationEnvEnum.PROD} | ${aNotAllowedFiscalCode}    | ${true}
    ${OidcConfigurationEnvEnum.UAT}  | ${anAllowedFiscalCode}      | ${true}
    ${OidcConfigurationEnvEnum.UAT}  | ${anotherAllowedFiscalCode} | ${true}
    ${OidcConfigurationEnvEnum.UAT}  | ${aNotAllowedFiscalCode}    | ${false}
  `(
    "isFiscalCodeAllowed should return $expected for $fiscalCode on $env",
    async ({ env, fiscalCode, expected }) => {
      const { isFiscalCodeAllowed } = await loadOneIdConfig(
        ` ${anAllowedFiscalCode} , ${anotherAllowedFiscalCode} `,
      );

      expect(isFiscalCodeAllowed(env, fiscalCode)).toEqual(E.right(expected));
    },
  );

  test.each`
    case                                   | allowedFiscalCodes
    ${"missing"}                           | ${undefined}
    ${"empty"}                             | ${""}
    ${"not a fiscal code list"}            | ${`${anAllowedFiscalCode},not-a-fiscal-code`}
    ${"an unresolved Key Vault reference"} | ${"@Microsoft.KeyVault(VaultName=kv;SecretName=allowed-uat-oi-fiscal-codes)"}
  `(
    "should disable the UAT environment when the allowed fiscal codes are $case",
    async ({ allowedFiscalCodes }) => {
      const { getOneIdEnvConfig, isFiscalCodeAllowed } =
        await loadOneIdConfig(allowedFiscalCodes);

      expect(
        E.isLeft(getOneIdEnvConfig(OidcConfigurationEnvEnum.UAT)),
      ).toBeTruthy();
      expect(
        E.isLeft(
          isFiscalCodeAllowed(
            OidcConfigurationEnvEnum.UAT,
            anAllowedFiscalCode,
          ),
        ),
      ).toBeTruthy();
      expect(
        isFiscalCodeAllowed(OidcConfigurationEnvEnum.PROD, anAllowedFiscalCode),
      ).toEqual(E.right(true));
    },
  );
});
