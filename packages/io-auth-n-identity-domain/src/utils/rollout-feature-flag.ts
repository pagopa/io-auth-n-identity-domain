import { FiscalCode } from "@pagopa/hexagonal-core";

export enum FeatureFlagEnum {
  ALL = "ALL",
  BETA = "BETA",
  NONE = "NONE",
}

type IsUserRedirectToLegacyDeps = {
  featureFlag: FeatureFlagEnum;
  allowedFiscalCodes: Set<FiscalCode>;
};

export const makeIsUserRedirectToLegacy =
  (deps: IsUserRedirectToLegacyDeps): ((fiscalCode: FiscalCode) => boolean) =>
  (fiscalCode: FiscalCode): boolean => {
    switch (deps.featureFlag) {
      case FeatureFlagEnum.ALL:
        return true;
      case FeatureFlagEnum.BETA:
        return deps.allowedFiscalCodes.has(fiscalCode);
      case FeatureFlagEnum.NONE:
        return false;
      default:
        return false;
    }
  };
