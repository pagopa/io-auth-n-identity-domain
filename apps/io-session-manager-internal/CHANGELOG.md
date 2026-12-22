# io-session-manager-internal

## 0.19.0

### Minor Changes

- 4e1a956: Add the idempotent DELETE `/sessions/{fiscalCode}/lock-idempotent` endpoint to remove a user session lock.

## 0.18.2

### Patch Changes

- b1c03af: Request Lollipop public key revocation when soft-deleting a user session if an assertion reference exists, without emitting a logout event.

## 0.18.1

### Patch Changes

- 6dd0411: set `allowInsecureConnection` for developlment environment

## 0.18.0

### Minor Changes

- e9925b2: Add `getUserLollipopActivation`
- 76041b3: Add `softDeleteUserSession`

## 0.17.1

### Patch Changes

- 0a529ba: Fix: invalidateUserSession idempotency

## 0.17.0

### Minor Changes

- bfaaf17: Implemented session token cache invalidation

## 0.16.0

### Minor Changes

- dbb180f: Update various dependencies

## 0.15.3

### Patch Changes

- dfa2058: Update libs

## 0.15.2

### Patch Changes

- 5841379: Cleanup configuration

## 0.15.1

### Patch Changes

- 9c71ce2: Update Locked Profile table settings used

## 0.15.0

### Minor Changes

- a3c2600: Migration Kit Removal

## 0.14.0

### Minor Changes

- e14753b: Integrate Migration Kit for locked profiles table

## 0.13.1

### Patch Changes

- 17ce627: Bump dependency `@azure/storage-blob` version
- Updated dependencies [17ce627]
  - @pagopa/io-auth-n-identity-commons@0.4.0

## 0.13.0

### Minor Changes

- ab8846c: Add RejectedLoginEventProcessor functions, this will produce Audit logs on these events occcurrences

## 0.12.1

### Patch Changes

- 4059950: Update imports after @pagopa/io-auth-n-identity-commons refactoring
- Updated dependencies [01c4221]
- Updated dependencies [4059950]
  - @pagopa/io-auth-n-identity-commons@0.2.0

## 0.12.0

### Minor Changes

- e46f9a4: Redis upgrade

## 0.11.2

### Patch Changes

- b92f68a: Remove ServiceBus event emission feature flag

## 0.11.1

### Patch Changes

- 2010846: Write an applicationInsights customEvent when emitting a logout serviceBus event fails

## 0.11.0

### Minor Changes

- 4bb3d46: Emit logout event for AUTH_LOCK scenario
- bfc4940: emit logout event for ACCOUNT_REMOVAL scenario

## 0.10.0

### Minor Changes

- b54352b: Update web logout event with scenario and timestamp

### Patch Changes

- Updated dependencies [b54352b]
  - @pagopa/io-auth-n-identity-commons@0.1.0

## 0.9.0

### Minor Changes

- 2095786: Emit logout event from io-web successful logout

### Patch Changes

- Updated dependencies [5a529d0]
  - @pagopa/io-auth-n-identity-commons@0.0.3

## 0.8.1

### Patch Changes

- 12cad28: Removed optional token authentication

## 0.8.0

### Minor Changes

- f895c13: GetUserSessionState endpoint

## 0.7.0

### Minor Changes

- 673e6f9: Added DeleteUserSession endpoint

## 0.6.0

### Minor Changes

- d902890: Added Release Auth Lock endpoint

## 0.5.0

### Minor Changes

- e1ab55b: Expose `lockUserSession` endpoint

## 0.4.0

### Minor Changes

- a8e0ba9: Expose `unlockUserSession` endpoint

## 0.3.0

### Minor Changes

- 4e6084a: Ported AuthLock endpoint from io-backend

## 0.2.0

### Minor Changes

- f69221d: Introduced GetSession endpoint

## 0.1.1

### Patch Changes

- 8ad70c2: Minor refactor

## 0.1.0

### Minor Changes

- cc16e6c: Add `io-session-manager-internal`
