import { sha256 } from "@pagopa/io-functions-commons/dist/src/utils/crypto";
import { AssertionConsumerServiceT } from "@pagopa/io-spid-commons";
import { safeXMLParseFromString } from "@pagopa/io-spid-commons/dist/utils/samlUtils";
import { DateFromString } from "@pagopa/ts-commons/lib/dates";
import { readableReportSimplified } from "@pagopa/ts-commons/lib/reporters";
import {
  IResponseErrorInternal,
  IResponseErrorValidation,
  IResponseSuccessJson,
  ResponseErrorForbiddenNotAuthorized,
  ResponseErrorInternal,
  ResponseErrorValidation,
  ResponseSuccessJson,
} from "@pagopa/ts-commons/lib/responses";
import { NonEmptyString } from "@pagopa/ts-commons/lib/strings";
import { UrlFromString, ValidUrl } from "@pagopa/ts-commons/lib/url";
import type * as express from "express";
import * as E from "fp-ts/Either";
import * as AP from "fp-ts/lib/Apply";
import { pipe } from "fp-ts/lib/function";
import * as TE from "fp-ts/TaskEither";
import { calculateJwkThumbprint } from "jose";
import type * as client from "openid-client" with { "resolution-mode": "import" };
import type { OidcSessionRolloutConfig } from "../config/oidc-session-rollout";
import {
  getOneIdEnvConfig,
  isFiscalCodeAllowed,
  LOGIN_AUXILIARY_DATA_TTL_SECONDS,
  OidcEnvConfig,
  ONEID_HTTP_TIMEOUT_SECONDS,
} from "../config/one-id";
import * as AuthenticationController from "../controllers/authentication";
import {
  AcsDependencies,
  isDifferentUserTryingToLogin,
  validateCurrentUser,
} from "../controllers/authentication";
import { OidcConfigurationEnv } from "../generated/backend/OidcConfigurationEnv";
import { ReserveResponse } from "../generated/backend/ReserveResponse";
import { SpidAuthLevelEnum } from "../generated/backend/SpidAuthLevel";
import { SpidLevelEnum } from "../generated/backend/SpidLevel";
import { AssertionRef } from "../generated/lollipop-api/AssertionRef";
import { OneIdRepo, RedisRepo } from "../repositories";
import { getIdpFriendlyName } from "../repositories/idp-friendly-names";
import {
  exchangeAuthorizationCode,
  getOidcConfiguration,
} from "../repositories/oidc-client";
import { AdditionalLoginPropsT } from "../types/fast-login";
import {
  CallbackSuccessInput,
  ExchangeCodeAPIResponse,
  ExchangeCodeResult,
  LoginAuxiliaryData,
  OidcUserClaims,
  ReserveInput,
} from "../types/oidc";
import { SpidUser } from "../types/user";
import { AppInsightsDeps } from "../utils/appinsights";
import { WithExpressRequest } from "../utils/express";
import { log } from "../utils/logger";
import { WithIP } from "../utils/network";
import {
  getFiscalNumberFromPayload,
  getRequestIDFromResponse,
  isSpidLevelGreaterOrEqual,
  isWellFormedSAMLAssertion,
} from "../utils/spid";
import { getAndDelete, save } from "./redis-auxiliary-data";
import { getNewTokenAsync } from "./token";

export type ReserveDeps = RedisRepo.RedisRepositoryDeps & AppInsightsDeps;

const acrValuesByAuthLevel: Record<SpidAuthLevelEnum, SpidLevelEnum> = {
  [SpidAuthLevelEnum.SpidL2]: SpidLevelEnum["https://www.spid.gov.it/SpidL2"],
  [SpidAuthLevelEnum.SpidL3]: SpidLevelEnum["https://www.spid.gov.it/SpidL3"],
};

export type ReserveOutput =
  | IResponseErrorValidation
  | IResponseErrorInternal
  | IResponseSuccessJson<ReserveResponse>;

/**
 * Reserves an OIDC authorization request and returns the parameters needed to start the
 * login flow with the selected OneIdentity environment.
 *
 * The Lollipop public key is expected to have already been reserved by
 * `lollipopLoginMiddleware`, mounted upstream of
 * this endpoint as a plain express middleware.
 */
