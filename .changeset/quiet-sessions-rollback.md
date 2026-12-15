---
"io-session-manager": minor
---

Add OIDC session rollback behind `FF_SM_PT4_ROLLBACK`. The OIDC callback soft-deletes the session on IO Session Manager Internal OI before continuing with ACS for everyone in `ALL` mode, for fiscal codes on the shared allowlist in `BETA` mode, and for no one in `NONE` mode (the default).

Configure `IO_SESSION_MANAGER_INTERNAL_OI_API_BASE_URL` and `IO_SESSION_MANAGER_INTERNAL_OI_API_KEY` before deploying. Both are required at startup, even when the flag is disabled.

Make API client timeout tests independent of IPv4/IPv6 resolution by using the same explicit loopback address for the mock server and clients.
