import { GenericError, NonEmptyString } from "@pagopa/hexagonal-core";
import { RedisObjectWrapper } from "@pagopa/redis/object-wrapper";
import { err, ok, type Result } from "neverthrow";
import { RedisClientType, RedisClusterType } from "redis";
import { z } from "zod";

import { SessionBlacklistPort } from "../../domain/ports/outbound/session-blacklist.port.js";
import { PositiveInteger } from "../../domain/value-objects/positive-integer.vo.js";

export const REDIS_BLACKLIST_PREFIX = "BLACKLISTED-";

export const BlacklistEntrySchema = z.object({
  blacklistedAt: z.number().int(),
});

/**
 * {@link SessionBlacklistPort} implementation storing invalidated session
 * identifiers in Redis, each with its own expiration.
 */
export class RedisSessionBlacklistAdapter implements SessionBlacklistPort {
  constructor(
    private readonly redis: RedisObjectWrapper<
      typeof BlacklistEntrySchema,
      RedisClientType | RedisClusterType
    >,
  ) {}

  async blacklist(
    id: NonEmptyString,
    ttlSeconds: PositiveInteger,
  ): Promise<Result<void, GenericError>> {
    const result = await this.redis.save(
      `${REDIS_BLACKLIST_PREFIX}${id}`,
      { blacklistedAt: Date.now() },
      { expiration: { type: "EX", value: ttlSeconds } },
    );
    if (result.isErr()) {
      return err(
        new GenericError(
          `Redis blacklist operation failed: ${result.error.message}`,
        ),
      );
    }
    return ok(undefined);
  }

  async isBlacklisted(
    id: NonEmptyString,
  ): Promise<Result<boolean, GenericError>> {
    const result = await this.redis.exist(`${REDIS_BLACKLIST_PREFIX}${id}`);
    if (result.isErr()) {
      return err(
        new GenericError(
          `Redis isBlacklisted operation failed: ${result.error.message}`,
        ),
      );
    }
    return ok(result.value);
  }
}
