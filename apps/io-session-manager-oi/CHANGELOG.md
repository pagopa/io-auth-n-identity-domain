# io-session-manager-oi

## 0.42.2

### Patch Changes

- Updated dependencies [0726d64]
  - @pagopa/io-auth-n-identity-domain@0.10.2
  - @pagopa/io-auth-n-identity-session@0.13.6
  - @pagopa/io-session-manager-core@0.6.4

## 0.42.1

### Patch Changes

- e598163: Temporarily switch `OneIdIdentityAssertionFetcherAdapter` `healthcheck` method to check for `UAT` environment

## 0.42.0

### Minor Changes

- 80da2ad: During rollout, soft-delete the user's session on the legacy IO Session Manager Internal service before activating a new session in the OIDC callback.

### Patch Changes

- 612c40d: Add whitelist for CF in UAT env for IO

## 0.41.9

### Patch Changes

- Updated dependencies [021aa0e]
  - @pagopa/redis@0.6.0

## 0.41.8

### Patch Changes

- Updated dependencies [727f72e]
  - @pagopa/io-auth-n-identity-domain@0.10.1
  - @pagopa/io-auth-n-identity-session@0.13.5
  - @pagopa/io-session-manager-core@0.6.3

## 0.41.7

### Patch Changes

- Updated dependencies [f7a68b4]
  - @pagopa/io-auth-n-identity-domain@0.10.0
  - @pagopa/io-auth-n-identity-session@0.13.4
  - @pagopa/io-session-manager-core@0.6.2

## 0.41.6

### Patch Changes

- Updated dependencies [6443d58]
  - @pagopa/io-auth-n-identity-session@0.13.3
  - @pagopa/io-session-manager-core@0.6.1

## 0.41.5

### Patch Changes

- Updated dependencies [34114ab]
  - @pagopa/io-session-manager-core@0.6.0
  - @pagopa/azure-sdk@0.4.0

## 0.41.4

### Patch Changes

- 15d215e: Import `LockedProfilesPort` and `LockedProfilesDataTableAdapter` from `@pagopa/io-session-manager-core`
- 15d215e: Import `NotificationPort` and `NotificationStorageQueueAdapter` from `@pagopa/io-session-manager-core`
- Updated dependencies [15d215e]
- Updated dependencies [15d215e]
- Updated dependencies [15d215e]
- Updated dependencies [15d215e]
  - @pagopa/io-auth-n-identity-domain@0.9.0
  - @pagopa/io-session-manager-core@0.5.0
  - @pagopa/io-auth-n-identity-session@0.13.2

## 0.41.3

### Patch Changes

- a0b361a: Use `HttpUrlCodec` from `@pagopa/io-auth-n-identity-domain`
- a0b361a: Use `AuthEventPort` and `AuthEventServiceBusAdapter` from `@pagopa/io-session-manager-core`
- Updated dependencies [a0b361a]
- Updated dependencies [a0b361a]
  - @pagopa/io-session-manager-core@0.4.0
  - @pagopa/io-auth-n-identity-domain@0.8.0
  - @pagopa/io-auth-n-identity-session@0.13.1

## 0.41.2

### Patch Changes

- 7001026: Improve error management of callback

## 0.41.1

### Patch Changes

- Updated dependencies [81806d3]
  - @pagopa/redis@0.5.0

## 0.41.0

### Minor Changes

- 6c4c99c: Consume user-state invalidation, platform-internal and Lollipop revocation from `@pagopa/io-session-manager-core`

### Patch Changes

- Updated dependencies [6c4c99c]
- Updated dependencies [6c4c99c]
- Updated dependencies [6c4c99c]
  - @pagopa/io-auth-n-identity-session@0.13.0
  - @pagopa/io-auth-n-identity-domain@0.7.0
  - @pagopa/io-session-manager-core@0.3.0

## 0.40.4

### Patch Changes

