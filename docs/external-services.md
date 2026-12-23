# External services

The project blueprint selects these providers:

- [Clerk Core 3](https://clerk.com/docs/guides/development/upgrading/upgrade-guides/core-3) for sign-in and session identity. The web app uses `@clerk/nextjs` 7 with `clerkMiddleware()` and Core 3's `Show` component; the API uses `@clerk/express` middleware plus `getAuth()` for authenticated writes. The SDK versions require Node.js 20.9+ and Next.js 15.2.8+; keep the Clerk secret key server-side.
- [UploadThing Express adapter](https://docs.uploadthing.com/backend-adapters/express) for authenticated image, video, PDF, and document uploads. `UPLOADTHING_TOKEN` stays server-side. The Express FileRoute enforces file types and size limits, checks the Clerk user owns the investigation, and stores UploadThing's file key, CDN URL, MIME type, size, and owner in PostgreSQL.
- [Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres) for hosted PostgreSQL and [Prisma](https://www.prisma.io/docs/orm/v7/quickstart/postgresql) for schema and migrations. The API uses the Supabase session pooler URL in `DATABASE_URL`; `DIRECT_URL` is optional for a direct migration connection. Structured application records and versioned snapshots belong in PostgreSQL.
- [Tavily Search API](https://tavilyai.mintlify.app/documentation/api-reference/endpoint/search) for candidate source discovery. Search results are displayed as unreviewed leads and are not factual conclusions. Keep `TAVILY_API_KEY` server-side.

## Local configuration

Copy `.env.example` to `.env` and fill in the values from the provider dashboards:

- Clerk: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`
- UploadThing: `UPLOADTHING_TOKEN` from the dashboard's API Keys page (V7 token).
- Supabase: `DATABASE_URL` (session pooler) and optional `DIRECT_URL` (direct connection for migrations)
- Tavily: `TAVILY_API_KEY`

Never commit `.env` or paste secret keys into chat. Prisma schema and migrations are in `apps/api/prisma`. The API uses PostgreSQL when `DATABASE_URL` is set and keeps local JSON files as a development fallback otherwise. Run `npm run db:deploy --prefix apps/api` when applying checked-in migrations.

For the monorepo, use the same Clerk publishable key in both variables: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY for Next.js and CLERK_PUBLISHABLE_KEY for Express. The secret key is server-only.
