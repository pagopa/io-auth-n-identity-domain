export enum FeatureFlagEnum {
  ALL = "ALL",
  BETA = "BETA",
  NONE = "NONE",
}

type IsUserEligibleForFeatureDeps<T> = {
  featureFlag: FeatureFlagEnum;
  isUserBeta: (user: T) => boolean;
};

export const makeIsUserEligibleForFeature =
  <T>(deps: IsUserEligibleForFeatureDeps<T>) =>
  ({ user }: { user: T }): boolean => {
    switch (deps.featureFlag) {
      case FeatureFlagEnum.ALL:
        return true;
      case FeatureFlagEnum.BETA:
        return deps.isUserBeta(user);
      case FeatureFlagEnum.NONE:
        return false;
      default:
        return false;
    }
  };
