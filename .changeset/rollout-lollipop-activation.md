---
"io-session-manager-internal-oi": minor
"io-auth-n-identity-bruno-collections": minor
---

Add a rollout-only Lollipop activation lookup at `GET /api/auth/v2/lollipop/{fiscalCode}/activation` and a matching Bruno request. The endpoint requires `x-functions-key` and returns the activation's `assertionRef`.
