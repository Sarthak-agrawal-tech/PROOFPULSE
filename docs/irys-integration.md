# Irys integration status

The Irys REST API link in the project discussion is the onchain-storage API for interacting with the Irys Labs bundler: status, account/balance, pricing, transaction upload/lookups, and chunk routes. It is a storage/provenance integration, not a text-generation API, and the docs do not define an API-key based AI endpoint.

The separate Irys One trial is a browser-based legal AI product. Its public quick-start guide documents account setup, matters, document uploads, and Workbench use; it does not document a developer inference API. The trial dashboard's Integrations page offers connectors for external accounts, not a developer key manager.

Keep Irys for published investigation snapshots and use a separate AI provider for claim analysis. Do not use the consumer UI as a backend dependency. The app now creates deterministic, versioned JSON snapshots and SHA-256 integrity hashes, stores them in PostgreSQL (or the JSON fallback), and exposes a verification endpoint. These snapshots are not yet uploaded to Irys.

Current Irys JS SDK upload flows use a wallet signer and may require funded upload balance depending on network and data size. Choose a signing model before enabling network publication: a user wallet signs in the browser, or a dedicated server wallet is provisioned and funded. Never put a wallet private key in chat or in a public environment variable.

When adding storage, confirm network, wallet/signing method, funding, upload and retrieval endpoints, quotas, fees, and current retention guarantees. Store transaction IDs and verify retrieved snapshot checksums. A stored record proves what bytes were recorded, not factual accuracy.
