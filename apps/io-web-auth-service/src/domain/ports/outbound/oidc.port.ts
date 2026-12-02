import { NonEmptyString } from "@pagopa/hexagonal-core";
import { type Result } from "neverthrow";

import {
  type AuthorizationEndpointError,
  type ExchangeError,
  type MissingOidcConfigurationError,
} from "../../errors/oidc.errors.js";
import { type OidcClaims } from "../../value-objects/oidc-claims.vo.js";
import { type OidcEnvironment } from "../../value-objects/oidc.vo.js";

import { type OidcConfigByEnv } from "./oidc-config.port.js";

/**
 * Parameters required to exchange an OIDC authorization code for tokens.
 *
 * `code` and `state` are the values received on the callback; `state` and
 * `expectedNonce` are validated against the values reserved at the start of the
 * login flow (stored server-side keyed by `state`) to prevent replay/CSRF.
 */
export type OidcExchangeParams = {
  env: OidcEnvironment;
  code: NonEmptyString;
  state: NonEmptyString;
  expectedNonce: NonEmptyString;
};

/** Outbound port towards the OpenID Connect provider (OneIdentity). */
export interface OidcClientPort {
  /**
   * Performs the authorization-code grant and returns the validated ID token
   * claims.
   * Returns a `MissingOidcConfigurationError` when the environment is
   * not configured, an `OidcDiscoveryError` when provider discovery fails,
   * or an `OidcCodeExchangeError` when the grant fails or the ID token
   * claims are invalid.
   */
  readonly exchange: (
    params: OidcExchangeParams,
  ) => Promise<Result<OidcClaims, ExchangeError>>;

  /**
   * Returns the parsed {@link OidcConfig} of the given environment, without
   * triggering provider discovery.
   * Returns a `MissingOidcConfigurationError` when the environment is
   * not configured.
   */
  readonly getOidcConfig: <E extends OidcEnvironment>(
    env: E,
  ) => Result<OidcConfigByEnv[E], MissingOidcConfigurationError>;

  /**
   * Returns the OIDC `authorization_endpoint` discovered from the provider
   * well-known metadata for the given environment.
   * Missing environment configuration is reported separately from provider
   * discovery failures.
   */
  readonly getAuthorizationEndpoint: (
    env: OidcEnvironment,
  ) => Promise<Result<URL, AuthorizationEndpointError>>;
}
