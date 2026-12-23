# Architecture notes

The MVP uses a modular monorepo: Next.js UI, Express API, shared validation contracts, and isolated provider adapters. The API uses PostgreSQL through Prisma when `DATABASE_URL` is configured; it keeps the local JSON store as a development fallback. Prisma models and the initial migration live in `apps/api/prisma`. Irys will preserve published investigation snapshots.

First flow: claim submission → claim decomposition → source research → evidence-linked report → versioned snapshot → public share page. Community links are stored as submissions pending review and do not automatically change a report's findings.

Snapshots need deterministic canonical JSON and a SHA-256 digest. A verified record proves integrity of stored bytes, not factual accuracy.

See [ai-provider.md](./ai-provider.md), [external-services.md](./external-services.md), and [irys-integration.md](./irys-integration.md) for provider boundaries and credentials.
