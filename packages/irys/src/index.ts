export interface InvestigationSnapshot { schemaVersion: 1; investigationId: string; version: number; createdAt: string; claim: string; previousRecordId?: string; contentSha256: string; }
export interface SnapshotStore { publish(snapshot: Uint8Array): Promise<{ transactionId: string }>; retrieve(transactionId: string): Promise<Uint8Array>; }
