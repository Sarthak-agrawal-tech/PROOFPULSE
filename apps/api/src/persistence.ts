import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { ClaimAnalysis, EvidenceContribution } from "../../../packages/shared/src/index.js";

export type Status = "queued" | "analyzing" | "needs_configuration" | "needs_research" | "failed" | "interrupted";
export type Investigation = { id: string; claim: string; status: Status; createdAt: string; analysis?: ClaimAnalysis; contributions: EvidenceContribution[] };
const storePath = fileURLToPath(new URL("../data/investigations.json", import.meta.url));
mkdirSync(dirname(storePath), { recursive: true });
function readStore(): Investigation[] {
  if (!existsSync(storePath)) return [];
  try { const data: unknown = JSON.parse(readFileSync(storePath, "utf8")); return Array.isArray(data) ? data as Investigation[] : []; }
  catch (error) { console.error("Could not read investigation store", error instanceof Error ? error.message : "Unknown error"); return []; }
}
export const investigations = new Map(readStore().map((item) => [item.id, item]));
let revision = 0;
export function saveStore() {
  const current = ++revision;
  const temporaryPath = `${storePath}.${current}.tmp`;
  writeFileSync(temporaryPath, JSON.stringify([...investigations.values()], null, 2), "utf8");
  renameSync(temporaryPath, storePath);
}
export function createInvestigation(claim: string): Investigation {
  const item: Investigation = { id: randomUUID(), claim, status: "queued", createdAt: new Date().toISOString(), contributions: [] };
  investigations.set(item.id, item); saveStore(); return item;
}
export function addContribution(item: Investigation, contribution: Omit<EvidenceContribution, "id" | "createdAt" | "reviewStatus">) {
  const normalizedUrl = new URL(contribution.url); normalizedUrl.hash = "";
  const duplicate = item.contributions.some((existing) => { const existingUrl = new URL(existing.url); existingUrl.hash = ""; return existingUrl.href === normalizedUrl.href; });
  if (duplicate) return false;
  item.contributions.push({ ...contribution, url: normalizedUrl.href, id: randomUUID(), createdAt: new Date().toISOString(), reviewStatus: "pending_review" });
  saveStore(); return true;
}