export const reserve =
  (deps: ReserveDeps & WithIP) =>
  async (input: ReserveInput): Promise<ReserveOutput> => {
    const envConfigResult = getOneIdEnvConfig(input.env);
    if (E.isLeft(envConfigResult)) {
      return ResponseErrorValidation(
        "Bad request",
        envConfigResult.left.message,
      );
    }
    const envConfig = envConfigResult.right;

    // NOTE: The public key has already been reserved (and the assertion ref
    // computed the same way) by `lollipopLoginMiddleware`, so we only need
    // to recompute the same assertion ref here to persist it in the
    // auxiliary data.
    const jwkThumbprint = await calculateJwkThumbprint(
      input.jwk,
      input.jwkPubKeyHashAlgorithm,
    );
    const lollipopAssertionRef =
      `${input.jwkPubKeyHashAlgorithm}-${jwkThumbprint}` as AssertionRef;

    const state = (await getNewTokenAsync(24)) as NonEmptyString;
    const nonce = (await getNewTokenAsync(24)) as NonEmptyString;

    let oidcConfiguration;
    try {
      oidcConfiguration = await getOidcConfiguration(
        input.env,
        envConfig,
        ONEID_HTTP_TIMEOUT_SECONDS,
      );
    } catch {
      deps.appInsightsTelemetryClient?.trackEvent({
        name: "session-manager.oidc.reserve.discovery.error",
        properties: {
          env: input.env,
          state,
          nonce,
          ipHash: sha256(deps.clientIP),
          failureReason: "discovery_failed",
        },
        tagOverrides: { samplingEnabled: "false" },
      });
      return ResponseErrorInternal(`OIDC discovery failed`);
    }

    const errorOrAuthorizationEndpoint = UrlFromString.decode(
      oidcConfiguration.serverMetadata().authorization_endpoint,
    );

    if (E.isLeft(errorOrAuthorizationEndpoint)) {
      deps.appInsightsTelemetryClient?.trackEvent({
        name: "session-manager.oidc.reserve.auth-decode.error",
        properties: {
          env: input.env,
          state,
          nonce,
          ipHash: sha256(deps.clientIP),
          failureReason: "invalid_authorization_endpoint",
        },
        tagOverrides: { samplingEnabled: "false" },
      });
      return ResponseErrorInternal(`Could not parse auth endpoint`);
    }

    const auxiliaryData: LoginAuxiliaryData = {
      clientId: envConfig.clientId,
      currentUser: input.currentUser,
      lollipopAssertionRef,
      loginType: input.loginType,
      minAuthLevel: input.minAuthLevel,
      nonce,
      oidcConfigurationEnv: input.env,
    };

    const saveResult = await save(
      state,
      auxiliaryData,
      LOGIN_AUXILIARY_DATA_TTL_SECONDS,
    )(deps)();
    if (E.isLeft(saveResult)) {
      deps.appInsightsTelemetryClient?.trackEvent({
        name: "session-manager.oidc.reserve.auxiliary-data.error",
        properties: {
          env: input.env,
          state,
          nonce,
          ipHash: sha256(deps.clientIP),
          failureReason: "auxiliary_data_save_failed",
        },
        tagOverrides: { samplingEnabled: "false" },
      });
      return ResponseErrorInternal(`Could not save auxiliary data`);
    }

    deps.appInsightsTelemetryClient?.trackEvent({
      name: "session-manager.oidc.reserve.success.info",
      properties: {
        env: input.env,
        clientId: envConfig.clientId,
        state,
        nonce,
        ipHash: sha256(deps.clientIP),
        minAuthLevel: input.minAuthLevel,
        loginType: input.loginType ?? "DEFAULT",
      },
      tagOverrides: { samplingEnabled: "false" },
    });

    return ResponseSuccessJson({
      acr_values: acrValuesByAuthLevel[input.minAuthLevel],
      client_id: envConfig.clientId,
      authorization_endpoint: errorOrAuthorizationEndpoint.right
        .href as NonEmptyString,
      nonce,
      redirect_uri: envConfig.redirectUri.href as NonEmptyString,
      state,
    });
  };

export type CallbackOutput = Awaited<
  ReturnType<AssertionConsumerServiceT<Record<string, unknown>>>
>;

export type CallbackDeps = AcsDependencies &
  OneIdRepo.OneIdAPIRepositoryDeps & {
    oidcSessionRollout: OidcSessionRolloutConfig;
  };

export type ResolvedOidcConfiguration = {
  envConfig: OidcEnvConfig;
  oidcConfiguration: client.Configuration;
};

