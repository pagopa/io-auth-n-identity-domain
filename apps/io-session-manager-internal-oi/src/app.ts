import { CosmosClient } from "@azure/cosmos";
import { TableClient } from "@azure/data-tables";
import { DefaultAzureCredential } from "@azure/identity";
import { ServiceBusClient } from "@azure/service-bus";
import { QueueServiceClient } from "@azure/storage-queue";
import { TableClientWrapper } from "@pagopa/azure-sdk/data-tables";
import type { Logger } from "@pagopa/hexagonal-core/domain/ports";
import {
  LollipopActivationCosmosAdapter,
  SessionCosmosAdapter,
} from "@pagopa/io-auth-n-identity-session";
import type { PackageInfo } from "@pagopa/io-package-info";
import {
  AuthEventServiceBusAdapter,
  createPlatformInternalAdapter,
  LockedProfilesDataTableAdapter,
  LollipopRevocationQueueAdapter,
  makeInvalidatePreviousUserStateUseCase,
  NotificationStorageQueueAdapter,
  TechnicalLockedProfilesDataTableAdapter,
} from "@pagopa/io-session-manager-core";
import fastify, { type FastifyInstance } from "fastify";

import { mountGetSessionStateHandler } from "./adapters/inbound/fastify/get-session-state.handler.js";
import { mountGetSessionHandler } from "./adapters/inbound/fastify/get-session.handler.js";
import { mountHealthCheckHandler } from "./adapters/inbound/fastify/health-check.handler.js";
import { registerLegacySessionManagerRedirectForRollout } from "./adapters/inbound/fastify/hooks/rollout-redirect-session-manager-internal.hook.js";
import { mountLockUserSessionHandler } from "./adapters/inbound/fastify/lock-user-session.handler.js";
import { mountLogoutUserSessionHandler } from "./adapters/inbound/fastify/logout-user-session.handler.js";
import {
  type AuthorizationMiddleware,
  makeAuthorizationMiddleware,
} from "./adapters/inbound/fastify/middlewares/authorization.middleware.js";
import { mountReleaseUserSessionLockHandler } from "./adapters/inbound/fastify/release-user-session-lock.handler.js";
import { mountRolloutGetUserLollipopActivationHandler } from "./adapters/inbound/fastify/rollout-get-user-lollipop-activation.handler.js";
import { mountSoftDeleteUserSessionHandler } from "./adapters/inbound/fastify/soft-delete-user-session.handler.js";
import { mountTechnicalLockUserSessionHandler } from "./adapters/inbound/fastify/technical-lock-user-session.handler.js";
import { mountTechnicalUnlockUserSessionHandler } from "./adapters/inbound/fastify/technical-unlock-user-session.handler.js";
import { makeGetSessionStateUseCase } from "./application/use-cases/get-session-state.use-case.js";
import { makeGetSessionUseCase } from "./application/use-cases/get-session.use-case.js";
import { getHealthCheckUseCase } from "./application/use-cases/health-check.use-case.js";
import { makeInvalidateSessionTokenCacheUseCase } from "./application/use-cases/invalidate-session-token-cache.js";
import { makeLockUserSessionRolloutUseCase } from "./application/use-cases/lock-user-session-rollout.use-case.js";
import { makeLockUserSessionUseCase } from "./application/use-cases/lock-user-session.use-case.js";
import { makeLogoutUserSessionRolloutUseCase } from "./application/use-cases/logout-user-session-rollout.use-case.js";
import { makeLogoutUserSessionUseCase } from "./application/use-cases/logout-user-session.use-case.js";
import { makeReleaseUserSessionLockUseCase } from "./application/use-cases/release-user-session-lock.use-case.js";
import { makeRolloutGetSessionStateUseCase } from "./application/use-cases/rollout-get-session-state.use-case.js";
import { makeRolloutGetSessionUseCase } from "./application/use-cases/rollout-get-session.use-case.js";
import { makeRolloutGetUserLollipopActivationUseCase } from "./application/use-cases/rollout-get-user-lollipop-activation.use-case.js";
import { makeSendLogoutEventUseCase } from "./application/use-cases/send-logout-event.js";
import { makeSoftDeleteUserSessionUseCase } from "./application/use-cases/soft-delete-user-session.use-case.js";
import { makeTechnicalLockUserSessionRolloutUseCase } from "./application/use-cases/technical-lock-user-session-rollout.use-case.js";
import { makeTechnicalLockUserSessionUseCase } from "./application/use-cases/technical-lock-user-session.use-case.js";
import { makeTechnicalUnlockUserSessionRolloutUseCase } from "./application/use-cases/technical-unlock-user-session-rollout.use-case.js";
import { makeTechnicalUnlockUserSessionUseCase } from "./application/use-cases/technical-unlock-user-session.use-case.js";
import type { Config } from "./domain/value-objects/configs/index.js";
import { createClient } from "./generated/io-session-manager-internal/client/client.gen.js";
import { Client } from "./generated/io-session-manager-internal/client/index.js";
import { makeIsUserEligibleForFeature } from "@pagopa/io-auth-n-identity-domain";
import { FiscalCode } from "@pagopa/hexagonal-core";

