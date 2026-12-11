import { GenericError, NonEmptyStringSchema } from "@pagopa/hexagonal-core";
import { LollipopAssertionRefSchema } from "@pagopa/io-auth-n-identity-domain";
import { ClientSessionTokenSchema } from "@pagopa/io-auth-n-identity-session/value-objects";
import { err, ok } from "neverthrow";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  aClientSessionToken,
  aNewSessionTokenInput,
} from "../../../__mocks__/session.mocks.js";
import { createClient } from "../../../generated/io-session-manager-internal/client/index.js";
import { makeActivateUserSessionRolloutUseCase } from "../activate-user-session-rollout.use-case.js";
import type { ActivateUserSessionUseCase } from "../activate-user-session.use-case.js";

const input: Parameters<ActivateUserSessionUseCase>[0] = {
  sessionToken: aNewSessionTokenInput,
  assertion: {
    assertionRef: LollipopAssertionRefSchema.parse(`sha256-${"a".repeat(43)}`),
    rawAssertion: NonEmptyStringSchema.parse("a-raw-saml-assertion"),
    type: "SAML",
  },
  oidcEnvironment: "UAT",
};
const activationResult = ok(ClientSessionTokenSchema.parse(aClientSessionToken));

const activateUserSession = vi.fn<ActivateUserSessionUseCase>();
const legacyFetch = vi.fn<typeof fetch>();
const makeUseCase = (throwOnError = false) =>
  makeActivateUserSessionRolloutUseCase({
    activateUserSessionUseCase: activateUserSession,
    sessionManagerInternalLegacyClient: createClient({
      baseUrl: "http://legacy.local",
      fetch: legacyFetch,
      throwOnError,
    }),
  });
const useCase = makeUseCase();

beforeEach(() => {
  vi.resetAllMocks();
  activateUserSession.mockResolvedValue(activationResult);
});

describe("makeActivateUserSessionRolloutUseCase", () => {
  it("soft deletes on legacy before forwarding the full input to the delegate", async () => {
    legacyFetch.mockResolvedValue(new Response(null, { status: 204 }));

    expect(await useCase(input)).toBe(activationResult);

    expect(legacyFetch).toHaveBeenCalledOnce();
    const [legacyRequest] = legacyFetch.mock.calls[0];
    expect(legacyRequest).toMatchObject({
      method: "POST",
      url: `http://legacy.local/sessions/${input.sessionToken.fiscalCode}/soft-delete`,
    });
    expect(activateUserSession).toHaveBeenCalledExactlyOnceWith(input);
    expect(legacyFetch.mock.invocationCallOrder[0]).toBeLessThan(
      activateUserSession.mock.invocationCallOrder[0],
    );
  });

  it("returns the delegate error unchanged", async () => {
    legacyFetch.mockResolvedValue(new Response(null, { status: 204 }));
    const activationError = err(new GenericError("activation failed"));
    activateUserSession.mockResolvedValue(activationError);

    expect(await useCase(input)).toBe(activationError);
  });

  it.each([200, 400, 401, 500])(
    "does not activate when legacy responds with status %i",
    async (status) => {
      legacyFetch.mockResolvedValue(new Response(null, { status }));

      const result = await useCase(input);

      expect(result.isErr() && result.error).toEqual(
        new GenericError(
          `Cannot soft delete user session on legacy service, unexpected status code: ${status}.`,
        ),
      );
      expect(activateUserSession).not.toHaveBeenCalled();
    },
  );

  it("does not activate when the legacy response is missing", async () => {
    legacyFetch.mockRejectedValue(new Error("network"));

    const result = await useCase(input);

    expect(result.isErr() && result.error).toEqual(
      new GenericError(
        "Cannot soft delete user session on legacy service due to missing response.",
      ),
    );
    expect(activateUserSession).not.toHaveBeenCalled();
  });

  it("preserves the cause and does not activate when the legacy client throws", async () => {
    const cause = new Error("network");
    legacyFetch.mockRejectedValue(cause);

    const result = await makeUseCase(true)(input);

    expect(result.isErr() && result.error).toBeInstanceOf(GenericError);
    expect(result.isErr() && result.error.cause).toBe(cause);
    expect(activateUserSession).not.toHaveBeenCalled();
  });
});