- c637935: Update `TechnicalLockedProfilesRedisAdapter` to implement `TechnicalLockedProfilesReadonlyPort` rather than `TechnicalLockedProfilesPort`
- 5f23257: Simplify client session token handling
- Updated dependencies [c637935]
- Updated dependencies [c637935]
  - @pagopa/azure-sdk@0.3.0
  - @pagopa/io-session-manager-core@0.2.0

## 0.40.3

### Patch Changes

- f2329b3: Integrate library `@pagopa/io-session-manager-core`.

  Update `TechnicalLockedProfilesPort` and `TechnicalLockedProfilesDataTableAdapter` references.

- fdb160e: Update cache deletion order in Refresh Use Case
- Updated dependencies [f2329b3]
  - @pagopa/io-session-manager-core@0.1.0

## 0.40.2

### Patch Changes

- 9733d8d: Add error logging middleware

## 0.40.1

### Patch Changes

- b180757: invalidate provided user state on logout
- Updated dependencies [b180757]
  - @pagopa/io-auth-n-identity-session@0.12.2

## 0.40.0

### Minor Changes

- 4a90410: Add monitoring stack to Session Manager OI

## 0.39.0

### Minor Changes

- 0352758: add logout handler

## 0.38.0

### Minor Changes

- b4a5f0f: Return acr_values on reserve

### Patch Changes

- 48f94ca: Bump Node.js container version to `24.22.2`

## 0.37.1

### Patch Changes

- 6170d98: Add profile lock validation to test login use case

## 0.37.0

### Minor Changes

- e8ce3bd: Implement friendly name

## 0.36.1

### Patch Changes

- 553bcb3: Inject Extract IP Middleware instead of direct import

## 0.36.0

### Minor Changes

- 9f15b4a: Add Test Login

### Patch Changes

- Updated dependencies [9f15b4a]
  - @pagopa/io-env-config@0.2.0

## 0.35.1

### Patch Changes

- abba77c: Emit rejected-login events
- Updated dependencies [abba77c]
  - @pagopa/io-auth-n-identity-session@0.12.1

## 0.35.0

### Minor Changes

- 0ce098a: Token introspection endpoint

### Patch Changes

- 68d9d8b: Store the identity provider in the session and carry it over on session refresh
- Updated dependencies [68d9d8b]
  - @pagopa/io-auth-n-identity-session@0.12.0

## 0.34.1

### Patch Changes

- 4ea827a: Validate active user during OIDC callback
- Updated dependencies [4ea827a]
  - @pagopa/io-auth-n-identity-session@0.11.1
  - @pagopa/io-auth-n-identity-domain@0.6.1

## 0.34.0

### Minor Changes

- 2ef4c69: Refactor `FastLoginUseCase` to use `ValidateProfileLocksUseCase` and delete `OptionalSessionMiddleware`

## 0.33.2

### Patch Changes

- 05c5016: added profile lock checks before session activation

## 0.33.1

### Patch Changes

- 77b16ef: invalidate previous installation

## 0.33.0

### Minor Changes

- e7b5869: Fast Login endpoint

### Patch Changes

- Updated dependencies [e7b5869]
  - @pagopa/io-auth-n-identity-session@0.11.0

## 0.32.1

### Patch Changes

- Updated dependencies [1f0e1cc]
  - @pagopa/io-auth-n-identity-session@0.10.1

## 0.32.0

### Minor Changes

- 59267e8: Optional Authentication middleware

## 0.31.0

### Minor Changes

- 28a0d26: Add SAML assertion consistency checks- #904

### Patch Changes

- 28a0d26: Add app lifecycle cleanup and tests
- Updated dependencies [28a0d26]
  - @pagopa/redis@0.4.1

## 0.30.1

### Patch Changes

- 7b313b6: do not revoke previous lollipop key if there isn't

## 0.30.0

### Minor Changes

- 193eb5a: Add Fast Login Nonce Generation

## 0.29.3

### Patch Changes

- 979d935: invalidate previous lollipop key

## 0.29.2

### Patch Changes

- 12ed2e9: Fix JWT sign call

## 0.29.1

### Patch Changes

- 6dd0411: force parsing GET /saml/assertion response body as raw text

## 0.29.0

