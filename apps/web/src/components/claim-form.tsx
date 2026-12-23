"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function ClaimForm() {
  const [claim, setClaim] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/investigations`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ claim }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not start this investigation.");
      router.push(`/investigations/${result.id}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not reach the API."); }
    finally { setBusy(false); }
  }
  return <form className="claim-form" onSubmit={submit}><label htmlFor="claim">What claim should we look into?</label><textarea id="claim" name="claim" value={claim} onChange={(event) => setClaim(event.target.value)} placeholder="Paste a link or write a claim to investigate…" rows={3} minLength={8} maxLength={5000} required /><div className="form-foot"><span>{error || "Start with a statement or source URL"}</span><button type="submit" disabled={busy}>{busy ? "Starting…" : "Start investigation ↗"}</button></div></form>;
}