export const getLoginAuxiliaryData =
  (deps: RedisRepo.RedisRepositoryDeps) =>
  (state: NonEmptyString): Promise<E.Either<Error, LoginAuxiliaryData>> =>
    pipe(
      getAndDelete(state)(deps),
      TE.chainEitherKW(
        E.fromOption(
          () => new Error("Missing or expired OIDC login auxiliary data"),
        ),
      ),
    )();

export const resolveOidcEnvConfiguration = async (
  env: OidcConfigurationEnv,
): Promise<E.Either<Error, ResolvedOidcConfiguration>> => {
  const envConfigResult = getOneIdEnvConfig(env);
  if (E.isLeft(envConfigResult)) {
    return envConfigResult;
  }
  const envConfig = envConfigResult.right;

  try {
    const oidcConfiguration = await getOidcConfiguration(
      env,
      envConfig,
      ONEID_HTTP_TIMEOUT_SECONDS,
    );
    return E.right({ envConfig, oidcConfiguration });
  } catch (err) {
    return E.left(err instanceof Error ? err : new Error(String(err)));
  }
};

export const exchangeCode = async (
  oidcConfiguration: client.Configuration,
  envConfig: OidcEnvConfig,
  auxiliaryData: LoginAuxiliaryData,
  input: CallbackSuccessInput,
): Promise<E.Either<Error, ExchangeCodeResult>> => {
  const currentUrl = new URL(envConfig.redirectUri.href);
  currentUrl.searchParams.set("code", input.code);
  currentUrl.searchParams.set("state", input.state);

  try {
    // NOTE: With this config, verifications are done by the library:
    // 1. using provider's public keys (JWKS, referenced via oidcConfiguration)
    //    it verifies the JWT signature
    // 2. does JWT expiration checks
    // 3. verifies that audience (aud field) is conform to our clientid
    // 4. verifies that iss matches the provider
    // 5. ensures nonce inside claims is the expected one
    const tokenResponse = await exchangeAuthorizationCode(
      oidcConfiguration,
      currentUrl,
      {
        expectedNonce: auxiliaryData.nonce,
        expectedState: input.state,
        idTokenExpected: true,
      },
    );
    return pipe(
      E.Do,
      E.bind("tokens", () =>
        pipe(
          tokenResponse,
          ExchangeCodeAPIResponse.decode,
          E.mapLeft(
            (err) =>
              new Error(
                `Could not decode OIDC exchange code API response: ${readableReportSimplified(err)}`,
              ),
          ),
        ),
      ),
      E.bind("claims", () =>
        pipe(
          tokenResponse.claims(),
          OidcUserClaims.decode,
          E.mapLeft(
            (err) =>
              new Error(
                `Could not decode OIDC id_token claims: ${readableReportSimplified(err)}`,
              ),
          ),
        ),
      ),
      E.map(({ tokens, claims }) => ({
        accessToken: tokens.access_token,
        claims,
      })),
    );
  } catch (err) {
    return E.left(err instanceof Error ? err : new Error(String(err)));
  }
};

export type SAMLAssertion = {
  assertionXml: NonEmptyString;
  assertion: Document;
};

export const getSAMLAssertion = async (
  accessToken: NonEmptyString,
  oneIdRepo: Pick<CallbackDeps, "oneIdAPIClient">,
  issuer: ValidUrl,
): Promise<E.Either<Error, SAMLAssertion>> =>
  pipe(
    oneIdRepo.oneIdAPIClient.getSamlAssertion(issuer.href, accessToken),
    TE.chainEitherKW((rawAssertion) =>
      pipe(
        NonEmptyString.decode(rawAssertion),
        E.mapLeft(() => new Error("Empty assertion returned")),
        E.chain((assertionXml) =>
          pipe(
            safeXMLParseFromString(assertionXml),
            E.fromOption(
              () => new Error("Empty assertion returned from parsing"),
            ),
            E.map((assertion) => ({ assertionXml, assertion })),
          ),
        ),
      ),
    ),
  )();

/**
 * Performs the required verifications on the SAML assertion retrieved from
 * OneIdentity, cross-checking it against the id token claims (already
 * decoded in `exchangeCode`) and the auxiliary data saved at `reserve` time:
 *
 * 1. the assertion is well formed and has not been tampered with
 * 2. `fiscalNumber` in the id token claims matches the one in the assertion
 * 3. the assertion `InResponseTo` matches the lollipop assertion ref sent
 *    with the original authorization request
 * 4. the SPID level granted by the assertion (via the id token `acr` claim)
 *    is equal or greater than the requested `minAuthLevel`
 */
