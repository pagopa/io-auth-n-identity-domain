import { NonEmptyStringBrand } from "@pagopa/hexagonal-core";
import { z } from "zod";

import {
  AuthEventServiceBusProductionConfigSchema,
  AuthEventServiceBusDevelopmentConfigSchema,
} from "./auth-event-service-bus.vo.js";
import { AuthorizationConfigSchema } from "./authorization.vo.js";
import { RolloutRedirectSessionManagerConfigSchema } from "./rollout-redirect-session-manager-internal.vo.js";
import {
  CosmosProductionConfigSchema,
  CosmosDevelopmentConfigSchema,
} from "./cosmos.vo.js";
import {
  LockedProfilesDevelopmentConfigSchema,
  LockedProfilesProductionConfigSchema,
} from "./locked-profiles.vo.js";
import {
  LollipopActivationCosmosProductionConfigSchema,
  LollipopActivationCosmosDevelopmentConfigSchema,
} from "./lollipop-activation.vo.js";
import {
  LollipopRevocationQueueProductionConfigSchema,
  LollipopRevocationQueueDevelopmentConfigSchema,
} from "./lollipop-revocation.vo.js";
import { PlatformProxyConfigSchema } from "./platform-proxy.vo.js";
import {
  PushNotificationsQueueDevelopmentConfigSchema,
  PushNotificationsQueueProductionConfigSchema,
} from "./push-notification-queue.vo.js";
import { ServerConfigSchema } from "./server.vo.js";
import { IoSessionManagerInternalLegacyConfigSchema } from "./session-manager-internal-legacy.vo.js";
import {
  SessionCosmosProductionConfigSchema,
  SessionCosmosDevelopmentConfigSchema,
} from "./session.vo.js";
import {
  TechnicalLockedProfilesDevelopmentConfigSchema,
  TechnicalLockedProfilesProductionConfigSchema,
} from "./technical-locked-profiles.vo.js";

// This is a temporary workaround to ensure that the branded types are included in the type system.
const _brands = [NonEmptyStringBrand];

const CommonConfigShape = {
  ...AuthorizationConfigSchema.shape,
  ...PlatformProxyConfigSchema.shape,
  ...RolloutRedirectSessionManagerConfigSchema.shape,
  ...ServerConfigSchema.shape,
  ...IoSessionManagerInternalLegacyConfigSchema.shape,
};

export const ProductionConfigSchema = z.object({
  ...CommonConfigShape,
  NODE_ENV: z.literal("production"),
  ...AuthEventServiceBusProductionConfigSchema.shape,
  ...CosmosProductionConfigSchema.shape,
  ...LockedProfilesProductionConfigSchema.shape,
  ...LollipopActivationCosmosProductionConfigSchema.shape,
  ...LollipopRevocationQueueProductionConfigSchema.shape,
  ...PushNotificationsQueueProductionConfigSchema.shape,
  ...SessionCosmosProductionConfigSchema.shape,
  ...TechnicalLockedProfilesProductionConfigSchema.shape,
  ...LockedProfilesProductionConfigSchema.shape,
});

export type ProductionConfig = z.infer<typeof ProductionConfigSchema>;

export const DevelopmentConfigSchema = z.object({
  ...CommonConfigShape,
  NODE_ENV: z.literal("development"),
  ...AuthEventServiceBusDevelopmentConfigSchema.shape,
  ...CosmosDevelopmentConfigSchema.shape,
  ...LockedProfilesDevelopmentConfigSchema.shape,
  ...LollipopActivationCosmosDevelopmentConfigSchema.shape,
  ...LollipopRevocationQueueDevelopmentConfigSchema.shape,
  ...PushNotificationsQueueDevelopmentConfigSchema.shape,
  ...SessionCosmosDevelopmentConfigSchema.shape,
  ...TechnicalLockedProfilesDevelopmentConfigSchema.shape,
  ...LockedProfilesDevelopmentConfigSchema.shape,
});

export type DevelopmentConfig = z.infer<typeof DevelopmentConfigSchema>;

// NODE_ENV must be explicit so startup cannot select the wrong environment.
export const ConfigSchema = z.discriminatedUnion("NODE_ENV", [
  DevelopmentConfigSchema,
  ProductionConfigSchema,
]);

export type Config = z.infer<typeof ConfigSchema>;
