import { describe, expect, it } from "vitest";

import { createConfigLoader } from "../adapters/outbound/config-loader.js";
import {
  ConfigSchema,
  DevelopmentConfigSchema,
  ProductionConfigSchema,
} from "../domain/value-objects/configs/index.js";

const sharedEnvironment = {
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL:
    "http://localhost:7071/api/v1",
  IO_SESSION_MANAGER_INTERNAL_LEGACY_API_KEY: "legacy-api-key",
  ALLOWED_API_KEYS: "test-key-one, test-key-two",
  HOST: "0.0.0.0",
  PORT: "8080",
  PLATFORM_PROXY_API_URL: "http://localhost:3009/",
  PLATFORM_PROXY_API_BASE_PATH: "/api/platform-internal/v1",
  SESSION_MANAGER_INTERNAL_LEGACY_BASE_URL: "http://localhost:7071",
  SESSION_MANAGER_INTERNAL_LEGACY_API_KEY: "local-functions-key",
  SESSION_MANAGER_INTERNAL_OI_FISCAL_CODES_WHITELIST:
    " ISPXNB32R82Y766D ",
  AUTH_SESSIONS_TOPIC_NAME: "auth-sessions",
  COSMOSDB_NAME: "io-auth-SM",
  COSMOSDB_SESSION_TOKEN_CONTAINER_NAME: "session-tokens",
  COSMOSDB_ACTIVE_SESSION_CONTAINER_NAME: "active-sessions",
  COSMOSDB_LOLLIPOP_ACTIVATION_CONTAINER_NAME: "lollipop-activations",
  LOLLIPOP_REVOCATION_QUEUE_NAME: "pubkeys-revoke",
  LOCKED_PROFILES_TABLE_NAME: "locked-profiles",
  PUSH_NOTIFICATIONS_QUEUE_NAME: "push-notifications",
  TECHNICAL_LOCKED_PROFILES_TABLE_NAME: "technical-locked-profiles",
  LOCKED_PROFILES_TABLE_NAME: "authentication-lock",
};

const baseEnvironment = {
  ...sharedEnvironment,
  NODE_ENV: "development",
  SERVICE_BUS_CONNECTION_STRING:
    "Endpoint=sb://localhost/;SharedAccessKeyName=Root;SharedAccessKey=key",
  COSMOSDB_CONNECTION_STRING:
    "AccountEndpoint=https://localhost:8081/;AccountKey=Zm9v;",
  LOLLIPOP_REVOCATION_QUEUE_STORAGE_CONNECTION_STRING:
    "UseDevelopmentStorage=true",
  LOCKED_PROFILES_STORAGE_CONNECTION_STRING: "UseDevelopmentStorage=true",
  PUSH_NOTIFICATIONS_STORAGE_CONNECTION_STRING: "UseDevelopmentStorage=true",
  TECHNICAL_LOCKED_PROFILES_STORAGE_CONNECTION_STRING:
    "UseDevelopmentStorage=true",
  LOCKED_PROFILES_STORAGE_CONNECTION_STRING:
    "UseDevelopmentStorage=true",
};

const productionEnvironment = {
  ...sharedEnvironment,
  HOST: "127.0.0.1",
  NODE_ENV: "production",
  SERVICE_BUS_HOSTNAME: "servicebus.example.com",
  COSMOSDB_URI: "https://cosmos.example.com",
  LOLLIPOP_REVOCATION_QUEUE_STORAGE_URI: "https://storage.example.com",
  LOCKED_PROFILES_STORAGE_ACCOUNT_URI: "https://storage.example.com",
  PUSH_NOTIFICATIONS_QUEUE_STORAGE_URI: "https://storage.example.com",
  TECHNICAL_LOCKED_PROFILES_STORAGE_ACCOUNT_URI: "https://storage.example.com",
  LOCKED_PROFILES_STORAGE_ACCOUNT_URI: "https://storage.example.com",
};