export const performSAMLAssertionChecks = (
  samlAssertion: Document,
  idTokenClaims: OidcUserClaims,
  auxiliaryData: LoginAuxiliaryData,
): TE.TaskEither<Error, true> =>
  pipe(
    AP.sequenceT(TE.ApplicativePar)(
      TE.fromPredicate(
        () => isWellFormedSAMLAssertion(samlAssertion),
        () => new Error("SAML assertion has an invalid or tampered format"),
      )(samlAssertion),
      pipe(
        getFiscalNumberFromPayload(samlAssertion),
        E.fromOption(
          () =>
            new Error("Could not extract fiscalNumber from the SAML assertion"),
        ),
        E.chain((samlFiscalNumber) =>
          samlFiscalNumber === idTokenClaims.fiscalNumber
            ? E.right(true as const)
            : E.left(
                new Error(
                  "Fiscal number mismatch between id token and SAML assertion",
                ),
              ),
        ),
        TE.fromEither,
      ),
      pipe(
        getRequestIDFromResponse(samlAssertion),
        E.fromOption(
          () =>
            new Error("Could not extract InResponseTo from the SAML assertion"),
        ),
        E.chain((inResponseTo) =>
          inResponseTo === auxiliaryData.lollipopAssertionRef
            ? E.right(true as const)
            : E.left(
                new Error(
                  "SAML assertion InResponseTo does not match the expected assertion ref",
                ),
              ),
        ),
        TE.fromEither,
      ),
      pipe(
        isSpidLevelGreaterOrEqual(idTokenClaims.acr, auxiliaryData.minAuthLevel)
          ? E.right(true as const)
          : E.left(
              new Error(
                "SPID authentication level lower than the requested minAuthLevel",
              ),
            ),
        TE.fromEither,
      ),
    ),
    TE.map((_) => true as const),
  );

/**
 * Builds the SPID-user shaped payload consumed by `acs` from the OneIdentity
 * id_token claims. `dateOfBirth` is re-encoded as a string because acs
 * consumes it as such.
 */
export const buildSpidUserPayload = (
  claims: OidcUserClaims,
  { assertionXml }: SAMLAssertion,
  req: express.Request,
): SpidUser => ({
  authnContextClassRef: claims.acr,
  dateOfBirth: DateFromString.encode(claims.dateOfBirth),
  email: claims.email,
  familyName: claims.familyName,
  fiscalNumber: claims.fiscalNumber,
  getAcsOriginalRequest: () => req,
  getAssertionXml: () => assertionXml,
  getSamlResponseXml: () => assertionXml,
  // `issuer` is the SPID identity provider identifier
  issuer: claims.idpEntityId,
  name: claims.name,
});

