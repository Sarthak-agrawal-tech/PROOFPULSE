# Irys integration status

The Irys REST API link in the project discussion is the onchain-storage API for interacting with the Irys Labs bundler: status, account/balance, pricing, transaction upload/lookups, and chunk routes. It is a storage/provenance integration, not a text-generation API, and the docs do not define an API-key based AI endpoint.

The separate Irys One trial is a browser-based legal AI product. Its public quick-start guide documents account setup, matters, document uploads, and Workbench use; it does not document a developer inference API. The trial dashboard's Integrations page offers connectors for external accounts, not a developer key manager.

Keep Irys for published investigation snapshots and use a separate AI provider for claim analysis. Do not use the consumer UI as a backend dependency. Current storage setup may require a wallet/payment configuration according to the applicable network and SDK; verify that independently before publishing records.

When adding storage, confirm network, wallet/signing method, funding, upload and retrieval endpoints, quotas, fees, and current retention guarantees. Store transaction IDs and verify retrieved snapshot checksums. A stored record proves what bytes were recorded, not factual accuracy.
