import * as E from "fp-ts/Either";
import * as O from "fp-ts/Option";
import { pipe } from "fp-ts/lib/function";
import { FiscalCode, NonEmptyString } from "@pagopa/ts-commons/lib/strings";
import { CommaSeparatedListOf } from "@pagopa/ts-commons/lib/comma-separated-list";
import { NonNegativeIntegerFromString } from "@pagopa/ts-commons/lib/numbers";
import { Second } from "@pagopa/ts-commons/lib/units";
import { UrlFromString } from "@pagopa/ts-commons/lib/url";
import { getRequiredENVVar } from "../utils/environment";
import { log } from "../utils/logger";
import {
  OidcConfigurationEnv,
  OidcConfigurationEnvEnum,
} from "../generated/backend/OidcConfigurationEnv";

/**
 * Resolved OneIdentity (OIDC provider) configuration for a single
 * environment (PROD/UAT).
 *
 * `redirectUri` is the callback URL registered on the OIDC provider for
 * this application (shared across environments), while `issuer` is the
 * OIDC provider's issuer URL for the given environment, used to perform
 * OIDC discovery.
 */
export type OidcEnvConfig = {
  clientId: NonEmptyString;
  clientSecret: NonEmptyString;
  issuer: UrlFromString;
  redirectUri: UrlFromString;
};

/** UAT access is restricted to the fiscal codes in `allowedFiscalCodes`. */
export type UatOidcEnvConfig = OidcEnvConfig & {
  allowedFiscalCodes: ReadonlySet<FiscalCode>;
};

export const decodeRequiredUrl = (envName: string): UrlFromString =>
  pipe(
    getRequiredENVVar(envName),
    UrlFromString.decode,
    E.getOrElseW(() => {
      log.error("Invalid %s environment variable, expected a valid url", {
        envName,
      });
      return process.exit(1);
    }),
  );

const ONEID_PROD_CLIENT_ID = getRequiredENVVar(
  "ONEID_PROD_CLIENT_ID",
) as NonEmptyString;
const ONEID_PROD_CLIENT_SECRET = getRequiredENVVar(
  "ONEID_PROD_CLIENT_SECRET",
) as NonEmptyString;
const ONEID_PROD_ISSUER = decodeRequiredUrl("ONEID_PROD_ISSUER");
const ONEID_PROD_REDIRECT_URI = decodeRequiredUrl("ONEID_PROD_REDIRECT_URI");

const ONEID_UAT_CLIENT_ID = pipe(
  process.env.ONEID_UAT_CLIENT_ID,
  NonEmptyString.decode,
  O.fromEither,
);
const ONEID_UAT_CLIENT_SECRET = pipe(
  process.env.ONEID_UAT_CLIENT_SECRET,
  NonEmptyString.decode,
  O.fromEither,
);
const ONEID_UAT_ISSUER = pipe(
  process.env.ONEID_UAT_ISSUER,
  UrlFromString.decode,
  O.fromEither,
);
const ONEID_UAT_ALLOWED_FISCAL_CODES = pipe(
  process.env.ONEID_UAT_ALLOWED_FISCAL_CODES,
  NonEmptyString.decode,
  E.chain(CommaSeparatedListOf(FiscalCode).decode),
  E.map((fiscalCodes): ReadonlySet<FiscalCode> => new Set(fiscalCodes)),
);

// Timeout (seconds) applied to every HTTP request towards the OIDC provider
// (discovery, JWKS, token endpoint). Prevents slow upstream responses from
// exhausting connections under load.
const DEFAULT_ONEID_HTTP_TIMEOUT_SECONDS = 8;
export const ONEID_HTTP_TIMEOUT_SECONDS = pipe(
  process.env.ONEID_HTTP_TIMEOUT_SECONDS,
  NonNegativeIntegerFromString.decode,
  E.getOrElse(() => DEFAULT_ONEID_HTTP_TIMEOUT_SECONDS),
);

// TTL (seconds) applied to the auxiliary data stored between the `reserve`
// and the (future) `callback` steps of the OneIdentity login flow.
const DEFAULT_LOGIN_AUXILIARY_DATA_TTL_SECONDS = 900;
export const LOGIN_AUXILIARY_DATA_TTL_SECONDS = pipe(
  process.env.LOGIN_AUXILIARY_DATA_TTL_SECONDS,
  NonNegativeIntegerFromString.decode,
  E.getOrElse(() => DEFAULT_LOGIN_AUXILIARY_DATA_TTL_SECONDS),
) as Second;

const configByEnv: Readonly<{
  PROD: OidcEnvConfig;
  UAT?: UatOidcEnvConfig;
}> = {
  PROD: {
    clientId: ONEID_PROD_CLIENT_ID,
    clientSecret: ONEID_PROD_CLIENT_SECRET,
    issuer: ONEID_PROD_ISSUER,
    redirectUri: ONEID_PROD_REDIRECT_URI,
  },
  ...pipe(
    O.Do,
    O.bind("clientId", () => ONEID_UAT_CLIENT_ID),
    O.bind("clientSecret", () => ONEID_UAT_CLIENT_SECRET),
    O.bind("issuer", () => ONEID_UAT_ISSUER),
    O.bind("allowedFiscalCodes", () =>
      O.fromEither(ONEID_UAT_ALLOWED_FISCAL_CODES),
    ),
    O.map(({ clientId, clientSecret, issuer, allowedFiscalCodes }) => ({
      UAT: {
        clientId,
        clientSecret,
        issuer,
        redirectUri: ONEID_PROD_REDIRECT_URI,
        allowedFiscalCodes,
      },
    })),
    O.getOrElse(() => ({})),
  ),
};

const missingOidcConfigurationError = (env: OidcConfigurationEnv): Error =>
  new Error(`Missing OIDC configuration for environment "${env}"`);

/**
 * Resolves the OneIdentity configuration for the given environment.
 * The `UAT` environment is optional: when its env vars (including the
 * fiscal codes allow-list) are not provided, requests for `UAT` are
 * rejected with a `Left`.
 */
export const getOneIdEnvConfig = (
  env: OidcConfigurationEnv,
): E.Either<Error, OidcEnvConfig> =>
  pipe(
    configByEnv[env],
    O.fromNullable,
    E.fromOption(() => missingOidcConfigurationError(env)),
  );

/**
 * PROD is unrestricted, while UAT only allows the fiscal codes listed in
 * `ONEID_UAT_ALLOWED_FISCAL_CODES`. Returns a `Left` when the requested
 * environment is not configured.
 */
export const isFiscalCodeAllowed = (
  env: OidcConfigurationEnv,
  fiscalCode: FiscalCode,
): E.Either<Error, boolean> => {
  switch (env) {
    case OidcConfigurationEnvEnum.PROD:
      return E.right(true);
    case OidcConfigurationEnvEnum.UAT:
      return pipe(
        configByEnv.UAT,
        O.fromNullable,
        E.fromOption(() => missingOidcConfigurationError(env)),
        E.map(({ allowedFiscalCodes }) => allowedFiscalCodes.has(fiscalCode)),
      );
  }
};