export const OIDCCallback =
  (deps: CallbackDeps & WithExpressRequest & WithIP) =>
  async (input: CallbackSuccessInput): Promise<CallbackOutput> => {
    const auxiliaryDataResult = await getLoginAuxiliaryData(deps)(input.state);
    if (E.isLeft(auxiliaryDataResult)) {
      // the state is either unknown/forged or has already been consumed,
      // hence not retriable
      deps.appInsightsTelemetryClient?.trackEvent({
        name: "session-manager.oidc.callback.auxiliary-data.error",
        properties: {
          state: input.state,
          ipHash: sha256(deps.clientIP),
          failureReason: "auxiliary_data_unavailable",
        },
        tagOverrides: { samplingEnabled: "false" },
      });
      return ResponseErrorValidation(
        "Bad request",
        "Missing or expired login state",
      );
    }
    const auxiliaryData = auxiliaryDataResult.right;

    const envConfigurationResult = await resolveOidcEnvConfiguration(
      auxiliaryData.oidcConfigurationEnv,
    );
    if (E.isLeft(envConfigurationResult)) {
      deps.appInsightsTelemetryClient?.trackEvent({
        name: "session-manager.oidc.callback.discovery.error",
        properties: {
          env: auxiliaryData.oidcConfigurationEnv,
          state: input.state,
          nonce: auxiliaryData.nonce,
          ipHash: sha256(deps.clientIP),
          failureReason: "discovery_failed",
        },
        tagOverrides: { samplingEnabled: "false" },
      });
      return ResponseErrorInternal("OIDC discovery failed");
    }
    const { envConfig, oidcConfiguration } = envConfigurationResult.right;

    const exchangeResult = await exchangeCode(
      oidcConfiguration,
      envConfig,
      auxiliaryData,
      input,
    );
    if (E.isLeft(exchangeResult)) {
      deps.appInsightsTelemetryClient?.trackEvent({
        name: "session-manager.oidc.callback.code-exchange.error",
        properties: {
          env: auxiliaryData.oidcConfigurationEnv,
          state: input.state,
          nonce: auxiliaryData.nonce,
          ipHash: sha256(deps.clientIP),
          failureReason: "code_exchange_failed",
        },
        tagOverrides: { samplingEnabled: "false" },
      });
      return ResponseErrorInternal("OIDC code exchange failed");
    }

    const { accessToken: access_token, claims } = exchangeResult.right;

    const isFiscalCodeAllowedResult = isFiscalCodeAllowed(
      auxiliaryData.oidcConfigurationEnv,
      claims.fiscalNumber,
    );
    if (E.isLeft(isFiscalCodeAllowedResult)) {
      deps.appInsightsTelemetryClient?.trackEvent({
        name: "session-manager.oidc.callback.whitelist.error",
        properties: {
          env: auxiliaryData.oidcConfigurationEnv,
          state: input.state,
          nonce: auxiliaryData.nonce,
          ipHash: sha256(deps.clientIP),
          failureReason: "missing_oidc_configuration",
          idpEntityId: claims.idpEntityId,
          acr: claims.acr,
        },
        tagOverrides: { samplingEnabled: "false" },
      });
      return ResponseErrorInternal("Missing OIDC configuration");
    }
    if (!isFiscalCodeAllowedResult.right) {
      deps.appInsightsTelemetryClient?.trackEvent({
        name: "session-manager.oidc.callback.whitelist.error",
        properties: {
          env: auxiliaryData.oidcConfigurationEnv,
          state: input.state,
          nonce: auxiliaryData.nonce,
          ipHash: sha256(deps.clientIP),
          failureReason: "cf_not_in_whitelist",
          idpEntityId: claims.idpEntityId,
          acr: claims.acr,
        },
        tagOverrides: { samplingEnabled: "false" },
      });
      return ResponseErrorForbiddenNotAuthorized;
    }

    const getSAMLAssertionResult = await getSAMLAssertion(
      access_token,
      deps,
      envConfig.issuer,
    );
    if (E.isLeft(getSAMLAssertionResult)) {
      deps.appInsightsTelemetryClient?.trackEvent({
        name: "session-manager.oidc.callback.saml-assertion.error",
        properties: {
          env: auxiliaryData.oidcConfigurationEnv,
          state: input.state,
          nonce: auxiliaryData.nonce,
          ipHash: sha256(deps.clientIP),
          failureReason: "saml_assertion_retrieval_failed",
          idpEntityId: claims.idpEntityId,
          acr: claims.acr,
        },
        tagOverrides: { samplingEnabled: "false" },
      });
      return ResponseErrorInternal("SAML assertion retrieval failed");
    }
    const samlAssertion = getSAMLAssertionResult.right;

    const verifySAMLAssertionResult = await performSAMLAssertionChecks(
      samlAssertion.assertion,
      claims,
      auxiliaryData,
    )();
    if (E.isLeft(verifySAMLAssertionResult)) {
      deps.appInsightsTelemetryClient?.trackEvent({
        name: "session-manager.oidc.callback.saml-verification.error",
        properties: {
          env: auxiliaryData.oidcConfigurationEnv,
          state: input.state,
          nonce: auxiliaryData.nonce,
          ipHash: sha256(deps.clientIP),
          failureReason: "saml_verification_failed",
          idpEntityId: claims.idpEntityId,
          acr: claims.acr,
        },
        tagOverrides: { samplingEnabled: "false" },
      });
      return ResponseErrorValidation(
        "Bad request",
        "SAML assertion verification failed",
      );
    }

    const userPayload = buildSpidUserPayload(
      claims,
      getSAMLAssertionResult.right,
      deps.req,
    );

    const additionalProps: AdditionalLoginPropsT = {
      loginType: auxiliaryData.loginType,
      currentUser: auxiliaryData.currentUser,
    };

    deps.appInsightsTelemetryClient?.trackEvent({
      name: "session-manager.oidc.callback.verified.info",
      properties: {
        env: auxiliaryData.oidcConfigurationEnv,
        state: input.state,
        nonce: auxiliaryData.nonce,
        ipHash: sha256(deps.clientIP),
        acr: claims.acr,
        idpEntityId: claims.idpEntityId,
      },
      tagOverrides: { samplingEnabled: "false" },
    });

    // The validation cookie is not part of the OIDC callback flow, so the user
    // is marked as not eligible to make `acs` skip the cookie check.
    const { oidcSessionRollout: oidcSessionRollout, ...callbackDeps } = deps;
    const acsDependencies: AcsDependencies = {
      ...callbackDeps,
      isUserElegibleForValidationCookie: () => false,
      // Return an already built SPID-user payload.
      validateSpidUser: (_rawValue: unknown) => E.right(userPayload),
      getIdentityProvider: (issuer) =>
        getIdpFriendlyName(auxiliaryData.oidcConfigurationEnv, issuer),
    };
    const handleAcs = oidcSessionRollout.isUserEligibleForSessionRollout(
      userPayload.fiscalNumber,
    )
      ? sessionManagerPt4RolloutAcsWrapper({
          ...oidcSessionRollout,
          oidcConfigurationEnv: auxiliaryData.oidcConfigurationEnv,
        })(acsDependencies)
      : AuthenticationController.acs(acsDependencies);
    return handleAcs(userPayload, additionalProps);
  };

