# Architecture notes

The MVP uses a modular monorepo: Next.js UI, Express API, shared validation contracts, and provider integrations. The API uses PostgreSQL through Prisma when `DATABASE_URL` is configured; it keeps a local JSON store as a development fallback. The hosted database is Supabase PostgreSQL, accessed through its session pooler. UploadThing stores user-uploaded images, videos, and documents.

First flow: claim submission → claim decomposition → Tavily source research → evidence-linked report → versioned SHA-256 snapshot → public share page. Snapshot versions and metadata persist in Supabase; media files live in UploadThing. Retrieved sources are unreviewed research leads; community links are separately stored as submissions pending review and do not automatically change a report's findings.

Snapshots need deterministic canonical JSON and a SHA-256 digest. A verified record proves integrity of stored bytes, not factual accuracy.

See [ai-provider.md](./ai-provider.md) and [external-services.md](./external-services.md) for provider boundaries and credentials.
