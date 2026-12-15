import { NonEmptyString } from "@pagopa/ts-commons/lib/strings";

export type OidcSessionRollbackConfig = {
  readonly enabled: boolean;
  readonly baseUrl: URL;
  readonly apiKey: NonEmptyString;
};

export const loadOidcSessionRollbackConfig = (
  env: NodeJS.ProcessEnv,
): OidcSessionRollbackConfig => {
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

  const flag = env.FF_SM_PT4_ROLLBACK;
  if (flag !== undefined && flag !== "true" && flag !== "false") {
    throw new Error("FF_SM_PT4_ROLLBACK must be true or false");
  }
  return { enabled: flag === "true", baseUrl, apiKey };
};
