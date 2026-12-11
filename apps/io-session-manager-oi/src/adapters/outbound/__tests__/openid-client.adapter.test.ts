import {
  AuthenticationError,
  GenericError,
  type NonEmptyString,
  ValidationError,
} from "@pagopa/hexagonal-core";
import { err, ok } from "neverthrow";
import * as client from "openid-client";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  aDateOfBirth,
  aFamilyName,
  aFiscalCode,
  aName,
  anEmailAddress,
  aSpidLevel,
} from "../../../__mocks__/session.mocks.js";
import {
  type OidcConfig,
  type OidcConfigPort,
} from "../../../domain/ports/outbound/oidc-config.port.js";
import { type OidcExchangeParamsDTO } from "../../../domain/ports/outbound/oidc.port.js";
import { OidcAuthTokensSchema } from "../../../domain/value-objects/oidc.vo.js";
import { OpenIdClientAdapter } from "../openid-client.adapter.js";

vi.mock("openid-client", () => ({
  discovery: vi.fn(),
  authorizationCodeGrant: vi.fn(),
  ClientSecretBasic: vi.fn(() => "client-secret-basic"),
  customFetch: Symbol("customFetch"),
}));

const anIssuer = "https://uat.io.oneid.pagopa.it";
const anAuthorizationEndpoint = `${anIssuer}/oidc/authorize`;
const idpEntityId = "https://idp.example.com";

const anEnvConfig: OidcConfig = {
  clientId: "a-client-id" as NonEmptyString,
  clientSecret: "a-client-secret" as NonEmptyString,
  baseUrl: new URL(anIssuer),
  redirectUri: new URL("https://app.example.com/api/auth/v2/callback"),
  allowedFiscalCodes: new Set([aFiscalCode]),
};

const aValidRawClaims = {
  fiscalNumber: aFiscalCode,
  name: aName,
  familyName: aFamilyName,
  email: anEmailAddress,
  dateOfBirth: aDateOfBirth,
  acr: aSpidLevel,
  iss: anIssuer,
  idpEntityId: idpEntityId,
};

const anExchangeParams: OidcExchangeParamsDTO = {
  env: "PROD",
  code: "an-auth-code",
  state: "a-state",
  expectedNonce: "a-nonce",
};

const makeConfiguration = (
  authorizationEndpoint?: string,
): client.Configuration =>
  ({
    serverMetadata: () => ({
      authorization_endpoint: authorizationEndpoint,
    }),
  }) as client.Configuration;

const aConfiguration = makeConfiguration(anAuthorizationEndpoint);

const oidcConfigPort: OidcConfigPort = {
  getConfig: vi.fn(),
};

const makeTokens = (claims: unknown, accessToken = "an-access-token") =>
  ({
    claims: () => claims,
    access_token: accessToken,
  }) as never;

const anExpectedTokens = OidcAuthTokensSchema.parse({
  claims: aValidRawClaims,
  accessToken: "an-access-token",
});

let adapter: OpenIdClientAdapter;

beforeEach(() => {
  vi.clearAllMocks();
  adapter = new OpenIdClientAdapter(oidcConfigPort);
  vi.mocked(oidcConfigPort.getConfig).mockReturnValue(ok(anEnvConfig));
  vi.mocked(client.discovery).mockResolvedValue(aConfiguration);
  vi.mocked(client.authorizationCodeGrant).mockResolvedValue(
    makeTokens(aValidRawClaims),
  );
});

