import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { ClaimAnalysis, EvidenceContribution } from "../../../packages/shared/src/index.js";
import type { InvestigationSnapshot as SnapshotDocument } from "../../../packages/snapshots/src/index.js";
import type { Prisma } from "./generated/prisma/client.js";
import { prisma } from "./database.js";

export type Status = "queued" | "analyzing" | "needs_configuration" | "needs_research" | "research_complete" | "failed" | "interrupted";
export type Investigation = { id: string; claim: string; status: Status; createdAt: string; ownerUserId: string; analysis?: ClaimAnalysis; contributions: EvidenceContribution[]; snapshots: SnapshotDocument[] };
export type MediaAsset = { id: string; publicId: string; secureUrl: string; mimeType: string; sizeBytes: number; checksum?: string; relationType?: string; relationId?: string; createdAt: string; ownerUserId: string };
export type AnalyticsEvent = { id: string; investigationId: string; eventType: "view" | "share"; createdAt: string };
const storePath = fileURLToPath(new URL("../data/investigations.json", import.meta.url));
const mediaStorePath = fileURLToPath(new URL("../data/media-assets.json", import.meta.url));
const analyticsStorePath = fileURLToPath(new URL("../data/analytics-events.json", import.meta.url));
mkdirSync(dirname(storePath), { recursive: true });
function readStore(): Investigation[] {
  if (!existsSync(storePath)) return [];
  try {
    const data: unknown = JSON.parse(readFileSync(storePath, "utf8"));
    return Array.isArray(data) ? data.map((raw) => {
      const item = raw as Partial<Investigation>;
      const ownerUserId = item.ownerUserId ?? "local-development";
      return {
        ...item,
        ownerUserId,
        contributions: (item.contributions ?? []).map((contribution) => ({ ...contribution, submitterUserId: contribution.submitterUserId ?? ownerUserId })),
        snapshots: item.snapshots ?? [],
      } as Investigation;
    }) : [];
  }
  catch (error) { console.error("Could not read investigation store", error instanceof Error ? error.message : "Unknown error"); return []; }
}
export const investigations = new Map(readStore().map((item) => [item.id, item]));
function readMediaStore(): MediaAsset[] {
  if (!existsSync(mediaStorePath)) return [];
  try { const value: unknown = JSON.parse(readFileSync(mediaStorePath, "utf8")); return Array.isArray(value) ? value as MediaAsset[] : []; }
  catch (error) { console.error("Could not read media store", error instanceof Error ? error.message : "Unknown error"); return []; }
}
export const mediaAssets = new Map(readMediaStore().map((asset) => [asset.id, asset]));
function readAnalyticsStore(): AnalyticsEvent[] {
  if (!existsSync(analyticsStorePath)) return [];
  try { const value: unknown = JSON.parse(readFileSync(analyticsStorePath, "utf8")); return Array.isArray(value) ? value as AnalyticsEvent[] : []; }
  catch (error) { console.error("Could not read analytics store", error instanceof Error ? error.message : "Unknown error"); return []; }
}
export const analyticsEvents = new Map(readAnalyticsStore().map((event) => [event.id, event]));
let revision = 0;
function saveJsonStore() {
  const current = ++revision;
  const temporaryPath = `${storePath}.${current}.tmp`;
  writeFileSync(temporaryPath, JSON.stringify([...investigations.values()], null, 2), "utf8");
  renameSync(temporaryPath, storePath);
}
function saveJsonMediaStore() {
  const temporaryPath = `${mediaStorePath}.${++revision}.tmp`;
  writeFileSync(temporaryPath, JSON.stringify([...mediaAssets.values()], null, 2), "utf8");
  renameSync(temporaryPath, mediaStorePath);
}
export async function initializePersistence() {
  if (!prisma) return;
  const records = await prisma.investigation.findMany({ include: { contributions: true, snapshots: true }, orderBy: { createdAt: "asc" } });
  const storedMedia = await prisma.mediaAsset.findMany({ orderBy: { createdAt: "asc" } });
  const storedEvents = await prisma.investigationAnalyticsEvent.findMany({ orderBy: { createdAt: "asc" } });
  analyticsEvents.clear();
  for (const event of storedEvents) analyticsEvents.set(event.id, { ...event, eventType: event.eventType as AnalyticsEvent["eventType"], createdAt: event.createdAt.toISOString() });
  mediaAssets.clear();
  for (const asset of storedMedia) mediaAssets.set(asset.id, {
    ...asset,
    checksum: asset.checksum ?? undefined,
    relationType: asset.relationType ?? undefined,
    relationId: asset.relationId ?? undefined,
    createdAt: asset.createdAt.toISOString(),
  });
  if (records.length > 0) {
    investigations.clear();
    for (const record of records) {
      investigations.set(record.id, {
        id: record.id,
        claim: record.claim,
        status: record.status as Status,
        createdAt: record.createdAt.toISOString(),
        ownerUserId: record.ownerUserId,
        ...(record.analysis ? { analysis: record.analysis as unknown as ClaimAnalysis } : {}),
        contributions: record.contributions.map((contribution) => ({
          id: contribution.id,
          url: contribution.url,
          ...(contribution.title ? { title: contribution.title } : {}),
          rationale: contribution.rationale,
          classification: contribution.classification as EvidenceContribution["classification"],
          createdAt: contribution.createdAt.toISOString(),
          reviewStatus: contribution.reviewStatus as EvidenceContribution["reviewStatus"],
          submitterUserId: contribution.submitterUserId,
        })),
        snapshots: record.snapshots.map((snapshot) => snapshot.content as unknown as SnapshotDocument),
      });
    }
  } else if (investigations.size > 0) {
    // Preserve any local JSON investigations the first time Neon is enabled.
    await saveStore();
  }
}
export async function saveStore() {
  if (!prisma) { saveJsonStore(); saveJsonMediaStore(); return; }
  const items = [...investigations.values()];
  for (const item of items) {
    await prisma.user.upsert({ where: { id: item.ownerUserId }, create: { id: item.ownerUserId }, update: {} });
    const investigationData = {
      claim: item.claim,
      status: item.status,
      ownerUserId: item.ownerUserId,
      ...(item.analysis ? { analysis: item.analysis } : {}),
    };
    await prisma.investigation.upsert({
      where: { id: item.id },
      create: { id: item.id, createdAt: new Date(item.createdAt), ...investigationData },
      update: investigationData,
    });
    for (const contribution of item.contributions) {
      await prisma.user.upsert({ where: { id: contribution.submitterUserId }, create: { id: contribution.submitterUserId }, update: {} });
      const contributionData = {
        url: contribution.url,
        title: contribution.title ?? null,
        rationale: contribution.rationale,
        classification: contribution.classification,
        reviewStatus: contribution.reviewStatus,
        investigationId: item.id,
        submitterUserId: contribution.submitterUserId,
      };
      await prisma.evidenceContribution.upsert({
        where: { investigationId_url: { investigationId: item.id, url: contribution.url } },
        create: { id: contribution.id, createdAt: new Date(contribution.createdAt), ...contributionData },
        update: contributionData,
      });
    }
    for (const snapshot of item.snapshots) {
      await prisma.investigationSnapshot.upsert({
        where: { investigationId_version: { investigationId: item.id, version: snapshot.version } },
        create: {
          id: randomUUID(),
          investigationId: item.id,
          version: snapshot.version,
          contentSha256: snapshot.contentSha256,
          content: snapshot as unknown as Prisma.InputJsonValue,
          createdAt: new Date(snapshot.createdAt),
        },
        update: {},
      });
    }
  }
  for (const asset of mediaAssets.values()) {
    await prisma.user.upsert({ where: { id: asset.ownerUserId }, create: { id: asset.ownerUserId }, update: {} });
    await prisma.mediaAsset.upsert({
      where: { publicId: asset.publicId },
      create: {
        id: asset.id,
        publicId: asset.publicId,
        secureUrl: asset.secureUrl,
        mimeType: asset.mimeType,
        sizeBytes: asset.sizeBytes,
        checksum: asset.checksum ?? null,
        relationType: asset.relationType ?? null,
        relationId: asset.relationId ?? null,
        createdAt: new Date(asset.createdAt),
        ownerUserId: asset.ownerUserId,
      },
      update: {},
    });
  }
}
export async function createInvestigation(claim: string, ownerUserId: string): Promise<Investigation> {
  const item: Investigation = { id: randomUUID(), claim, status: "queued", createdAt: new Date().toISOString(), ownerUserId, contributions: [], snapshots: [] };
  investigations.set(item.id, item);
  try { await saveStore(); } catch (error) { investigations.delete(item.id); throw error; }
  return item;
}
export async function addContribution(item: Investigation, contribution: Omit<EvidenceContribution, "id" | "createdAt" | "reviewStatus" | "submitterUserId">, submitterUserId: string) {
  const normalizedUrl = new URL(contribution.url); normalizedUrl.hash = "";
  const duplicate = item.contributions.some((existing) => { const existingUrl = new URL(existing.url); existingUrl.hash = ""; return existingUrl.href === normalizedUrl.href; });
  if (duplicate) return false;
  item.contributions.push({ ...contribution, url: normalizedUrl.href, id: randomUUID(), createdAt: new Date().toISOString(), reviewStatus: "pending_review", submitterUserId });
  try { await saveStore(); } catch (error) { item.contributions.pop(); throw error; }
  return true;
}
export async function reviewContribution(item: Investigation, contributionId: string, reviewStatus: Extract<EvidenceContribution["reviewStatus"], "approved" | "rejected" | "pending_review">) {
  const contribution = item.contributions.find((entry) => entry.id === contributionId);
  if (!contribution) return false;
  const previousStatus = contribution.reviewStatus;
  contribution.reviewStatus = reviewStatus;
  try { await saveStore(); } catch (error) { contribution.reviewStatus = previousStatus; throw error; }
  return true;
}
export async function addMediaAsset(asset: MediaAsset) {
  if ([...mediaAssets.values()].some((existing) => existing.publicId === asset.publicId)) return false;
  mediaAssets.set(asset.id, asset);
  try { await saveStore(); } catch (error) { mediaAssets.delete(asset.id); throw error; }
  return true;
}
export async function addAnalyticsEvent(investigationId: string, eventType: AnalyticsEvent["eventType"], id: string) {
  if (analyticsEvents.has(id)) return false;
  const event: AnalyticsEvent = { id, investigationId, eventType, createdAt: new Date().toISOString() };
  if (prisma) {
    try { await prisma.investigationAnalyticsEvent.create({ data: event }); }
    catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return false;
      throw error;
    }
  }
  analyticsEvents.set(id, event);
  if (!prisma) writeFileSync(analyticsStorePath, JSON.stringify([...analyticsEvents.values()], null, 2), "utf8");
  return true;
}
