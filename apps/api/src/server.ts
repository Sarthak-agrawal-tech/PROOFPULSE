import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
dotenv.config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)) });
import cors from "cors";
import express from "express";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { v2 as cloudinary } from "cloudinary";
import { contributionSchema, submitClaimSchema } from "../../../packages/shared/src/index.js";
import { addContribution, createInvestigation, investigations, saveStore, type Investigation } from "./persistence.js";
import { analyzeClaim } from "./gemini.js";
const app = express();
const port = Number(process.env.API_PORT ?? 4000);
app.use(cors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:3000" }));
app.use(express.json({ limit: "1mb" }));
const clerkConfigured = Boolean(process.env.CLERK_SECRET_KEY && process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
if (clerkConfigured) app.use(clerkMiddleware());
function requireUser(request: express.Request, response: express.Response): string | null {
  if (!clerkConfigured) return "local-development";
  const userId = getAuth(request).userId;
  if (!userId) { response.status(401).json({ error: "Sign in to continue." }); return null; }
  return userId;
}
app.get("/health", (_request, response) => response.json({ status: "ok", service: "proofpulse-api" }));
async function processClaim(investigation: Investigation) {
  if (!process.env.GEMINI_API_KEY) { investigation.status = "needs_configuration"; saveStore(); return; }
  investigation.status = "analyzing"; saveStore();
  try { investigation.analysis = await analyzeClaim(investigation.claim); investigation.status = "needs_research"; }
  catch (error) { console.error("Gemini claim analysis failed", error instanceof Error ? error.message : "Unknown error"); investigation.status = "failed"; }
  saveStore();
}
for (const investigation of investigations.values()) {
  if (investigation.status === "queued" || investigation.status === "analyzing") { investigation.status = "interrupted"; }
  investigation.contributions ??= [];
}
saveStore();
app.post("/api/investigations", (request, response) => {
  if (!requireUser(request, response)) return;
  const parsed = submitClaimSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: "Enter a claim with at least 8 characters.", details: parsed.error.flatten() });
  const investigation = createInvestigation(parsed.data.claim);
  void processClaim(investigation);
  return response.status(202).json({ id: investigation.id, status: investigation.status });
});
app.get("/api/investigations/:id", (request, response) => {
  const investigation = investigations.get(request.params.id);
  if (!investigation) return response.status(404).json({ error: "Investigation not found." });
  return response.json(investigation);
});
app.post("/api/investigations/:id/contributions", (request, response) => {
  if (!requireUser(request, response)) return;
  const investigation = investigations.get(request.params.id);
  if (!investigation) return response.status(404).json({ error: "Investigation not found." });
  const parsed = contributionSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: "Add a valid source URL and at least 8 characters explaining its relevance.", details: parsed.error.flatten() });
  const added = addContribution(investigation, parsed.data);
  if (!added) return response.status(409).json({ error: "That source URL has already been submitted for this investigation." });
  return response.status(201).json({ contribution: investigation.contributions.at(-1) });
});
app.post("/api/media/signature", (request, response) => {
  const userId = requireUser(request, response);
  if (!userId) return;
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = process.env;
  if (!cloudName || !apiKey || !apiSecret) return response.status(503).json({ error: "Media uploads are not configured." });
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder: `proofpulse/${userId}`, timestamp };
  const signature = cloudinary.utils.api_sign_request(params, apiSecret);
  return response.json({ cloudName, apiKey, timestamp, folder: params.folder, signature });
});
app.listen(port, () => console.log(`PROOFPULSE API listening on http://localhost:${port}`));
