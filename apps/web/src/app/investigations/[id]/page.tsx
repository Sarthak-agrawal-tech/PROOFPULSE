"use client";
import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { AuthControls, SignInPrompt } from "../../../components/auth-controls";
import { useUploadThing } from "../../../lib/uploadthing";
import { Button } from "@/components/ui/button";
import { CheckCircle2, XCircle, AlertCircle, Loader2 } from "lucide-react";

type Contribution = { id: string; url: string; title?: string; rationale: string; classification: string; createdAt: string; reviewStatus: "pending_review" | "approved" | "rejected" };
type ResearchSource = { title: string; url: string; snippet: string; score: number; atomicClaim: string };
type Analysis = { summary: string; atomicClaims: Array<{ text: string; type: string; rationale: string }>; limitations: string[]; researchSources?: ResearchSource[] };
type Snapshot = { investigationId: string; version: number; createdAt: string; contentSha256: string };
type MediaAsset = { id: string; publicId: string; secureUrl: string; mimeType: string; sizeBytes: number; createdAt: string };
type Analytics = { views: number; shares: number; contributions: number };
type Investigation = { id: string; claim: string; status: string; createdAt: string; canReviewContributions: boolean; analysis?: Analysis; contributions: Contribution[]; snapshots: Snapshot[]; mediaAssets: MediaAsset[]; analytics?: Analytics };

const statusCopy: Record<string, string> = {
  queued: "Queued for claim analysis",
  analyzing: "Breaking the claim into checkable statements and finding sources",
  needs_configuration: "Gemini is not configured yet",
  needs_research: "Claim structure ready; source research is unavailable",
  research_complete: "Research leads found; review the sources",
  failed: "Claim analysis could not be completed",
  interrupted: "Analysis stopped when the API restarted",
};
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

async function recordAnalytics(id: string, eventType: "view" | "share", eventId: string): Promise<Analytics | undefined> {
  try {
    const response = await fetch(`${apiUrl}/api/investigations/${id}/analytics`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventType, eventId }),
      keepalive: true,
    });
    if (!response.ok) return;
    const result = await response.json() as { analytics?: Analytics };
    return result.analytics;
  } catch { return; }
}

function ShareInvestigation({ id, claim, onAnalytics }: { id: string; claim: string; onAnalytics: (analytics: Analytics) => void }) {
  const [message, setMessage] = useState("");
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: "PROOFPULSE investigation", text: claim, url });
      else { await navigator.clipboard.writeText(url); setMessage("Link copied."); }
      const analytics = await recordAnalytics(id, "share", crypto.randomUUID());
      if (analytics) onAnalytics(analytics);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage("Could not share this link. Copy the page URL from your browser.");
    }
  }
  return <div className="share-row"><Button type="button" onClick={() => void share()}>Share investigation</Button><span role="status">{message}</span></div>;
}

