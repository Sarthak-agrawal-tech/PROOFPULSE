"use client";

import { Suspense } from "react";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";
import { Button } from "./ui/button";
import { ThemeToggle } from "./theme-toggle";

const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export function AuthControls() {
  return (
    <div className="flex items-center gap-2.5">
      <ThemeToggle />
      {!clerkEnabled ? (
        <span className="hidden font-mono text-[11px] tracking-wider text-muted-foreground sm:inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          EVIDENCE, MADE INSPECTABLE
        </span>
      ) : (
        <div className="flex items-center gap-2">
          <Suspense
            fallback={
              <span className="font-mono text-[11px] text-muted-foreground">
                Loading…
              </span>
            }
          >
            <Show when="signed-out">
              <SignInButton mode="modal">
                <Button
                  variant="outline"
                  size="sm"
                  className="transition-all duration-150 active:scale-[0.98]"
                >
                  Sign in
                </Button>
              </SignInButton>
              <SignUpButton mode="modal">
                <Button
                  size="sm"
                  className="transition-all duration-150 active:scale-[0.98]"
                >
                  Get started
                </Button>
              </SignUpButton>
            </Show>
            <Show when="signed-in">
              <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
                Signed in
              </span>
              <UserButton />
            </Show>
          </Suspense>
        </div>
      )}
    </div>
  );
}

export function SignInPrompt() {
  if (!clerkEnabled) return null;
  return (
    <p className="mt-3 px-0.5 text-xs text-muted-foreground">
      <Suspense fallback={null}>
        <Show when="signed-out">
          Sign in to start an investigation or contribute a source.{" "}
          <SignInButton mode="modal">
            <button
              type="button"
              className="text-button font-medium text-primary hover:opacity-80"
            >
              Sign in
            </button>
          </SignInButton>
          .
        </Show>
        <Show when="signed-in">
          You are signed in and can contribute sources or review submissions you
          own.
        </Show>
      </Suspense>
    </p>
  );
}
