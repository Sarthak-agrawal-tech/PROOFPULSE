import type { ResearchSource } from "../../../packages/shared/src/index.js";

type TavilyResult = { title?: unknown; url?: unknown; content?: unknown; score?: unknown };

export async function researchClaims(claims: string[]): Promise<ResearchSource[]> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) throw new Error("TAVILY_NOT_CONFIGURED");

  const uniqueSources = new Map<string, ResearchSource>();
  for (const atomicClaim of claims) {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: atomicClaim, search_depth: "basic", max_results: 4 }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`TAVILY_REQUEST_FAILED_${response.status}`);

    const payload = await response.json() as { results?: TavilyResult[] };
    for (const result of payload.results ?? []) {
      if (typeof result.title !== "string" || typeof result.url !== "string" || typeof result.content !== "string") continue;
      let url: URL;
      try { url = new URL(result.url); } catch { continue; }
      if (url.protocol !== "https:" && url.protocol !== "http:") continue;
      url.hash = "";
      if (!uniqueSources.has(url.href)) {
        uniqueSources.set(url.href, {
          title: result.title.slice(0, 300),
          url: url.href,
          snippet: result.content.slice(0, 1200),
          score: typeof result.score === "number" ? result.score : 0,
          atomicClaim,
        });
      }
    }
  }
  return [...uniqueSources.values()];
}
