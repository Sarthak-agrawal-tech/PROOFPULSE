import "./env.js";
import cors from "cors";
import express from "express";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { createRouteHandler } from "uploadthing/express";
import { contributionSchema, submitClaimSchema } from "./shared.js";
import { addAnalyticsEvent, addContribution, analyticsEvents, createInvestigation, initializePersistence, investigations, mediaAssets, reviewContribution, saveStore, type Investigation } from "./persistence.js";
import { analyzeClaim } from "./gemini.js";
import { researchClaims } from "./research.js";
import { createSnapshot, verifySnapshot } from "./snapshots.js";
import { uploadRouter } from "./uploadthing.js";

const app = express();
const port = Number(process.env.API_PORT ?? 4000);
const configuredWebOrigins = (process.env.WEB_ORIGIN ?? "http://localhost:3000").split(",").map((origin) => origin.trim()).filter(Boolean);
const devWebOrigins = process.env.NODE_ENV === "production" ? [] : [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
];
const allowedWebOrigins = new Set([...configuredWebOrigins, ...devWebOrigins]);
app.use(cors({ origin: (origin, callback) => callback(null, !origin || allowedWebOrigins.has(origin)) }));
const clerkConfigured = Boolean(process.env.CLERK_SECRET_KEY && process.env.CLERK_PUBLISHABLE_KEY);
if (clerkConfigured) app.use(clerkMiddleware());
if (process.env.UPLOADTHING_TOKEN) {
  app.use("/api/uploadthing", createRouteHandler({ router: uploadRouter }));
} else {
  app.use("/api/uploadthing", (_request, response) => response.status(503).json({ error: "UploadThing is not configured." }));
}
app.use(express.json({ limit: "1mb" }));

let persistenceReady: Promise<void> | null = null;
app.use(async (_request, _response, next) => {
  if (!persistenceReady) persistenceReady = initializePersistence();
  await persistenceReady;
  next();
});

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
  const relatedMedia = [...mediaAssets.values()].filter((asset) => asset.relationType === "investigation" && asset.relationId === investigation.id);
  const events = [...analyticsEvents.values()].filter((event) => event.investigationId === investigation.id);
  const { ownerUserId, ...publicInvestigation } = investigation;
  const viewerId = clerkConfigured ? getAuth(request).userId : "local-development";
  return response.json({
    ...publicInvestigation,
    canReviewContributions: ownerUserId === viewerId,
    mediaAssets: relatedMedia,
    analytics: {
      views: events.filter((event) => event.eventType === "view").length,
      shares: events.filter((event) => event.eventType === "share").length,
      contributions: investigation.contributions.length,
    },
  });
});

app.post("/api/investigations/:id/analytics", async (request, response) => {
  const investigation = investigations.get(request.params.id);
  if (!investigation) return response.status(404).json({ error: "Investigation not found." });
  const { eventType, eventId } = request.body ?? {};
  if ((eventType !== "view" && eventType !== "share") || typeof eventId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)) {
    return response.status(400).json({ error: "A valid analytics event is required." });
  }
  try {
    const created = await addAnalyticsEvent(investigation.id, eventType, eventId);
    const events = [...analyticsEvents.values()].filter((event) => event.investigationId === investigation.id);
    return response.status(created ? 201 : 200).json({
      recorded: created,
      analytics: {
        views: events.filter((event) => event.eventType === "view").length,
        shares: events.filter((event) => event.eventType === "share").length,
        contributions: investigation.contributions.length,
      },
    });
  } catch (error) {
    console.error("Could not record investigation analytics", error instanceof Error ? error.message : "Unknown error");
    return response.status(503).json({ error: "Analytics are temporarily unavailable." });
  }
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
      contributions: investigation.contributions.map(({ submitterUserId: _submitterUserId, ...contribution }) => contribution),
      mediaAssets: [...mediaAssets.values()]
        .filter((asset) => asset.relationType === "investigation" && asset.relationId === investigation.id)
        .map(({ ownerUserId: _ownerUserId, ...asset }) => asset),
    },
  });
  investigation.snapshots.push(snapshot);
  try {
    await saveStore();
    return response.status(201).json({ snapshot });
  } catch (error) {
    investigation.snapshots.pop();
    console.error("Could not persist investigation snapshot", error instanceof Error ? error.message : "Unknown error");
    return response.status(503).json({ error: "Snapshot storage is temporarily unavailable." });
  }
});

app.get("/api/investigations/:id/snapshots/:version", (request, response) => {
  const investigation = investigations.get(request.params.id);
  if (!investigation) return response.status(404).json({ error: "Investigation not found." });
  const version = Number(request.params.version);
  const snapshot = investigation.snapshots.find((item) => item.version === version);
  if (!snapshot) return response.status(404).json({ error: "Snapshot not found." });
  return response.json({ snapshot, verified: verifySnapshot(snapshot) });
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

app.patch("/api/investigations/:id/contributions/:contributionId/review", async (request, response) => {
  const userId = requireUser(request, response);
  if (!userId) return;
  const investigation = investigations.get(request.params.id);
  if (!investigation) return response.status(404).json({ error: "Investigation not found." });
  if (investigation.ownerUserId !== userId) return response.status(403).json({ error: "Only the investigation owner can review contributions." });
  const reviewStatus = request.body?.reviewStatus;
  if (reviewStatus !== "pending_review" && reviewStatus !== "approved" && reviewStatus !== "rejected") {
    return response.status(400).json({ error: "Choose approved, rejected, or pending review." });
  }
  try {
    const updated = await reviewContribution(investigation, request.params.contributionId, reviewStatus);
    if (!updated) return response.status(404).json({ error: "Contribution not found." });
    const contribution = investigation.contributions.find((entry) => entry.id === request.params.contributionId);
    return response.json({ contribution });
  } catch (error) {
    console.error("Could not review source contribution", error instanceof Error ? error.message : "Unknown error");
    return response.status(503).json({ error: "Contribution review is temporarily unavailable." });
  }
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

if (!process.env.VERCEL) {
  void startServer();
}

export default app;
