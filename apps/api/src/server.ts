import "./env.js";
import { randomUUID } from "node:crypto";
import cors from "cors";
import express from "express";
import { clerkMiddleware, getAuth } from "@clerk/express";
import { v2 as cloudinary } from "cloudinary";
import { contributionSchema, submitClaimSchema } from "../../../packages/shared/src/index.js";
import { addContribution, addMediaAsset, createInvestigation, initializePersistence, investigations, mediaAssets, saveStore, type Investigation } from "./persistence.js";
import { analyzeClaim } from "./gemini.js";
import { researchClaims } from "./research.js";
import { createSnapshot, verifySnapshot } from "../../../packages/snapshots/src/index.js";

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
  const relatedMedia = [...mediaAssets.values()].filter((asset) => asset.relationType === "investigation" && asset.relationId === investigation.id);
  return response.json({ ...investigation, mediaAssets: relatedMedia });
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

app.post("/api/media/signature", (request, response) => {
  const userId = requireUser(request, response);
  if (!userId) return;
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = process.env;
  if (!cloudName || !apiKey || !apiSecret) return response.status(503).json({ error: "Media uploads are not configured." });
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder: `proofpulse/${userId}`, timestamp };
  const signature = cloudinary.utils.api_sign_request(params, apiSecret);
  return response.json({ cloudName, apiKey, timestamp, folder: params.folder, resourceType: "auto", signature });
});

app.post("/api/media/assets", async (request, response) => {
  const userId = requireUser(request, response);
  if (!userId) return;
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = process.env;
  if (!cloudName || !apiKey || !apiSecret) return response.status(503).json({ error: "Media uploads are not configured." });
  const { publicId, resourceType, investigationId } = request.body ?? {};
  if (typeof publicId !== "string" || publicId.length > 512 || !["image", "video", "raw"].includes(resourceType)) {
    return response.status(400).json({ error: "Invalid Cloudinary asset details." });
  }
  const investigation = typeof investigationId === "string" ? investigations.get(investigationId) : undefined;
  if (investigationId && (!investigation || investigation.ownerUserId !== userId)) {
    return response.status(403).json({ error: "The media can only be attached to an investigation you own." });
  }
  const folder = `proofpulse/${userId}/`;
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
  let resource: Awaited<ReturnType<typeof cloudinary.api.resource>>;
  try {
    resource = await cloudinary.api.resource(publicId, { resource_type: resourceType });
  } catch (error) {
    console.error("Could not verify Cloudinary asset", error instanceof Error ? error.message : "Unknown error");
    return response.status(400).json({ error: "Cloudinary could not verify that upload. Check the returned asset ID and resource type." });
  }
  if (resource.public_id !== publicId || typeof resource.bytes !== "number" || typeof resource.secure_url !== "string") {
    return response.status(400).json({ error: "Cloudinary did not return a valid uploaded asset." });
  }
  const assetFolder = typeof resource.asset_folder === "string" ? resource.asset_folder : "";
  if (assetFolder !== folder.slice(0, -1) && !publicId.startsWith(folder)) {
    return response.status(403).json({ error: "The uploaded asset is outside your account folder." });
  }
  const format = String(resource.format ?? "").toLowerCase();
  const mimeType = resourceType === "image" ? `image/${format === "jpg" ? "jpeg" : format}`
    : resourceType === "video" ? `video/${format}`
      : ({ pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", txt: "text/plain", csv: "text/csv" } as Record<string, string>)[format] ?? "application/octet-stream";
  const asset = {
    id: randomUUID(),
    publicId,
    secureUrl: resource.secure_url,
    mimeType,
    sizeBytes: resource.bytes,
    ...(typeof resource.etag === "string" ? { checksum: resource.etag } : {}),
    ...(investigation ? { relationType: "investigation", relationId: investigation.id } : {}),
    createdAt: new Date().toISOString(),
    ownerUserId: userId,
  };
  try {
    const added = await addMediaAsset(asset);
    if (!added) return response.status(409).json({ error: "That Cloudinary asset is already registered." });
    return response.status(201).json({ asset });
  } catch (error) {
    console.error("Could not persist Cloudinary asset", error instanceof Error ? error.message : "Unknown error");
    return response.status(503).json({ error: "The upload succeeded, but its details could not be saved." });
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

void startServer();