describe("OpenIdClientAdapter#exchange", () => {
  it("returns validated claims and access token on success", async () => {
    const result = await adapter.exchange(anExchangeParams);

    expect(result).toEqual(ok(anExpectedTokens));
  });

  it("strips a TINIT- prefix from fiscalNumber before returning claims", async () => {
    vi.mocked(client.authorizationCodeGrant).mockResolvedValue(
      makeTokens({
        ...aValidRawClaims,
        fiscalNumber: `TINIT-${aFiscalCode}`,
      }),
    );

    const result = await adapter.exchange(anExchangeParams);

    expect(result).toEqual(ok(anExpectedTokens));
  });

  it("forwards state and nonce to the authorization code grant", async () => {
    await adapter.exchange(anExchangeParams);

    expect(client.authorizationCodeGrant).toHaveBeenCalledWith(
      aConfiguration,
      expect.any(URL),
      expect.objectContaining({
        expectedState: anExchangeParams.state,
        expectedNonce: anExchangeParams.expectedNonce,
        idTokenExpected: true,
      }),
    );
  });

  it("caches provider discovery across exchanges for the same environment", async () => {
    await adapter.exchange(anExchangeParams);
    await adapter.exchange(anExchangeParams);

    expect(client.discovery).toHaveBeenCalledTimes(1);
  });

  it("retries discovery on the next exchange after a failed discovery", async () => {
    vi.mocked(client.discovery).mockRejectedValueOnce(
      new Error("discovery down"),
    );

    const firstResult = await adapter.exchange(anExchangeParams);
    const secondResult = await adapter.exchange(anExchangeParams);

    expect(firstResult).toEqual(
      err(new GenericError("OIDC discovery failed: discovery down")),
    );
    expect(secondResult).toEqual(ok(anExpectedTokens));
    expect(client.discovery).toHaveBeenCalledTimes(2);
  });

  it("returns err(GenericError) when the environment is not configured", async () => {
    vi.mocked(oidcConfigPort.getConfig).mockReturnValue(
      err(new ValidationError("missing config")),
    );

    const result = await adapter.exchange(anExchangeParams);

    expect(result).toEqual(
      err(
        new GenericError(
          "Missing OIDC configuration: Validation error: missing config",
        ),
      ),
    );
    expect(client.discovery).not.toHaveBeenCalled();
  });

  it("returns err(GenericError) when discovery fails", async () => {
    vi.mocked(client.discovery).mockRejectedValue(new Error("discovery down"));

    const result = await adapter.exchange(anExchangeParams);

    expect(result).toEqual(
      err(new GenericError("OIDC discovery failed: discovery down")),
    );
  });

  it("returns err(AuthenticationError) when the token response has no claims", async () => {
    vi.mocked(client.authorizationCodeGrant).mockResolvedValue(
      makeTokens(undefined),
    );

    const result = await adapter.exchange(anExchangeParams);

    expect(result).toEqual(err(new AuthenticationError()));
  });

  it("returns err(GenericError) when the claims fail schema validation", async () => {
    vi.mocked(client.authorizationCodeGrant).mockResolvedValue(
      makeTokens({ ...aValidRawClaims, fiscalNumber: "not-a-fiscal-code" }),
    );

    const result = await adapter.exchange(anExchangeParams);

    expect(result).toEqual(
      err(new GenericError("Invalid OIDC tokens response")),
    );
  });

  it("returns err(GenericError) when the access token is empty", async () => {
    vi.mocked(client.authorizationCodeGrant).mockResolvedValue(
      makeTokens(aValidRawClaims, ""),
    );

    const result = await adapter.exchange(anExchangeParams);

    expect(result).toEqual(
      err(new GenericError("Invalid OIDC tokens response")),
    );
  });

  it("returns err(AuthenticationError) when the authorization code grant throws", async () => {
    vi.mocked(client.authorizationCodeGrant).mockRejectedValue(
      new Error("invalid code"),
    );

    const result = await adapter.exchange(anExchangeParams);

    expect(result).toEqual(err(new AuthenticationError()));
  });
});

