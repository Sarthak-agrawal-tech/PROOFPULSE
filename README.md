# PROOFPULSE

Evidence should travel as fast as misinformation.

PROOFPULSE is an evidence investigation platform. The repository contains a Next.js web app, an Express API, shared validation contracts, UploadThing media uploads, and verifiable report snapshots.

## Run locally

Prerequisites: Node.js 20+ and npm. Install each workspace package once:

```sh
npm install --prefix apps/web
npm install --prefix apps/api
npm install --prefix packages/shared
npm install --prefix packages/snapshots
```

Copy `.env.example` to `.env` in the repository root and add your Gemini API key as `GEMINI_API_KEY`. Keep the key private. Run the app and API in separate terminals from the repository root:

```sh
npm run dev:web
npm run dev:api
```

The landing page is at `http://localhost:3000`; the API health endpoint is `http://localhost:4000/health`. Submitting a claim opens its report. Gemini creates a neutral summary and atomic claims; Tavily retrieves unreviewed research leads for each atomic claim when `TAVILY_API_KEY` is configured. The report never treats search results as a factual verdict. The investigation owner can create versioned report snapshots with SHA-256 integrity checks. The public report accepts source contributions with a relevance note and duplicate URL check. Each stays pending review.

Public investigation pages show aggregate view and share counts alongside submitted source totals. Analytics events use random, event-scoped IDs and do not store visitor IP addresses or account IDs.

## Current persistence

With `DATABASE_URL` configured, the API stores investigations, contributions, and Clerk-linked users in PostgreSQL through Prisma. Use a Supabase session pooler URL for `DATABASE_URL`; set `DIRECT_URL` if you have a direct connection available for migrations. Without a database URL, it falls back to `apps/api/data/investigations.json` (git-ignored) for local development. The initial schema and migration are in `apps/api/prisma`; use `npm run db:migrate --prefix apps/api` to create tables in a configured development database.

## Privacy and integrity

Google lists Gemini 3.8 Flash text generation as free of charge on the Free Tier, subject to model access limits, and says Free Tier content may be used to improve its products. The landing page discloses this; don't submit private or confidential material through the free tier.

Community-submitted sources are visibly marked pending review. Supabase stores investigation records and versioned report snapshots; UploadThing stores uploaded media. Snapshot hashes show whether stored report bytes changed, not whether a claim is true.

## Layout

- `apps/web` — Next.js public interface with Tailwind CSS 4 and shadcn/ui components
- `apps/api` — Express API, file store, and Gemini provider
- `packages/shared` — shared schemas and types
- `packages/snapshots` — canonical snapshot serialization and integrity hashing
- `docs` — architecture and provider notes

## External services

The project uses Clerk for authentication and UploadThing for uploaded media. See [external-services.md](./docs/external-services.md) for provider documentation, local environment variable names, and the Supabase PostgreSQL + Prisma database boundary. Provider secrets belong in the ignored root .env file.
