import {
  ConflictError,
  ForbiddenError,
  GenericError,
  type NonEmptyString,
  NotFoundError,
} from "@pagopa/hexagonal-core";
import { err, ok, type Result, ResultAsync } from "neverthrow";
import { z } from "zod";

import type {
  LegacySessionManagerInternalError,
  LegacySessionManagerInternalPort,
} from "../../domain/ports/outbound/legacy-session-manager-internal.port.js";
import { createClient } from "../../generated/io-session-manager-internal/client/index.js";
import * as sdk from "../../generated/io-session-manager-internal/sdk.gen.js";
import {
  zApplicationInfo,
  zAssertionRef,
  zSuccessResponse,
  zUserSessionInfo,
} from "../../generated/io-session-manager-internal/zod.gen.js";

const SessionStateSchema = z.object({
  access_enabled: z.boolean(),
  session_info: z.discriminatedUnion("active", [
    z.object({ active: z.literal(false) }),
    z.object({
      active: z.literal(true),
      expiration_date: z.union([
        z.iso.date(),
        z.iso.datetime({ offset: true }),
      ]),
      type: z.enum(["LV", "LEGACY"]),
    }),
  ]),
});

const LollipopActivationSchema = z.object({ assertion_ref: zAssertionRef });

const EmptyResponseSchema = z.unknown().transform(() => undefined);

const httpError = (
  operation: string,
  status: number,
): LegacySessionManagerInternalError => {
  const message = `io-session-manager-internal ${operation} failed with HTTP ${status}`;
  switch (status) {
    case 403:
      return new ForbiddenError();
    case 404:
      return new NotFoundError("LegacySessionManagerInternal", message);
    case 409:
      return new ConflictError(message);
    default:
      return new GenericError(message);
  }
};

const execute = async <T>(
  operation: string,
  request: () => Promise<{
    data?: unknown;
    error?: unknown;
    response?: Response;
  }>,
  schema: z.ZodType<T>,
  successStatus = 200,
): Promise<Result<T, LegacySessionManagerInternalError>> => {
  const result = await ResultAsync.fromPromise(
    request(),
    (error) =>
      new GenericError(
        `io-session-manager-internal ${operation} request failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      ),
  );
  if (result.isErr()) {
    return err(result.error);
  }

  const { data, error, response } = result.value;
  if (response === undefined || error !== undefined) {
    if (response !== undefined && response.status !== successStatus) {
      return err(httpError(operation, response.status));
    }
    return err(
      new GenericError(
        `io-session-manager-internal ${operation} request failed: ${
          error instanceof Error ? error.message : "Missing or invalid response"
        }`,
      ),
    );
  }
  if (response.status !== successStatus) {
    return err(httpError(operation, response.status));
  }

  const parsed = schema.safeParse(data);
  return parsed.success
    ? ok(parsed.data)
    : err(
        new GenericError(
          `Invalid io-session-manager-internal ${operation} response: ${parsed.error.message}`,
        ),
      );
};

export const createIoSessionManagerInternalAdapter = (config: {
  baseUrl: URL;
  apiKey: NonEmptyString;
}): LegacySessionManagerInternalPort => {
  const client = createClient({
    baseUrl: config.baseUrl.href,
    headers: { "X-Functions-Key": config.apiKey },
  });

  return {
    getSession: (fiscalCode) =>
      execute(
        "getSession",
        () => sdk.getSession({ client, path: { fiscalCode } }),
        zUserSessionInfo,
      ),
    authLock: (fiscalCode, body) =>
      execute(
        "authLock",
        () => sdk.authLock({ client, path: { fiscalCode }, body }),
        EmptyResponseSchema,
        204,
      ),
    releaseAuthLock: (fiscalCode, body) =>
      execute(
        "releaseAuthLock",
        () => sdk.releaseAuthLock({ client, path: { fiscalCode }, body }),
        EmptyResponseSchema,
        204,
      ),
    lockUserSession: (fiscalCode) =>
      execute(
        "lockUserSession",
        () => sdk.lockUserSession({ client, path: { fiscalCode } }),
        zSuccessResponse,
      ),
    unlockUserSession: (fiscalCode) =>
      execute(
        "unlockUserSession",
        () => sdk.unlockUserSession({ client, path: { fiscalCode } }),
        zSuccessResponse,
      ),
    deleteUserSession: (fiscalCode) =>
      execute(
        "deleteUserSession",
        () => sdk.deleteUserSession({ client, path: { fiscalCode } }),
        zSuccessResponse,
      ),
    softDeleteUserSession: (fiscalCode) =>
      execute(
        "softDeleteUserSession",
        () => sdk.softDeleteUserSession({ client, path: { fiscalCode } }),
        EmptyResponseSchema,
        204,
      ),
    getUserSessionState: (fiscalCode) =>
      execute(
        "getUserSessionState",
        () => sdk.getUserSessionState({ client, path: { fiscalCode } }),
        SessionStateSchema,
      ),
    getUserLollipopActivation: (fiscalCode) =>
      execute(
        "getUserLollipopActivation",
        () => sdk.getUserLollipopActivation({ client, path: { fiscalCode } }),
        LollipopActivationSchema,
      ),
  };
};
