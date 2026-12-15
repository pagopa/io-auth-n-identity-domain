import {
  AuthenticationError,
  FiscalCode,
  ForbiddenError,
  GenericError,
  NonEmptyString,
  NotFoundError,
  UseCase,
  ValidationError,
} from "@pagopa/hexagonal-core";
import {
  IPString,
  LollipopAssertionRef,
  toSha256,
} from "@pagopa/io-auth-n-identity-domain";
import { AuthEvent, SpidLevel } from "@pagopa/io-auth-n-identity-session";
import type { ClientSessionToken } from "@pagopa/io-auth-n-identity-session/value-objects";
import type { AuthEventPort } from "@pagopa/io-session-manager-core";
import { err, ok } from "neverthrow";

import { AuxiliaryDataPort } from "../../domain/ports/outbound/auxiliary-data.port.js";
import { IdentityAssertionFetcherPort } from "../../domain/ports/outbound/identity-assertion-fetcher.port.js";
import { OidcClientPort } from "../../domain/ports/outbound/oidc.port.js";
import { SpidAuthLevel } from "../../domain/value-objects/login.vo.js";
import { toFullyQualifiedSpidLevel } from "../../utils/spid.js";

import { ActivateUserSessionUseCase } from "./activate-user-session.use-case.js";
import type { ValidateProfileLocksUseCase } from "./validate-profile-locks.use-case.js";

import type { Logger } from "@pagopa/hexagonal-core/domain/ports";

const INVALID_CALLBACK_ERROR_MESSAGE = "error occurred" as NonEmptyString;
export const AUTHENTICATION_LOCKED_ERROR = "1002" as NonEmptyString;
export const DIFFERENT_USER_ACTIVE_SESSION_LOGIN_ERROR_CODE =
  "1004" as NonEmptyString;

export const OUTCOME_SUCCESS = "success";
export const OUTCOME_ERROR = "error";

// Decoded OIDC callback: `state` is always present; a present `code` marks a
// success response, otherwise it is a provider error response
// (`error`/`error_description`, RFC 6749 §4.1.2.1).
export type OidcCallbackParams = {
  state: NonEmptyString;
  code?: NonEmptyString;
  error?: NonEmptyString;
  error_description?: NonEmptyString;
};

export type HandleOidcCallbackInput = {
  callback: OidcCallbackParams;
  ipAddress: IPString;
};

export type HandleOidcCallbackDeps = {
  auxiliaryDataPort: AuxiliaryDataPort;
  oidcPort: OidcClientPort;
  authEventPort: AuthEventPort;
  identityAssertionFetcherPort: IdentityAssertionFetcherPort;
  validateProfileLocksUseCase: ValidateProfileLocksUseCase;
  activateUserSessionUseCase: ActivateUserSessionUseCase;
  logger: Logger;
};

// Business outcome of the callback.
// Either a session token or the optional error query parameters forwarded to
// the client error page.
// Field "outcome" is used to make the code clearer and easier to read but it has not any functional use.
export type HandleOidcCallbackOutput =
  | {
      readonly outcome: typeof OUTCOME_SUCCESS;
      readonly token: ClientSessionToken;
    }
  | {
      readonly outcome: typeof OUTCOME_ERROR;
      readonly errorCode?: NonEmptyString;
      readonly errorMessage?: NonEmptyString;
    };

// ---------------------------------------------------------------
// Orchestrates the OIDC callback: retrieves the login auxiliary
// data, exchanges the authorization code for the ID token claims,
// then validates profile locks before delegating to session activation.
// ---------------------------------------------------------------

