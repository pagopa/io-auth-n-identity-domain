import { FastifyOtelInstrumentation } from "@fastify/otel";
import {
  initAzureMonitor,
  SamplingExemptionsLogRecordProcessor
} from "@pagopa/azure-tracing/azure-monitor";

initAzureMonitor(
  [      new FastifyOtelInstrumentation({
        instrumentHandler: false,
        instrumentHooks: false,
        registerOnInitialization: true,
      })],
  {
    enableTraceBasedSamplingForLogs: true,
    logRecordProcessors: [new SamplingExemptionsLogRecordProcessor()],
  },
);