const CLEANUP_TIMEOUT_MS = 2_000;

const createResourceLifecycle = (server: FastifyInstance) => {
  const cleanups: { name: string; close: () => unknown }[] = [];
  let cleanupPromise: Promise<void> | undefined;

  const closeResource = async (name: string, close: () => unknown) => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        Promise.resolve().then(close),
        new Promise<never>((_resolve, reject) => {
          timeout = setTimeout(
            () => reject(new Error(`Cleanup timed out for ${name}`)),
            CLEANUP_TIMEOUT_MS,
          );
        }),
      ]);
    } catch (error) {
      server.log.warn({ err: error }, `Failed to clean up ${name}`);
    } finally {
      clearTimeout(timeout);
    }
  };

  const cleanupResources = (): Promise<void> => {
    cleanupPromise ??= Promise.resolve().then(async () => {
      for (const resource of [...cleanups].reverse()) {
        await closeResource(resource.name, resource.close);
      }
    });
    return cleanupPromise;
  };

  return {
    registerCleanup: (name: string, close: () => unknown) => {
      cleanups.push({ name, close });
    },
    cleanupResources,
    closeServer: () => closeResource("Fastify server", () => server.close()),
  };
};

/** Provides a lazily initialized credential shared by the Azure clients. */
class AzureCredential {
  private static instance: DefaultAzureCredential | undefined;

  private constructor() {}
  public static getInstance(): DefaultAzureCredential {
    if (!AzureCredential.instance) {
      AzureCredential.instance = new DefaultAzureCredential();
    }
    return AzureCredential.instance;
  }
}

/**
 * Creates infrastructure clients for the application.
 *
 * @param config - Application configuration.
 * @param registerCleanup - Resource cleanup registration callback.
 * @returns The initialized infrastructure clients.
 */
const createClients = (
  config: Config,
  registerCleanup: ReturnType<
    typeof createResourceLifecycle
  >["registerCleanup"],
) => {
  const cosmosClient =
    config.NODE_ENV === "production"
      ? new CosmosClient({
          endpoint: config.COSMOSDB_URI,
          aadCredentials: AzureCredential.getInstance(),
        })
      : new CosmosClient(config.COSMOSDB_CONNECTION_STRING);
  registerCleanup("Cosmos client", () => cosmosClient.dispose());

  const lollipopRevocationQueueServiceClient =
    config.NODE_ENV === "production"
      ? new QueueServiceClient(
          config.LOLLIPOP_REVOCATION_QUEUE_STORAGE_URI,
          AzureCredential.getInstance(),
        )
      : QueueServiceClient.fromConnectionString(
          config.LOLLIPOP_REVOCATION_QUEUE_STORAGE_CONNECTION_STRING,
        );

  const pushNotificationsQueueServiceClient =
    config.NODE_ENV === "production"
      ? new QueueServiceClient(
          config.PUSH_NOTIFICATIONS_QUEUE_STORAGE_URI,
          AzureCredential.getInstance(),
        )
      : QueueServiceClient.fromConnectionString(
          config.PUSH_NOTIFICATIONS_STORAGE_CONNECTION_STRING,
        );

  const technicalLockedProfilesTableClient =
    config.NODE_ENV === "production"
      ? new TableClient(
          config.TECHNICAL_LOCKED_PROFILES_STORAGE_ACCOUNT_URI,
          config.TECHNICAL_LOCKED_PROFILES_TABLE_NAME,
          AzureCredential.getInstance(),
        )
      : TableClient.fromConnectionString(
          config.TECHNICAL_LOCKED_PROFILES_STORAGE_CONNECTION_STRING,
          config.TECHNICAL_LOCKED_PROFILES_TABLE_NAME,
          { allowInsecureConnection: config.NODE_ENV === "development" },
        );

  const lockedProfilesTableClient =
    config.NODE_ENV === "production"
      ? new TableClient(
          config.LOCKED_PROFILES_STORAGE_ACCOUNT_URI,
          config.LOCKED_PROFILES_TABLE_NAME,
          AzureCredential.getInstance(),
        )
      : TableClient.fromConnectionString(
          config.LOCKED_PROFILES_STORAGE_CONNECTION_STRING,
          config.LOCKED_PROFILES_TABLE_NAME,
          { allowInsecureConnection: config.NODE_ENV === "development" },
        );

  const serviceBusClient =
    config.NODE_ENV === "production"
      ? new ServiceBusClient(
          config.SERVICE_BUS_HOSTNAME,
          AzureCredential.getInstance(),
        )
      : new ServiceBusClient(config.SERVICE_BUS_CONNECTION_STRING);
  registerCleanup("Service Bus client", () => serviceBusClient.close());

  return {
    lockedProfilesTableClient,
    cosmosClient,
    lollipopRevocationQueueServiceClient,
    pushNotificationsQueueServiceClient,
    technicalLockedProfilesTableClient,
    serviceBusClient,
  };
};

