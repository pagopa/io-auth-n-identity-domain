---
"io-session-manager-internal-oi": minor
---

Add a lock user session rollout use case that soft deletes the legacy session before locking the user on the current service, avoiding conflicts on the shared lock table.