describe("OpenIdClientAdapter#getAuthorizationEndpoint", () => {
  it("returns ok(authorization_endpoint) from discovered metadata", async () => {
    const result = await adapter.getAuthorizationEndpoint("PROD");

    expect(result).toEqual(ok(new URL(anAuthorizationEndpoint)));
    expect(client.discovery).toHaveBeenCalledTimes(1);
  });

  it("uses the configuration from the config port for the requested environment", async () => {
    const result = await adapter.getAuthorizationEndpoint("UAT");

    expect(result).toEqual(ok(new URL(anAuthorizationEndpoint)));
    expect(oidcConfigPort.getConfig).toHaveBeenCalledExactlyOnceWith("UAT");
    expect(client.discovery).toHaveBeenCalledWith(
      anEnvConfig.baseUrl,
      anEnvConfig.clientId,
      { client_secret: anEnvConfig.clientSecret },
      "client-secret-basic",
      expect.any(Object),
    );
  });

  it("shares cached discovery with exchange for the same environment", async () => {
    await adapter.getAuthorizationEndpoint("PROD");
    await adapter.exchange(anExchangeParams);

    expect(client.discovery).toHaveBeenCalledTimes(1);
  });

  it("retries discovery on the next call after a failed discovery", async () => {
    vi.mocked(client.discovery).mockRejectedValueOnce(
      new Error("discovery down"),
    );

    const firstResult = await adapter.getAuthorizationEndpoint("PROD");
    const secondResult = await adapter.getAuthorizationEndpoint("PROD");

    expect(firstResult).toEqual(
      err(new GenericError("OIDC discovery failed: discovery down")),
    );
    expect(secondResult).toEqual(ok(new URL(anAuthorizationEndpoint)));
    expect(client.discovery).toHaveBeenCalledTimes(2);
  });

  it("returns err(GenericError) when the environment is not configured", async () => {
    vi.mocked(oidcConfigPort.getConfig).mockReturnValue(
      err(new ValidationError("missing config")),
    );

    const result = await adapter.getAuthorizationEndpoint("UAT");

    expect(result).toEqual(
      err(
        new GenericError(
          "Missing OIDC configuration: Validation error: missing config",
        ),
      ),
    );
    expect(client.discovery).not.toHaveBeenCalled();
  });

  it("returns err(GenericError) when discovery fails", async () => {
    vi.mocked(client.discovery).mockRejectedValue(new Error("discovery down"));

    const result = await adapter.getAuthorizationEndpoint("PROD");

    expect(result).toEqual(
      err(new GenericError("OIDC discovery failed: discovery down")),
    );
  });

  it("returns err(GenericError) when authorization_endpoint is missing", async () => {
    vi.mocked(client.discovery).mockResolvedValue(makeConfiguration(undefined));

    const result = await adapter.getAuthorizationEndpoint("PROD");

    expect(result).toEqual(
      err(
        new GenericError(
          "OIDC discovery metadata is missing authorization_endpoint",
        ),
      ),
    );
  });

  it("returns err(GenericError) when authorization_endpoint is not a valid URL", async () => {
    vi.mocked(client.discovery).mockResolvedValue(
      makeConfiguration("not-a-url"),
    );

    const result = await adapter.getAuthorizationEndpoint("PROD");

    expect(result).toEqual(
      err(
        new GenericError(
          "Invalid authorization_endpoint from OIDC discovery: not-a-url",
        ),
      ),
    );
  });
});

describe("OpenIdClientAdapter#isFiscalCodeAllowed", () => {
  it("allows any fiscal code in PROD without reading the OIDC configuration", () => {
    const result = adapter.isFiscalCodeAllowed(
      "PROD",
      "RSSMRA80A01H501U" as typeof aFiscalCode,
    );

    expect(result).toEqual(ok(true));
    expect(oidcConfigPort.getConfig).not.toHaveBeenCalled();
  });

  it("returns true when the fiscal code is present in the environment whitelist", () => {
    const result = adapter.isFiscalCodeAllowed("UAT", aFiscalCode);

    expect(result).toEqual(ok(true));
    expect(oidcConfigPort.getConfig).toHaveBeenCalledExactlyOnceWith("UAT");
  });

  it("returns false when the fiscal code is not present in the environment whitelist", () => {
    const result = adapter.isFiscalCodeAllowed(
      "UAT",
      "RSSMRA80A01H501U" as typeof aFiscalCode,
    );

    expect(result).toEqual(ok(false));
  });

  it("returns false when the environment whitelist is missing", () => {
    vi.mocked(oidcConfigPort.getConfig).mockReturnValue(
      ok({ ...anEnvConfig, allowedFiscalCodes: undefined }),
    );

    const result = adapter.isFiscalCodeAllowed("UAT", aFiscalCode);

    expect(result).toEqual(ok(false));
  });

  it("maps a missing environment configuration to GenericError", () => {
    vi.mocked(oidcConfigPort.getConfig).mockReturnValue(
      err(new ValidationError("missing config")),
    );

    const result = adapter.isFiscalCodeAllowed("UAT", aFiscalCode);

    expect(result).toEqual(
      err(
        new GenericError(
          "Missing OIDC configuration: Validation error: missing config",
        ),
      ),
    );
  });
});

describe("OpenIdClientAdapter#warmUp", () => {
  it("discovers configuration for the requested environments", async () => {
    await adapter.warmUp(new Set(["PROD", "UAT"]));

    expect(client.discovery).toHaveBeenCalledTimes(2);
  });

  it("skips environments that are not configured", async () => {
    vi.mocked(oidcConfigPort.getConfig).mockImplementation((env) =>
      env === "PROD"
        ? ok(anEnvConfig)
        : err(new ValidationError("missing config")),
    );

    await adapter.warmUp(new Set(["PROD", "UAT"]));

    expect(client.discovery).toHaveBeenCalledTimes(1);
  });

  it("swallows discovery failures so startup is not blocked", async () => {
    vi.mocked(client.discovery).mockRejectedValue(new Error("discovery down"));

    await expect(adapter.warmUp(new Set(["PROD"]))).resolves.toBeUndefined();
  });
});
