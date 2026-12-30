# PROOFPULSE

> **Evidence should travel as fast as misinformation.**  
> *Don’t just believe it. Investigate it.*

PROOFPULSE is an AI-assisted, community-powered evidence investigation platform. Users submit a claim, statement, or URL; PROOFPULSE decomposes it into atomic checkable statements, researches primary and secondary sources via Tavily, organizes supporting and contradicting evidence, allows community contributions with owner review, and publishes deterministic SHA-256 versioned snapshots.

- **Live Frontend:** `https://proofpulse-delta.vercel.app`
- **Live API:** `https://api-steel-eight-15.vercel.app`

---

## Key Features

1. **Claim Decomposition:** Uses Gemini (`gemini-2.5-flash`) to summarize claims neutrally and break compound statements into atomic, checkable claims (`verifiable_fact`, `opinion`, `prediction`, `unclear`).
2. **Parallel Web Research:** Queries Tavily in parallel across all atomic claims, validating and deduplicating source URLs.
3. **Clear Verdict & Cross-Source Summary:** Displays a prominent **TRUE / FALSE / UNVERIFIED** banner at the top of each investigation report alongside a synthesized summary.
4. **Community Contributions & Review:** Authenticated users can submit supporting, contradicting, or contextual sources; investigation owners can approve or reject submissions.
5. **Media Evidence:** Supports direct image, video, and document uploads via UploadThing.
6. **Versioned Integrity Snapshots:** Generates canonical investigation snapshots with SHA-256 checksums and read-only shareable snapshot pages.
7. **Editorial Light & Dark UI:** Built with Next.js 15 App Router, Tailwind CSS v4, and `shadcn/ui`.

---

## Monorepo Structure

```text
PROOFPULSE/
├── apps/
│   ├── web/                          # Next.js 15 App Router frontend
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── page.tsx          # Landing page & claim submission
│   │   │   │   ├── layout.tsx        # Root layout, fonts, Clerk & ThemeProvider
│   │   │   │   ├── globals.css       # Editorial light/dark design tokens
│   │   │   │   ├── sign-in/          # Clerk sign-in route
│   │   │   │   ├── sign-up/          # Clerk sign-up route
│   │   │   │   └── investigations/[id]/
│   │   │   │       ├── page.tsx      # Investigation report, verdict, & contributions
│   │   │   │       ├── opengraph-image.tsx
│   │   │   │       └── snapshots/[version]/page.tsx
│   │   │   ├── components/           # AuthControls, ClaimForm, ThemeToggle, shadcn/ui
│   │   │   └── lib/                  # UploadThing client & utilities
│   │   └── package.json
│   │
│   └── api/                          # Express 5 REST API (Node.js + Prisma)
│       ├── api/
│       │   └── index.ts              # Vercel serverless entry point
│       ├── prisma/
│       │   └── schema.prisma         # PostgreSQL schema
│       ├── src/
│       │   ├── server.ts             # Express app, routes, & auth middleware
│       │   ├── gemini.ts             # Gemini claim decomposition & analysis
│       │   ├── research.ts           # Parallel Tavily web research
│       │   ├── persistence.ts        # PostgreSQL / in-memory store persistence
│       │   ├── database.ts           # Prisma client setup
│       │   ├── uploadthing.ts        # UploadThing file router
│       │   ├── shared.ts             # Shared Zod schemas & types
│       │   └── snapshots.ts          # SHA-256 snapshot creation & verification
│       ├── vercel.json
│       └── package.json
│
├── packages/
│   ├── shared/                       # Shared Zod schemas & TypeScript types
│   └── snapshots/                    # Deterministic snapshot & SHA-256 verification
│
├── package.json
├── pnpm-workspace.yaml
└── .env.example
```

---

## System Architecture