/**
 * Creates and initializes outbound adapters.
 *
 * @param config - Application configuration.
 * @param clients - Infrastructure clients.
 * @returns The initialized outbound adapters.
 */
const createAdapters = (
  config: Config,
  clients: Awaited<ReturnType<typeof createClients>>,
) => {
  const authEventServiceBusAdapter = new AuthEventServiceBusAdapter(
    clients.serviceBusClient.createSender(config.AUTH_SESSIONS_TOPIC_NAME),
  );

  const lollipopActivationCosmosAdapter = new LollipopActivationCosmosAdapter(
    clients.cosmosClient,
    config.COSMOSDB_NAME,
    config.COSMOSDB_LOLLIPOP_ACTIVATION_CONTAINER_NAME,
  );

  const lollipopRevocationQueueAdapter = new LollipopRevocationQueueAdapter(
    clients.lollipopRevocationQueueServiceClient.getQueueClient(
      config.LOLLIPOP_REVOCATION_QUEUE_NAME,
    ),
  );

  const platformInternalAdapter = createPlatformInternalAdapter({
    baseUrl: new URL(
      config.PLATFORM_PROXY_API_BASE_PATH,
      config.PLATFORM_PROXY_API_URL,
    ),
  });

  const sessionCosmosAdapter = new SessionCosmosAdapter(
    clients.cosmosClient,
    config.COSMOSDB_NAME,
    config.COSMOSDB_SESSION_TOKEN_CONTAINER_NAME,
    config.COSMOSDB_ACTIVE_SESSION_CONTAINER_NAME,
  );

  const notificationStorageQueueAdapter = new NotificationStorageQueueAdapter(
    clients.pushNotificationsQueueServiceClient.getQueueClient(
      config.PUSH_NOTIFICATIONS_QUEUE_NAME,
    ),
  );

  const technicalLockedProfilesAdapter =
    new TechnicalLockedProfilesDataTableAdapter(
      new TableClientWrapper(
        clients.technicalLockedProfilesTableClient,
        TechnicalLockedProfilesDataTableAdapter.schema,
      ),
    );
  const lockedProfilesAdapter = new LockedProfilesDataTableAdapter(
    new TableClientWrapper(
      clients.lockedProfilesTableClient,
      LockedProfilesDataTableAdapter.schema,
    ),
  );

  return {
    lockedProfilesAdapter,
    authEventServiceBusAdapter,
    lollipopActivationCosmosAdapter,
    lollipopRevocationQueueAdapter,
    notificationStorageQueueAdapter,
    platformInternalAdapter,
    sessionCosmosAdapter,
    technicalLockedProfilesAdapter,
  };
};

/**
 * Creates application use cases.
 *
 * @param adapters - Outbound adapters.
 * @returns The application use cases.
 */
