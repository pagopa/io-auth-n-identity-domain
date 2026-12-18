/* eslint-disable no-console */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  type AnyRouteContract,
  buildOpenApiDocument,
  writeOpenApiYaml,
} from "@pagopa/hexagonal-openapi";

import { callbackContract } from "../src/adapters/inbound/fastify/callback.handler.js";
import { introspectContract } from "../src/adapters/inbound/fastify/introspect.handler.js";
import { loginRoute } from "../src/adapters/inbound/fastify/login.handler.js";
import { logoutContract } from "../src/adapters/inbound/fastify/logout.handler.js";

const check = process.argv.includes("--check");
const outputPath = fileURLToPath(
  new URL("../api/external.yaml", import.meta.url),
);

const routes: ReadonlyArray<AnyRouteContract> = [
  loginRoute,
  callbackContract,
  introspectContract,
  logoutContract,
];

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

const document = {
  ...buildOpenApiDocument({
    document: {
      info: {
        title: "IO Web Auth Service API",
        version: "0.1.0",
        description:
          "OpenID Connect (OneIdentity) login endpoints exposed by io-web-auth-service.",
      },
      servers: [{ url: "https://api-web.io.pagopa.it/ioweb/auth/v2" }],
    },
    routes: routes.map(withBodylessNoContent),
  }),
  webhooks: undefined, // Route contracts declare no webhooks; keep the key absent so APIM import doesn't reject an empty object.
};

if (!check) {
  mkdirSync(dirname(outputPath), { recursive: true });
}

const result = await writeOpenApiYaml({
  check,
  doc: document,
  path: outputPath,
});

if (result.kind === "check-failed") {
  console.error(
    `OpenAPI spec is out of date: ${outputPath}. Regenerate it with \`pnpm openapi:generate\`.`,
  );
  console.error(result.diff);
  process.exitCode = 1;
} else {
  console.log(`OpenAPI spec ${result.kind}: ${result.path}`);
}
