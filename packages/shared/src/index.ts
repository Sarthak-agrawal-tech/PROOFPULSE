import { z } from "zod";
export const submitClaimSchema = z.object({ claim: z.string().trim().min(8).max(5000), sourceUrl: z.url().optional(), context: z.string().trim().max(2000).optional() });
export type SubmitClaimInput = z.infer<typeof submitClaimSchema>;
export const claimAnalysisSchema = z.object({
  summary: z.string().min(1).max(1200),
  atomicClaims: z.array(z.object({ text: z.string().min(1).max(500), type: z.enum(["verifiable_fact", "opinion", "prediction", "unclear"]), rationale: z.string().min(1).max(500) })).min(1).max(8),
  limitations: z.array(z.string().min(1).max(300)).max(8),
});
export type ResearchSource = { title: string; url: string; snippet: string; score: number; atomicClaim: string };
export type ClaimAnalysis = z.infer<typeof claimAnalysisSchema> & { researchSources?: ResearchSource[] };
export const evidenceClassifications = ["supporting", "contradicting", "contextual", "inconclusive"] as const;
export type EvidenceClassification = (typeof evidenceClassifications)[number];
export const contributionSchema = z.object({
  url: z.url().max(2048),
  title: z.string().trim().max(200).optional(),
  rationale: z.string().trim().min(8).max(2000),
  classification: z.enum(evidenceClassifications),
});
export type ContributionInput = z.infer<typeof contributionSchema>;
export type EvidenceContribution = ContributionInput & { id: string; createdAt: string; reviewStatus: "pending_review" | "approved" | "rejected"; submitterUserId: string };
