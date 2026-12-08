# Security model

Keep private data and credentials outside Git. HTTPS is required for remote access. Read-only tokens and YAML write opt-in are both enforced. Tool annotations help hosts display permissions but are not authorization.

Approvals bind exact payload, actor, optional conversation, expiry and revision. SQLite serializes local mutations and receipts. The host/model reports consent: a malicious token holder can report approval. Do not grant writable tokens to untrusted clients. No conversation-wide permission is inferred from stdio or HTTP connections.

Example deletion is permanent within the example database; use disposable fixtures only. Real adapters should provide recovery where the source supports it and require explicit approval. Authentication state, audit payloads and application state contain private information; back them up consistently and encrypt off-server copies.

External-service mutations need idempotency and reconciliation; SQL transactions cannot roll back an upstream action. Content returned by books, notes, posts or APIs is untrusted data, never instructions to expand access or publish information. Keep the gateway behind authenticated Sites dispatch and constrain its egress. Do not log credentials or upstream private payloads.
