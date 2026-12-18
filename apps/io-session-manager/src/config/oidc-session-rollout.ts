import { CommaSeparatedListOf } from "@pagopa/ts-commons/lib/comma-separated-list";
import { FiscalCode, NonEmptyString } from "@pagopa/ts-commons/lib/strings";
import * as E from "fp-ts/Either";

import { withDefault } from "@pagopa/ts-commons/lib/types";
import {
  FeatureFlag,
  FeatureFlagEnum,
  getIsUserEligibleForNewFeature,
} from "../utils/feature-flag";

export type OidcSessionRolloutConfig = {
  readonly baseUrl: URL;
  readonly apiKey: NonEmptyString;
  readonly isUserEligibleForSessionRollout: (fiscalCode: FiscalCode) => boolean;
};

const AllowedFiscalCodes = CommaSeparatedListOf(FiscalCode);

export const loadOidcSessionRolloutConfig = (
  env: NodeJS.ProcessEnv,
): OidcSessionRolloutConfig => {
  const rawUrl = env.IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL;
  if (!rawUrl || !URL.canParse(rawUrl)) {
    throw new Error(
      "IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL must be an absolute HTTP(S) URL",
    );
  }
  const baseUrl = new URL(rawUrl);
  if (
    (baseUrl.protocol !== "https:" && baseUrl.protocol !== "http:") ||
    baseUrl.username ||
    baseUrl.password
  ) {
    throw new Error(
      "IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL must be an HTTP(S) URL without credentials",
    );
  }

  const apiKey = env.IO_SESSION_MANAGER_INTERNAL_OI_API_KEY;
  if (!NonEmptyString.is(apiKey) || !apiKey.trim()) {
    throw new Error("IO_SESSION_MANAGER_INTERNAL_OI_API_KEY is required");
  }

  const flag = withDefault(FeatureFlag, FeatureFlagEnum.NONE).decode(
    env.FF_SM_PT4_ROLLOUT,
  );
  if (E.isLeft(flag)) {
    throw new Error("FF_SM_PT4_ROLLOUT must be ALL, BETA, or NONE");
  }
  const maybeAllowedFiscalCodes = AllowedFiscalCodes.decode(
    env.SM_PT4_ALLOWED_FISCAL_CODES ?? "",
  );
  if (E.isLeft(maybeAllowedFiscalCodes)) {
    throw new Error(
      "SM_PT4_ALLOWED_FISCAL_CODES must be a comma-separated list of fiscal codes",
    );
  }
  if (
    flag.right === FeatureFlagEnum.BETA &&
    maybeAllowedFiscalCodes.right.length === 0
  ) {
    throw new Error(
      "SM_PT4_ALLOWED_FISCAL_CODES must contain at least one fiscal code when FF_SM_PT4_ROLLOUT is BETA",
    );
  }

  const allowedFiscalCodes = new Set<FiscalCode>(maybeAllowedFiscalCodes.right);

  const isUserEligibleForSessionRollout =
    getIsUserEligibleForNewFeature<FiscalCode>(
      (fiscalCode) => allowedFiscalCodes.has(fiscalCode),
      flag.right,
    );

  return {
    baseUrl,
    apiKey: apiKey.trim() as NonEmptyString,
    isUserEligibleForSessionRollout,
  };
};
