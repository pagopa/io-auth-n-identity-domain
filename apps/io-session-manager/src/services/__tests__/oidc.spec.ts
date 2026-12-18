import { JwkPublicKey } from "@pagopa/ts-commons/lib/jwk";
import {
  FiscalCode,
  IPString,
  NonEmptyString,
} from "@pagopa/ts-commons/lib/strings";
import { UrlFromString } from "@pagopa/ts-commons/lib/url";
import * as E from "fp-ts/Either";
import * as O from "fp-ts/Option";
import * as TE from "fp-ts/TaskEither";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { mockPlatformInternalAPIService } from "../../__mocks__/platform-internal.mocks";
import { mockedFnAppAPIClient } from "../../__mocks__/repositories/fn-app-api-mocks";
import { mockedLollipopApiClient } from "../../__mocks__/repositories/lollipop-api.mocks";
import { mockQueueClient } from "../../__mocks__/repositories/queue-client.mocks";
import { mockedTableClient } from "../../__mocks__/repositories/table-client-mocks";
import { mockServiceBusSender } from "../../__mocks__/service-bus-sender.mocks";
import {
  lvLongSessionDurationSecs,
  lvTokenDurationSecs,
} from "../../config/fast-login";
import { standardTokenDurationSecs } from "../../config/login";
import {
  getClientErrorRedirectionUrl,
  getClientProfileRedirectionUrl,
} from "../../config/spid";
import { mockAuthSessionsTopicRepository } from "../../repositories/__mocks__/auth-session-topic-repository.mocks";
import { PlatformInternalAPIClient } from "../../repositories/platform-internal-client";

import { sha256 } from "@pagopa/io-functions-commons/dist/src/utils/crypto";
import { safeXMLParseFromString } from "@pagopa/io-spid-commons/dist/utils/samlUtils";
import { DateFromString } from "@pagopa/ts-commons/lib/dates";
import { ResponsePermanentRedirect } from "@pagopa/ts-commons/lib/responses";
import type * as express from "express";
import * as jwt from "jsonwebtoken";
import type * as client from "openid-client" with { "resolution-mode": "import" };
import {
  mockedAppinsightsTelemetryClient,
  mockTrackEvent,
} from "../../__mocks__/appinsights.mocks";
import { anAssertionRef } from "../../__mocks__/lollipop.mocks";
import mockReq from "../../__mocks__/request.mocks";
import {
  mockDel,
  mockGet,
  mockRedisClientSelector,
  mockSetEx,
} from "../../__mocks__/redis.mocks";
import {
  mockedOneIdAPIClient,
  mockGetSamlAssertion,
} from "../../__mocks__/repositories/one-id-api.mocks";
import { getASAMLResponse } from "../../__mocks__/spid.mocks";
import { aFiscalCode } from "../../__mocks__/user.mocks";
import { loadOidcSessionRolloutConfig } from "../../config/oidc-session-rollout";
import * as OneIdConfig from "../../config/one-id";
import * as AuthenticationController from "../../controllers/authentication";
import { OidcConfigurationEnvEnum } from "../../generated/backend/OidcConfigurationEnv";
import { SpidAuthLevelEnum } from "../../generated/backend/SpidAuthLevel";
import { JwkPubKeyHashAlgorithmEnum } from "../../generated/lollipop-api/JwkPubKeyHashAlgorithm";
import {
  exchangeAuthorizationCode,
  getOidcConfiguration,
} from "../../repositories/oidc-client";
import {
  CallbackSuccessInput,
  LoginAuxiliaryData,
  OidcUserClaims,
  ReserveInput,
} from "../../types/oidc";
import { SpidLevelEnum } from "../../types/spid-level";
import { FeatureFlagEnum } from "../../utils/feature-flag";
import { WithIP } from "../../utils/network";
import {
  buildSpidUserPayload,
  CallbackDeps,
  exchangeCode,
  getLoginAuxiliaryData,
  getSAMLAssertion,
  OIDCCallback,
  performSAMLAssertionChecks,
  reserve,
  resolveOidcEnvConfiguration,
  sessionManagerPt4RolloutAcsWrapper,
} from "../oidc";
import * as TokenService from "../token";

vi.mock("../../repositories/oidc-client", () => ({
  getOidcConfiguration: vi.fn(),
  exchangeAuthorizationCode: vi.fn(),
}));

vi.mock(
  "@pagopa/io-spid-commons/dist/utils/samlUtils",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("@pagopa/io-spid-commons/dist/utils/samlUtils")
      >();
    return {
      ...actual,
      // spies on the actual implementation by default, so real SAML fixtures
      // are parsed into real Documents, while still allowing tests to
      // override the return value when needed
      safeXMLParseFromString: vi.fn(actual.safeXMLParseFromString),
    };
  },
);

const mockedExchangeAuthorizationCode = vi.mocked(exchangeAuthorizationCode);
const mockedSafeXMLParseFromString = vi.mocked(safeXMLParseFromString);
const mockedAcs = vi.spyOn(AuthenticationController, "acs");

const mockedGetOidcConfiguration = vi.mocked(getOidcConfiguration);

const aJwk = {
  kty: "EC",
  crv: "P-256",
  x: "4f30zuGMrodEywpJ1zVJmaQ-V-fS89VAMo2fszulNNk",
  y: "lnMva1zx1hRgqV9zuDSwdWGrRXSDIxQt5aRUxmDUn84",
} as unknown as JwkPublicKey;

const aServerMetadata = {
  authorization_endpoint: "https://localhost/authorize",
};
const anOidcConfiguration = {
  serverMetadata: () => aServerMetadata,
} as client.Configuration;

const aState = "a-state" as NonEmptyString;
const aCode = "a-code" as NonEmptyString;
const mockAcsRedirect = (location: string) => {
  const url = UrlFromString.decode(location);
  if (E.isLeft(url)) {
    throw new Error(`Invalid ACS redirect fixture: ${location}`);
  }
  return ResponsePermanentRedirect(url.right);
};

const anAuxiliaryData: LoginAuxiliaryData = {
  clientId: "prod-client-id" as NonEmptyString,
  lollipopAssertionRef: anAssertionRef,
  minAuthLevel: SpidAuthLevelEnum.SpidL2,
  nonce: "a-nonce" as NonEmptyString,
  oidcConfigurationEnv: OidcConfigurationEnvEnum.PROD,
};

const anEnvConfig = {
  clientId: "prod-client-id" as NonEmptyString,
  clientSecret: "prod-client-secret" as NonEmptyString,
  issuer: (
    UrlFromString.decode("https://localhost/prod") as E.Right<UrlFromString>
  ).right,
  redirectUri: (
    UrlFromString.decode(
      "https://localhost/api/auth/v2/callback",
    ) as E.Right<UrlFromString>
  ).right,
};