### Minor Changes

- 287b675: Zendesk SSO Token endpoint

### Patch Changes

- 2de3d5e: fix API client base URL construction

## 0.28.0

### Minor Changes

- ab27d62: fetch SAML Assertion from One-ID and add lollipop integration within login/callback

### Patch Changes

- Updated dependencies [ab27d62]
  - @pagopa/io-auth-n-identity-session@0.10.0

## 0.27.0

### Minor Changes

- e8f3915: Add GetLolliPoP User for FIMS SSO endpoint

### Patch Changes

- Updated dependencies [e8f3915]
  - @pagopa/io-auth-n-identity-domain@0.6.0
  - @pagopa/io-auth-n-identity-session@0.9.1

## 0.26.0

### Minor Changes

- 6e04dd6: Add Transport Strategies to Authentication Middleware

### Patch Changes

- Updated dependencies [6e04dd6]
  - @pagopa/io-auth-n-identity-session@0.9.0

## 0.25.1

### Patch Changes

- 9cfd8fa: fix expiredAt value of successful login event and other minor refactoring/renaming
- Updated dependencies [9cfd8fa]
  - @pagopa/io-auth-n-identity-session@0.8.1

## 0.25.0

### Minor Changes

- a28ecaa: add a successful login event

### Patch Changes

- Updated dependencies [a28ecaa]
- Updated dependencies [a28ecaa]
  - @pagopa/io-auth-n-identity-session@0.8.0
  - @pagopa/io-auth-n-identity-domain@0.5.2
  - @pagopa/azure-sdk@0.2.1

## 0.24.0

### Minor Changes

- eb15068: add technical locked profile port and adapter

### Patch Changes

- Updated dependencies [eb15068]
  - @pagopa/azure-sdk@0.2.0

## 0.23.2

### Patch Changes

- 9740922: Renamed ausiliar data references to "auxiliary"

## 0.23.1

### Patch Changes

- c0b0fe4: Rename Wallet token to PagoPA token
- Updated dependencies [c0b0fe4]
  - @pagopa/io-auth-n-identity-session@0.7.1

## 0.23.0

### Minor Changes

- 62672ac: Add `GET /sso/pagopa/v2/user` endpoint

### Patch Changes

- Updated dependencies [62672ac]
  - @pagopa/io-auth-n-identity-session@0.7.0

## 0.22.2

### Patch Changes

- fd524f9: add `<sessionId>.` prefix to all session tokens
- Updated dependencies [fd524f9]
  - @pagopa/io-auth-n-identity-session@0.6.1

## 0.22.1

### Patch Changes

- b2bffa7: Fix FIMS OpenAPI spec for APIM compatibility

## 0.22.0

### Minor Changes

- f58b71c: Add FIMS SSO `/user` endpoint

### Patch Changes

- 5d62137: Fix BPD SSO API Base Path and centralize its management into dedicated base path file
- Updated dependencies [f58b71c]
  - @pagopa/io-auth-n-identity-session@0.6.0

## 0.21.1

### Patch Changes

- 9b64e4d: move bearer token check and introspection into a specific middleware

## 0.21.0

### Minor Changes

- 52a9a0f: Add PlatformInternal Port, integrate into Activate Session use-case

## 0.20.1

### Patch Changes

- 2358b99: Strip the SPID/CIE `TINIT-` prefix from OIDC `fiscalNumber` claims so CIE Collaudo login no longer fails with invalid claims (IOPID-4203).

## 0.20.0

### Minor Changes

- 12ea09a: Add `GET /sso/bpd/v2/user` endpoint

## 0.19.0

### Minor Changes

- e1c62dd: add health check to both LollipopActivationCosmosAdapter and SessionCosmosAdapter

### Patch Changes

- Updated dependencies [e1c62dd]
  - @pagopa/io-auth-n-identity-session@0.5.0

## 0.18.0

### Minor Changes

- 55db1f1: implement getSession handler and use case and mount it to fastify server

### Patch Changes

