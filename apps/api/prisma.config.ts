import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { defineConfig } from "prisma/config";

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env") });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    // Use Neon’s direct URL for migrations when available. The API uses the pooled DATABASE_URL.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "postgresql://localhost:5432/proofpulse",
  },
});
