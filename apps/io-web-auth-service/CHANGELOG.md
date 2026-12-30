# io-web-auth-service

## 0.9.1

### Patch Changes

- Updated dependencies [0726d64]
  - @pagopa/io-auth-n-identity-domain@0.10.2

## 0.9.0

### Minor Changes

- 34b6227: Add `POST /logout` endpoint that verifies a session token and blacklists it for its remaining lifetime

## 0.8.0

### Minor Changes

- b113b02: Added login UAT allow-list via key vault secret

## 0.7.0

### Minor Changes

- 021aa0e: Added introspection endpoint

### Patch Changes

- Updated dependencies [021aa0e]
  - @pagopa/redis@0.6.0

## 0.6.3

### Patch Changes

- Updated dependencies [727f72e]
  - @pagopa/io-auth-n-identity-domain@0.10.1

## 0.6.2

### Patch Changes

- Updated dependencies [f7a68b4]
  - @pagopa/io-auth-n-identity-domain@0.10.0

## 0.6.1

### Patch Changes

- Updated dependencies [15d215e]
  - @pagopa/io-auth-n-identity-domain@0.9.0

## 0.6.0

### Minor Changes

- b62a567: Handle OIDC errors and events on the `GET /callback` endpoint

## 0.5.1

### Patch Changes

- Updated dependencies [a0b361a]
  - @pagopa/io-auth-n-identity-domain@0.8.0

## 0.5.0

### Minor Changes

- 81806d3: Add the `GET /login` endpoint that starts the OneIdentity OIDC flow. It accepts `min_auth_level` (SpidL1/L2/L3), `idp`, and optional `env` (default `PROD`) as query parameters, stores the login auxiliary data on Redis, tracks E2E login events, and redirects to the OneIdentity authorization endpoint.

  Add an optional `onError` listener to the Redis cluster client factories, registered before connecting.

### Patch Changes

- Updated dependencies [81806d3]
  - @pagopa/redis@0.5.0

## 0.4.1

### Patch Changes

- Updated dependencies [6c4c99c]
  - @pagopa/io-auth-n-identity-domain@0.7.0

## 0.4.0

### Minor Changes

- 6b65a4d: Add Azure Monitor and OpenTelemetry lifecycle logging with severity mapping, exception stacks, and bounded telemetry flushing on shutdown.

## 0.3.0

### Minor Changes

- 1c02924: Added io-web-auth-service healthcheck endpoints

## 0.2.0

### Minor Changes

- defb16a: Setup new io-web-auth-service
