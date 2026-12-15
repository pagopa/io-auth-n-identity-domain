import { FastifyOtelInstrumentation } from "@fastify/otel";
import {
  initAzureMonitor,
  SamplingExemptionsLogRecordProcessor
} from "@pagopa/azure-tracing/azure-monitor";

process.env.OTEL_SERVICE_NAME ||= "io-session-manager-oi";

initAzureMonitor(
  [new FastifyOtelInstrumentation({ registerOnInitialization: true })],
  {
    enableTraceBasedSamplingForLogs: true,
    logRecordProcessors: [new SamplingExemptionsLogRecordProcessor()],
  },
);