```mermaid
flowchart LR
    U[User Browser] -->|HTTPS| WEB[Next.js Web App<br/>apps/web]
    WEB -->|Clerk JWT + REST| API[Express 5 API<br/>apps/api]
    API -->|Prisma ORM| DB[(PostgreSQL)]
    API -->|Claim Decomposition| GEM[Google Gemini API]
    API -->|Parallel Search| TAV[Tavily Search API]
    WEB <-->|Direct Media Upload| UT[UploadThing]
    API -->|Snapshot Hashing| SNAP[packages/snapshots<br/>SHA-256]
```

---

## Investigation Pipeline Flow

```mermaid
flowchart TD
    A[User submits claim or URL] --> B[POST /api/investigations]
    B --> C[Create investigation record]
    C --> D[Gemini 2.5 Flash: Neutral summary & atomic claims]
    D --> E[Tavily: Parallel search across atomic claims]
    E --> F[Deduplicate & normalize source URLs]
    F --> G[Render Verdict Banner: TRUE / FALSE / UNVERIFIED]
    G --> H[Community submits additional sources & media]
    H --> I[Owner reviews contributions: Approve / Reject]
    I --> J[Create SHA-256 Versioned Snapshot]
    J --> K[Public read-only share & verification page]
```

---

## API Structure (`apps/api`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Health check (`{ status: "ok", service: "proofpulse-api" }`) |
| `POST` | `/api/investigations` | Clerk | Submit a new claim (`{ claim }`), returns `202` with `{ id, status }` |
| `GET` | `/api/investigations/:id` | Public | Fetch investigation report, analysis, sources, media, & analytics |
| `POST` | `/api/investigations/:id/analytics` | Public | Record `view` or `share` event with idempotency `eventId` |
| `POST` | `/api/investigations/:id/snapshots` | Owner | Create a new SHA-256 versioned snapshot |
| `GET` | `/api/investigations/:id/snapshots/:version` | Public | Retrieve a specific snapshot version |
| `GET` | `/api/investigations/:id/snapshots/:version/verify` | Public | Recompute and verify snapshot SHA-256 integrity |
| `POST` | `/api/investigations/:id/contributions` | Clerk | Submit a community source (`url`, `title`, `rationale`, `classification`) |
| `PATCH` | `/api/investigations/:id/contributions/:contributionId/review` | Owner | Update contribution status (`approved`, `rejected`, `pending_review`) |
| `POST` | `/api/uploadthing` | Clerk | UploadThing media upload handler |

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, `shadcn/ui`, Lucide React
- **Backend:** Node.js, Express 5, TypeScript, Zod
- **Database:** PostgreSQL + Prisma ORM
- **Auth:** Clerk (`@clerk/nextjs`, `@clerk/express`)
- **AI & Research:** Google Gemini (`@google/genai`), Tavily Search API
- **Media:** UploadThing
- **Hosting:** Vercel (Frontend & Serverless API)

---

## Local Development

### 1. Install dependencies
```powershell
pnpm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` (and `.env.local` in `apps/web` if needed) and fill in your keys:
- `DATABASE_URL` / `DIRECT_URL`
- `GEMINI_API_KEY` (`GEMINI_MODEL=gemini-2.5-flash`)
- `TAVILY_API_KEY`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY`
- `UPLOADTHING_TOKEN`

### 3. Run database migrations & start servers
Run in two separate terminals from the repository root:

```powershell
# Terminal 1: Start Express API (http://localhost:4000)
npm run dev:api

# Terminal 2: Start Next.js Web (http://localhost:3000)
npm run dev:web
```

---

## Deploying to Vercel

Both `apps/web` and `apps/api` can be deployed independently to Vercel:

```powershell
# Deploy Frontend
npx vercel --cwd apps/web --prod

# Deploy Backend
npx vercel --cwd apps/api --prod
```

Make sure `NEXT_PUBLIC_API_URL` on `apps/web` points to your deployed API URL, and `WEB_ORIGIN` on `apps/api` points to your deployed Web URL.
