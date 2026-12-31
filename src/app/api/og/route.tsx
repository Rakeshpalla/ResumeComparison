import { ImageResponse } from "next/og";

export const runtime = "edge";

const SITE_NAME = "HireSignal";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = searchParams.get("title") || SITE_NAME;
  const subtitle = searchParams.get("subtitle") || "Compare 2–500 resumes · Structured scoring";

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          background: "#F7F2E9",
          color: "#0E3B32",
          padding: 72,
          borderBottom: "28px solid #0E3B32"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 40, fontWeight: 700 }}>
          <svg width="64" height="64" viewBox="0 0 30 30">
            <rect width="30" height="30" rx="8" fill="#0E3B32" />
            <rect x="7" y="7" width="16" height="4.5" rx="2" fill="#FFE27A" />
            <rect x="7" y="13.5" width="12" height="3" rx="1.5" fill="#DCEFE6" />
            <rect x="7" y="19" width="8" height="3" rx="1.5" fill="#F2664B" />
          </svg>
          {SITE_NAME}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 700, lineHeight: 1.08, letterSpacing: -2 }}>{title}</div>
          {subtitle ? <div style={{ display: "flex", fontSize: 32, marginTop: 24, color: "#55645F" }}>{subtitle}</div> : null}
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    }
  );
}
