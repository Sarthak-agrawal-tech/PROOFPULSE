# External services

The project blueprint selects these providers:

- [Clerk](https://clerk.com/docs) for sign-in and session identity. The web app uses `@clerk/nextjs`; the API will verify bearer tokens with `@clerk/express` before authenticated writes. Keep the Clerk secret key server-side.
- [Cloudinary Node upload docs](https://cloudinary.com/documentation/node_image_and_video_upload) for screenshots, images, and supported media. The API secret remains server-side. Persist each asset's public ID, secure URL, MIME type, byte size, checksum, owner, relation, and creation time in the database. Cloudinary is media delivery, not the permanent evidence archive.
- [Neon](https://neon.tech/docs) for hosted PostgreSQL and [Prisma](https://www.prisma.io/docs/orm/v7/quickstart/postgresql) for schema and migrations. The API uses `DATABASE_URL` for pooled application traffic and `DIRECT_URL` for migrations. Structured application records belong in PostgreSQL; Irys remains the versioned evidence snapshot layer.

## Local configuration

Copy `.env.example` to `.env` and fill in the values from the provider dashboards:

- Clerk: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`
- Cloudinary: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`
- Neon: `DATABASE_URL` (pooled) and `DIRECT_URL` (direct connection for migrations)

Never commit `.env` or paste secret keys into chat. The initial Prisma schema and migration are in `apps/api/prisma`. The API uses PostgreSQL when `DATABASE_URL` is set and keeps its JSON file store as a local fallback otherwise. Apply the initial schema with `npm run db:migrate --prefix apps/api` after adding the Neon URLs.

For the monorepo, use the same Clerk publishable key in both variables: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY for Next.js and CLERK_PUBLISHABLE_KEY for Express. The secret key is server-only.
