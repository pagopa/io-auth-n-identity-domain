# io-session-manager-internal-oi

## 0.11.0

### Minor Changes

- 0726d64: Implement feature flag to redirect flow to sm-int legacy

### Patch Changes

- Updated dependencies [0726d64]
  - @pagopa/io-auth-n-identity-domain@0.10.2
  - @pagopa/io-auth-n-identity-session@0.13.6
  - @pagopa/io-session-manager-core@0.6.4

## 0.10.0

### Minor Changes

- e598163: Roll out technical user unlocks to both the legacy and current session-manager services.

## 0.9.0

### Minor Changes

- aa64de4: Roll out technical user locks to both the legacy and current session-manager services.

## 0.8.0

### Minor Changes

- 4eb1a5d: Add a lock user session rollout use case that soft deletes the legacy session before locking the user on the current service, avoiding conflicts on the shared lock table.

### Patch Changes

- 637dba4: Fallback on sm-int-legacy for getSession if no active session is found on sm-int-oi

## 0.7.2

### Patch Changes

- 135f490: Fallback on sm-int-legacy for getUserSessionState if no active session is found on sm-int-oi

## 0.7.1

### Patch Changes

- a689ede: Routing traffic to sm-int-we for not beta tester

## 0.7.0

### Minor Changes

- 7c75e55: Add logout user session rollout use case that soft deletes the user session on the legacy IO Session Manager Internal service before logging out on the current one
- a5ed25e: Add `POST /api/auth/v2/sessions/{fiscalCode}/soft-delete` and a matching Bruno request. The endpoint invalidates the session and Lollipop data without emitting a logout event.

## 0.6.0

### Minor Changes

- 66b13f8: Add `Logout` endpoint
- 65b625b: Add a rollout-only Lollipop activation lookup at `GET /api/auth/v2/lollipop/{fiscalCode}/activation` and a matching Bruno request. The endpoint requires `x-functions-key` and returns the activation's `assertionRef`.

### Patch Changes

- ef37635: Add `getUserLollipopActivation` into the OpenAPI spec

## 0.5.4

### Patch Changes

- Updated dependencies [727f72e]
  - @pagopa/io-auth-n-identity-domain@0.10.1
  - @pagopa/io-auth-n-identity-session@0.13.5
  - @pagopa/io-session-manager-core@0.6.3

## 0.5.3

### Patch Changes

- Updated dependencies [f7a68b4]
  - @pagopa/io-auth-n-identity-domain@0.10.0
  - @pagopa/io-auth-n-identity-session@0.13.4
  - @pagopa/io-session-manager-core@0.6.2

## 0.5.2

### Patch Changes

- 0f124f4: Require a valid `x-functions-key` on business APIs, using the `ALLOWED_API_KEYS` environment variable. Liveness and readiness probes remain keyless.

## 0.5.1

### Patch Changes

- Updated dependencies [6443d58]
  - @pagopa/io-auth-n-identity-session@0.13.3
  - @pagopa/io-session-manager-core@0.6.1

## 0.5.0

### Minor Changes

- 84ceb5a: Add the user-set auth lock (`POST /auth/{fiscalCode}/lock`) and release (`POST /auth/{fiscalCode}/release-lock`) endpoints

## 0.4.0

### Minor Changes

- 2804110: Implement getSessionState

## 0.3.2

### Patch Changes

- Updated dependencies [34114ab]
  - @pagopa/io-session-manager-core@0.6.0
  - @pagopa/azure-sdk@0.4.0

## 0.3.1

### Patch Changes

- Updated dependencies [15d215e]
- Updated dependencies [15d215e]
- Updated dependencies [15d215e]
- Updated dependencies [15d215e]
  - @pagopa/io-auth-n-identity-domain@0.9.0
  - @pagopa/io-session-manager-core@0.5.0
  - @pagopa/io-auth-n-identity-session@0.13.2

## 0.3.0

### Minor Changes

- 8eb35ff: Implement getSession

## 0.2.0

### Minor Changes

- a0b361a: Add technical lock and unlock endpoints for user sessions

### Patch Changes

- Updated dependencies [a0b361a]
- Updated dependencies [a0b361a]
  - @pagopa/io-session-manager-core@0.4.0
  - @pagopa/io-auth-n-identity-domain@0.8.0
  - @pagopa/io-auth-n-identity-session@0.13.1

## 0.1.1

### Patch Changes

- Updated dependencies [6c4c99c]
- Updated dependencies [6c4c99c]
  - @pagopa/io-auth-n-identity-session@0.13.0
  - @pagopa/io-auth-n-identity-domain@0.7.0

## 0.1.0

### Minor Changes

- 708b3d7: Add internal session manager OI service scaffold + healthcheck endpoints

## 0.0.0

- Initial scaffold.
