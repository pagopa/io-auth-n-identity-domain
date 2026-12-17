import { GenericError } from "@pagopa/hexagonal-core";

import { err, ok } from "neverthrow";

import type { Client } from "../../generated/io-session-manager-internal/client/types.gen.js";
import { getSession } from "../../generated/io-session-manager-internal/sdk.gen.js";

import { GetSessionUseCase } from "./get-session.use-case.js";

type RolloutGetSessionDeps = {
  getSessionUseCase: GetSessionUseCase;
  sessionManagerInternalLegacyClient: Client;
};

export const makeRolloutGetSessionUseCase =
  (rolloutDeps: RolloutGetSessionDeps): GetSessionUseCase =>
  async ({ fiscalCode }) => {
    const session = await rolloutDeps.getSessionUseCase({ fiscalCode });

    if (session.isOk() && !session.value.active) {
      const { data, error, response } = await getSession({
        client: rolloutDeps.sessionManagerInternalLegacyClient,
        path: { fiscalCode },
      });

      if (error !== undefined || data === undefined) {
        const upstreamError = new GenericError(
          "Failed to retrieve user session from legacy",
        );

        upstreamError.cause =
          error ??
          new Error(
            response
              ? `Unexpected response status: ${response.status}`
              : "No response received",
          );
        return err(upstreamError);
      }

      return ok(data);
    }

    return session;
  };
