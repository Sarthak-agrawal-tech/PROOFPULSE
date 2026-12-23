import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
export const metadata: Metadata = { title: "PROOFPULSE — Investigate the evidence", description: "Inspect claims, sources, and how evidence changes over time." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body><ClerkProvider>{children}</ClerkProvider></body></html>; }
