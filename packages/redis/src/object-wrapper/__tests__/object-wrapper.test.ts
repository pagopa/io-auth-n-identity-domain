import {
  AuthenticationError,
  GatewayTimeoutError,
  GenericError,
  ServiceUnavailableError,
  ValidationError,
} from "@pagopa/hexagonal-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { RedisObjectWrapper } from "../object-wrapper.js";
import { RedisClusterType, RedisClientType } from "redis";

const KEY = "RESERVE-abc";

const ValueSchema = z.object({
  id: z.string(),
  name: z.string(),
  // NumberFromString codec to test encode behaviour
  parameter: z.codec(z.string(), z.number(), {
    decode: (string) => +string,
    encode: String,
  }),
});
const aNumber = 100;
const VALUE = { id: "1", name: "Ada", parameter: aNumber };
const ENCODED_VALUE = ValueSchema.encode(VALUE);
const SET_EX_OPTIONS = { expiration: { type: "EX" as const, value: 900 } };

const getMock = vi.fn();
const getDelMock = vi.fn();
const setMock = vi.fn();
const existsMock = vi.fn();

const clientStub = {
  exists: existsMock,
  get: getMock,
  getDel: getDelMock,
  set: setMock,
} as unknown as RedisClusterType;

const wrapper = new RedisObjectWrapper(clientStub, ValueSchema);

