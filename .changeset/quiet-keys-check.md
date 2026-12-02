---
"io-session-manager-internal-oi": patch
---

Require a valid `x-functions-key` on business APIs, using the `ALLOWED_API_KEYS` environment variable. Liveness and readiness probes remain keyless.