const createUseCases = (
  logger: Logger,
  adapters: Awaited<ReturnType<typeof createAdapters>>,
  sessionManagerInternalLegacyClient: Client,
) => {
  const invalidateSessionTokenCacheUseCase =
    makeInvalidateSessionTokenCacheUseCase({
      platformInternalPort: adapters.platformInternalAdapter,
      sessionPort: adapters.sessionCosmosAdapter,
    });

  const sendLogoutEventUseCase = makeSendLogoutEventUseCase({
    authEventPort: adapters.authEventServiceBusAdapter,
    logger,
  });

  const invalidatePreviousUserStateUseCase =
    makeInvalidatePreviousUserStateUseCase({
      sessionPort: adapters.sessionCosmosAdapter,
      lollipopActivationPort: adapters.lollipopActivationCosmosAdapter,
      lollipopRevocationPort: adapters.lollipopRevocationQueueAdapter,
      platformInternalPort: adapters.platformInternalAdapter,
    });

  const logoutUserSessionUseCase = makeLogoutUserSessionUseCase({
    sendLogoutEventUseCase,
    invalidateSessionTokenCacheUseCase,
    invalidatePreviousUserStateUseCase,
  });

  const softDeleteUserSessionUseCase = makeSoftDeleteUserSessionUseCase({
    invalidateSessionTokenCacheUseCase,
    invalidatePreviousUserStateUseCase,
  });

  const lockUserSessionUseCase = makeLockUserSessionUseCase({
    lockedProfilesPort: adapters.lockedProfilesAdapter,
    notificationPort: adapters.notificationStorageQueueAdapter,
    invalidateSessionTokenCacheUseCase,
    sendLogoutEventUseCase,
    invalidatePreviousUserStateUseCase,
  });

  const lockUserSessionRolloutUseCase = makeLockUserSessionRolloutUseCase({
    lockUserSessionUseCase,
    sessionManagerInternalLegacyClient,
  });

  const releaseUserSessionLockUseCase = makeReleaseUserSessionLockUseCase(
    adapters.lockedProfilesAdapter,
  );

  const technicalLockUserSessionUseCase = makeTechnicalLockUserSessionUseCase({
    technicalLockedProfilesPort: adapters.technicalLockedProfilesAdapter,
    invalidateSessionTokenCacheUseCase,
    sendLogoutEventUseCase,
    invalidatePreviousUserStateUseCase,
  });

  const technicalLockUserSessionRolloutUseCase =
    makeTechnicalLockUserSessionRolloutUseCase({
      technicalLockUserSessionUseCase,
      sessionManagerInternalLegacyClient,
    });

  const technicalUnlockUserSessionUseCase =
    makeTechnicalUnlockUserSessionUseCase(
      adapters.technicalLockedProfilesAdapter,
    );

  const technicalUnlockUserSessionRolloutUseCase =
    makeTechnicalUnlockUserSessionRolloutUseCase({
      technicalUnlockUserSessionUseCase,
      sessionManagerInternalLegacyClient,
    });

  const getSessionUseCase = makeGetSessionUseCase(
    adapters.sessionCosmosAdapter,
  );
  const getSessionStateUseCase = makeGetSessionStateUseCase({
    sessionPort: adapters.sessionCosmosAdapter,
    lockedProfilesPort: adapters.lockedProfilesAdapter,
  });

  const rolloutGetSessionUseCase = makeRolloutGetSessionUseCase({
    getSessionUseCase,
    sessionManagerInternalLegacyClient,
  });

  const rolloutGetSessionStateUseCase = makeRolloutGetSessionStateUseCase({
    getSessionStateUseCase,
    sessionManagerInternalLegacyClient,
  });

  const rolloutGetUserLollipopActivationUseCase =
    makeRolloutGetUserLollipopActivationUseCase({
      lollipopActivationPort: adapters.lollipopActivationCosmosAdapter,
    });

  const logoutUserSessionRolloutUseCase = makeLogoutUserSessionRolloutUseCase({
    logoutUserSessionUseCase,
    sessionManagerInternalLegacyClient,
  });

  return {
    logoutUserSessionUseCase: logoutUserSessionRolloutUseCase,
    softDeleteUserSessionUseCase,
    lockUserSessionUseCase: lockUserSessionRolloutUseCase,
    releaseUserSessionLockUseCase,
    technicalLockUserSessionUseCase: technicalLockUserSessionRolloutUseCase,
    technicalUnlockUserSessionUseCase: technicalUnlockUserSessionRolloutUseCase,
    getSessionUseCase,
    getSessionStateUseCase,
    rolloutGetSessionUseCase,
    rolloutGetUserLollipopActivationUseCase,
    rolloutGetSessionStateUseCase,
  };
};

