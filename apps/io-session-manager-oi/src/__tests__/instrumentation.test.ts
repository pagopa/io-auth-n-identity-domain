import { initAzureMonitor } from "@pagopa/azure-tracing/azure-monitor";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  FastifyOtelInstrumentation: vi.fn(),
  initAzureMonitor: vi.fn(),
  SamplingExemptionsLogRecordProcessor: vi.fn(),
}));

vi.mock("@fastify/otel", () => ({
  FastifyOtelInstrumentation: mocks.FastifyOtelInstrumentation,
}));

vi.mock("@pagopa/azure-tracing/azure-monitor", () => ({
  initAzureMonitor: mocks.initAzureMonitor,
  SamplingExemptionsLogRecordProcessor:
    mocks.SamplingExemptionsLogRecordProcessor,
}));

describe("instrumentation", () => {
  const originalServiceName = process.env.OTEL_SERVICE_NAME;

  afterEach(() => {
    if (originalServiceName === undefined) {
      delete process.env.OTEL_SERVICE_NAME;
    } else {
      process.env.OTEL_SERVICE_NAME = originalServiceName;
    }
  });

  it("initializes Azure Monitor instrumentation", async () => {
    delete process.env.OTEL_SERVICE_NAME;
    await import("../instrumentation.js");

    expect(mocks.FastifyOtelInstrumentation).toHaveBeenCalledExactlyOnceWith({
      instrumentHandler: false,
      instrumentHooks: false,
      registerOnInitialization: true,
    });
    expect(process.env.OTEL_SERVICE_NAME).toBeUndefined();
    expect(
      mocks.SamplingExemptionsLogRecordProcessor,
    ).toHaveBeenCalledExactlyOnceWith();
    expect(initAzureMonitor).toHaveBeenCalledExactlyOnceWith(
      [mocks.FastifyOtelInstrumentation.mock.instances[0]],
      {
        enableTraceBasedSamplingForLogs: true,
        logRecordProcessors: [
          mocks.SamplingExemptionsLogRecordProcessor.mock.instances[0],
        ],
      },
    );
  });
});
