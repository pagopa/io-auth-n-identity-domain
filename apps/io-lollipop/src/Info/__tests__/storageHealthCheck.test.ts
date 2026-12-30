import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeLollipopStorageHealthCheck } from "../storageHealthCheck";

const storageMocks = vi.hoisted(() => ({
  blobFromConnectionString: vi.fn(),
  blobGetProperties: vi.fn(),
  queueFromConnectionString: vi.fn(),
  queueGetProperties: vi.fn(),
}));

vi.mock("@azure/storage-blob", () => ({
  BlobServiceClient: {
    fromConnectionString: storageMocks.blobFromConnectionString,
  },
}));

vi.mock("@azure/storage-queue", () => ({
  QueueServiceClient: {
    fromConnectionString: storageMocks.queueFromConnectionString,
  },
}));

describe("makeLollipopStorageHealthCheck", () => {
  beforeEach(() => {
    storageMocks.blobGetProperties.mockResolvedValue({});
    storageMocks.queueGetProperties.mockResolvedValue({});
    storageMocks.blobFromConnectionString.mockReturnValue({
      getProperties: storageMocks.blobGetProperties,
    });
    storageMocks.queueFromConnectionString.mockReturnValue({
      getProperties: storageMocks.queueGetProperties,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("checks Blob and Queue using their configured connection strings", async () => {
    const result = await makeLollipopStorageHealthCheck(
      "blob-connection-string",
      "queue-connection-string",
    )();

    expect(result).toEqual({ _tag: "Right", right: true });
    expect(storageMocks.blobFromConnectionString).toHaveBeenCalledWith(
      "blob-connection-string",
    );
    expect(storageMocks.queueFromConnectionString).toHaveBeenCalledWith(
      "queue-connection-string",
    );
    expect(storageMocks.blobGetProperties).toHaveBeenCalledOnce();
    expect(storageMocks.queueGetProperties).toHaveBeenCalledOnce();
  });
});
