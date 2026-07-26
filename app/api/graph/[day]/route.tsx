// The night graph as a PNG — what Restful attaches to its iMessage. Rendered
// with next/og (satori): brand night panel, per-night desat bars, key stats.
import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { getHistory } from "@/lib/nights";

export const maxDuration = 60;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ day: string }> }
) {
  const day = Math.max(1, Math.min(14, Number((await params).day) || 13));
  const history = await getHistory(day);
  const latest = history[history.length - 1];
  const maxEvents = Math.max(...history.map((f) => f.desatEvents), 1);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "linear-gradient(180deg, #34359B 0%, #1E1F5C 100%)",
          color: "white",
          padding: 48,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: "rgba(255,255,255,0.14)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 26,
            }}
          >
            ☾
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 28, fontWeight: 700 }}>{`Your last ${history.length} nights`}</div>
            <div style={{ display: "flex", fontSize: 17, color: "rgba(255,255,255,0.6)" }}>
              oxygen dips per night · Restful
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            gap: 10,
            flexGrow: 1,
            marginTop: 36,
            marginBottom: 10,
          }}
        >
          {history.map((f) => {
            const flagged = f.eventsPerHour >= 3;
            const h = Math.max(8, (f.desatEvents / maxEvents) * 240);
            return (
              <div
                key={f.date}
                style={{ display: "flex", flexDirection: "column", alignItems: "center", flexGrow: 1, gap: 8 }}
              >
                {flagged && (
                  <div style={{ display: "flex", fontSize: 18, fontWeight: 700, color: "#FF7A6B" }}>{f.desatEvents}</div>
                )}
                <div
                  style={{
                    width: "100%",
                    height: h,
                    borderRadius: 7,
                    background: flagged ? "#FF7A6B" : "rgba(255,255,255,0.32)",
                  }}
                />
                <div style={{ display: "flex", fontSize: 14, color: "rgba(255,255,255,0.5)" }}>{f.date.slice(8)}</div>
              </div>
            );
          })}
        </div>

        <div style={{ display: "flex", gap: 40, marginTop: 20, paddingTop: 24, borderTop: "1px solid rgba(255,255,255,0.18)" }}>
          {[
            { v: `${latest.desatEvents}`, l: "dips last night" },
            { v: `${latest.minSpo2}%`, l: "lowest oxygen" },
            {
              v: latest.worstWindow ? latest.worstWindow.startClock : "—",
              l: "worst hour starts",
            },
          ].map((s) => (
            <div key={s.l} style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: 34, fontWeight: 700 }}>{s.v}</div>
              <div style={{ display: "flex", fontSize: 16, color: "rgba(255,255,255,0.55)" }}>{s.l}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 900, height: 560 }
  );
}
