import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { ClaimAnalysis, EvidenceContribution } from "../../../packages/shared/src/index.js";
import type { InvestigationSnapshot as SnapshotDocument } from "../../../packages/irys/src/index.js";
import type { Prisma } from "./generated/prisma/client.js";
import { prisma } from "./database.js";

export type Status = "queued" | "analyzing" | "needs_configuration" | "needs_research" | "research_complete" | "failed" | "interrupted";
export type Investigation = { id: string; claim: string; status: Status; createdAt: string; ownerUserId: string; analysis?: ClaimAnalysis; contributions: EvidenceContribution[]; snapshots: SnapshotDocument[] };
const storePath = fileURLToPath(new URL("../data/investigations.json", import.meta.url));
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
let revision = 0;
function saveJsonStore() {
  const current = ++revision;
  const temporaryPath = `${storePath}.${current}.tmp`;
  writeFileSync(temporaryPath, JSON.stringify([...investigations.values()], null, 2), "utf8");
  renameSync(temporaryPath, storePath);
}
export async function initializePersistence() {
  if (!prisma) return;
  const records = await prisma.investigation.findMany({ include: { contributions: true, snapshots: true }, orderBy: { createdAt: "asc" } });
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
  if (!prisma) { saveJsonStore(); return; }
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
          irysTransactionId: null,
        },
        update: {},
      });
    }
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
