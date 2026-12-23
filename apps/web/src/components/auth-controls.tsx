"use client";
import { SignedIn, SignedOut, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";

const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export function AuthControls() {
  if (!clerkEnabled) return <span className="status">● Evidence, made inspectable</span>;
  return <div className="auth-controls"><SignedOut><SignInButton mode="modal"><button className="button-quiet">Sign in</button></SignInButton><SignUpButton mode="modal"><button>Get started</button></SignUpButton></SignedOut><SignedIn><span className="status">Signed in</span><UserButton /></SignedIn></div>;
}

export function SignInPrompt() {
  if (!clerkEnabled) return null;
  return <p className="auth-prompt">Sign in to start an investigation or contribute a source. <SignInButton mode="modal"><button className="text-button">Sign in</button></SignInButton>.</p>;
}
