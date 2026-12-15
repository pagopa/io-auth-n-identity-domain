import { enumType } from "@pagopa/ts-commons/lib/types";

export enum FeatureFlagEnum {
  ALL = "ALL",
  BETA = "BETA",
  NONE = "NONE",
}

export const FeatureFlag = enumType<FeatureFlagEnum>(
  FeatureFlagEnum,
  "FeatureFlag",
);

export const getIsUserEligibleForNewFeature =
  <T>(isUserBeta: (user: T) => boolean, featureFlag: FeatureFlagEnum) =>
  (user: T): boolean => {
    switch (featureFlag) {
      case FeatureFlagEnum.ALL:
        return true;
      case FeatureFlagEnum.BETA:
        return isUserBeta(user);
      case FeatureFlagEnum.NONE:
        return false;
      default:
        const _exhaustiveCheck: never = featureFlag;
        return false;
    }
  };
