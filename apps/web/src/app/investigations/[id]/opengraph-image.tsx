import { ImageResponse } from "next/og";

export const alt = "PROOFPULSE public investigation";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
  let claim = "Inspect claims, sources, and how evidence changes over time.";
  try {
    const response = await fetch(`${apiUrl}/api/investigations/${encodeURIComponent(id)}`, { next: { revalidate: 60 } });
    if (response.ok) {
      const investigation = await response.json() as { claim?: unknown };
      if (typeof investigation.claim === "string") claim = investigation.claim;
    }
  } catch {
    // Keep the share card usable when the API is temporarily unreachable.
  }

  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#ffffff", color: "#171717", fontFamily: "Arial, Helvetica, sans-serif", border: "1px solid #d8dadd" }}>
      <div style={{ display: "flex", alignItems: "center", fontSize: 28, fontWeight: 700, letterSpacing: 2 }}>PROOF<span style={{ color: "#ff4f00" }}>PULSE</span></div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ display: "flex", color: "#ff4f00", fontSize: 20, letterSpacing: 4 }}>PUBLIC INVESTIGATION</div>
        <div style={{ display: "flex", fontSize: 52, lineHeight: 1.2, fontWeight: 700, overflow: "hidden" }}>{claim.length > 150 ? `${claim.slice(0, 147)}…` : claim}</div>
      </div>
      <div style={{ display: "flex", color: "#5f6368", fontSize: 22 }}>Evidence should travel as fast as misinformation.</div>
    </div>,
    size,
  );
}
