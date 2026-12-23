"use client";
import { Suspense } from "react";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";

const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export function AuthControls() {
  if (!clerkEnabled) return <span className="status">● Evidence, made inspectable</span>;
  return <div className="auth-controls"><Suspense fallback={<span className="status">Loading account…</span>}><Show when="signed-out"><SignInButton mode="modal"><button className="button-quiet">Sign in</button></SignInButton><SignUpButton mode="modal"><button>Get started</button></SignUpButton></Show><Show when="signed-in"><span className="status">Signed in</span><UserButton /></Show></Suspense></div>;
}

export function SignInPrompt() {
  if (!clerkEnabled) return null;
  return <p className="auth-prompt"><Suspense fallback={null}><Show when="signed-out">Sign in to start an investigation or contribute a source. <SignInButton mode="modal"><button className="text-button">Sign in</button></SignInButton>.</Show><Show when="signed-in">You are signed in and can contribute sources or review submissions you own.</Show></Suspense></p>;
}