const buildRedisError = (name: string, message: string): Error => {
  const error = new Error(message);
  error.name = name;
  return error;
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("RedisObjectWrapper#getClient", () => {
  it("returns the underlying client (escape hatch)", () => {
    expect(wrapper.getClient()).toBe(clientStub);
  });
});

describe("RedisObjectWrapper#save", () => {
  it("should store the JSON object", async () => {
    setMock.mockResolvedValueOnce("OK");

    const result = await wrapper.save(KEY, VALUE);

    expect(result.isOk()).toBe(true);
    expect(setMock).toHaveBeenCalledExactlyOnceWith(
      KEY,
      JSON.stringify(ENCODED_VALUE),
      undefined,
    );
  });

  it("should encode before storing", async () => {
    setMock.mockResolvedValueOnce("OK");

    const result = await wrapper.save(KEY, VALUE);

    expect(result.isOk()).toBe(true);
    expect(setMock).toHaveBeenCalledExactlyOnceWith(
      KEY,
      JSON.stringify(ENCODED_VALUE),
      undefined,
    );
  });

  it("should return ValidationError when the value doesn't match the schema", async () => {
    const result = await wrapper.save(KEY, { id: "1" } as unknown as z.TypeOf<
      typeof ValueSchema
    >);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(ValidationError);
    expect(setMock).not.toHaveBeenCalled();
  });

  it("should classify NOAUTH replies as AuthenticationError", async () => {
    setMock.mockRejectedValueOnce(
      buildRedisError("ErrorReply", "NOAUTH Authentication required."),
    );

    const result = await wrapper.save(KEY, VALUE);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(AuthenticationError);
  });

  it("should classify ConnectionTimeoutError as GatewayTimeoutError", async () => {
    setMock.mockRejectedValueOnce(
      buildRedisError("ConnectionTimeoutError", "connect ETIMEDOUT"),
    );

    const result = await wrapper.save(KEY, VALUE);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(GatewayTimeoutError);
  });

  it("should return GenericError for unknown failures", async () => {
    setMock.mockRejectedValueOnce(new Error("something odd"));

    const result = await wrapper.save(KEY, VALUE);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(GenericError);
  });
});

describe("RedisObjectWrapper#save with options", () => {
  it("should forward SET options such as expiration", async () => {
    setMock.mockResolvedValueOnce("OK");

    const result = await wrapper.save(KEY, VALUE, SET_EX_OPTIONS);

    expect(result.isOk()).toBe(true);
    expect(setMock).toHaveBeenCalledExactlyOnceWith(
      KEY,
      JSON.stringify(ENCODED_VALUE),
      SET_EX_OPTIONS,
    );
  });

  it("should validate the value before storing", async () => {
    const result = await wrapper.save(
      KEY,
      { id: "1" } as unknown as typeof VALUE,
      SET_EX_OPTIONS,
    );

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(ValidationError);
    expect(setMock).not.toHaveBeenCalled();
  });

  it("should classify Redis failures", async () => {
    setMock.mockRejectedValueOnce(
      buildRedisError("ConnectionTimeoutError", "connect ETIMEDOUT"),
    );

    const result = await wrapper.save(KEY, VALUE, SET_EX_OPTIONS);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(GatewayTimeoutError);
  });
});

describe("RedisObjectWrapper#get", () => {
  it("returns ok(undefined) when the key doesn't exist", async () => {
    getMock.mockResolvedValueOnce(null);

    const result = await wrapper.get(KEY);

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toBeUndefined();
    expect(getMock).toHaveBeenCalledExactlyOnceWith(KEY);
  });

  it("should parse, validate and store the JSON value", async () => {
    getMock.mockResolvedValueOnce(JSON.stringify(ENCODED_VALUE));

    const result = await wrapper.get(KEY);

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toEqual(VALUE);
  });

  it("should return ValidationError when the stored payload isn't valid JSON", async () => {
    getMock.mockResolvedValueOnce("not-json");

    const result = await wrapper.get(KEY);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(ValidationError);
  });

  it("should return ValidationError when the stored value doesn't match the schema", async () => {
    getMock.mockResolvedValueOnce(JSON.stringify({ id: "1" }));

    const result = await wrapper.get(KEY);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(ValidationError);
  });

  it("should classify connection-closed errors as ServiceUnavailableError", async () => {
    getMock.mockRejectedValueOnce(
      buildRedisError("SocketClosedUnexpectedlyError", "eof"),
    );

    const result = await wrapper.get(KEY);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(ServiceUnavailableError);
  });
});

describe("RedisObjectWrapper#getAndDelete", () => {
  it("returns ok(undefined) when the key doesn't exist", async () => {
    getDelMock.mockResolvedValueOnce(null);

    const result = await wrapper.getAndDelete(KEY);

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toBeUndefined();
    expect(getDelMock).toHaveBeenCalledExactlyOnceWith(KEY);
    expect(getMock).not.toHaveBeenCalled();
  });

  it("should atomically retrieve, parse and validate the JSON value", async () => {
    getDelMock.mockResolvedValueOnce(JSON.stringify(ENCODED_VALUE));

    const result = await wrapper.getAndDelete(KEY);

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toEqual(VALUE);
    expect(getDelMock).toHaveBeenCalledExactlyOnceWith(KEY);
  });

  it("should return ValidationError when the stored payload isn't valid JSON", async () => {
    getDelMock.mockResolvedValueOnce("not-json");

    const result = await wrapper.getAndDelete(KEY);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(ValidationError);
  });

  it("should return ValidationError when the stored value doesn't match the schema", async () => {
    getDelMock.mockResolvedValueOnce(JSON.stringify({ id: "1" }));

    const result = await wrapper.getAndDelete(KEY);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(ValidationError);
  });

  it("should classify Redis failures", async () => {
    getDelMock.mockRejectedValueOnce(
      buildRedisError("SocketClosedUnexpectedlyError", "eof"),
    );

    const result = await wrapper.getAndDelete(KEY);

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toBeInstanceOf(ServiceUnavailableError);
  });
});

describe("RedisObjectWrapper — topology", () => {
  it("accepts a single-node client and preserves its concrete type via getClient()", async () => {
    const nodeGet = vi
      .fn()
      .mockResolvedValueOnce(JSON.stringify(ENCODED_VALUE));
    const nodeStub = {
      get: nodeGet,
      set: vi.fn(),
    } as unknown as RedisClientType;

    const nodeWrapper = new RedisObjectWrapper(nodeStub, ValueSchema);

    const back = nodeWrapper.getClient();
    expect(back).toBe(nodeStub);

    const result = await nodeWrapper.get(KEY);
    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toEqual(VALUE);
    expect(nodeGet).toHaveBeenCalledExactlyOnceWith(KEY);
  });

  it("uses GETDEL directly for a single-node client", async () => {
    const nodeGetDel = vi
      .fn()
      .mockResolvedValueOnce(JSON.stringify(ENCODED_VALUE));
    const nodeStub = {
      get: vi.fn(),
      getDel: nodeGetDel,
      set: vi.fn(),
    } as unknown as RedisClientType;

    const nodeWrapper = new RedisObjectWrapper(nodeStub, ValueSchema);

    const result = await nodeWrapper.getAndDelete(KEY);

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toEqual(VALUE);
    expect(nodeGetDel).toHaveBeenCalledExactlyOnceWith(KEY);
  });
});

describe("RedisObjectWrapper#exist", () => {
  it.each([
    [1, true],
    [0, false],
  ])("maps EXISTS reply %i to %s", async (reply, expected) => {
    existsMock.mockResolvedValueOnce(reply);

    const result = await wrapper.exist(KEY);

    expect(result._unsafeUnwrap()).toBe(expected);
    expect(existsMock).toHaveBeenCalledExactlyOnceWith(KEY);
  });

  it("returns a RedisError when the client fails", async () => {
    existsMock.mockRejectedValueOnce(new Error("boom"));

    const result = await wrapper.exist(KEY);

    expect(result.isErr()).toBe(true);
  });
});
