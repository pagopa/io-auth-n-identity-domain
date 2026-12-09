import {
  GenericError,
} from "@pagopa/hexagonal-core";

import { err, ok } from "neverthrow";

import type { Client } from "../../generated/io-session-manager-internal/client/types.gen.js";
import { getUserSessionState } from "../../generated/io-session-manager-internal/sdk.gen.js";

import { GetSessionStateDeps, GetSessionStateUseCase, makeGetSessionStateUseCase } from "./get-session-state.use-case.js";


type RolloutGetSessionStateDeps = {
  getSessionStateDeps: GetSessionStateDeps;
  getSessionStateUseCase: GetSessionStateUseCase;
  client: Client;
};

export const makeRolloutGetSessionStateUseCase =
  (rolloutDeps: RolloutGetSessionStateDeps): GetSessionStateUseCase =>
    async ({ fiscalCode }) => {
      const sessionState = await rolloutDeps.getSessionStateUseCase({ fiscalCode });

      if (sessionState.isOk() && !sessionState.value.session_info.active) {
        const { data, error, response } = await getUserSessionState({
          client: rolloutDeps.client,
          path: { fiscalCode },
        });

        if (error !== undefined || data === undefined) {
          const upstreamError = new GenericError(
            "Failed to retrieve user session state from legacy",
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

      return sessionState;
    };
