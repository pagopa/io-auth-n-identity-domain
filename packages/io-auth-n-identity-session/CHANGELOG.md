# @pagopa/io-auth-n-identity-session

## 0.13.6

### Patch Changes

- Updated dependencies [0726d64]
  - @pagopa/io-auth-n-identity-domain@0.10.2

## 0.13.5

### Patch Changes

- Updated dependencies [727f72e]
  - @pagopa/io-auth-n-identity-domain@0.10.1

## 0.13.4

### Patch Changes

- Updated dependencies [f7a68b4]
  - @pagopa/io-auth-n-identity-domain@0.10.0

## 0.13.3

### Patch Changes

- 6443d58: Remove unused exports for utils from `package.json`

## 0.13.2

### Patch Changes

- 15d215e: Import hashing functionalities from `@pagopa/io-auth-n-identity-domain`
- Updated dependencies [15d215e]
  - @pagopa/io-auth-n-identity-domain@0.9.0

## 0.13.1

### Patch Changes

- Updated dependencies [a0b361a]
  - @pagopa/io-auth-n-identity-domain@0.8.0

## 0.13.0

### Minor Changes

- 6c4c99c: Move `ClientSessionToken` and `HashedClientSessionToken` value objects into the session package

### Patch Changes

- Updated dependencies [6c4c99c]
  - @pagopa/io-auth-n-identity-domain@0.7.0

## 0.12.2

### Patch Changes

- b180757: invalidate provided user state on logout

## 0.12.1

### Patch Changes

- abba77c: Emit rejected-login events

## 0.12.0

### Minor Changes

- 68d9d8b: Persist the identity provider in the session

## 0.11.1

### Patch Changes

- 4ea827a: Validate active user during OIDC callback
- Updated dependencies [4ea827a]
  - @pagopa/io-auth-n-identity-domain@0.6.1

## 0.11.0

### Minor Changes

- e7b5869: Add a method to find an active session for a specific user

## 0.10.1

### Patch Changes

- 1f0e1cc: Check sessionId and etag before deleting the active session, remove PII from errors

## 0.10.0

### Minor Changes

- ab27d62: fetch SAML Assertion from One-ID and add lollipop integration within login/callback

## 0.9.1

### Patch Changes

- Updated dependencies [e8f3915]
  - @pagopa/io-auth-n-identity-domain@0.6.0

## 0.9.0

### Minor Changes

- 6e04dd6: Add `findByZendeskToken` to `SessionPort` and its Cosmos Adapter

## 0.8.1

### Patch Changes

- 9cfd8fa: fix expiredAt value of successful login event and other minor refactoring/renaming

## 0.8.0

### Minor Changes

- a28ecaa: add a successful login event

### Patch Changes

- Updated dependencies [a28ecaa]
  - @pagopa/io-auth-n-identity-domain@0.5.2

## 0.7.1

### Patch Changes

- c0b0fe4: Rename Wallet token to PagoPA token

## 0.7.0

### Minor Changes

- 62672ac: Add `findByWalletToken`

## 0.6.1

### Patch Changes

- fd524f9: add `<sessionId>.` prefix to all session tokens

## 0.6.0

### Minor Changes

- f58b71c: Add `findByFimsToken` and include `createdAt` in `BaseSessionSchema`

## 0.5.0

### Minor Changes

- e1c62dd: add health check to both LollipopActivationCosmosAdapter and SessionCosmosAdapter

## 0.4.0

### Minor Changes

- 55db1f1: implement getSession handler and use case and mount it to fastify server

### Patch Changes

- Updated dependencies [55db1f1]
  - @pagopa/io-auth-n-identity-domain@0.5.1

## 0.3.0

### Minor Changes

- 926424f: add auth event Port and Adapter to send events via Service Bus

### Patch Changes

- Updated dependencies [926424f]
  - @pagopa/io-auth-n-identity-domain@0.5.0

## 0.2.2

### Patch Changes

- Updated dependencies [04f1496]
  - @pagopa/io-auth-n-identity-domain@0.4.0

## 0.2.1

### Patch Changes

- Updated dependencies [6993b6a]
  - @pagopa/io-auth-n-identity-domain@0.3.1

## 0.2.0

### Minor Changes

- cb0227a: Introduce activate user session use-case (base logic)

## 0.1.0

### Minor Changes

- 0a8391e: Added a new package `@pagopa/io-auth-n-identity-session`
