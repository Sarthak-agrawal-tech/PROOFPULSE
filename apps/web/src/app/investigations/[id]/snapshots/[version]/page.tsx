"use client";
import { useEffect, useState } from "react";
import { AuthControls } from "../../../../../components/auth-controls";

type ResearchSource = { title: string; url: string; snippet: string; atomicClaim: string };
type Contribution = { url: string; title?: string; rationale: string; classification: string };
type MediaAsset = { secureUrl: string; publicId: string; mimeType: string; sizeBytes: number };
type Snapshot = {
  investigationId: string;
  version: number;
  createdAt: string;
  claim: string;
  contentSha256: string;
  analysis?: { summary: string; atomicClaims: Array<{ text: string; type: string; rationale: string }> };
  researchSources: ResearchSource[];
  contributions: Contribution[];
  mediaAssets: MediaAsset[];
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export default function SnapshotPage({ params }: { params: Promise<{ id: string; version: string }> }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState("");
  const [route, setRoute] = useState<{ id: string; version: string } | null>(null);
  useEffect(() => { let active = true; params.then(value => { if (active) setRoute(value); }); return () => { active = false; }; }, [params]);
  useEffect(() => {
    if (!route) return; let active = true;
    fetch(`${apiUrl}/api/investigations/${route.id}/snapshots/${route.version}`)
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error ?? "Could not load snapshot."); return data; })
      .then(data => { if (active) { setSnapshot(data.snapshot); setVerified(data.verified); } })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Could not load snapshot."); });
    return () => { active = false; };
  }, [route]);

  return <main className="shell"><header className="topbar"><a className="brand" href="/">PROOF<span>PULSE</span></a><AuthControls /></header><section className="report">
    <a className="back" href={route ? `/investigations/${route.id}` : "/"}>← Current investigation</a>
    {error ? <p className="intro">{error}</p> : snapshot ? <>
      <p className="eyebrow">READ ONLY / SNAPSHOT VERSION {snapshot.version}</p>
      <h1 className="report-title">Investigation record</h1>
      <div className={`snapshot-integrity ${verified ? "is-verified" : "is-invalid"}`}><strong>{verified ? "Integrity check passed" : "Integrity check failed"}</strong><code>{snapshot.contentSha256}</code><small>SHA-256 confirms the saved snapshot bytes match this digest. It does not confirm the claim is true.</small></div>
      <div className="claim-card"><span className="label">CLAIM AT SNAPSHOT TIME</span><p>{snapshot.claim}</p></div>
      <p className="community-copy">Captured {new Date(snapshot.createdAt).toLocaleString()}</p>
      {snapshot.analysis && <><div className="claim-card"><span className="label">NEUTRAL SUMMARY</span><p>{snapshot.analysis.summary}</p></div><h2 className="section-title">Checkable statements</h2><div className="atomic-list">{snapshot.analysis.atomicClaims.map((claim, index) => <article className="atomic-card" key={`${index}-${claim.text}`}><div className="atomic-head"><span>CLAIM {String(index + 1).padStart(2, "0")}</span><span>{claim.type.replaceAll("_", " ")}</span></div><p>{claim.text}</p><small>{claim.rationale}</small></article>)}</div></>}
      {snapshot.researchSources.length > 0 && <><h2 className="section-title">Research leads</h2><div className="research-list">{snapshot.researchSources.map(source => <article className="contribution-card research-card" key={source.url}><div className="contribution-head"><span>{source.atomicClaim}</span><span>Unreviewed</span></div><h3>{source.title}</h3><a href={source.url} target="_blank" rel="noreferrer">Open source ↗</a><p>{source.snippet}</p></article>)}</div></>}
      {snapshot.contributions.length > 0 && <><h2 className="section-title">Community submissions</h2><div className="contribution-list">{snapshot.contributions.map(source => <article className="contribution-card" key={source.url}><div className="contribution-head"><span>{source.classification}</span><span>Pending review</span></div><h3>{source.title || source.url}</h3><a href={source.url} target="_blank" rel="noreferrer">Open source ↗</a><p>{source.rationale}</p></article>)}</div></>}
      {snapshot.mediaAssets.length > 0 && <><h2 className="section-title">Attached media</h2><div className="media-list">{snapshot.mediaAssets.map(asset => <article className="media-card" key={asset.publicId}>{asset.mimeType.startsWith("image/") && <img src={asset.secureUrl} alt="Snapshot evidence" />}{asset.mimeType.startsWith("video/") && <video src={asset.secureUrl} controls preload="metadata" />}<a href={asset.secureUrl} target="_blank" rel="noreferrer">{asset.publicId.split("/").at(-1)} ↗</a><small>{asset.mimeType} · {(asset.sizeBytes / (1024 * 1024)).toFixed(1)} MB</small></article>)}</div></>}
    </> : <p className="intro">Loading snapshot…</p>}
  </section></main>;
}
