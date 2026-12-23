# Architecture notes

The MVP uses a modular monorepo: Next.js UI, Express API, shared validation contracts, and isolated provider adapters. App state is currently stored in a local JSON file for development; PostgreSQL/Prisma is the planned shared source of truth. Irys will preserve published investigation snapshots.

First flow: claim submission → claim decomposition → source research → evidence-linked report → versioned snapshot → public share page. Community links are stored as submissions pending review and do not automatically change a report's findings.

Snapshots need deterministic canonical JSON and a SHA-256 digest. A verified record proves integrity of stored bytes, not factual accuracy.

See [ai-provider.md](./ai-provider.md) and [irys-integration.md](./irys-integration.md) for provider boundaries and credentials.
