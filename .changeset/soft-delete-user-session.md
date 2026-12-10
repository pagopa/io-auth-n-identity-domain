---
"io-session-manager-internal-oi": minor
"io-auth-n-identity-bruno-collections": minor
---

Add `POST /api/auth/v2/sessions/{fiscalCode}/soft-delete` and a matching Bruno request. The endpoint invalidates the session and Lollipop data without emitting a logout event.