export const makeHandleOidcCallbackUseCase =
  (
    deps: HandleOidcCallbackDeps,
  ): UseCase<
    HandleOidcCallbackInput,
    HandleOidcCallbackOutput,
    AuthenticationError | ValidationError | ForbiddenError | GenericError
  > =>
  async ({ callback, ipAddress }) => {
    // Retrieve (and, once on Redis getDel, consume) the reserved login data
    // even for an error response, so the state cannot be replayed.

    const auxiliaryDataResult = await deps.auxiliaryDataPort.retrieve(
      callback.state,
    );
    if (auxiliaryDataResult.isErr()) {
      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.auxiliary-data.error",
        properties: {
          eventData: JSON.stringify(callback.state),
          message: auxiliaryDataResult.error.message,
        },
      });

      return auxiliaryDataResult.error instanceof NotFoundError
        ? err(new AuthenticationError())
        : err(new GenericError(auxiliaryDataResult.error.message));
    }
    const auxiliaryData = auxiliaryDataResult.value;

    if (callback.code === undefined) {
      const errorMessage = callback.error ?? INVALID_CALLBACK_ERROR_MESSAGE;

      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.received-code.error",
        properties: {
          message: `No code received in callback by OI: ${errorMessage}`,
        },
      });

      return ok({
        outcome: OUTCOME_ERROR,
        errorCode: parseErrorCode(callback.error_description),
        errorMessage: errorMessage,
      });
    }

    /**********************/
    /* OIDC code exchange */
    /**********************/
    const exchangeResult = await deps.oidcPort.exchange({
      env: auxiliaryData.oidcConfigurationEnv,
      code: callback.code,
      state: callback.state,
      expectedNonce: auxiliaryData.nonce,
    });
    if (exchangeResult.isErr()) {
      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.code-exchange.error",
        properties: {
          eventData: JSON.stringify({
            env: auxiliaryData.oidcConfigurationEnv,
            code: callback.code,
            state: callback.state,
            expectedNonce: auxiliaryData.nonce,
          }),
          message: exchangeResult.error.message,
        },
      });
      return err(exchangeResult.error);
    }

    const isFiscalCodeAllowedResult = deps.oidcPort.isFiscalCodeAllowed(
      auxiliaryData.oidcConfigurationEnv,
      exchangeResult.value.claims.fiscalNumber,
    );
    if (isFiscalCodeAllowedResult.isErr()) {
      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.fiscal-code-verification.error",
        properties: {
          eventData: JSON.stringify({
            fiscalCode: exchangeResult.value.claims.fiscalNumber,
            env: auxiliaryData.oidcConfigurationEnv,
          }),
          message: isFiscalCodeAllowedResult.error.message,
        },
      });
      return err(isFiscalCodeAllowedResult.error);
    }

    if (!isFiscalCodeAllowedResult.value) {
      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.fiscal-code-verification.error",
        properties: {
          eventData: JSON.stringify({
            fiscalCode: exchangeResult.value.claims.fiscalNumber,
            env: auxiliaryData.oidcConfigurationEnv,
          }),
          message: "Fiscal code not allowed for this environment",
        },
      });
      return err(new ForbiddenError());
    }

    const idTokenClaims = exchangeResult.value.claims;

    /***********************************/
    /* OIDC ID token claims validation */
    /***********************************/
    if (
      !isSpidLevelGreaterOrEqual(idTokenClaims.acr, auxiliaryData.minAuthLevel)
    ) {
      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.min-auth-level.error",
        properties: {
          eventData: JSON.stringify({
            acr: idTokenClaims.acr,
            minAuthLevel: auxiliaryData.minAuthLevel,
          }),
          message: "Min auth level not satisfied by the received SPID level",
        },
      });

      return err(
        new ValidationError(
          `Insufficient SPID level: required ${auxiliaryData.minAuthLevel}, received ${idTokenClaims.acr.replace("https://www.spid.gov.it/", "")}`,
        ),
      );
    }

    if (
      auxiliaryData.currentUser &&
      auxiliaryData.currentUser !== toSha256(idTokenClaims.fiscalNumber)
    ) {
      sendRejectedLoginEvent(deps)({
        ...createBaseRejectedLoginEventData(
          idTokenClaims.fiscalNumber,
          ipAddress,
          auxiliaryData.lollipopAssertionRef,
        ),
        rejectionCause: "cf_mismatch",
        currentFiscalCodeHash: auxiliaryData.currentUser,
      });

      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.user-mismatch.error",
        properties: {
          eventData: JSON.stringify({
            currentUser: auxiliaryData.currentUser,
            idTokenClaims: idTokenClaims.acr,
          }),
          message: "User mismatch between auxiliary data and id token",
        },
      });
      return ok({
        outcome: OUTCOME_ERROR,
        errorCode: DIFFERENT_USER_ACTIVE_SESSION_LOGIN_ERROR_CODE,
      });
    }

    /********************************/
    /* Identity assertion retrieval */
    /********************************/
    const assertionResult =
      await deps.identityAssertionFetcherPort.getAssertion(
        auxiliaryData.oidcConfigurationEnv,
        exchangeResult.value.accessToken,
      );
    if (assertionResult.isErr()) {
      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.saml-assertion.error",
        properties: {
          eventData: JSON.stringify({
            env: auxiliaryData.oidcConfigurationEnv,
          }),
          message: assertionResult.error.message,
        },
      });
      const error = assertionResult.error;
      switch (error.kind) {
        case "ValidationError":
          return err(new GenericError(error.message));
        case "GenericError":
          return err(error);
        default: {
          const _exhaustiveCheck: never = error;
          return err(new GenericError("Unhandled error"));
        }
      }
    }
    const assertion = assertionResult.value;

    /*****************************************/
    /* Identity assertion consistency checks */
    /*****************************************/
    if (assertion.claims.fiscalCode !== idTokenClaims.fiscalNumber) {
      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.saml-verification.error",
        properties: {
          eventData: JSON.stringify({
            claimsFiscalCode: assertion.claims.fiscalCode,
          }),
          message:
            "Fiscal code mismatch between id token and identity assertions",
        },
      });
      return err(
        new ValidationError(
          `Fiscal number mismatch between id token and ${assertion.type} identity assertion`,
        ),
      );
    }

    if (assertion.assertionRef !== auxiliaryData.lollipopAssertionRef) {
      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.saml-verification.error",
        properties: {
          eventData: JSON.stringify({
            assertionAssertionRef: assertion.assertionRef,
            lollipopAssertionRef: auxiliaryData.lollipopAssertionRef,
          }),
          message:
            "AssertionRef mismatch between identity assertions and auxiliary data",
        },
      });
      return err(
        new ValidationError(
          `Assertion reference mismatch between auxiliary data and ${assertion.type} identity assertion`,
        ),
      );
    }

    /****************************/
    /* Profile locks validation */
    /****************************/

    const validateProfileLocksResult = await deps.validateProfileLocksUseCase({
      fiscalCode: idTokenClaims.fiscalNumber,
      checks:
        idTokenClaims.acr === "https://www.spid.gov.it/SpidL3"
          ? ["technical"]
          : ["user-set", "technical"],
    });
    if (validateProfileLocksResult.isErr()) {
      const error = validateProfileLocksResult.error;
      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.validate-profile-locks.error",
        properties: {
          eventData: JSON.stringify({
            fiscalCode: idTokenClaims.fiscalNumber,
            checks:
              idTokenClaims.acr === "https://www.spid.gov.it/SpidL3"
                ? ["technical"]
                : ["user-set", "technical"],
          }),
          message: validateProfileLocksResult.error.message,
        },
      });
      switch (error.kind) {
        case "ForbiddenError":
          switch (error.tag) {
            case "profile-locked":
              console.warn("User is locked:", error);
              sendRejectedLoginEvent(deps)({
                ...createBaseRejectedLoginEventData(
                  idTokenClaims.fiscalNumber,
                  ipAddress,
                  auxiliaryData.lollipopAssertionRef,
                ),
                rejectionCause: "auth_lock",
              });
              return ok({
                outcome: OUTCOME_ERROR,
                errorCode: AUTHENTICATION_LOCKED_ERROR,
              });
            case "technical-profile-locked": {
              console.warn("User is technical-locked:", error);
              sendRejectedLoginEvent(deps)({
                ...createBaseRejectedLoginEventData(
                  idTokenClaims.fiscalNumber,
                  ipAddress,
                  auxiliaryData.lollipopAssertionRef,
                ),
                rejectionCause: "ongoing_user_deletion",
              });
              return err(error);
            }
            default:
              const _exhaustiveCheck: never = error;
              return err(new GenericError("Unhandled forbidden error"));
          }
        case "GenericError":
          const genericErrorMessage = "Error while validating user";
          console.error(error);
          return err(new GenericError(genericErrorMessage));
        default: {
          const _exhaustiveCheck: never = error;
          return err(new GenericError("Unhandled error"));
        }
      }
    }

    /***************************/
    /* User session activation */
    /***************************/
    const newSessionToken = {
      fiscalCode: idTokenClaims.fiscalNumber,
      name: idTokenClaims.name,
      familyName: idTokenClaims.familyName,
      dateOfBirth: idTokenClaims.dateOfBirth,
      spidLevel: idTokenClaims.acr,
      spidEmail: idTokenClaims.email,
      ipAddress,
      loginType: auxiliaryData.loginType,
      //TODO: map to readable Identity Provider name
      idp: idTokenClaims.idpEntityId,
    };
    const activateResult = await deps.activateUserSessionUseCase({
      sessionToken: newSessionToken,
      assertion: {
        assertionRef: assertion.assertionRef,
        rawAssertion: assertion.rawAssertion,
        type: assertion.type,
      },
      oidcEnvironment: auxiliaryData.oidcConfigurationEnv,
    });
    if (activateResult.isErr()) {
      deps.logger.trackEvent({
        name: "session-manager.oidc.callback.validate-profile-locks.error",
        properties: {
          eventData: JSON.stringify({
            assertion: {
              assertionRef: assertion.assertionRef,
              rawAssertion: assertion.rawAssertion,
              type: assertion.type,
            },
            oidcEnvironment: auxiliaryData.oidcConfigurationEnv,
          }),
          message: activateResult.error.message,
        },
      });

      return err(activateResult.error);
    }

    deps.logger.trackEvent({
      name: "session-manager.oidc.callback.verified.info",
      properties: {
        eventData: JSON.stringify({
          env: auxiliaryData.oidcConfigurationEnv,
          state: callback.state,
          nonce: auxiliaryData.nonce,
          ipHash: toSha256(ipAddress),
          acr: idTokenClaims.acr,
          idpEntityId: idTokenClaims.idpEntityId,
        }),
      },
    });

    return ok({ outcome: OUTCOME_SUCCESS, token: activateResult.value });
  };