type SessionManagerPt4RolloutDeps = {
  /** Full IO Session Manager Internal OI API base URL, including its base path. */
  readonly baseUrl: URL;
  readonly apiKey: NonEmptyString;
};

const SESSION_SOFT_DELETE_TIMEOUT_MS = 5_000;

/** Use only with a verified OIDC user: the soft delete runs before ACS.
 * I duplicated a few checks from the main ACS flow to ensure safety: if there any problem with these checks, the soft delete will not proceed and then the original ACS function will handle them properly. */
export const sessionManagerPt4RolloutAcsWrapper =
  ({
    baseUrl,
    apiKey,
    oidcConfigurationEnv,
  }: SessionManagerPt4RolloutDeps & {
    oidcConfigurationEnv: OidcConfigurationEnv;
  }) =>
  (acsDependencies: AcsDependencies) =>
  async (
    userPayload: SpidUser,
    additionalProps?: AdditionalLoginPropsT,
  ): Promise<CallbackOutput> => {
    const currentUserValidationResult = validateCurrentUser(additionalProps);
    if (E.isRight(currentUserValidationResult)) {
      const currentUserFiscalCodeOption = currentUserValidationResult.right;
      if (
        !isDifferentUserTryingToLogin(
          userPayload.fiscalNumber,
          currentUserFiscalCodeOption,
        )
      ) {
        const softDeleteResult = await softDeleteUserSessionOnNew({
          baseUrl,
          apiKey,
        })(userPayload);
        if (softDeleteResult) {
          acsDependencies.appInsightsTelemetryClient?.trackEvent({
            name: "session-manager.oidc.callback.rollout.error",
            properties: {
              spidFiscalNumberSha256: sha256(userPayload.fiscalNumber),
              failureReason: softDeleteResult.detail,
              idpEntityId: userPayload.issuer,
              env: oidcConfigurationEnv,
            },
            tagOverrides: { samplingEnabled: "false" },
          });
          return softDeleteResult;
        }
      }
    }

    return AuthenticationController.acs(acsDependencies)(
      userPayload,
      additionalProps,
    );
  };

const softDeleteUserSessionOnNew =
  ({ baseUrl, apiKey }: SessionManagerPt4RolloutDeps) =>
  async (userPayload: SpidUser) => {
    const url = new URL(baseUrl);
    url.pathname = `${url.pathname.replace(/\/+$/, "")}/sessions/${encodeURIComponent(userPayload.fiscalNumber)}/soft-delete`;
    url.search = "";
    url.hash = "";

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "x-functions-key": apiKey },
        redirect: "error",
        signal: AbortSignal.timeout(SESSION_SOFT_DELETE_TIMEOUT_MS),
      });
      await response.body?.cancel();
      if (response.status !== 200) {
        log.error(
          "OIDC rollout: session soft delete returned HTTP %d",
          response.status,
        );
        return ResponseErrorInternal("Session soft delete failed");
      }
    } catch (error) {
      log.error(
        "OIDC rollout: session soft delete request failed (%s)",
        error instanceof Error ? error.name : "unknown error",
      );
      return ResponseErrorInternal("Session soft delete failed");
    }
  };