const anIdTokenPayload = {
  fiscalNumber: `TINIT-${aFiscalCode}`,
  name: "a-name",
  familyName: "a-family-name",
  dateOfBirth: "1970-01-01",
  acr: SpidLevelEnum["https://www.spid.gov.it/SpidL2"],
  iss: "https://oneid.example.it",
  idpEntityId: "https://idp.example.it",
};
// NOTE: the id token signature has already been verified upstream by
// `exchangeAuthorizationCode` (see NOTE in `exchangeCode`), so a dummy
// signing secret is enough to build a realistic fixture for `jwt.decode`
const anIdToken = jwt.sign(anIdTokenPayload, "a-test-secret") as NonEmptyString;
const anIdTokenClaims = (
  OidcUserClaims.decode(anIdTokenPayload) as E.Right<OidcUserClaims>
).right;

const aSAMLAssertionXML = getASAMLResponse(
  aFiscalCode,
  anAssertionRef as unknown as NonEmptyString,
  SpidLevelEnum["https://www.spid.gov.it/SpidL2"],
);

const aCallbackSuccessInput: CallbackSuccessInput = {
  code: aCode,
  state: aState,
};

const aReserveInput: ReserveInput = {
  env: OidcConfigurationEnvEnum.PROD,
  minAuthLevel: SpidAuthLevelEnum.SpidL2,
  jwk: aJwk,
  jwkPubKeyHashAlgorithm: JwkPubKeyHashAlgorithmEnum.sha256,
};

describe("OidcService#reserve", () => {
  const deps = {
    redisClientSelector: mockRedisClientSelector,
    appInsightsTelemetryClient: mockedAppinsightsTelemetryClient,
    clientIP: "10.0.0.1" as IPString,
  };

  beforeEach(() => {
    vi.spyOn(TokenService, "getNewTokenAsync")
      .mockResolvedValueOnce(aState)
      .mockResolvedValueOnce(anAuxiliaryData.nonce);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.mocked(TokenService.getNewTokenAsync).mockRestore();
  });

  test("should hash the request IP without changing the protocol values", async () => {
    mockedGetOidcConfiguration.mockResolvedValueOnce(anOidcConfiguration);
    mockSetEx.mockResolvedValueOnce("OK");
    const anotherIP = "10.0.0.2" as IPString;

    const result = await reserve({ ...deps, clientIP: anotherIP })(
      aReserveInput,
    );

    expect(result).toMatchObject({
      value: { state: aState, nonce: anAuxiliaryData.nonce },
    });
    expect(mockTrackEvent.mock.calls[0][0].properties).toMatchObject({
      ipHash: sha256(anotherIP),
    });
    expect(sha256(anotherIP)).not.toBe(sha256(deps.clientIP));
    expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(anotherIP);
  });

  test.each([SpidAuthLevelEnum.SpidL2, SpidAuthLevelEnum.SpidL3])(
    "should save the auxiliary data and return the OIDC parameters for %s",
    async (minAuthLevel) => {
      mockedGetOidcConfiguration.mockResolvedValueOnce(
        anOidcConfiguration as client.Configuration,
      );
      mockSetEx.mockResolvedValueOnce("OK");

      const result = await reserve(deps)({ ...aReserveInput, minAuthLevel });

      expect(mockSetEx).toHaveBeenCalledTimes(1);
      const [key, ttl, value] = mockSetEx.mock.calls[0];
      expect([key, ttl, JSON.parse(value)]).toEqual([
        expect.stringMatching(/^RESERVE-/),
        OneIdConfig.LOGIN_AUXILIARY_DATA_TTL_SECONDS,
        expect.objectContaining({
          clientId: anEnvConfig.clientId,
          lollipopAssertionRef: expect.stringMatching(/^sha256-/),
          minAuthLevel,
          nonce: expect.stringMatching(/^.+$/),
          oidcConfigurationEnv: aReserveInput.env,
        }),
      ]);

      expect(result).toMatchObject({
        kind: "IResponseSuccessJson",
        value: {
          acr_values: `https://www.spid.gov.it/${minAuthLevel}`,
          client_id: "prod-client-id",
          authorization_endpoint: aServerMetadata.authorization_endpoint,
          redirect_uri: "https://localhost/api/auth/v1/callback",
          state: expect.any(String),
          nonce: expect.any(String),
        },
      });

      if (result.kind !== "IResponseSuccessJson") {
        throw new Error("Expected reserve success");
      }
      expect(key).toBe(`RESERVE-${result.value.state}`);
      expect(JSON.parse(value).nonce).toBe(result.value.nonce);
      expect(mockTrackEvent).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          name: "session-manager.oidc.reserve.success.info",
          properties: expect.objectContaining({
            env: aReserveInput.env,
            state: result.value.state,
            nonce: result.value.nonce,
            ipHash: sha256(deps.clientIP),
            minAuthLevel,
          }),
          tagOverrides: { samplingEnabled: "false" },
        }),
      );
    },
  );

  test("should return IResponseErrorValidation when the requested environment is not a valid OidcConfigurationEnv", async () => {
    const result = await reserve(deps)({
      ...aReserveInput,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      env: "FOO" as any,
    });

    expect(result.kind).toEqual("IResponseErrorValidation");
    expect(mockSetEx).not.toHaveBeenCalled();
    expect(mockTrackEvent).not.toHaveBeenCalled();
  });

  test("should return IResponseErrorValidation when UAT is requested but only PROD is configured", async () => {
    // Simulates a deployment where only the PROD OneIdentity environment
    // vars are set (UAT is optional), exercising the
    // real `getOidcEnvConfig` "missing configuration" branch (as opposed to
    // the "FOO" case above, which never reaches a valid
    // OidcConfigurationEnv in the first place).
    vi.spyOn(OneIdConfig, "getOneIdEnvConfig").mockReturnValueOnce(
      E.left(new Error('Missing OIDC configuration for environment "UAT"')),
    );

    const result = await reserve(deps)({
      ...aReserveInput,
      env: OidcConfigurationEnvEnum.UAT,
    });

    expect(result.kind).toEqual("IResponseErrorValidation");
    expect(mockedGetOidcConfiguration).not.toHaveBeenCalled();
    expect(mockSetEx).not.toHaveBeenCalled();
    expect(mockTrackEvent).not.toHaveBeenCalled();
  });

  test.each`
    case                       | value
    ${"with an error"}         | ${new Error("private-diagnostic a-state a-nonce 10.0.0.1")}
    ${"with a generic object"} | ${{ foo: "private-diagnostic" }}
  `(
    "should return IResponseErrorInternal when OIDC discovery fails $case",
    async ({ value }) => {
      mockedGetOidcConfiguration.mockRejectedValueOnce(value);

      const result = await reserve(deps)(aReserveInput);

      expect(result.kind).toEqual("IResponseErrorInternal");
      expect(mockSetEx).not.toHaveBeenCalled();
      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(mockTrackEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "session-manager.oidc.reserve.discovery.error",
          properties: expect.objectContaining({
            env: aReserveInput.env,
            state: aState,
            nonce: anAuxiliaryData.nonce,
            ipHash: sha256(deps.clientIP),
            failureReason: "discovery_failed",
          }),
          tagOverrides: { samplingEnabled: "false" },
        }),
      );
      expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
        "private-diagnostic",
      );
      expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
        deps.clientIP,
      );
    },
  );

  test("should return IResponseErrorInternal when OIDC discovery returns an invalid authorization endpoint", async () => {
    mockedGetOidcConfiguration.mockResolvedValueOnce({
      serverMetadata: () => ({
        authorization_endpoint: {
          sensitiveMessage: "private-diagnostic a-state a-nonce 10.0.0.1",
        },
      }),
    } as unknown as client.Configuration);

    const result = await reserve(deps)(aReserveInput);

    expect(result.kind).toEqual("IResponseErrorInternal");
    expect(mockSetEx).not.toHaveBeenCalled();
    expect(mockTrackEvent).toHaveBeenCalledTimes(1);
    expect(mockTrackEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "session-manager.oidc.reserve.auth-decode.error",
        properties: expect.objectContaining({
          state: aState,
          nonce: anAuxiliaryData.nonce,
          ipHash: sha256(deps.clientIP),
          failureReason: "invalid_authorization_endpoint",
        }),
        tagOverrides: { samplingEnabled: "false" },
      }),
    );
    expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
      "private-diagnostic",
    );
    expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
      deps.clientIP,
    );
  });

  test("should return IResponseErrorInternal when saving the auxiliary data fails", async () => {
    mockedGetOidcConfiguration.mockResolvedValueOnce(
      anOidcConfiguration as never,
    );
    mockSetEx.mockRejectedValueOnce(
      new Error("private-diagnostic a-state a-nonce 10.0.0.1"),
    );

    const result = await reserve(deps)(aReserveInput);

    expect(result.kind).toEqual("IResponseErrorInternal");
    expect(mockTrackEvent).toHaveBeenCalledTimes(1);
    expect(mockTrackEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "session-manager.oidc.reserve.auxiliary-data.error",
        properties: expect.objectContaining({
          state: aState,
          nonce: anAuxiliaryData.nonce,
          ipHash: sha256(deps.clientIP),
          failureReason: "auxiliary_data_save_failed",
        }),
        tagOverrides: { samplingEnabled: "false" },
      }),
    );
    expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
      "private-diagnostic",
    );
    expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
      deps.clientIP,
    );
  });
});

