/* eslint-disable no-console */

// OpenAPI generator run with tsx. Route contracts carry their own OpenAPI
// metadata (operationId, summary, …), so this script only assembles and
// writes them.
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  type AnyRouteContract,
  buildOpenApiDocument,
  writeOpenApiYaml,
} from "@pagopa/hexagonal-openapi";

import { BASE_PATH } from "../src/adapters/inbound/base-path.js";
import { getSessionStateRoute } from "../src/adapters/inbound/fastify/get-session-state.handler.js";
import { getSessionRoute } from "../src/adapters/inbound/fastify/get-session.handler.js";
import { authLockRoute } from "../src/adapters/inbound/fastify/lock-user-session.handler.js";
import { logoutUserSessionRoute } from "../src/adapters/inbound/fastify/logout-user-session.handler.js";
import { releaseAuthLockRoute } from "../src/adapters/inbound/fastify/release-user-session-lock.handler.js";
import { rolloutGetUserLollipopActivationRoute } from "../src/adapters/inbound/fastify/rollout-get-user-lollipop-activation.handler.js";
import { softDeleteUserSessionRoute } from "../src/adapters/inbound/fastify/soft-delete-user-session.handler.js";
import { technicalLockRoute } from "../src/adapters/inbound/fastify/technical-lock-user-session.handler.js";
import { technicalUnlockRoute } from "../src/adapters/inbound/fastify/technical-unlock-user-session.handler.js";

const check = process.argv.includes("--check");

const OUTPUT_PATH = fileURLToPath(
  new URL("../api/internal.yaml", import.meta.url),
);

const ROUTES: ReadonlyArray<AnyRouteContract> = [
  getSessionRoute,
  authLockRoute,
  technicalLockRoute,
  technicalUnlockRoute,
  releaseAuthLockRoute,
  logoutUserSessionRoute,
  softDeleteUserSessionRoute,
  getSessionStateRoute,
  rolloutGetUserLollipopActivationRoute,
];

// Paths are expressed relative to the server URL, which already holds the base path.
const stripBasePath = (route: AnyRouteContract): AnyRouteContract => {
  if (!route.path.startsWith(BASE_PATH)) {
    throw new Error(
      `Route path "${route.path}" must start with basePath "${BASE_PATH}".`,
    );
  }
  return { ...route, path: route.path.slice(BASE_PATH.length) || "/" };
};

// The generator serializes every 2xx response as a JSON body and cannot render
// `z.void()`. 204 entries are rewritten to a body-less entry, which the
// generator emits as a response without content.
const withBodylessNoContent = (route: AnyRouteContract): AnyRouteContract => {
  const { 204: noContent, ...rest } = route.response as Record<
    string,
    { description?: string }
  >;
  if (noContent === undefined) {
    return route;
  }
  return {
    ...route,
    response: {
      ...rest,
      204: { redirect: true, description: noContent.description },
    },
  } as unknown as AnyRouteContract;
};

const built = buildOpenApiDocument({
  document: {
    info: {
      description:
        "Internal API exposed by io-session-manager-internal-oi to manage user sessions and locks.",
      title: "IO Session Manager Internal OneIdentity API",
      version: "0.1.0",
    },
    servers: [
      {
        url: `https://io-p-itn-auth-sm-int-ca-01.orangepond-67897535.italynorth.azurecontainerapps.io${BASE_PATH}`,
      },
    ],
  },
  registerComponents: (registry) => {
    registry.registerComponent("securitySchemes", "ApiKeyAuth", {
      type: "apiKey",
      in: "header",
      name: "x-functions-key",
    });
  },
  routes: ROUTES.map(withBodylessNoContent).map(stripBasePath),
});

// The library inlines path parameters in every operation: hoist the shared
// fiscalCode one into components.parameters and reference it instead.
const FISCAL_CODE_PARAM = "FiscalCode";
type ParamLike = { in?: string; name?: string; $ref?: string };
let fiscalCodeParam: ParamLike | undefined;
for (const pathItem of Object.values(built.paths ?? {})) {
  for (const operation of Object.values(pathItem ?? {})) {
    const params = (operation as { parameters?: ParamLike[] })?.parameters;
    params?.forEach((param, i) => {
      if (param.in === "path" && param.name === "fiscalCode") {
        fiscalCodeParam ??= {
          ...param,
          description: "The fiscal code of the user.",
        } as ParamLike;
        params[i] = { $ref: `#/components/parameters/${FISCAL_CODE_PARAM}` };
      }
    });
  }
}
if (fiscalCodeParam) {
  built.components = {
    ...built.components,
    parameters: { [FISCAL_CODE_PARAM]: fiscalCodeParam },
  } as typeof built.components;
}

const document = {
  ...built,
  webhooks: undefined, // Route contracts declare no webhooks; keep the key absent so APIM import doesn't reject an empty object.
};

if (!check) {
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
}

const result = await writeOpenApiYaml({
  check,
  doc: document,
  path: OUTPUT_PATH,
});

if (result.kind === "check-failed") {
  console.error(
    `OpenAPI spec is out of date: ${OUTPUT_PATH}. Regenerate it with \`pnpm openapi:generate\`.`,
  );
  console.error(result.diff);
  process.exit(1);
}

console.log(`OpenAPI spec ${result.kind}: ${result.path}`);
