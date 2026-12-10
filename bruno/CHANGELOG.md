# io-auth-n-identity-bruno-collections

## 0.10.0

### Minor Changes

- a5ed25e: Add `POST /api/auth/v2/sessions/{fiscalCode}/soft-delete` and a matching Bruno request. The endpoint invalidates the session and Lollipop data without emitting a logout event.

## 0.9.0

### Minor Changes

- 65b625b: Add a rollout-only Lollipop activation lookup at `GET /api/auth/v2/lollipop/{fiscalCode}/activation` and a matching Bruno request. The endpoint requires `x-functions-key` and returns the activation's `assertionRef`.

## 0.8.0

### Minor Changes

- 2804110: Implement getSessionState

## 0.7.0

### Minor Changes

- 8eb35ff: Implement getSession

## 0.6.0

### Minor Changes

- 0352758: add logout to bruno collection

## 0.5.0

### Minor Changes

- 1c02924: Added io-web-auth-service healthcheck endpoints

## 0.4.3

### Patch Changes

- fd524f9: add all supported fields values

## 0.4.2

### Patch Changes

- 5d62137: Fix BPD SSO API Base Path and centralize its management into dedicated base path file

## 0.4.1

### Patch Changes

- 55db1f1: implement getSession handler and use case and mount it to fastify server

## 0.4.0

### Minor Changes

- bfaaf17: Added bruno calls for session-manager-internal app

## 0.3.0

### Minor Changes

- 6cdaf61: Enrich io-profile collection

## 0.2.1

### Patch Changes

- 3bff7cd: Added endpoint to retrieve profile versions

## 0.2.0

### Minor Changes

- 15b85dc: Edit io-public ValidateProfileEmailV2 Endpoints