describe("OidcService#getLoginAuxiliaryData", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  const redisDeps = { redisClientSelector: mockRedisClientSelector };

  test("should return the auxiliary data when present", async () => {
    mockGet.mockResolvedValueOnce(
      JSON.stringify(LoginAuxiliaryData.encode(anAuxiliaryData)),
    );
    mockDel.mockResolvedValueOnce(1);

    const result = await getLoginAuxiliaryData(redisDeps)(aState);

    expect(result).toEqual(E.right(anAuxiliaryData));
    expect(mockDel).toHaveBeenCalledWith(`RESERVE-${aState}`);
  });

  test("should return an error when the auxiliary data is missing or expired", async () => {
    mockGet.mockResolvedValueOnce(null);

    const result = await getLoginAuxiliaryData(redisDeps)(aState);

    expect(E.isLeft(result)).toBeTruthy();
    if (E.isLeft(result)) {
      expect(result.left.message).toEqual(
        "Missing or expired OIDC login auxiliary data",
      );
    }
  });

  test("should return an error when redis rejects", async () => {
    const anError = new Error("redis error");
    mockGet.mockRejectedValueOnce(anError);

    const result = await getLoginAuxiliaryData(redisDeps)(aState);

    expect(result).toEqual(E.left(anError));
  });
});

describe("OidcService#resolveOidcEnvConfiguration", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  test("should return the resolved env config and oidc configuration", async () => {
    mockedGetOidcConfiguration.mockResolvedValueOnce(anOidcConfiguration);

    const result = await resolveOidcEnvConfiguration(
      OidcConfigurationEnvEnum.PROD,
    );

    expect(result).toEqual(
      E.right({
        envConfig: expect.objectContaining({
          clientId: "prod-client-id",
        }),
        oidcConfiguration: anOidcConfiguration,
      }),
    );
  });

  test("should return an error when the requested environment is not configured", async () => {
    vi.spyOn(OneIdConfig, "getOneIdEnvConfig").mockReturnValueOnce(
      E.left(new Error('Missing OIDC configuration for environment "UAT"')),
    );

    const result = await resolveOidcEnvConfiguration(
      OidcConfigurationEnvEnum.UAT,
    );

    expect(E.isLeft(result)).toBeTruthy();
    expect(mockedGetOidcConfiguration).not.toHaveBeenCalled();
  });

  test.each`
    case                       | value
    ${"with an error"}         | ${new Error("discovery failed")}
    ${"with a generic object"} | ${{ foo: "bar" }}
  `(
    "should return an error when OIDC discovery fails $case",
    async ({ value }) => {
      mockedGetOidcConfiguration.mockRejectedValueOnce(value);

      const result = await resolveOidcEnvConfiguration(
        OidcConfigurationEnvEnum.PROD,
      );

      expect(E.isLeft(result)).toBeTruthy();
    },
  );
});

