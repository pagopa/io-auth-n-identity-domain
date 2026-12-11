import {
  type FiscalCode,
  GenericError,
  ValidationError,
} from "@pagopa/hexagonal-core";
import { ok } from "neverthrow";
import { describe, expect, it } from "vitest";

import { MissingOidcConfigurationError } from "../../../domain/errors/oidc.errors.js";
import { OneIdConfigSchema } from "../../../domain/value-objects/configs/one-id.vo.js";
import { InMemoryOidcConfigAdapter } from "../in-memory-oidc-config.adapter.js";

const PROD_ISSUER = "https://oneid.example.com";
const UAT_ISSUER = "https://uat-oneid.example.com";
const REDIRECT_URI = "https://app.example.com/callback";

const aProdConfig = {
  ONEID_PROD_CLIENT_ID: "prod-client-id",
  ONEID_PROD_CLIENT_SECRET: "prod-client-secret",
  ONEID_PROD_ISSUER: PROD_ISSUER,
  ONEID_PROD_REDIRECT_URI: REDIRECT_URI,
};

describe("InMemoryOidcConfigAdapter", () => {
  it("returns the required PROD configuration with parsed URL values", () => {
    const config = OneIdConfigSchema.parse(aProdConfig);
    const result = new InMemoryOidcConfigAdapter(config).getConfig("PROD");

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toEqual({
      clientId: "prod-client-id",
      clientSecret: "prod-client-secret",
      baseUrl: new URL(PROD_ISSUER),
      redirectUri: new URL(REDIRECT_URI),
    });
  });

  it("returns a validation error when UAT is not configured", () => {
    const config = OneIdConfigSchema.parse(aProdConfig);
    const result = new InMemoryOidcConfigAdapter(config).getConfig("UAT");

    expect(result._unsafeUnwrapErr()).toEqual(
      new ValidationError('Missing OIDC configuration for environment "UAT"'),
    );
  });

  it("returns UAT configuration only when all UAT values are present", () => {
    const config = OneIdConfigSchema.parse({
      ...aProdConfig,
      ONEID_UAT_CLIENT_ID: "uat-client-id",
      ONEID_UAT_CLIENT_SECRET: "uat-client-secret",
      ONEID_UAT_ISSUER: UAT_ISSUER,
      ONEID_UAT_ALLOWED_FISCAL_CODES: "AAAAAA00A00A000A",
    });
    const result = new InMemoryOidcConfigAdapter(config).getConfig("UAT");

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toEqual({
      clientId: "uat-client-id",
      clientSecret: "uat-client-secret",
      baseUrl: new URL(UAT_ISSUER),
      redirectUri: new URL(REDIRECT_URI),
      fiscalCodeWhitelist: new Set(["AAAAAA00A00A000A"]),
    });
  });

  it.each([
    { ONEID_UAT_CLIENT_ID: "uat-client-id" },
    { ONEID_UAT_CLIENT_SECRET: "uat-client-secret" },
    { ONEID_UAT_ISSUER: UAT_ISSUER },
  ])("does not configure partial UAT values: %o", (uatConfig) => {
    const config = OneIdConfigSchema.parse({ ...aProdConfig, ...uatConfig });
    const result = new InMemoryOidcConfigAdapter(config).getConfig("UAT");

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toEqual(
      new ValidationError('Missing OIDC configuration for environment "UAT"'),
    );
  });

  describe("isFiscalCodeAllowed", () => {
    const aWhitelistedFiscalCode = "AAAAAA00A00A000A" as FiscalCode;
    const uatConfig = {
      ...aProdConfig,
      ONEID_UAT_CLIENT_ID: "uat-client-id",
      ONEID_UAT_CLIENT_SECRET: "uat-client-secret",
      ONEID_UAT_ISSUER: UAT_ISSUER,
      ONEID_UAT_ALLOWED_FISCAL_CODES: aWhitelistedFiscalCode,
    };

    it("always returns true for PROD, even when UAT is not configured", () => {
      const adapter = new InMemoryOidcConfigAdapter(
        OneIdConfigSchema.parse(aProdConfig),
      );

      expect(
        adapter.isFiscalCodeAllowed("PROD", "BBBBBB00B00B000B" as FiscalCode),
      ).toEqual(ok(true));
    });

    it("returns true when the fiscal code is whitelisted in UAT", () => {
      const adapter = new InMemoryOidcConfigAdapter(
        OneIdConfigSchema.parse(uatConfig),
      );

      expect(
        adapter.isFiscalCodeAllowed("UAT", aWhitelistedFiscalCode),
      ).toEqual(ok(true));
    });

    it("returns false when the fiscal code is not whitelisted in UAT", () => {
      const adapter = new InMemoryOidcConfigAdapter(
        OneIdConfigSchema.parse(uatConfig),
      );

      expect(
        adapter.isFiscalCodeAllowed("UAT", "BBBBBB00B00B000B" as FiscalCode),
      ).toEqual(ok(false));
    });

    it("returns MissingOidcConfigurationError when UAT is not configured", () => {
      const adapter = new InMemoryOidcConfigAdapter(
        OneIdConfigSchema.parse(aProdConfig),
      );

      const result = adapter.isFiscalCodeAllowed("UAT", aWhitelistedFiscalCode);

      expect(result._unsafeUnwrapErr()).toBeInstanceOf(
        MissingOidcConfigurationError,
      );
    });
  });
});