- Updated dependencies [55db1f1]
- Updated dependencies [55db1f1]
  - @pagopa/io-auth-n-identity-session@0.4.0
  - @pagopa/io-auth-n-identity-domain@0.5.1

## 0.17.0

### Minor Changes

- b670533: Return the OIDC authorization endpoint from discovery in the reserve response

## 0.16.0

### Minor Changes

- 86e3d55: Refactor reserve endpoint as POST

## 0.15.0

### Minor Changes

- bc89b97: Improve login auxiliary data security

### Patch Changes

- Updated dependencies [bc89b97]
  - @pagopa/redis@0.4.0

## 0.14.1

### Patch Changes

- d877819: added a shared BASE_PATH constant used by both route handlers and openapi-generator and apply linting fixes

## 0.14.0

### Minor Changes

- e463af5: Adds generated OpenAPI

## 0.13.0

### Minor Changes

- 926424f: add auth event Port and Adapter to send events via Service Bus

### Patch Changes

- Updated dependencies [926424f]
  - @pagopa/io-auth-n-identity-session@0.3.0
  - @pagopa/io-auth-n-identity-domain@0.5.0

## 0.12.0

### Minor Changes

- e9f6f07: Added capability to instantiate a redis cluster

### Patch Changes

- Updated dependencies [e9f6f07]
  - @pagopa/redis@0.3.0

## 0.11.1

### Patch Changes

- 6c98116: fix ausiliar data log error message

## 0.11.0

### Minor Changes

- 29c4d81: Add OIDC Callback endpoint

## 0.10.0

### Minor Changes

- 04f1496: Upgrade hexagonal libraries + workaround for branded schema
- df6e21c: Updated sm-internal client to upstream spec

### Patch Changes

- 5e3d5c4: Refactor config
- Updated dependencies [04f1496]
  - @pagopa/io-auth-n-identity-domain@0.4.0
  - @pagopa/io-auth-n-identity-session@0.2.2

## 0.9.0

### Minor Changes

- 6993b6a: Added Reserve endpoint

### Patch Changes

- Updated dependencies [6993b6a]
- Updated dependencies [6993b6a]
  - @pagopa/io-auth-n-identity-domain@0.3.1
  - @pagopa/redis@0.2.0
  - @pagopa/io-auth-n-identity-session@0.2.1

## 0.8.0

### Minor Changes

- cb0227a: Introduce activate user session use-case (base logic)

### Patch Changes

- Updated dependencies [cb0227a]
  - @pagopa/io-auth-n-identity-session@0.2.0

## 0.7.0

### Minor Changes

- edd2800: Switch to Azure Managed Redis instance with Managed Identity auth

## 0.6.0

### Minor Changes

- 583dc03: BlockedUsersPort and BlockedUsersRedisAdapter

### Patch Changes

- Updated dependencies [583dc03]
  - @pagopa/redis@0.1.0

## 0.5.0

### Minor Changes

- 37125b6: add NotificationOutboundPort and its adapter

## 0.4.0

### Minor Changes

- cb26d6b: split healthchecks into readiness and liveness probes

## 0.3.0

### Minor Changes

- c683e15: Added sm-internal-rollout port and adapter
- d352687: Add Locked Profiles outbound adapter
- a3672f0: Added fn fast-login port and adapter

### Patch Changes

- Updated dependencies [d352687]
- Updated dependencies [a3672f0]
  - @pagopa/azure-sdk@0.1.0
  - @pagopa/io-auth-n-identity-domain@0.3.0

## 0.2.0

### Minor Changes

- 5ad200f: Added io-lollipop client port and adapter

## 0.1.1

### Patch Changes

- e80de12: Specify `.js` extension in generated files
- Updated dependencies [1301a44]
  - @pagopa/io-auth-n-identity-domain@0.2.0

## 0.1.0

### Minor Changes

- 7357cea: First release of IO Session Manager OneIdentity

### Patch Changes

- Updated dependencies [7357cea]
  - @pagopa/io-auth-n-identity-domain@0.1.0
  - @pagopa/io-package-info@0.1.0
  - @pagopa/io-env-config@0.1.0