describe("OidcService#exchangeCode", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  test("should return the decoded token response on a successful code exchange", async () => {
    const aTokenResponse = {
      access_token: "an-access-token",
      id_token: anIdToken,
      claims: () => anIdTokenClaims,
    } as unknown as client.TokenEndpointResponse &
      client.TokenEndpointResponseHelpers;

    mockedExchangeAuthorizationCode.mockResolvedValueOnce(aTokenResponse);

    const result = await exchangeCode(
      anOidcConfiguration,
      anEnvConfig,
      anAuxiliaryData,
      aCallbackSuccessInput,
    );

    expect(mockedExchangeAuthorizationCode).toHaveBeenCalledExactlyOnceWith(
      anOidcConfiguration,
      expect.any(URL),
      {
        expectedNonce: anAuxiliaryData.nonce,
        expectedState: aCallbackSuccessInput.state,
        idTokenExpected: true,
      },
    );
    expect(result).toEqual(
      E.right({
        accessToken: "an-access-token",
        claims: anIdTokenClaims,
      }),
    );
  });

  test("should return an error when the token response cannot be decoded", async () => {
    mockedExchangeAuthorizationCode.mockResolvedValueOnce({} as any);

    const result = await exchangeCode(
      anOidcConfiguration,
      anEnvConfig,
      anAuxiliaryData,
      aCallbackSuccessInput,
    );

    expect(E.isLeft(result)).toBeTruthy();
    if (E.isLeft(result)) {
      expect(result.left.message).toContain(
        "Could not decode OIDC exchange code API response",
      );
    }
  });

  test("should return an error when the id token claims cannot be decoded", async () => {
    const anInvalidIdToken = jwt.sign(
      { ...anIdTokenPayload, fiscalNumber: undefined },
      "a-test-secret",
    ) as NonEmptyString;
    mockedExchangeAuthorizationCode.mockResolvedValueOnce({
      access_token: "an-access-token",
      id_token: anInvalidIdToken,
      claims: () => anInvalidIdToken,
    } as any);

    const result = await exchangeCode(
      anOidcConfiguration,
      anEnvConfig,
      anAuxiliaryData,
      aCallbackSuccessInput,
    );

    expect(E.isLeft(result)).toBeTruthy();
    if (E.isLeft(result)) {
      expect(result.left.message).toContain(
        "Could not decode OIDC id_token claims",
      );
    }
  });

  test("should return an error when the code exchange rejects", async () => {
    const anError = new Error("code exchange failed");
    mockedExchangeAuthorizationCode.mockRejectedValueOnce(anError);

    const result = await exchangeCode(
      anOidcConfiguration,
      anEnvConfig,
      anAuxiliaryData,
      aCallbackSuccessInput,
    );

    expect(result).toEqual(E.left(anError));
  });
});

describe("OidcService#getSAMLAssertion", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  const anAccessToken = "an-access-token" as NonEmptyString;
  const anIssuer = anEnvConfig.issuer;
  const aFakeDocument = {} as Document;

  test("should return the parsed assertion document", async () => {
    mockGetSamlAssertion.mockReturnValueOnce(TE.right("<xml/>"));
    mockedSafeXMLParseFromString.mockReturnValueOnce(O.some(aFakeDocument));

    const result = await getSAMLAssertion(
      anAccessToken,
      { oneIdAPIClient: mockedOneIdAPIClient },
      anIssuer,
    );

    expect(mockGetSamlAssertion).toHaveBeenCalledExactlyOnceWith(
      anIssuer.href,
      anAccessToken,
    );
    expect(result).toEqual(
      E.right({ assertionXml: "<xml/>", assertion: aFakeDocument }),
    );
  });

  test("should return an error when the SAML assertion retrieval fails", async () => {
    const anError = new Error("could not retrieve assertion");
    mockGetSamlAssertion.mockReturnValueOnce(TE.left(anError));

    const result = await getSAMLAssertion(
      anAccessToken,
      { oneIdAPIClient: mockedOneIdAPIClient },
      anIssuer,
    );

    expect(result).toEqual(E.left(anError));
  });

  test("should return an error when the assertion parsing returns none", async () => {
    mockGetSamlAssertion.mockReturnValueOnce(TE.right("not-xml"));
    mockedSafeXMLParseFromString.mockReturnValueOnce(O.none);

    const result = await getSAMLAssertion(
      anAccessToken,
      { oneIdAPIClient: mockedOneIdAPIClient },
      anIssuer,
    );

    expect(E.isLeft(result)).toBeTruthy();
    if (E.isLeft(result)) {
      expect(result.left.message).toEqual(
        "Empty assertion returned from parsing",
      );
    }
  });
});

describe("OidcService#performSAMLAssertionChecks", () => {
  const parseAssertion = (xml: string): Document =>
    O.toUndefined(safeXMLParseFromString(xml)) as Document;

  test("should return right when all checks pass", async () => {
    const samlAssertion = parseAssertion(aSAMLAssertionXML);

    const result = await performSAMLAssertionChecks(
      samlAssertion,
      anIdTokenClaims,
      anAuxiliaryData,
    )();

    expect(result).toEqual(E.right(true));
  });

  test("should return an error when the SAML assertion has been tampered with (trailing content)", async () => {
    const tamperedXML = `${aSAMLAssertionXML}<injected>evil</injected>`;
    const samlAssertion = parseAssertion(tamperedXML);

    const result = await performSAMLAssertionChecks(
      samlAssertion,
      anIdTokenClaims,
      anAuxiliaryData,
    )();

    expect(E.isLeft(result)).toBeTruthy();
    if (E.isLeft(result)) {
      expect(result.left.message).toEqual(
        "SAML assertion has an invalid or tampered format",
      );
    }
  });

  test("should return an error when the fiscal number doesn't match the id token claims", async () => {
    const samlAssertion = parseAssertion(
      getASAMLResponse(
        "AAABBB00A00A000A" as FiscalCode,
        anAssertionRef as unknown as NonEmptyString,
        SpidLevelEnum["https://www.spid.gov.it/SpidL2"],
      ),
    );

    const result = await performSAMLAssertionChecks(
      samlAssertion,
      anIdTokenClaims,
      anAuxiliaryData,
    )();

    expect(E.isLeft(result)).toBeTruthy();
    if (E.isLeft(result)) {
      expect(result.left.message).toEqual(
        "Fiscal number mismatch between id token and SAML assertion",
      );
    }
  });

  test("should return an error when InResponseTo doesn't match the lollipop assertion ref", async () => {
    const samlAssertion = parseAssertion(
      getASAMLResponse(
        aFiscalCode,
        "a-different-assertion-ref" as NonEmptyString,
        SpidLevelEnum["https://www.spid.gov.it/SpidL2"],
      ),
    );

    const result = await performSAMLAssertionChecks(
      samlAssertion,
      anIdTokenClaims,
      anAuxiliaryData,
    )();

    expect(E.isLeft(result)).toBeTruthy();
    if (E.isLeft(result)) {
      expect(result.left.message).toEqual(
        "SAML assertion InResponseTo does not match the expected assertion ref",
      );
    }
  });

  test("should return an error when the SPID level is lower than the required minAuthLevel", async () => {
    const samlAssertion = parseAssertion(aSAMLAssertionXML);
    const lowerAcrIdTokenClaims = {
      ...anIdTokenClaims,
      acr: SpidLevelEnum["https://www.spid.gov.it/SpidL1"],
    };

    const result = await performSAMLAssertionChecks(
      samlAssertion,
      lowerAcrIdTokenClaims,
      anAuxiliaryData,
    )();

    expect(E.isLeft(result)).toBeTruthy();
    if (E.isLeft(result)) {
      expect(result.left.message).toEqual(
        "SPID authentication level lower than the requested minAuthLevel",
      );
    }
  });
});

