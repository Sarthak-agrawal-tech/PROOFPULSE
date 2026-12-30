"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { ArrowUpRight, Loader2, Sparkles } from "lucide-react";
import { SignInPrompt } from "./auth-controls";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { Textarea } from "./ui/textarea";

export function ClaimForm() {
  const [claim, setClaim] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { getToken, isSignedIn } = useAuth();
  const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (clerkEnabled && !isSignedIn) {
        throw new Error("Sign in before starting an investigation.");
      }
      const token = clerkEnabled ? await getToken() : null;
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/api/investigations`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ claim }),
        }
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error ?? "Could not start this investigation.");
      }
      router.push(`/investigations/${result.id}`);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not reach the API."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="animate-in fade-in slide-in-from-bottom-3 duration-500">
      <Card className="border-border/80 bg-card/90 shadow-sm backdrop-blur-sm transition-all duration-200 focus-within:border-primary/50 focus-within:shadow-md">
        <CardContent className="p-5 sm:p-6">
          <form onSubmit={submit} className="space-y-4">
            <div className="flex items-center justify-between">
              <label
                htmlFor="claim"
                className="flex items-center gap-2 text-xs font-semibold tracking-wide text-foreground/90"
              >
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                What claim should we look into?
              </label>
              <span className="font-mono text-[10px] text-muted-foreground">
                {claim.length}/5000
              </span>
            </div>

            <Textarea
              id="claim"
              name="claim"
              value={claim}
              onChange={(event) => setClaim(event.target.value)}
              placeholder="Paste a link, social post, or write a factual claim to investigate…"
              rows={3}
              minLength={8}
              maxLength={5000}
              required
              className="min-h-[104px] resize-y border-input bg-background/80 text-sm leading-relaxed transition-colors focus-visible:ring-primary/30"
            />

            <div className="flex flex-col items-start justify-between gap-3 pt-1 sm:flex-row sm:items-center">
              <span
                className={`text-xs ${
                  error ? "font-medium text-destructive" : "text-muted-foreground"
                }`}
              >
                {error || "Start with a statement or source URL"}
              </span>
              <Button
                type="submit"
                disabled={busy}
                className="w-full gap-1.5 px-5 font-semibold shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.98] sm:w-auto"
              >
                {busy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Starting…
                  </>
                ) : (
                  <>
                    Start investigation
                    <ArrowUpRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <SignInPrompt />
    </div>
  );
}
