import { FiscalCode, ValidationError } from "@pagopa/hexagonal-core";
import { err, ok, type Result } from "neverthrow";

import { MissingOidcConfigurationError } from "../../domain/errors/oidc.errors.js";
import {
  OidcConfigByEnv,
  OidcConfigPort,
  ProdOidcConfig,
  UatOidcConfig,
} from "../../domain/ports/outbound/oidc-config.port.js";
import { OneIdConfig } from "../../domain/value-objects/configs/one-id.vo.js";
import { OidcEnvironment } from "../../domain/value-objects/oidc.vo.js";

export class InMemoryOidcConfigAdapter implements OidcConfigPort {
  private readonly configByEnv: {
    PROD: ProdOidcConfig;
    UAT?: UatOidcConfig;
  };

  constructor(env: OneIdConfig) {
    const redirectUri = env.ONEID_PROD_REDIRECT_URI;

    this.configByEnv = {
      PROD: {
        clientId: env.ONEID_PROD_CLIENT_ID,
        clientSecret: env.ONEID_PROD_CLIENT_SECRET,
        baseUrl: env.ONEID_PROD_ISSUER,
        redirectUri,
      },
      ...(env.ONEID_UAT_CLIENT_ID &&
      env.ONEID_UAT_CLIENT_SECRET &&
      env.ONEID_UAT_ISSUER &&
      env.ONEID_UAT_ALLOWED_FISCAL_CODES
        ? {
            UAT: {
              clientId: env.ONEID_UAT_CLIENT_ID,
              clientSecret: env.ONEID_UAT_CLIENT_SECRET,
              baseUrl: env.ONEID_UAT_ISSUER,
              redirectUri,
              fiscalCodeWhitelist: env.ONEID_UAT_ALLOWED_FISCAL_CODES,
            },
          }
        : {}),
    };
  }

  getConfig<E extends OidcEnvironment>(
    env: E,
  ): Result<OidcConfigByEnv[E], ValidationError> {
    const config = this.configByEnv[env];
    if (!config) {
      return err(
        new ValidationError(
          `Missing OIDC configuration for environment "${env}"`,
        ),
      );
    }
    // The map guarantees that the config stored under `env` matches `E`
    return ok(config as OidcConfigByEnv[E]);
  }

  isFiscalCodeAllowed(
    env: OidcEnvironment,
    fiscalCode: FiscalCode,
  ): Result<boolean, MissingOidcConfigurationError> {
    if (env === "PROD") {
      return ok(true);
    }

    const config = this.configByEnv[env];
    if (!config) {
      return err(
        new MissingOidcConfigurationError(
          `Missing OIDC configuration for environment "${env}"`,
        ),
      );
    }

    return ok(config.fiscalCodeWhitelist.has(fiscalCode));
  }
}