describe("OidcService#OIDCCallback", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });
  const AGE_LIMIT = 18;

  const callbackDeps: CallbackDeps & WithIP & { req: express.Request } = {
    redisClientSelector: mockRedisClientSelector,
    fnAppAPIClient: mockedFnAppAPIClient,
    lockUserTableClient: mockedTableClient,
    fnLollipopAPIClient: mockedLollipopApiClient,
    lollipopRevokeQueueClient: mockQueueClient,
    notificationQueueClient: mockQueueClient,
    getClientErrorRedirectionUrl,
    getClientProfileRedirectionUrl,
    allowedCieTestFiscalCodes: [],
    standardTokenDurationSecs,
    lvTokenDurationSecs,
    lvLongSessionDurationSecs,
    isTestUser: () => false,
    isUserElegibleForIoLoginUrlScheme: () => false,
    appInsightsTelemetryClient: mockedAppinsightsTelemetryClient,
    isUserElegibleForFastLogin: () => false,
    isUserElegibleForValidationCookie: () => false,
    ageLimit: AGE_LIMIT,
    AuthSessionsTopicRepository: mockAuthSessionsTopicRepository,
    authSessionsTopicSender: mockServiceBusSender,
    platformInternalAPIClient: {} as PlatformInternalAPIClient,
    platformInternalAPIService: mockPlatformInternalAPIService,
    oneIdAPIClient: mockedOneIdAPIClient,
    oidcSessionRollout: loadOidcSessionRolloutConfig({
      IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL:
        "https://session-manager-internal.example.com/api/auth/v2",
      IO_SESSION_MANAGER_INTERNAL_OI_API_KEY: "test-api-key",
    }),
    clientIP: "10.0.0.1" as IPString,
    req: mockReq() as express.Request,
    validateSpidUser: vi.fn(),
    getIdentityProvider: vi.fn(),
  };

  describe("sessionManagerPt4RolloutAcsWrapper", () => {
    const baseUrl = new URL(
      "https://session-manager-internal.example.com/api/auth/v2/",
    );
    const apiKey = NonEmptyString.decode("test-api-key");
    if (E.isLeft(apiKey)) {
      throw new Error("Invalid API key fixture");
    }
    const assertion = safeXMLParseFromString(aSAMLAssertionXML);
    if (O.isNone(assertion) || !NonEmptyString.is(aSAMLAssertionXML)) {
      throw new Error("Invalid SAML assertion fixture");
    }
    const fetchMock = vi.fn<typeof fetch>();
    const user = buildSpidUserPayload(
      anIdTokenClaims,
      { assertion: assertion.value, assertionXml: aSAMLAssertionXML },
      callbackDeps.req,
    );
    const additionalProps = {
      loginType: anAuxiliaryData.loginType,
      currentUser: anAuxiliaryData.currentUser,
    };
    const wrappedAcs = sessionManagerPt4RolloutAcsWrapper({
      baseUrl,
      apiKey: apiKey.right,
    })(callbackDeps);

    beforeEach(() => {
      fetchMock.mockReset();
      vi.stubGlobal("fetch", fetchMock);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    test.each([
      { scenario: "currentUser is absent", currentUser: undefined },
      {
        scenario: "currentUser matches the verified user",
        currentUser: sha256(user.fiscalNumber),
      },
    ])(
      "soft deletes the session before delegating to ACS when $scenario",
      async ({ currentUser }) => {
        const loginProps = { ...additionalProps, currentUser };
        const response = mockAcsRedirect("https://localhost/success");
        const acs = vi.fn().mockResolvedValueOnce(response);
        mockedAcs.mockReturnValueOnce(acs);
        fetchMock.mockResolvedValueOnce(Response.json({ message: "ok" }));

        expect(await wrappedAcs(user, loginProps)).toBe(response);
        expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
          new URL(`sessions/${user.fiscalNumber}/soft-delete`, baseUrl),
          {
            method: "POST",
            headers: { "x-functions-key": apiKey.right },
            redirect: "error",
            signal: expect.any(AbortSignal),
          },
        );
        expect(mockedAcs).toHaveBeenCalledExactlyOnceWith(callbackDeps);
        expect(acs).toHaveBeenCalledExactlyOnceWith(user, loginProps);
        expect(fetchMock.mock.invocationCallOrder[0]).toBeLessThan(
          mockedAcs.mock.invocationCallOrder[0],
        );
      },
    );

    test.each([
      { scenario: "currentUser is malformed", currentUser: aState },
      {
        scenario: "currentUser belongs to a different user",
        currentUser: sha256("AAABBB00A00A000A"),
      },
    ])(
      "delegates to ACS without soft deleting when $scenario",
      async ({ currentUser }) => {
        const loginProps = { ...additionalProps, currentUser };
        const response = mockAcsRedirect("https://localhost/rejected");
        const acs = vi.fn().mockResolvedValueOnce(response);
        mockedAcs.mockReturnValueOnce(acs);

        expect(await wrappedAcs(user, loginProps)).toBe(response);
        expect(fetchMock).not.toHaveBeenCalled();
        expect(mockedAcs).toHaveBeenCalledExactlyOnceWith(callbackDeps);
        expect(acs).toHaveBeenCalledExactlyOnceWith(user, loginProps);
      },
    );

    test.each([204, 400, 403, 500])(
      "returns an internal error without calling ACS on HTTP %i",
      async (status) => {
        fetchMock.mockResolvedValueOnce(new Response(null, { status }));

        expect(await wrappedAcs(user, additionalProps)).toMatchObject({
          kind: "IResponseErrorInternal",
        });
        expect(mockedAcs).not.toHaveBeenCalled();
      },
    );

    test.each([
      ["a network error", new TypeError("fetch failed")],
      ["a timeout", new DOMException("Request timed out", "TimeoutError")],
    ])(
      "returns an internal error without calling ACS on %s",
      async (_label, error) => {
        fetchMock.mockRejectedValueOnce(error);

        expect(await wrappedAcs(user, additionalProps)).toMatchObject({
          kind: "IResponseErrorInternal",
        });
        expect(mockedAcs).not.toHaveBeenCalled();
      },
    );
  });

  test.each(["redis-rejection", "redis-decode"])(
    "should not expose diagnostic values on %s failure",
    async (failure) => {
      const sensitiveMessage = "private-diagnostic a-state a-nonce 10.0.0.1";
      if (failure === "redis-rejection") {
        mockGet.mockRejectedValueOnce(new Error(sensitiveMessage));
      } else {
        mockGet.mockResolvedValueOnce(
          JSON.stringify({ ...anAuxiliaryData, nonce: { sensitiveMessage } }),
        );
      }

      const result = await OIDCCallback(callbackDeps)(aCallbackSuccessInput);

      expect(result.kind).toBe("IResponseErrorValidation");
      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(mockedAcs).not.toHaveBeenCalled();
      expect(mockTrackEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "session-manager.oidc.callback.auxiliary-data.error",
          properties: expect.objectContaining({
            state: aState,
            ipHash: sha256(callbackDeps.clientIP),
            failureReason: "auxiliary_data_unavailable",
          }),
          tagOverrides: { samplingEnabled: "false" },
        }),
      );
      expect(mockTrackEvent.mock.calls[0][0].properties).not.toHaveProperty(
        "nonce",
      );
      expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
        "private-diagnostic",
      );
      expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
        callbackDeps.clientIP,
      );
    },
  );

  test.each(["token-decode", "claims-decode"])(
    "should not expose diagnostic values on %s failure",
    async (failure) => {
      const sensitiveMessage = "private-diagnostic a-state a-nonce 10.0.0.1";
      mockGet.mockResolvedValueOnce(
        JSON.stringify(LoginAuxiliaryData.encode(anAuxiliaryData)),
      );
      mockDel.mockResolvedValueOnce(1);
      mockedGetOidcConfiguration.mockResolvedValueOnce(anOidcConfiguration);
      mockedExchangeAuthorizationCode.mockResolvedValueOnce({
        access_token:
          failure === "token-decode" ? { sensitiveMessage } : "an-access-token",
        id_token: anIdToken,
        claims: () => ({
          ...anIdTokenClaims,
          nonce: sensitiveMessage,
          acr: sensitiveMessage,
        }),
      } as never);

      const result = await OIDCCallback(callbackDeps)(aCallbackSuccessInput);

      expect(result.kind).toBe("IResponseErrorInternal");
      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(mockedAcs).not.toHaveBeenCalled();
      expect(mockTrackEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "session-manager.oidc.callback.code-exchange.error",
          properties: expect.objectContaining({
            state: aState,
            nonce: anAuxiliaryData.nonce,
            ipHash: sha256(callbackDeps.clientIP),
            failureReason: "code_exchange_failed",
          }),
          tagOverrides: { samplingEnabled: "false" },
        }),
      );
      expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
        "private-diagnostic",
      );
      expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
        callbackDeps.clientIP,
      );
    },
  );

  test("should return IResponseErrorValidation when the login state is missing or expired", async () => {
    mockGet.mockResolvedValueOnce(null);

    const result = await OIDCCallback(callbackDeps)(aCallbackSuccessInput);

    expect(result.kind).toEqual("IResponseErrorValidation");
    expect(mockTrackEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "session-manager.oidc.callback.auxiliary-data.error",
        properties: expect.objectContaining({
          state: aState,
          ipHash: sha256(callbackDeps.clientIP),
          failureReason: "auxiliary_data_unavailable",
        }),
        tagOverrides: { samplingEnabled: "false" },
      }),
    );
  });

  test("should return IResponseErrorInternal when OIDC discovery fails", async () => {
    mockGet.mockResolvedValueOnce(
      JSON.stringify(LoginAuxiliaryData.encode(anAuxiliaryData)),
    );
    mockDel.mockResolvedValueOnce(1);
    mockedGetOidcConfiguration.mockRejectedValueOnce(
      new Error("private-diagnostic a-state a-nonce 10.0.0.1"),
    );

    const result = await OIDCCallback(callbackDeps)(aCallbackSuccessInput);

    expect(result.kind).toEqual("IResponseErrorInternal");
    expect(mockTrackEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "session-manager.oidc.callback.discovery.error",
        properties: expect.objectContaining({
          state: aState,
          nonce: anAuxiliaryData.nonce,
          ipHash: sha256(callbackDeps.clientIP),
          failureReason: "discovery_failed",
        }),
        tagOverrides: { samplingEnabled: "false" },
      }),
    );
    expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
      "private-diagnostic",
    );
    expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
      callbackDeps.clientIP,
    );
  });

  test("should return IResponseErrorInternal when the code exchange fails", async () => {
    mockGet.mockResolvedValueOnce(
      JSON.stringify(LoginAuxiliaryData.encode(anAuxiliaryData)),
    );
    mockDel.mockResolvedValueOnce(1);
    mockedGetOidcConfiguration.mockResolvedValueOnce(anOidcConfiguration);
    mockedExchangeAuthorizationCode.mockRejectedValueOnce(
      new Error("private-diagnostic a-state a-nonce 10.0.0.1"),
    );

    const result = await OIDCCallback(callbackDeps)(aCallbackSuccessInput);

    expect(result.kind).toEqual("IResponseErrorInternal");
    expect(mockTrackEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "session-manager.oidc.callback.code-exchange.error",
        properties: expect.objectContaining({
          state: aState,
          nonce: anAuxiliaryData.nonce,
          ipHash: sha256(callbackDeps.clientIP),
          failureReason: "code_exchange_failed",
        }),
        tagOverrides: { samplingEnabled: "false" },
      }),
    );
  });

  test("should return IResponseErrorInternal when the SAML assertion retrieval fails", async () => {
    mockGet.mockResolvedValueOnce(
      JSON.stringify(LoginAuxiliaryData.encode(anAuxiliaryData)),
    );
    mockDel.mockResolvedValueOnce(1);
    mockedGetOidcConfiguration.mockResolvedValueOnce(
      anOidcConfiguration as never,
    );
    mockedExchangeAuthorizationCode.mockResolvedValueOnce({
      access_token: "an-access-token",
      id_token: anIdToken,
      claims: () => anIdTokenClaims,
    } as never);
    mockGetSamlAssertion.mockReturnValueOnce(
      TE.left(new Error("private-diagnostic a-state a-nonce 10.0.0.1")),
    );

    const result = await OIDCCallback(callbackDeps)(aCallbackSuccessInput);

    expect(result.kind).toEqual("IResponseErrorInternal");
    expect(mockTrackEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "session-manager.oidc.callback.saml-assertion.error",
        properties: expect.objectContaining({
          state: aState,
          nonce: anAuxiliaryData.nonce,
          ipHash: sha256(callbackDeps.clientIP),
          failureReason: "saml_assertion_retrieval_failed",
        }),
        tagOverrides: { samplingEnabled: "false" },
      }),
    );
    expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
      "private-diagnostic",
    );
    expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
      callbackDeps.clientIP,
    );
  });

  test("should return IResponseErrorValidation when the SAML assertion verification fails", async () => {
    mockGet.mockResolvedValueOnce(
      JSON.stringify(LoginAuxiliaryData.encode(anAuxiliaryData)),
    );
    mockDel.mockResolvedValueOnce(1);
    mockedGetOidcConfiguration.mockResolvedValueOnce(
      anOidcConfiguration as never,
    );
    mockedExchangeAuthorizationCode.mockResolvedValueOnce({
      access_token: "an-access-token",
      id_token: anIdToken,
      claims: () => anIdTokenClaims,
    } as never);
    // fiscal number in the SAML assertion doesn't match the one in the id token
    mockGetSamlAssertion.mockReturnValueOnce(
      TE.right(
        getASAMLResponse(
          "AAABBB00A00A000A" as FiscalCode,
          anAssertionRef as unknown as NonEmptyString,
          SpidLevelEnum["https://www.spid.gov.it/SpidL2"],
        ),
      ),
    );

    const result = await OIDCCallback(callbackDeps)(aCallbackSuccessInput);

    expect(result.kind).toEqual("IResponseErrorValidation");
    expect(mockTrackEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "session-manager.oidc.callback.saml-verification.error",
        properties: expect.objectContaining({
          state: aState,
          nonce: anAuxiliaryData.nonce,
          ipHash: sha256(callbackDeps.clientIP),
          failureReason: "saml_verification_failed",
        }),
        tagOverrides: { samplingEnabled: "false" },
      }),
    );
  });

  test("should return IResponseErrorForbiddenNotAuthorized when the fiscal code is not allowed in UAT", async () => {
    const notAllowedClaims = (
      OidcUserClaims.decode({
        ...anIdTokenPayload,
        fiscalNumber: "TINIT-AAABBB00A00A000A",
      }) as E.Right<OidcUserClaims>
    ).right;
    mockGet.mockResolvedValueOnce(
      JSON.stringify(
        LoginAuxiliaryData.encode({
          ...anAuxiliaryData,
          oidcConfigurationEnv: OidcConfigurationEnvEnum.UAT,
        }),
      ),
    );
    mockDel.mockResolvedValueOnce(1);
    mockedGetOidcConfiguration.mockResolvedValueOnce(
      anOidcConfiguration as never,
    );
    mockedExchangeAuthorizationCode.mockResolvedValueOnce({
      access_token: "an-access-token",
      id_token: anIdToken,
      claims: () => notAllowedClaims,
    } as never);

    const result = await OIDCCallback(callbackDeps)(aCallbackSuccessInput);

    expect(result.kind).toEqual("IResponseErrorForbiddenNotAuthorized");
    expect(mockGetSamlAssertion).not.toHaveBeenCalled();
    expect(mockedAcs).not.toHaveBeenCalled();
    expect(mockTrackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        name: "session-manager.oidc.callback.whitelist.error",
        properties: expect.objectContaining({
          env: OidcConfigurationEnvEnum.UAT,
          state: aState,
          nonce: anAuxiliaryData.nonce,
          ipHash: sha256(callbackDeps.clientIP),
          failureReason: "cf_not_in_whitelist",
        }),
        tagOverrides: { samplingEnabled: "false" },
      }),
    );
    expect(JSON.stringify(mockTrackEvent.mock.calls)).not.toContain(
      notAllowedClaims.fiscalNumber,
    );
  });

  test("should continue the login flow when the fiscal code is allowed in UAT", async () => {
    const allowedFiscalCode = "ISPXNB32R82Y766D" as FiscalCode;
    const allowedPayload = {
      ...anIdTokenPayload,
      fiscalNumber: `TINIT-${allowedFiscalCode}`,
    };
    mockGet.mockResolvedValueOnce(
      JSON.stringify(
        LoginAuxiliaryData.encode({
          ...anAuxiliaryData,
          oidcConfigurationEnv: OidcConfigurationEnvEnum.UAT,
        }),
      ),
    );
    mockDel.mockResolvedValueOnce(1);
    mockedGetOidcConfiguration.mockResolvedValueOnce(
      anOidcConfiguration as never,
    );
    mockedExchangeAuthorizationCode.mockResolvedValueOnce({
      access_token: "an-access-token",
      id_token: jwt.sign(allowedPayload, "a-test-secret"),
      claims: () => allowedPayload,
    } as never);
    mockGetSamlAssertion.mockReturnValueOnce(
      TE.right(
        getASAMLResponse(
          allowedFiscalCode,
          anAssertionRef as unknown as NonEmptyString,
          allowedPayload.acr,
        ),
      ),
    );
    const anAcsResponse = mockAcsRedirect("https://localhost/success");
    mockedAcs.mockReturnValueOnce(vi.fn().mockResolvedValueOnce(anAcsResponse));

    const result = await OIDCCallback(callbackDeps)(aCallbackSuccessInput);

    expect(result).toEqual(anAcsResponse);
    expect(mockGetSamlAssertion).toHaveBeenCalledOnce();
    expect(mockTrackEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({
        name: "session-manager.oidc.callback.whitelist.error",
      }),
    );
  });

  test("should return IResponseErrorInternal when the fiscal code allow-list check reports missing OIDC configuration", async () => {
    mockGet.mockResolvedValueOnce(
      JSON.stringify(LoginAuxiliaryData.encode(anAuxiliaryData)),
    );
    mockDel.mockResolvedValueOnce(1);
    mockedGetOidcConfiguration.mockResolvedValueOnce(
      anOidcConfiguration as never,
    );
    mockedExchangeAuthorizationCode.mockResolvedValueOnce({
      access_token: "an-access-token",
      id_token: anIdToken,
      claims: () => anIdTokenClaims,
    } as never);
    vi.spyOn(OneIdConfig, "isFiscalCodeAllowed").mockReturnValueOnce(
      E.left(new Error("missing OIDC config")),
    );

    const result = await OIDCCallback(callbackDeps)(aCallbackSuccessInput);

    expect(result.kind).toEqual("IResponseErrorInternal");
    expect(mockGetSamlAssertion).not.toHaveBeenCalled();
    expect(mockedAcs).not.toHaveBeenCalled();
    expect(mockTrackEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        name: "session-manager.oidc.callback.whitelist.error",
        properties: expect.objectContaining({
          state: aState,
          nonce: anAuxiliaryData.nonce,
          ipHash: sha256(callbackDeps.clientIP),
          failureReason: "missing_oidc_configuration",
        }),
        tagOverrides: { samplingEnabled: "false" },
      }),
    );
  });

  const mockVerifiedOidcCallback = () => {
    mockGet.mockResolvedValueOnce(
      JSON.stringify(LoginAuxiliaryData.encode(anAuxiliaryData)),
    );
    mockDel.mockResolvedValueOnce(1);
    mockedGetOidcConfiguration.mockResolvedValueOnce(
      anOidcConfiguration as never,
    );
    mockedExchangeAuthorizationCode.mockResolvedValueOnce({
      access_token: "an-access-token",
      id_token: anIdToken,
      claims: () => anIdTokenClaims,
    } as never);
    mockGetSamlAssertion.mockReturnValueOnce(TE.right(aSAMLAssertionXML));
  };

  test.each([
    {
      scenario: "the flag is NONE despite a matching fiscal code",
      featureFlag: FeatureFlagEnum.NONE,
      allowedFiscalCodes: [anIdTokenClaims.fiscalNumber],
      useWrapper: false,
    },
    {
      scenario: "the flag is BETA and the fiscal code is not listed",
      featureFlag: FeatureFlagEnum.BETA,
      allowedFiscalCodes: ["AAABBB00A00A000A" as FiscalCode],
      useWrapper: false,
    },
    {
      scenario: "the flag is BETA and the fiscal code is listed",
      featureFlag: FeatureFlagEnum.BETA,
      allowedFiscalCodes: [anIdTokenClaims.fiscalNumber],
      useWrapper: true,
    },
    {
      scenario: "the flag is ALL despite an empty allowlist",
      featureFlag: FeatureFlagEnum.ALL,
      allowedFiscalCodes: [],
      useWrapper: true,
    },
    {
      scenario: "the flag is ALL despite a non-matching allowlist",
      featureFlag: FeatureFlagEnum.ALL,
      allowedFiscalCodes: ["AAABBB00A00A000A" as FiscalCode],
      useWrapper: true,
    },
  ])(
    "calls ACS after verification when $scenario",
    async ({ featureFlag, allowedFiscalCodes, useWrapper }) => {
      mockVerifiedOidcCallback();
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ message: "ok" }));
      vi.stubGlobal("fetch", fetchMock);
      const { oidcSessionRollout, ...acsCallbackDeps } = callbackDeps;
      const anAcsResponse = mockAcsRedirect("https://localhost/success");
      const mockAcsHandler = vi.fn().mockResolvedValueOnce(anAcsResponse);
      mockedAcs.mockReturnValueOnce(mockAcsHandler);

      const result = await OIDCCallback({
        ...callbackDeps,
        oidcSessionRollout: loadOidcSessionRolloutConfig({
          IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL:
            oidcSessionRollout.baseUrl.href,
          IO_SESSION_MANAGER_INTERNAL_OI_API_KEY: oidcSessionRollout.apiKey,
          FF_SM_PT4_ROLLOUT: featureFlag,
          SM_PT4_ALLOWED_FISCAL_CODES: allowedFiscalCodes.join(","),
        }),
      })(aCallbackSuccessInput);

      if (useWrapper) {
        expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
          new URL(
            `https://session-manager-internal.example.com/api/auth/v2/sessions/${anIdTokenClaims.fiscalNumber}/soft-delete`,
          ),
          expect.objectContaining({
            method: "POST",
            headers: { "x-functions-key": "test-api-key" },
          }),
        );
        expect(fetchMock.mock.invocationCallOrder[0]).toBeLessThan(
          mockedAcs.mock.invocationCallOrder[0],
        );
      } else {
        expect(fetchMock).not.toHaveBeenCalled();
      }
      expect(mockGet).toHaveBeenCalledWith(`RESERVE-${aState}`);
      expect(mockDel).toHaveBeenCalledWith(`RESERVE-${aState}`);
      expect(mockedExchangeAuthorizationCode).toHaveBeenCalledWith(
        anOidcConfiguration,
        expect.any(URL),
        {
          expectedState: aState,
          expectedNonce: anAuxiliaryData.nonce,
          idTokenExpected: true,
        },
      );
      const callbackUrl = mockedExchangeAuthorizationCode.mock.calls[0][1];
      expect(callbackUrl.searchParams.get("state")).toBe(aState);
      expect(callbackUrl.searchParams.get("code")).toBe(aCode);
      expect(mockedAcs).toHaveBeenCalledExactlyOnceWith({
        ...acsCallbackDeps,
        isUserElegibleForValidationCookie: expect.any(Function),
        validateSpidUser: expect.any(Function),
        getIdentityProvider: expect.any(Function),
      });

      const injectedValidateSpidUser =
        mockedAcs.mock.calls[0][0].validateSpidUser;
      const validatedUser = injectedValidateSpidUser({});
      expect(E.isRight(validatedUser)).toBeTruthy();
      if (E.isRight(validatedUser)) {
        expect(validatedUser.right).toEqual(
          expect.objectContaining({
            authnContextClassRef: anIdTokenClaims.acr,
            fiscalNumber: anIdTokenClaims.fiscalNumber,
            name: anIdTokenClaims.name,
            familyName: anIdTokenClaims.familyName,
            dateOfBirth: DateFromString.encode(anIdTokenClaims.dateOfBirth),
            email: anIdTokenClaims.email,
            issuer: anIdTokenClaims.idpEntityId,
            getAcsOriginalRequest: expect.any(Function),
            getAssertionXml: expect.any(Function),
            getSamlResponseXml: expect.any(Function),
          }),
        );
      }
      expect(mockAcsHandler).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          authnContextClassRef: anIdTokenClaims.acr,
          fiscalNumber: anIdTokenClaims.fiscalNumber,
          name: anIdTokenClaims.name,
          familyName: anIdTokenClaims.familyName,
          dateOfBirth: DateFromString.encode(anIdTokenClaims.dateOfBirth),
          email: anIdTokenClaims.email,
          issuer: anIdTokenClaims.idpEntityId,
          getAcsOriginalRequest: expect.any(Function),
          getAssertionXml: expect.any(Function),
          getSamlResponseXml: expect.any(Function),
        }),
        {
          loginType: anAuxiliaryData.loginType,
          currentUser: anAuxiliaryData.currentUser,
        },
      );
      expect(result).toEqual(anAcsResponse);
      expect(mockTrackEvent).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          name: "session-manager.oidc.callback.verified.info",
          properties: expect.objectContaining({
            state: aState,
            nonce: anAuxiliaryData.nonce,
            ipHash: sha256(callbackDeps.clientIP),
            env: OidcConfigurationEnvEnum.PROD,
            acr: anIdTokenClaims.acr,
            idpEntityId: anIdTokenClaims.idpEntityId,
          }),
          tagOverrides: { samplingEnabled: "false" },
        }),
      );
    },
  );

  test("returns an internal error without calling ACS if rollout fails", async () => {
    mockVerifiedOidcCallback();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await OIDCCallback({
      ...callbackDeps,
      oidcSessionRollout: {
        ...callbackDeps.oidcSessionRollout,
        isUserEligibleForSessionRollout: () => true,
      },
    })(aCallbackSuccessInput);

    expect(result.kind).toBe("IResponseErrorInternal");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(mockedAcs).not.toHaveBeenCalled();
  });
});
