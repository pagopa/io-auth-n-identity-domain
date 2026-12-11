import {
  type FiscalCode,
  type NonEmptyString,
  type ValidationError,
} from "@pagopa/hexagonal-core";
import { Result } from "neverthrow";

import { type MissingOidcConfigurationError } from "../../errors/oidc.errors.js";
import { OidcEnvironment } from "../../value-objects/oidc.vo.js";

/**
 * Settings shared by every OpenID Connect environment.
 *
 * `redirectUri` is the callback URL registered on the OIDC provider for
 * this application (shared across environments), while `baseUrl` is the
 * OIDC provider's issuer for the given environment.
 */
type BaseOidcConfig = {
  clientId: NonEmptyString;
  clientSecret: NonEmptyString;
  baseUrl: URL;
  redirectUri: URL;
};

export type ProdOidcConfig = BaseOidcConfig;

/** UAT access is restricted to the fiscal codes in `fiscalCodeWhitelist`. */
export type UatOidcConfig = BaseOidcConfig & {
  fiscalCodeWhitelist: Set<FiscalCode>;
};

/** Maps each OIDC environment to its own configuration shape. */
export type OidcConfigByEnv = {
  PROD: ProdOidcConfig;
  UAT: UatOidcConfig;
};

/** Resolved OpenID Connect configuration for a single environment. */
export type OidcConfig = OidcConfigByEnv[OidcEnvironment];

export interface OidcConfigPort {
  readonly getConfig: <E extends OidcEnvironment>(
    env: E,
  ) => Result<OidcConfigByEnv[E], ValidationError>;
  /**
   * PROD is unrestricted; other environments only allow the fiscal codes in
   * their whitelist. Returns `MissingOidcConfigurationError` when the environment is not
   * configured.
   */
  readonly isFiscalCodeAllowed: (
    env: OidcEnvironment,
    fiscalCode: FiscalCode,
  ) => Result<boolean, MissingOidcConfigurationError>;
}
