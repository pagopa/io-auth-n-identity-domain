import { describe, expect, test } from "vitest";

import { loadOidcSessionRollbackConfig } from "../oidc-session-rollback";

const config = {
  IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL:
    "https://internal.example.com/api/auth/v2",
  IO_SESSION_MANAGER_INTERNAL_OI_API_KEY: "test-api-key",
};

describe("loadOidcSessionRollbackConfig", () => {
  test.each([
    [undefined, false],
    ["false", false],
    ["true", true],
  ])("parses flag %s as enabled=%s", (flag, enabled) => {
    expect(
      loadOidcSessionRollbackConfig({ ...config, FF_SM_PT4_ROLLBACK: flag }),
    ).toEqual({
      enabled,
      baseUrl: new URL(config.IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL),
      apiKey: config.IO_SESSION_MANAGER_INTERNAL_OI_API_KEY,
    });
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
    ["FF_SM_PT4_ROLLBACK", "yes"],
  ])("rejects invalid %s (%s) without enabling rollback", (key, value) => {
    expect(() =>
      loadOidcSessionRollbackConfig({
        ...config,
        FF_SM_PT4_ROLLBACK: "false",
        [key]: value,
      }),
    ).toThrow(key);
  });
});