function ContributionForm({ id, onAdded }: { id: string; onAdded: (item: Contribution) => void }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [rationale, setRationale] = useState("");
  const [classification, setClassification] = useState("contextual");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const { getToken, isSignedIn } = useAuth();
  const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      if (clerkEnabled && !isSignedIn) throw new Error("Sign in before contributing a source.");
      const token = clerkEnabled ? await getToken() : null;
      const response = await fetch(`${apiUrl}/api/investigations/${id}/contributions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ url, title, rationale, classification }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not add source.");
      onAdded(data.contribution); setUrl(""); setTitle(""); setRationale(""); setMessage("Source submitted for review.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not add source."); }
    finally { setBusy(false); }
  }

  return <form className="contribution-form" onSubmit={submit}>
    <label>Source URL<input type="url" required maxLength={2048} value={url} onChange={event => setUrl(event.target.value)} placeholder="https://…" /></label>
    <label>Source title <span>(optional)</span><input maxLength={200} value={title} onChange={event => setTitle(event.target.value)} placeholder="Article or document title" /></label>
    <label>How is it relevant?<textarea required minLength={8} maxLength={2000} rows={3} value={rationale} onChange={event => setRationale(event.target.value)} placeholder="Explain what this source may support, contradict, or add…" /></label>
    <label>Initial classification<select value={classification} onChange={event => setClassification(event.target.value)}><option value="supporting">Potentially supporting</option><option value="contradicting">Potentially contradicting</option><option value="contextual">Context</option><option value="inconclusive">Unclear</option></select></label>
    <div className="contribution-foot"><span role="status">{message || "Submissions are public and pending review."}</span><button disabled={busy}>{busy ? "Submitting…" : "Submit source"}</button></div>
  </form>;
}

function ContributionReview({ id, contribution, canReview, onReviewed }: { id: string; contribution: Contribution; canReview: boolean; onReviewed: (reviewStatus: Contribution["reviewStatus"]) => void }) {
  const { getToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function updateReview(reviewStatus: Contribution["reviewStatus"]) {
    setBusy(true); setMessage("");
    try {
      const token = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? await getToken() : null;
      const response = await fetch(`${apiUrl}/api/investigations/${id}/contributions/${contribution.id}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ reviewStatus }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not update this review.");
      onReviewed(result.contribution.reviewStatus); setMessage("Review status saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update this review."); }
    finally { setBusy(false); }
  }
  return <div className="review-controls">
    <span className={`review-status review-status-${contribution.reviewStatus}`}>{contribution.reviewStatus === "pending_review" ? "Pending review" : contribution.reviewStatus === "approved" ? "Approved by investigation owner" : "Rejected by investigation owner"}</span>
    {canReview && <div className="review-actions">
      {contribution.reviewStatus !== "approved" && <Button size="sm" type="button" disabled={busy} onClick={() => void updateReview("approved")}>Approve</Button>}
      {contribution.reviewStatus !== "rejected" && <Button size="sm" variant="outline" type="button" disabled={busy} onClick={() => void updateReview("rejected")}>Reject</Button>}
      {contribution.reviewStatus !== "pending_review" && <Button size="sm" variant="ghost" type="button" disabled={busy} onClick={() => void updateReview("pending_review")}>Return to review</Button>}
    </div>}
    {message && <span role="status">{message}</span>}
  </div>;
}