const mountHealthChecks = (
  server: FastifyInstance,
  packageInfo: PackageInfo,
  adapters: Awaited<ReturnType<typeof createAdapters>>,
) => {
  mountHealthCheckHandler("liveness")(
    server,
    getHealthCheckUseCase(packageInfo),
  );
  mountHealthCheckHandler("readiness")(
    server,
    getHealthCheckUseCase(
      packageInfo,
      [
        adapters.lockedProfilesAdapter,
        adapters.notificationStorageQueueAdapter,
        adapters.technicalLockedProfilesAdapter,
        adapters.authEventServiceBusAdapter,
        adapters.sessionCosmosAdapter,
        adapters.lollipopActivationCosmosAdapter,
        adapters.lollipopRevocationQueueAdapter,
      ].map((port) => ({ name: port.constructor.name, port })),
    ),
  );
};

const mountRoutes = ({
  authorize,
  server,
  useCases,
}: {
  authorize: AuthorizationMiddleware;
  server: FastifyInstance;
  useCases: ReturnType<typeof createUseCases>;
}) => {
  mountLogoutUserSessionHandler(
    server,
    useCases.logoutUserSessionUseCase,
    authorize,
  );
  mountSoftDeleteUserSessionHandler(
    server,
    useCases.softDeleteUserSessionUseCase,
    authorize,
  );
  mountLockUserSessionHandler(
    server,
    useCases.lockUserSessionUseCase,
    authorize,
  );
  mountReleaseUserSessionLockHandler(
    server,
    useCases.releaseUserSessionLockUseCase,
    authorize,
  );
  mountTechnicalLockUserSessionHandler(
    server,
    useCases.technicalLockUserSessionUseCase,
    authorize,
  );
  mountTechnicalUnlockUserSessionHandler(
    server,
    useCases.technicalUnlockUserSessionUseCase,
    authorize,
  );

  mountGetSessionHandler(server, useCases.rolloutGetSessionUseCase, authorize);
  mountGetSessionStateHandler(
    server,
    useCases.rolloutGetSessionStateUseCase,
    authorize,
  );
  mountRolloutGetUserLollipopActivationHandler(
    server,
    useCases.rolloutGetUserLollipopActivationUseCase,
    authorize,
  );
};

export const createApp = async (
  config: Config,
  packageInfo: PackageInfo,
  logger: Logger,
): Promise<{ server: FastifyInstance }> => {
  const server = fastify();
  const lifecycle = createResourceLifecycle(server);

  try {
    server.addHook("onClose", lifecycle.cleanupResources);

    const clients = createClients(config, lifecycle.registerCleanup);
    const adapters = createAdapters(config, clients);

    const sessionManagerInternalLegacyClient = createClient({
      baseUrl:
        config.IO_SESSION_MANAGER_INTERNAL_LEGACY_API_BASE_URL.toString(),
      headers: {
        "X-Functions-Key": config.IO_SESSION_MANAGER_INTERNAL_LEGACY_API_KEY,
      },
    });
    const useCases = createUseCases(
      logger,
      adapters,
      sessionManagerInternalLegacyClient,
    );

    const isUserEligibleForNewSessionManagerRollout = makeIsUserEligibleForFeature({
      featureFlag: config.FF_SM_PT4_ROLLOUT,
      isUserBeta: (fiscalCode: FiscalCode) =>
        (
          config.IO_SESSION_MANAGER_INTERNAL_OI_FF_ALLOWED_FISCAL_CODES ??
          new Set<FiscalCode>()
        ).has(fiscalCode),
    });

    registerLegacySessionManagerRedirectForRollout(
      server,
      sessionManagerInternalLegacyClient,
      (fiscalCode: FiscalCode) =>
        isUserEligibleForNewSessionManagerRollout({ user: fiscalCode }),
    );
    mountHealthChecks(server, packageInfo, adapters);
    mountRoutes({
      authorize: makeAuthorizationMiddleware(config),
      server,
      useCases,
    });
    return { server };
  } catch (error) {
    await lifecycle.cleanupResources();
    await lifecycle.closeServer();
    throw error;
  }
};