const parseErrorCode = (
  errorDescription?: NonEmptyString,
): NonEmptyString | undefined => {
  const parsedErrorCode = Number.parseInt(errorDescription ?? "", 10);
  return parsedErrorCode
    ? (String(parsedErrorCode) as NonEmptyString)
    : undefined;
};

const SPID_LEVEL_ORDER: Record<SpidLevel, number> = {
  "https://www.spid.gov.it/SpidL1": 1,
  "https://www.spid.gov.it/SpidL2": 2,
  "https://www.spid.gov.it/SpidL3": 3,
};

/**
 * Compares a SPID level (as carried by the claim, in its
 * canonical URL form) against a SPID auth level, returning `true` if
 * `spidLevelReceived` grants an authentication level equal or greater than `minAuthLevel`.
 *
 * SpidL1 < SpidL2 < SpidL3
 */
const isSpidLevelGreaterOrEqual = (
  spidLevelReceived: SpidLevel,
  minAuthLevel: SpidAuthLevel,
): boolean =>
  SPID_LEVEL_ORDER[spidLevelReceived] >=
  SPID_LEVEL_ORDER[toFullyQualifiedSpidLevel(minAuthLevel)];

const createBaseRejectedLoginEventData = (
  fiscalCode: FiscalCode,
  ip: IPString,
  lollipopAssertionRef: LollipopAssertionRef,
): Omit<
  Extract<AuthEvent, { eventType: "rejected_login" }>,
  "rejectionCause"
> => ({
  eventType: "rejected_login",
  fiscalCode,
  ip,
  loginId: lollipopAssertionRef as NonEmptyString,
  ts: new Date(),
});

/**
 * Sends a fire-and-forget rejected login event using the provided authEventPort.
 * @param deps The dependencies required to send the rejected login event, including the authEventPort.
 * @returns A function that takes a rejected login event and sends it (fire-and-forget) using the provided authEventPort.
 */
const sendRejectedLoginEvent =
  (deps: { authEventPort: AuthEventPort }) =>
  (event: Extract<AuthEvent, { eventType: "rejected_login" }>): void => {
    const logFailure = (error: unknown): void =>
      console.error(
        `Failed to send rejected_login (${event.rejectionCause}) auth event:`,
        error,
      );

    deps.authEventPort.sendEvent(event).then((result) => {
      if (result.isErr()) {
        logFailure(result.error);
      }
    }, logFailure);
  };
