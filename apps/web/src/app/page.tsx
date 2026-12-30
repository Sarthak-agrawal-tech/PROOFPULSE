import Link from "next/link";
import { SearchCheck, GitCommitHorizontal, FileCheck2 } from "lucide-react";
import { ClaimForm } from "../components/claim-form";
import { AuthControls } from "../components/auth-controls";

export default function Home() {
  return (
    <main className="shell flex min-h-screen flex-col">
      <header className="topbar">
        <Link className="brand" href="/">
          PROOF<span>PULSE</span>
        </Link>
        <AuthControls />
      </header>

      <section className="mx-auto mt-16 w-full max-w-3xl flex-1 sm:mt-24">
        <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
          <p className="eyebrow mb-5 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1">
            A public evidence investigation platform
          </p>

          <h1 className="font-serif text-5xl font-medium leading-[1.02] tracking-tight text-foreground sm:text-7xl">
            Don’t just believe it.
            <br />
            <em className="italic text-muted-foreground">Investigate it.</em>
          </h1>

          <p className="mt-6 mb-10 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Claims move fast. Evidence should be easy to inspect, challenge,
            and share—with every source linked and every revision preserved.
          </p>
        </div>

        <ClaimForm />

        <p className="mt-4 px-0.5 text-xs leading-relaxed text-muted-foreground">
          <strong className="font-semibold text-foreground/80">
            AI analysis:
          </strong>{" "}
          claims go to Gemini for decomposition. On Google’s free tier,
          submitted content may be used to improve Google products. Don’t submit
          private or confidential material.
        </p>

        <div className="mt-14 grid grid-cols-1 gap-4 border-t border-border pt-8 sm:grid-cols-3">
          <div className="rounded-lg border border-border/60 bg-card/60 p-4 transition-colors hover:border-border">
            <div className="mb-2 flex items-center gap-2 font-mono text-[11px] font-semibold tracking-wider text-primary">
              <SearchCheck className="h-3.5 w-3.5" />
              01 / TRACEABLE SOURCES
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Every atomic claim is researched and linked directly to retrieved
              primary and secondary sources.
            </p>
          </div>

          <div className="rounded-lg border border-border/60 bg-card/60 p-4 transition-colors hover:border-border">
            <div className="mb-2 flex items-center gap-2 font-mono text-[11px] font-semibold tracking-wider text-primary">
              <FileCheck2 className="h-3.5 w-3.5" />
              02 / VISIBLE UNCERTAINTY
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Supporting, contradicting, and missing evidence stay visible
              instead of hiding behind binary verdicts.
            </p>
          </div>

          <div className="rounded-lg border border-border/60 bg-card/60 p-4 transition-colors hover:border-border">
            <div className="mb-2 flex items-center gap-2 font-mono text-[11px] font-semibold tracking-wider text-primary">
              <GitCommitHorizontal className="h-3.5 w-3.5" />
              03 / VERSIONED RECORDS
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Publish deterministic investigation snapshots with verifiable
              checksums as new evidence arrives.
            </p>
          </div>
        </div>
      </section>

      <footer className="mt-20 flex flex-col justify-between gap-3 border-t border-border py-6 font-mono text-[11px] tracking-wider text-muted-foreground sm:flex-row sm:items-center">
        <span>PROOFPULSE / PUBLIC EVIDENCE INFRASTRUCTURE</span>
        <span>Evidence travels with its provenance.</span>
      </footer>
    </main>
  );
}
