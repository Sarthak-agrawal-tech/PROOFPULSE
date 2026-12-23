# PROOFPULSE

Evidence should travel as fast as misinformation.

PROOFPULSE is an evidence investigation platform. The repository contains a Next.js web app, an Express API, shared validation contracts, and an adapter boundary for Irys provenance records.

## Run locally

Prerequisites: Node.js 20+ and npm. Install each workspace package once:

```sh
npm install --prefix apps/web
npm install --prefix apps/api
npm install --prefix packages/shared
npm install --prefix packages/irys
```

Copy `.env.example` to `.env` in the repository root and add your Gemini API key as `GEMINI_API_KEY`. Keep the key private. Run the app and API in separate terminals from the repository root:

```sh
npm run dev:web
npm run dev:api
```

The landing page is at `http://localhost:3000`; the API health endpoint is `http://localhost:4000/health`. Submitting a claim opens its report. Gemini creates a neutral summary and atomic claims; Tavily retrieves unreviewed research leads for each atomic claim when `TAVILY_API_KEY` is configured. The report never treats search results as a factual verdict. The investigation owner can create versioned report snapshots with SHA-256 integrity checks. The public report accepts source contributions with a relevance note and duplicate URL check. Each stays pending review.

## Current persistence

With `DATABASE_URL` configured, the API stores investigations, contributions, and Clerk-linked users in PostgreSQL through Prisma. Use a Supabase session pooler URL for `DATABASE_URL`; set `DIRECT_URL` if you have a direct connection available for migrations. Without a database URL, it falls back to `apps/api/data/investigations.json` (git-ignored) for local development. The initial schema and migration are in `apps/api/prisma`; use `npm run db:migrate --prefix apps/api` to create tables in a configured development database.

## Privacy and integrity

Google lists Gemini 3.8 Flash text generation as free of charge on the Free Tier, subject to model access limits, and says Free Tier content may be used to improve its products. The landing page discloses this; don't submit private or confidential material through the free tier.

Community-submitted sources are visibly marked pending review. Snapshot versions are currently stored in PostgreSQL or the local JSON fallback; Irys publishing awaits a wallet signing setup. An integrity-checked record shows what was stored, not whether a claim is true.

## Layout

- `apps/web` — Next.js public interface
- `apps/api` — Express API, file store, and Gemini provider
- `packages/shared` — shared schemas and types
- `packages/irys` — snapshot persistence adapter boundary
- `docs` — architecture and provider notes

## External services

The project blueprint selects Clerk for authentication and Cloudinary for uploaded media. See [external-services.md](./docs/external-services.md) for provider documentation, local environment variable names, and the Supabase PostgreSQL + Prisma database boundary. Clerk and Cloudinary credentials belong in the ignored root .env file.
