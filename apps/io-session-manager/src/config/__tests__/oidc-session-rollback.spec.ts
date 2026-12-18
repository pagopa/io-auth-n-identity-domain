import { describe, expect, test } from "vitest";

import { aFiscalCode } from "../../__mocks__/user.mocks";
import { loadOidcSessionRolloutConfig } from "../oidc-session-rollout";

const config = {
  IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL:
    "https://internal.example.com/api/auth/v2",
  IO_SESSION_MANAGER_INTERNAL_OI_API_KEY: "test-api-key",
};

describe("loadOidcSessionRolloutConfig", () => {
  test.each([
    [undefined, false],
    ["NONE", false],
    ["BETA", true],
    ["ALL", true],
  ])(
    "with flag %s sets eligibility to %s for a listed user",
    (flag, eligible) => {
      const result = loadOidcSessionRolloutConfig({
        ...config,
        FF_SM_PT4_ROLLOUT: flag,
        SM_PT4_ALLOWED_FISCAL_CODES: aFiscalCode,
      });

      expect(result).toMatchObject({
        baseUrl: new URL(config.IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL),
        apiKey: config.IO_SESSION_MANAGER_INTERNAL_OI_API_KEY,
      });
      expect(result.isUserEligibleForSessionRollout(aFiscalCode)).toBe(
        eligible,
      );
    },
  );

  test.each([undefined, "", "   ", ", ,"])(
    "BETA rejects a missing or empty allowlist (%j)",
    (value) => {
      expect(() =>
        loadOidcSessionRolloutConfig({
          ...config,
          FF_SM_PT4_ROLLOUT: "BETA",
          SM_PT4_ALLOWED_FISCAL_CODES: value,
        }),
      ).toThrow(
        "SM_PT4_ALLOWED_FISCAL_CODES must contain at least one fiscal code when FF_SM_PT4_ROLLOUT is BETA",
      );
    },
  );

  test("BETA accepts a user listed in a comma-separated allowlist with whitespace and duplicates", () => {
    const result = loadOidcSessionRolloutConfig({
      ...config,
      FF_SM_PT4_ROLLOUT: "BETA",
      SM_PT4_ALLOWED_FISCAL_CODES: `ISPXNB32R82Y766D, ${aFiscalCode}, ${aFiscalCode}`,
    });

    expect(result.isUserEligibleForSessionRollout(aFiscalCode)).toBe(true);
  });

  test.each([
    ["IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL", undefined],
    ["IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL", "/api/auth/v2"],
    [
      "IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL",
      "ftp://internal.example.com",
    ],
    ["IO_SESSION_MANAGER_INTERNAL_OI_API_KEY", undefined],
    ["IO_SESSION_MANAGER_INTERNAL_OI_API_KEY", " "],
    ["FF_SM_PT4_ROLLOUT", "yes"],
    ["FF_SM_PT4_ROLLOUT", "CANARY"],
    ["FF_SM_PT4_ROLLOUT", "true"],
    ["FF_SM_PT4_ROLLOUT", "false"],
    ["SM_PT4_ALLOWED_FISCAL_CODES", "invalid"],
  ])("rejects invalid %s (%s) without enabling rollout", (key, value) => {
    expect(() =>
      loadOidcSessionRolloutConfig({
        ...config,
        FF_SM_PT4_ROLLOUT: "NONE",
        [key]: value,
      }),
    ).toThrow(key);
  });
});
