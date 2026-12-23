import "./env.js";
import cors from "cors";
import express from "express";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { v2 as cloudinary } from "cloudinary";
import { contributionSchema, submitClaimSchema } from "../../../packages/shared/src/index.js";
import { addContribution, createInvestigation, initializePersistence, investigations, saveStore, type Investigation } from "./persistence.js";
import { analyzeClaim } from "./gemini.js";
import { researchClaims } from "./research.js";
import { createSnapshot, verifySnapshot } from "../../../packages/irys/src/index.js";

const app = express();
const port = Number(process.env.API_PORT ?? 4000);
app.use(cors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:3000" }));
app.use(express.json({ limit: "1mb" }));
const clerkConfigured = Boolean(process.env.CLERK_SECRET_KEY && process.env.CLERK_PUBLISHABLE_KEY);
if (clerkConfigured) app.use(clerkMiddleware());

function requireUser(request: express.Request, response: express.Response): string | null {
  if (!clerkConfigured) return "local-development";
  const userId = getAuth(request).userId;
  if (!userId) { response.status(401).json({ error: "Sign in to continue." }); return null; }
  return userId;
}

app.get("/health", (_request, response) => response.json({ status: "ok", service: "proofpulse-api" }));

async function processClaim(investigation: Investigation) {
  if (!process.env.GEMINI_API_KEY) {
    investigation.status = "needs_configuration";
    await saveStore();
    return;
  }
  investigation.status = "analyzing";
  await saveStore();
  try {
    investigation.analysis = await analyzeClaim(investigation.claim);
    try {
      investigation.analysis.researchSources = await researchClaims(investigation.analysis.atomicClaims.map((claim) => claim.text));
      investigation.status = "research_complete";
    } catch (error) {
      console.error("Tavily source research unavailable", error instanceof Error ? error.message : "Unknown error");
      investigation.analysis.researchSources = [];
      investigation.status = "needs_research";
    }
  }
  catch (error) { console.error("Gemini claim analysis failed", error instanceof Error ? error.message : "Unknown error"); investigation.status = "failed"; }
  await saveStore();
}

app.post("/api/investigations", async (request, response) => {
  const userId = requireUser(request, response);
  if (!userId) return;
  const parsed = submitClaimSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: "Enter a claim with at least 8 characters.", details: parsed.error.flatten() });
  try {
    const investigation = await createInvestigation(parsed.data.claim, userId);
    void processClaim(investigation).catch((error) => console.error("Investigation processing failed", error instanceof Error ? error.message : "Unknown error"));
    return response.status(202).json({ id: investigation.id, status: investigation.status });
  } catch (error) {
    console.error("Could not persist investigation", error instanceof Error ? error.message : "Unknown error");
    return response.status(503).json({ error: "Investigation storage is temporarily unavailable." });
  }
});

app.get("/api/investigations/:id", (request, response) => {
  const investigation = investigations.get(request.params.id);
  if (!investigation) return response.status(404).json({ error: "Investigation not found." });
  return response.json(investigation);
});

app.post("/api/investigations/:id/snapshots", async (request, response) => {
  const userId = requireUser(request, response);
  if (!userId) return;
  const investigation = investigations.get(request.params.id);
  if (!investigation) return response.status(404).json({ error: "Investigation not found." });
  if (investigation.ownerUserId !== userId) return response.status(403).json({ error: "Only the investigation owner can create a snapshot." });
  const snapshot = createSnapshot({
    investigationId: investigation.id,
    version: investigation.snapshots.length + 1,
    content: {
      claim: investigation.claim,
      ...(investigation.analysis ? { analysis: investigation.analysis } : {}),
      researchSources: investigation.analysis?.researchSources ?? [],
      contributions: investigation.contributions,
    },
  });
  investigation.snapshots.push(snapshot);
  try {
    await saveStore();
    return response.status(201).json({ snapshot, storedOnIrys: false });
  } catch (error) {
    investigation.snapshots.pop();
    console.error("Could not persist investigation snapshot", error instanceof Error ? error.message : "Unknown error");
    return response.status(503).json({ error: "Snapshot storage is temporarily unavailable." });
  }
});

app.get("/api/investigations/:id/snapshots/:version/verify", (request, response) => {
  const investigation = investigations.get(request.params.id);
  if (!investigation) return response.status(404).json({ error: "Investigation not found." });
  const version = Number(request.params.version);
  const snapshot = investigation.snapshots.find((item) => item.version === version);
  if (!snapshot) return response.status(404).json({ error: "Snapshot not found." });
  return response.json({ version, contentSha256: snapshot.contentSha256, verified: verifySnapshot(snapshot) });
});

app.post("/api/investigations/:id/contributions", async (request, response) => {
  const userId = requireUser(request, response);
  if (!userId) return;
  const investigation = investigations.get(request.params.id);
  if (!investigation) return response.status(404).json({ error: "Investigation not found." });
  const parsed = contributionSchema.safeParse(request.body);
  if (!parsed.success) return response.status(400).json({ error: "Add a valid source URL and at least 8 characters explaining its relevance.", details: parsed.error.flatten() });
  try {
    const added = await addContribution(investigation, parsed.data, userId);
    if (!added) return response.status(409).json({ error: "That source URL has already been submitted for this investigation." });
    return response.status(201).json({ contribution: investigation.contributions.at(-1) });
  } catch (error) {
    console.error("Could not persist source contribution", error instanceof Error ? error.message : "Unknown error");
    return response.status(503).json({ error: "Source storage is temporarily unavailable." });
  }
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

async function startServer() {
  try {
    await initializePersistence();
    for (const investigation of investigations.values()) {
      if (investigation.status === "queued" || investigation.status === "analyzing") investigation.status = "interrupted";
      investigation.contributions ??= [];
    }
    await saveStore();
    app.listen(port, () => console.log(`PROOFPULSE API listening on http://localhost:${port}`));
  } catch (error) {
    console.error("PROOFPULSE API startup failed", error instanceof Error ? error.message : "Unknown error");
    process.exitCode = 1;
  }
}

void startServer();