describe("createConfigLoader", () => {
  it("loads development configuration", () => {
    const result = createConfigLoader(ConfigSchema, {
      environment: baseEnvironment,
    }).load();

    expect(result.isOk()).toBe(true);
    if (result.isErr()) {
      throw result.error;
    }
    expect(result.value).toEqual({
      ...baseEnvironment,
      ALLOWED_API_KEYS: new Set(["test-key-one", "test-key-two"]),
      IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL: new URL(
        baseEnvironment.IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL,
      ),
      PLATFORM_PROXY_API_URL: new URL(baseEnvironment.PLATFORM_PROXY_API_URL),
      SESSION_MANAGER_INTERNAL_LEGACY_BASE_URL: new URL(
        baseEnvironment.SESSION_MANAGER_INTERNAL_LEGACY_BASE_URL,
      ),
      SESSION_MANAGER_INTERNAL_OI_FISCAL_CODES_WHITELIST: [
        "ISPXNB32R82Y766D",
      ],
      PORT: 8080,
    });
  });

  it("loads explicit production configuration", () => {
    const result = createConfigLoader(ConfigSchema, {
      environment: { ...productionEnvironment, PORT: "3000" },
    }).load();

    expect(result.isOk()).toBe(true);
    if (result.isErr()) {
      throw result.error;
    }
    expect(result.value).toEqual({
      ...productionEnvironment,
      ALLOWED_API_KEYS: new Set(["test-key-one", "test-key-two"]),
      IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL: new URL(
        productionEnvironment.IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL,
      ),
      PLATFORM_PROXY_API_URL: new URL(
        productionEnvironment.PLATFORM_PROXY_API_URL,
      ),
      SESSION_MANAGER_INTERNAL_LEGACY_BASE_URL: new URL(
        productionEnvironment.SESSION_MANAGER_INTERNAL_LEGACY_BASE_URL,
      ),
      SESSION_MANAGER_INTERNAL_OI_FISCAL_CODES_WHITELIST: [
        "ISPXNB32R82Y766D",
      ],
      PORT: 3000,
    });
  });

  it("deduplicates API keys after trimming whitespace", () => {
    const config = ConfigSchema.parse({
      ...baseEnvironment,
      ALLOWED_API_KEYS: "test-key-one, test-key-two, test-key-one ",
    });

    expect(config.ALLOWED_API_KEYS).toEqual(
      new Set(["test-key-one", "test-key-two"]),
    );
  });

  it.each([
    { ALLOWED_API_KEYS: undefined },
    { ALLOWED_API_KEYS: "" },
    { ALLOWED_API_KEYS: "test-key-one, ,test-key-two" },
    { ALLOWED_API_KEYS: "test key" },
    { PORT: "abc" },
    { PORT: "0" },
    { PORT: "65536" },
    { PORT: "1.5" },
    { HOST: "" },
    { HOST: "invalid-host" },
    { NODE_ENV: "invalid" },
    { SESSION_MANAGER_INTERNAL_OI_FISCAL_CODES_WHITELIST: "invalid" },
    { HOST: undefined },
    { PORT: undefined },
    { NODE_ENV: undefined },
  ])("reports invalid configuration: %j", (environment) => {
    const result = createConfigLoader(ConfigSchema, {
      environment: { ...baseEnvironment, ...environment },
    }).load();

    expect(result.isErr()).toBe(true);
    if (result.isOk()) {
      throw new Error("Expected configuration loading to fail");
    }
    expect(result.error.message).toContain("Validation failed");
  });

  it("rejects an empty environment", () => {
    const result = createConfigLoader(ConfigSchema, { environment: {} }).load();

    expect(result.isErr()).toBe(true);
  });

  it.each(["127.0.0.1", "::1", "localhost"])(
    "accepts server host %s in both environments",
    (HOST) => {
      for (const NODE_ENV of ["development", "production"]) {
        const environment = {
          ...(NODE_ENV === "development"
            ? baseEnvironment
            : productionEnvironment),
          HOST,
          NODE_ENV,
        };

        expect(ConfigSchema.parse(environment)).toMatchObject({
          HOST,
          PORT: 8080,
          NODE_ENV,
        });
      }
    },
  );

  it("enforces each environment-specific discriminator", () => {
    expect(DevelopmentConfigSchema.safeParse(baseEnvironment).success).toBe(
      true,
    );
    expect(ProductionConfigSchema.safeParse(baseEnvironment).success).toBe(
      false,
    );
    expect(
      ProductionConfigSchema.safeParse(productionEnvironment).success,
    ).toBe(true);
    expect(
      DevelopmentConfigSchema.safeParse(productionEnvironment).success,
    ).toBe(false);
  });
});
