# External services

The project blueprint selects these providers:

- [Clerk](https://clerk.com/docs) for sign-in and session identity. The web app uses `@clerk/nextjs`; the API will verify bearer tokens with `@clerk/express` before authenticated writes. Keep the Clerk secret key server-side.
- [Cloudinary Node upload docs](https://cloudinary.com/documentation/node_image_and_video_upload) for screenshots, images, and supported media. The API secret remains server-side. Persist each asset's public ID, secure URL, MIME type, byte size, checksum, owner, relation, and creation time in the database. Cloudinary is media delivery, not the permanent evidence archive.
- [Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres) for hosted PostgreSQL and [Prisma](https://www.prisma.io/docs/orm/v7/quickstart/postgresql) for schema and migrations. The API uses the Supabase session pooler URL in `DATABASE_URL`; `DIRECT_URL` is optional for a direct migration connection. Structured application records and versioned snapshots belong in PostgreSQL.
- [Tavily Search API](https://tavilyai.mintlify.app/documentation/api-reference/endpoint/search) for candidate source discovery. Search results are displayed as unreviewed leads and are not factual conclusions. Keep `TAVILY_API_KEY` server-side.

## Local configuration

Copy `.env.example` to `.env` and fill in the values from the provider dashboards:

- Clerk: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`
- Cloudinary: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. The API signs a user-scoped upload; the browser uploads directly to Cloudinary, then the API verifies the Cloudinary asset and stores its metadata in PostgreSQL.
- Supabase: `DATABASE_URL` (session pooler) and optional `DIRECT_URL` (direct connection for migrations)
- Tavily: `TAVILY_API_KEY`

Never commit `.env` or paste secret keys into chat. Prisma schema and migrations are in `apps/api/prisma`. The API uses PostgreSQL when `DATABASE_URL` is set and keeps local JSON files as a development fallback otherwise. Run `npm run db:deploy --prefix apps/api` when applying checked-in migrations.

For the monorepo, use the same Clerk publishable key in both variables: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY for Next.js and CLERK_PUBLISHABLE_KEY for Express. The secret key is server-only.
