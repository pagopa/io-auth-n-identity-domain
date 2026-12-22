import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueueClient } from "@azure/storage-queue";
import * as E from "fp-ts/lib/Either";
import * as TE from "fp-ts/lib/TaskEither";
import * as RTE from "fp-ts/lib/ReaderTaskEither";
import * as H from "@pagopa/handler-kit";
import { RedisClusterType } from "redis";

import { SessionService } from "../../services/session-service";
import { LollipopRepository } from "../../repositories/lollipop";
import { BlockedUsersRedisRepository } from "../../repositories/blocked-users-redis";
import { RedisRepository } from "../../repositories/redis";

import { makeUnlockUserSessionIdempotentHandler } from "../unlock-user-session-idempotent";

import { httpHandlerInputMocks } from "../__mocks__/handler.mock";
import {
  BlockedUsersServiceMock,
  mockUnlockUserSessionIdempotent,
} from "../../__mocks__/services/blocked-users-service.mock";
import { AuthSessionsTopicRepository } from "@pagopa/io-auth-n-identity-commons/repositories/auth-sessions-topic-repository";
import { ServiceBusSender } from "@azure/service-bus";
import { PlatformInternalRepository } from "../../repositories/platform-internal";
import { PlatformInternalApiClient } from "../../utils/platform-internal-client";

const aFiscalCode = "SPNDNL80R13C555X";

const dependenciesMock = {
  ...httpHandlerInputMocks,
  blockedUsersService: BlockedUsersServiceMock,
  // service is already mocked, no need to mock the repositories
  sessionService: {} as SessionService,
  lollipopRepository: {} as LollipopRepository,
  redisRepository: {} as RedisRepository,
  RevokeAssertionRefQueueClient: {} as QueueClient,
  blockedUserRedisRepository: {} as BlockedUsersRedisRepository,
  fastRedisClientTask: TE.of({} as RedisClusterType),
  safeRedisClientTask: TE.of({} as RedisClusterType),
  PlatformInternalRepository: {} as PlatformInternalRepository,
  platformInternalApiClient: {} as PlatformInternalApiClient,
  AuthSessionsTopicRepository: {} as AuthSessionsTopicRepository,
  authSessionsTopicSender: {} as ServiceBusSender,
};

const aValidRequest = {
  ...H.request("mockUrl"),
  path: {
    fiscalCode: aFiscalCode,
  },
};

describe("UnlockUserSessionIdempotent handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should succeed unlocking the user", async () => {
    const result = await makeUnlockUserSessionIdempotentHandler({
      ...dependenciesMock,
      input: aValidRequest,
    })();

    expect(mockUnlockUserSessionIdempotent).toHaveBeenCalledExactlyOnceWith(
      aFiscalCode,
    );

    expect(result).toEqual(E.right(H.successJson({ message: "ok" })));
  });

  it("should fail on invalid fiscal code", async () => {
    const req = {
      ...H.request("mockUrl"),
      path: {
        fiscalCode: "abcd",
      },
    };

    const result = await makeUnlockUserSessionIdempotentHandler({
      ...dependenciesMock,
      input: req,
    })();

    expect(mockUnlockUserSessionIdempotent).toHaveBeenCalledTimes(0);

    expect(result).toMatchObject(E.right({ body: { status: 400 } }));
  });

  it("should fail if SessionService fails", async () => {
    const errorMessage = "An error";
    mockUnlockUserSessionIdempotent.mockReturnValueOnce(
      RTE.left(Error(errorMessage)),
    );

    const result = await makeUnlockUserSessionIdempotentHandler({
      ...dependenciesMock,
      input: aValidRequest,
    })();

    expect(result).toMatchObject(
      E.right({
        body: { status: 500, title: `Internal Server Error: ${errorMessage}` },
      }),
    );
  });
});
