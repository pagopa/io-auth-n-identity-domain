import { describe, expect, it } from "vitest";

import { IoSessionManagerInternalLegacyConfigSchema } from "../session-manager-internal-legacy.vo.js";

const config = {
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL:
    "https://session-manager-internal.example.com/api/v1",
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_KEY: "test-api-key",
};

describe("IoSessionManagerInternalLegacyConfigSchema", () => {
  it("parses the full legacy API URL and preserves its base path", () => {
    expect(IoSessionManagerInternalLegacyConfigSchema.parse(config)).toEqual({
      ...config,
      IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL: new URL(
        config.IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL,
      ),
    });
  });

  it.each([
    ["IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL", undefined],
    ["IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL", "/api/v1"],
    ["IO_SESSION_MANAGER_INTERNAL_LEGACY_API_KEY", undefined],
    ["IO_SESSION_MANAGER_INTERNAL_LEGACY_API_KEY", ""],
  ])("rejects %s when its value is %j", (key, value) => {
    const result = IoSessionManagerInternalLegacyConfigSchema.safeParse({
      ...config,
      [key]: value,
    });

    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({ path: [key] }),
    );
  });
});
