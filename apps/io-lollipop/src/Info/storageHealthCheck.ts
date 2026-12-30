import { BlobServiceClient } from "@azure/storage-blob";
import { QueueServiceClient } from "@azure/storage-queue";
import {
  HealthCheck,
  HealthProblem,
  toHealthProblems,
} from "@pagopa/io-functions-commons/dist/src/utils/healthcheck";
import * as A from "fp-ts/lib/Array";
import * as RA from "fp-ts/lib/ReadonlyArray";
import * as Task from "fp-ts/lib/Task";
import * as TE from "fp-ts/lib/TaskEither";
import { pipe } from "fp-ts/lib/function";

type AzureStorageProblemSource = "AzureStorage";

const applicativeValidation = TE.getApplicativeTaskValidation(
  Task.ApplicativePar,
  RA.getSemigroup<HealthProblem<AzureStorageProblemSource>>(),
);

const toAzureStorageHealthProblems = (error: unknown) =>
  toHealthProblems("AzureStorage" as const)(
    error instanceof Error ? error.message.replace(/\n/gim, " ") : error,
  );

export const makeLollipopStorageHealthCheck = (
  blobConnectionString: string,
  queueConnectionString: string,
): HealthCheck<AzureStorageProblemSource> => {
  const serviceChecks = [
    () =>
      BlobServiceClient.fromConnectionString(
        blobConnectionString,
      ).getProperties(),
    () =>
      QueueServiceClient.fromConnectionString(
        queueConnectionString,
      ).getProperties(),
  ];

  return pipe(
    serviceChecks.map((checkService) =>
      TE.tryCatch(checkService, toAzureStorageHealthProblems),
    ),
    A.sequence(applicativeValidation),
    TE.map(() => true),
  );
};
