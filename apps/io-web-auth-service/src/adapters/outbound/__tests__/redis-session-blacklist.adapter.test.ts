import { NonEmptyString } from "@pagopa/hexagonal-core";
import { RedisObjectWrapper } from "@pagopa/redis/object-wrapper";
import { err, ok } from "neverthrow";
import { describe, expect, it, vi } from "vitest";

import { PositiveInteger } from "../../../domain/value-objects/positive-integer.vo.js";
import {
  BlacklistEntrySchema,
  REDIS_BLACKLIST_PREFIX,
  RedisSessionBlacklistAdapter,
} from "../redis-session-blacklist.adapter.js";

const anId = "a-jti" as NonEmptyString;
const aTtl = 120 as PositiveInteger;

const setup = () => {
  const redis = { exist: vi.fn(), save: vi.fn() };
  const adapter = new RedisSessionBlacklistAdapter(
    redis as unknown as RedisObjectWrapper<typeof BlacklistEntrySchema>,
  );
  return { adapter, redis };
};

describe("RedisSessionBlacklistAdapter", () => {
  describe("blacklist", () => {
    it("stores the prefixed id with the given expiration", async () => {
      const { adapter, redis } = setup();
      redis.save.mockResolvedValue(ok(undefined));

      const result = await adapter.blacklist(anId, aTtl);

      expect(result.isOk()).toBe(true);
      expect(redis.save).toHaveBeenCalledWith(
        `${REDIS_BLACKLIST_PREFIX}${anId}`,
        { blacklistedAt: expect.any(Number) },
        { expiration: { type: "EX", value: aTtl } },
      );
    });

    it("returns a GenericError when Redis fails", async () => {
      const { adapter, redis } = setup();
      redis.save.mockResolvedValue(err(new Error("boom")));

      const error = (await adapter.blacklist(anId, aTtl))._unsafeUnwrapErr();

      expect(error.kind).toBe("GenericError");
    });
  });

  describe("isBlacklisted", () => {
    it.each([
      [true, true],
      [false, false],
    ])("maps exist result %s to %s", async (reply, expected) => {
      const { adapter, redis } = setup();
      redis.exist.mockResolvedValue(ok(reply));

      expect((await adapter.isBlacklisted(anId))._unsafeUnwrap()).toBe(
        expected,
      );
      expect(redis.exist).toHaveBeenCalledWith(
        `${REDIS_BLACKLIST_PREFIX}${anId}`,
      );
    });

    it("returns a GenericError when Redis fails", async () => {
      const { adapter, redis } = setup();
      redis.exist.mockResolvedValue(err(new Error("boom")));

      const error = (await adapter.isBlacklisted(anId))._unsafeUnwrapErr();

      expect(error.kind).toBe("GenericError");
    });
  });
});
