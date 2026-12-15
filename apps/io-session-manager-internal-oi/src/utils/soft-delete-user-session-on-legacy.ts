import { GenericError } from "@pagopa/hexagonal-core";
import { err, ok, type Result } from "neverthrow";

import type { Client as SessionManagerInternalLegacyClient } from "../generated/io-session-manager-internal/client/index.js";
import { softDeleteUserSession } from "../generated/io-session-manager-internal/index.js";

/**
 * Soft deletes a user session on the legacy IO Session Manager Internal service.
 * This operation does not emit a logout event and is used during the rollout phase
 * to ensure that the user's session is invalidated on the legacy service.
 * 
 * @param fiscalCode The fiscal code of the user whose session is to be soft deleted.
 * @param sessionManagerInternalLegacyClient The client for interacting with the legacy IO Session Manager Internal service.
 * @returns A Result indicating the success or failure of the operation.
 */
export const softDeleteUserSessionOnLegacy = async (
  fiscalCode: string,
  sessionManagerInternalLegacyClient: SessionManagerInternalLegacyClient,
): Promise<Result<void, GenericError>> => {
  try {
    const { response } = await softDeleteUserSession({
      client: sessionManagerInternalLegacyClient,
      path: {
        fiscalCode,
      },
    });

    if (!response) {
      const genericError = new GenericError(
        "Cannot soft delete user session on legacy service due to missing response.",
      );
      return err(genericError);
    }

    if (response.status === 204) {
      return ok(undefined);
    }

    // The legacy API may document 400 and 403 responses, but they are not
    // expected here: both services expose the same contract, so this service
    // rejects an invalid request (400) before reaching the legacy one, and the
    // same API key strategy rejects an unauthorized caller (403) up front.
    // Any non-204 status is therefore treated as an unexpected error.
    const genericError = new GenericError(
      `Cannot soft delete user session on legacy service, unexpected status code: ${response.status}.`,
    );
    return err(genericError);
  } catch (error) {
    const genericError = new GenericError(
      "Cannot soft delete user session on legacy service due to unexpected error.",
    );
    genericError.cause = error;
    return err(genericError);
  }
};
