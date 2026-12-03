import type {
  ConflictError,
  FiscalCode,
  ForbiddenError,
  GenericError,
  NotFoundError,
} from "@pagopa/hexagonal-core";
import type { Result } from "neverthrow";

export type LegacySessionManagerInternalError =
  | ConflictError
  | ForbiddenError
  | GenericError
  | NotFoundError;

export type LegacySessionState = {
  access_enabled: boolean;
  session_info:
    | { active: false }
    | {
        active: true;
        expiration_date: string;
        type: "LV" | "LEGACY";
      };
};

type LegacyResult<T> = Promise<Result<T, LegacySessionManagerInternalError>>;
type SuccessResponse = { message?: string };

export interface LegacySessionManagerInternalPort {
  getSession(fiscalCode: FiscalCode): LegacyResult<{ active: boolean }>;

  authLock(
    fiscalCode: FiscalCode,
    body: { unlock_code: string },
  ): LegacyResult<void>;

  releaseAuthLock(
    fiscalCode: FiscalCode,
    body: { unlock_code?: string },
  ): LegacyResult<void>;

  lockUserSession(fiscalCode: FiscalCode): LegacyResult<SuccessResponse>;

  unlockUserSession(fiscalCode: FiscalCode): LegacyResult<SuccessResponse>;

  deleteUserSession(fiscalCode: FiscalCode): LegacyResult<SuccessResponse>;

  softDeleteUserSession(fiscalCode: FiscalCode): LegacyResult<void>;

  getUserSessionState(fiscalCode: FiscalCode): LegacyResult<LegacySessionState>;

  getUserLollipopActivation(
    fiscalCode: FiscalCode,
  ): LegacyResult<{ assertion_ref: string }>;
}
