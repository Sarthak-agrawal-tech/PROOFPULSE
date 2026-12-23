import { createHash, timingSafeEqual } from "node:crypto";

export interface SnapshotContent {
  claim: string;
  analysis?: unknown;
  researchSources: unknown[];
  contributions: unknown[];
}

export interface InvestigationSnapshot extends SnapshotContent {
  schemaVersion: 1;
  investigationId: string;
  version: number;
  createdAt: string;
  previousRecordId?: string;
  contentSha256: string;
}

export interface SnapshotStore {
  publish(snapshot: Uint8Array): Promise<{ transactionId: string }>;
  retrieve(transactionId: string): Promise<Uint8Array>;
}

/** Stable JSON serialization used before hashing and publishing snapshots. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("Snapshot JSON cannot contain non-finite numbers.");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
  }
  throw new TypeError("Snapshot JSON contains an unsupported value.");
}

function digest(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

export function createSnapshot(input: {
  investigationId: string;
  version: number;
  createdAt?: string;
  previousRecordId?: string;
  content: SnapshotContent;
}): InvestigationSnapshot {
  if (!Number.isInteger(input.version) || input.version < 1) throw new RangeError("Snapshot version must be a positive integer.");
  const body = {
    schemaVersion: 1 as const,
    investigationId: input.investigationId,
    version: input.version,
    createdAt: input.createdAt ?? new Date().toISOString(),
    ...(input.previousRecordId ? { previousRecordId: input.previousRecordId } : {}),
    ...input.content,
  };
  return { ...body, contentSha256: digest(body) };
}

export function serializeSnapshot(snapshot: InvestigationSnapshot): Uint8Array {
  return new TextEncoder().encode(canonicalJson(snapshot));
}

export function verifySnapshot(snapshot: InvestigationSnapshot): boolean {
  if (!/^[a-f0-9]{64}$/.test(snapshot.contentSha256)) return false;
  const { contentSha256, ...body } = snapshot;
  const expected = Buffer.from(digest(body), "hex");
  const actual = Buffer.from(contentSha256, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