function SnapshotPanel({ item, onCreated }: { item: Investigation; onCreated: (snapshot: Snapshot) => void }) {
  const { getToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function create() {
    setBusy(true); setMessage("");
    try {
      const token = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ? await getToken() : null;
      const response = await fetch(`${apiUrl}/api/investigations/${item.id}/snapshots`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not create snapshot.");
      onCreated(data.snapshot);
      setMessage("Version saved with a SHA-256 integrity hash.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not create snapshot."); }
    finally { setBusy(false); }
  }
  return <section className="community-section snapshot-section">
    <p className="eyebrow">VERSION HISTORY</p><h2 className="section-title">Integrity snapshots</h2>
    <p className="community-copy">Each version captures the current report, source leads, and submissions. Its hash detects changes; it does not verify whether a claim is true.</p>
    <button onClick={create} disabled={busy}>{busy ? "Creating…" : "Create snapshot version"}</button>
    {message && <p className="snapshot-message" role="status">{message}</p>}
    {item.snapshots.length > 0 && <div className="snapshot-list">{[...item.snapshots].reverse().map(snapshot => <article className="contribution-card" key={snapshot.version}>
      <div className="contribution-head"><span>VERSION {snapshot.version}</span><span>{new Date(snapshot.createdAt).toLocaleString()}</span></div>
      <code>{snapshot.contentSha256}</code>
      <a href={`/investigations/${item.id}/snapshots/${snapshot.version}`}>Open read-only share page ↗</a>
      <a href={`${apiUrl}/api/investigations/${item.id}/snapshots/${snapshot.version}/verify`} target="_blank" rel="noreferrer">Verify hash ↗</a>
    </article>)}</div>}
  </section>;
}

function MediaUploader({ item, onUploaded }: { item: Investigation; onUploaded: (asset: MediaAsset) => void }) {
  const { getToken } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const { startUpload } = useUploadThing("investigationMedia", {
    headers: async () => {
      if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) return {};
      const token = await getToken();
      return token ? { Authorization: `Bearer ${token}` } : {};
    },
    onUploadProgress: progress => setMessage(`Uploading… ${progress}%`),
  });
  async function upload(file?: File) {
    if (!file) return;
    if (file.size > 32 * 1024 * 1024) { setMessage("Choose a file smaller than 32 MB."); return; }
    setBusy(true); setMessage("Preparing UploadThing upload…");
    try {
      const uploaded = await startUpload([file], { investigationId: item.id });
      const asset = uploaded?.[0]?.serverData?.asset;
      if (!asset) throw new Error("Upload completed, but the server did not return saved asset details.");
      onUploaded(asset); setMessage("File uploaded and attached to this investigation.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Upload failed."); }
    finally { setBusy(false); }
  }
  return <div className="media-uploader">
    <label className="media-picker">{busy ? "Uploading…" : "Upload image, video, or document"}<input type="file" accept="image/*,video/*,.pdf,.doc,.docx,.txt,.ppt,.pptx,.xls,.xlsx,.csv" disabled={busy} onChange={event => { void upload(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
    <span role="status">{message || "Files upload directly to UploadThing and are attached to this investigation."}</span>
    {item.mediaAssets.length > 0 && <div className="media-list">{item.mediaAssets.map(asset => <article className="media-card" key={asset.id}>
      {asset.mimeType.startsWith("image/") && <img src={asset.secureUrl} alt="Investigation attachment" />}
      {asset.mimeType.startsWith("video/") && <video src={asset.secureUrl} controls preload="metadata" />}
      <a href={asset.secureUrl} target="_blank" rel="noreferrer">{asset.publicId.split("/").at(-1)} ↗</a>
      <small>{asset.mimeType} · {(asset.sizeBytes / (1024 * 1024)).toFixed(1)} MB</small>
    </article>)}</div>}
  </div>;
}

function VerdictBanner({ item }: { item: Investigation }) {
  const isPending = item.status === "queued" || item.status === "analyzing";
  const approved = item.contributions.filter((c) => c.reviewStatus === "approved");
  const supportingCount = approved.filter((c) => c.classification === "supporting").length;
  const contradictingCount = approved.filter((c) => c.classification === "contradicting").length;
  const leadsCount = item.analysis?.researchSources?.length ?? 0;

  let verdict: "true" | "false" | "pending" = "pending";
  let headline = "UNVERIFIED";
  let badgeText = "Awaiting source verification";

  if (isPending) {
    verdict = "pending";
    headline = "ANALYZING CLAIM…";
    badgeText = "In progress";
  } else if (supportingCount > contradictingCount) {
    verdict = "true";
    headline = "TRUE";
    badgeText = "Verified by approved sources";
  } else if (contradictingCount > supportingCount || item.status === "failed" || item.status === "interrupted" || (item.status === "research_complete" && leadsCount === 0)) {
    verdict = "false";
    headline = "FALSE";
    badgeText = contradictingCount > supportingCount ? "Contradicted by sources" : "No supporting evidence found";
  }

  const styles = {
    true: "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    false: "border-destructive/30 bg-destructive/10 text-destructive",
    pending: "border-amber-600/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  }[verdict];

  const Icon = isPending
    ? Loader2
    : verdict === "true"
      ? CheckCircle2
      : verdict === "false"
        ? XCircle
        : AlertCircle;

  return (
    <div className={`mb-6 rounded-xl border p-6 sm:p-8 transition-all ${styles}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Icon className={`h-8 w-8 sm:h-10 sm:w-10 shrink-0 ${isPending ? "animate-spin" : ""}`} />
          <h2 className="font-serif text-3xl font-semibold tracking-tight sm:text-5xl">
            {headline}
          </h2>
        </div>
        <span className="rounded-full border border-current/25 bg-background/60 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider">
          {badgeText}
        </span>
      </div>
      <p className="mt-4 text-sm leading-relaxed text-foreground/90 sm:text-base">
        {item.analysis?.summary
          ? item.analysis.summary
          : isPending
            ? "Gathering sources and decomposing the claim into checkable statements…"
            : "No cross-source summary is available yet."}
      </p>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] text-muted-foreground">
        <span>{leadsCount} research {leadsCount === 1 ? "lead" : "leads"}</span>
        <span>{approved.length} approved {approved.length === 1 ? "source" : "sources"}</span>
        <span>{item.contributions.length} community {item.contributions.length === 1 ? "submission" : "submissions"}</span>
      </div>
    </div>
  );
}

export default function InvestigationPage({ params }: { params: Promise<{ id: string }> }) {
  const { getToken } = useAuth();
  const [id, setId] = useState("");
  const [item, setItem] = useState<Investigation | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { let active = true; params.then(({ id: value }) => { if (active) setId(value); }); return () => { active = false; }; }, [params]);
  useEffect(() => {
    if (!id) return;
    const key = `proofpulse:view:${id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      const eventId = crypto.randomUUID();
      sessionStorage.setItem(key, eventId);
      void recordAnalytics(id, "view", eventId).then(analytics => {
        if (analytics) setItem(current => current ? { ...current, analytics } : current);
      });
    } catch { /* Analytics are optional when browser storage is unavailable. */ }
  }, [id]);
  useEffect(() => {
    if (!id) return; let active = true; let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        let token: string | null = null;
        if (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
          try { token = await getToken(); } catch { /* Public reports still load if Clerk is temporarily offline. */ }
        }
        const response = await fetch(`${apiUrl}/api/investigations/${id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (!active) return;
        setItem(data);
        if (data.status === "queued" || data.status === "analyzing") timer = setTimeout(poll, 1200);
      } catch (reason) { if (active) setError(reason instanceof Error ? reason.message : "Could not load this investigation."); }
    };
    void poll(); return () => { active = false; clearTimeout(timer); };
  }, [id, getToken]);

  return <main className="shell"><header className="topbar"><a className="brand" href="/">PROOF<span>PULSE</span></a><AuthControls /></header><section className="report">
    <p className="eyebrow">INVESTIGATION / {id.slice(0, 8).toUpperCase()}</p><h1 className="report-title">Claim investigation</h1>
    {error ? <p className="intro">{error}</p> : item ? <>
      <VerdictBanner item={item} />
      <div className="claim-card"><span className="label">CLAIM SUBMITTED</span><p>{item.claim}</p></div>
      <ShareInvestigation id={item.id} claim={item.claim} onAnalytics={analytics => setItem(current => current ? { ...current, analytics } : current)} />
      <div className="analytics-strip" aria-label="Investigation activity">
        <div><strong>{item.analytics?.views ?? 0}</strong><span>Views</span></div>
        <div><strong>{item.analytics?.shares ?? 0}</strong><span>Shares</span></div>
        <div><strong>{item.analytics?.contributions ?? item.contributions.length}</strong><span>Sources submitted</span></div>
      </div>
      <div className="queue-card"><span className="queue-dot"/><div><strong>{statusCopy[item.status] ?? item.status}</strong><p>{item.status === "needs_research" ? "Claim decomposition is saved. Configure TAVILY_API_KEY and check the API logs; no factual verdict has been made." : item.status === "needs_configuration" ? "Add GEMINI_API_KEY to the local API environment and restart the API." : item.status === "research_complete" ? "These are automated search leads. They have not been checked for reliability and are not a verdict." : item.status === "failed" ? "Check the API logs and Gemini access, then retry." : item.status === "interrupted" ? "The claim is saved. Submit it again to retry analysis." : "This page updates as analysis and research finish."}</p></div></div>
      {item.analysis && <>
        <div className="claim-card"><span className="label">NEUTRAL SUMMARY</span><p>{item.analysis.summary}</p></div>
        <h2 className="section-title">Checkable statements</h2>
        <div className="atomic-list">{item.analysis.atomicClaims.map((claim, index) => <article className="atomic-card" key={`${index}-${claim.text}`}><div className="atomic-head"><span>CLAIM {String(index + 1).padStart(2, "0")}</span><span>{claim.type.replaceAll("_", " ")}</span></div><p>{claim.text}</p><small>{claim.rationale}</small></article>)}</div>
        {item.analysis.researchSources && item.analysis.researchSources.length > 0 ? <>
          <h2 className="section-title">Research leads</h2><p className="community-copy">Search results are leads only. Check the original source and its context before relying on it.</p>
          <div className="research-list">{item.analysis.researchSources.map((source) => <article className="contribution-card research-card" key={source.url}><div className="contribution-head"><span>LEAD FOR: {source.atomicClaim}</span><span>Unreviewed</span></div><h3>{source.title}</h3><a href={source.url} target="_blank" rel="noreferrer">Open source ↗</a><p>{source.snippet}</p></article>)}</div>
        </> : item.status === "research_complete" ? <p className="caveat"><strong>No search leads found.</strong> Tavily returned no matching results for these statements. {item.analysis.limitations.join(" ")}</p> : <p className="caveat"><strong>Research required.</strong> {item.analysis.limitations.join(" ")} Candidate sources could not be retrieved.</p>}
      </>}
      <SnapshotPanel item={item} onCreated={snapshot => setItem(current => current ? { ...current, snapshots: [...current.snapshots, snapshot] } : current)} />
      <section className="community-section"><p className="eyebrow">MEDIA EVIDENCE</p><h2 className="section-title">Images, video, and documents</h2><p className="community-copy">Upload supporting files. Their UploadThing URL, size, type, and owner are recorded with this investigation.</p><MediaUploader item={item} onUploaded={asset => setItem(current => current ? { ...current, mediaAssets: [...current.mediaAssets, asset] } : current)} /></section>
      <section className="community-section"><div className="section-heading"><div><p className="eyebrow">COMMUNITY INPUT</p><h2 className="section-title">Contribute a source</h2></div><span>{item.contributions.length} submitted</span></div><p className="community-copy">Share a source and explain its relevance. Investigation owners can approve or reject submissions. Approval records the review decision; it does not automatically change the analysis.</p><SignInPrompt /><ContributionForm id={item.id} onAdded={contribution => setItem(current => current ? { ...current, contributions: [...current.contributions, contribution], analytics: { views: current.analytics?.views ?? 0, shares: current.analytics?.shares ?? 0, contributions: current.contributions.length + 1 } } : current)} />{item.contributions.length > 0 && <div className="contribution-list">{item.contributions.map(contribution => <article className="contribution-card" key={contribution.id}><div className="contribution-head"><span>{contribution.classification}</span><span>{contribution.reviewStatus.replaceAll("_", " ")}</span></div><h3>{contribution.title || contribution.url}</h3><a href={contribution.url} target="_blank" rel="noreferrer">Open source ↗</a><p>{contribution.rationale}</p><ContributionReview id={item.id} contribution={contribution} canReview={item.canReviewContributions} onReviewed={reviewStatus => setItem(current => current ? { ...current, contributions: current.contributions.map(entry => entry.id === contribution.id ? { ...entry, reviewStatus } : entry) } : current)} /></article>)}</div>}</section>
    </> : <p className="intro">Loading investigation…</p>}
  </section></main>;
}
