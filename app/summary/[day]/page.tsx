// The one-page doctor summary. Print-styled document, server-rendered.
import { getHistory, getRawNight } from "@/lib/nights";
import { doctorSummary } from "@/lib/agent";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const INK = "#16173F";
const MUTED = "#6B6D95";
const LINE = "#2E2F8F"; // single-series SpO2 line
const BAR = "#C7C9EE"; // neutral nights
const FLAG = "#E8604F"; // status: flagged nights (never color-alone; ▲ + label)

export default async function SummaryPage({
  params,
}: {
  params: Promise<{ day: string }>;
}) {
  const day = Math.max(1, Math.min(14, Number((await params).day) || 14));
  const history = await getHistory(day);
  const latest = history[history.length - 1];
  const narrative = await doctorSummary(history);

  // worst-hour SpO2 series from the latest night
  const raw = await getRawNight(day);
  const start = latest.worstWindow?.startMinute ?? 0;
  const spo2 = raw.spo2.slice(start, start + 60);
  const min = Math.min(...spo2, 88);
  const max = Math.max(...spo2, 99);
  const px = (v: number, i: number) =>
    `${(i / (spo2.length - 1)) * 640},${150 - ((v - min) / (max - min)) * 130}`;

  const maxEvents = Math.max(...history.map((f) => f.desatEvents), 1);

  return (
    <main className="relative min-h-screen bg-[#EEF0FB] py-8 font-[system-ui] print:bg-white print:py-0">
      <a
        href="/"
        aria-label="Back"
        className="absolute left-4 top-4 rounded-full bg-white px-3.5 py-2 text-[13px] font-medium text-[#16173F]/60 shadow-sm print:hidden"
      >
        ‹ Back
      </a>
      <div
        style={{ maxWidth: 760, margin: "0 auto", padding: "44px 32px", color: INK }}
        className="rounded-3xl bg-white shadow-[0_10px_40px_-18px_rgba(30,31,92,0.3)] print:rounded-none print:shadow-none"
      >
      <header style={{ borderBottom: "2px solid #2E2F8F", paddingBottom: 16 }}>
        <div style={{ fontSize: 13, color: MUTED, letterSpacing: 1, textTransform: "uppercase" }}>
          Wearable sleep screening summary — for clinical review
        </div>
        <h1 style={{ fontSize: 26, fontWeight: 700, margin: "6px 0 2px" }}>
          Nocturnal breathing disturbance pattern
        </h1>
        <div style={{ fontSize: 14, color: MUTED }}>
          {history.length} consecutive nights ending {latest.date} · consumer wearable, per-minute
          SpO2 / respiration / heart rate · prepared by Restful
        </div>
      </header>

      <section style={{ display: "flex", gap: 24, margin: "22px 0" }}>
        {[
          { label: "Events, last night", value: `${latest.desatEvents}` },
          { label: "Events / hour", value: `${latest.eventsPerHour}` },
          { label: "Min SpO2", value: `${latest.minSpo2}%` },
          {
            label: "Worst hour",
            value: latest.worstWindow
              ? `${latest.worstWindow.startClock}–${latest.worstWindow.endClock}`
              : "—",
          },
        ].map((s) => (
          <div key={s.label} style={{ flex: 1 }}>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{s.value}</div>
            <div style={{ fontSize: 12, color: MUTED }}>{s.label}</div>
          </div>
        ))}
      </section>

      <section style={{ fontSize: 15, lineHeight: 1.65, whiteSpace: "pre-wrap" }}>{narrative}</section>

      <section style={{ margin: "26px 0" }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
          SpO2, worst hour of {latest.date} ({latest.worstWindow?.startClock ?? "n/a"} –{" "}
          {latest.worstWindow?.endClock ?? ""})
        </h2>
        <svg viewBox="-34 -6 680 176" style={{ width: "100%", height: "auto" }} role="img"
          aria-label={`SpO2 during the worst hour, ranging ${min} to ${max} percent`}>
          {[90, 95].map((g) => (
            <g key={g}>
              <line x1={0} x2={640} y1={150 - ((g - min) / (max - min)) * 130}
                y2={150 - ((g - min) / (max - min)) * 130} stroke="#e2e8f0" strokeWidth={1} />
              <text x={-6} y={153 - ((g - min) / (max - min)) * 130} fontSize={10}
                fill={MUTED} textAnchor="end">{g}%</text>
            </g>
          ))}
          <polyline points={spo2.map(px).join(" ")} fill="none" stroke={LINE} strokeWidth={2} />
        </svg>
      </section>

      <section style={{ margin: "26px 0" }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
          Desaturation events per night (▲ = flagged, ≥3/hour)
        </h2>
        <svg viewBox="0 0 700 130" style={{ width: "100%", height: "auto" }} role="img"
          aria-label="Desaturation events per night across the observation period">
          {history.map((f, i) => {
            const flagged = f.eventsPerHour >= 3;
            const h = Math.max(3, (f.desatEvents / maxEvents) * 84);
            const x = 8 + i * (684 / history.length);
            const w = 684 / history.length - 6;
            return (
              <g key={f.date}>
                <title>{`${f.date}: ${f.desatEvents} events (${f.eventsPerHour}/h)`}</title>
                <rect x={x} y={100 - h} width={w} height={h} rx={3}
                  fill={flagged ? FLAG : BAR} />
                {flagged && (
                  <text x={x + w / 2} y={92 - h} fontSize={10} fill={FLAG} textAnchor="middle">
                    ▲{f.desatEvents}
                  </text>
                )}
                <text x={x + w / 2} y={114} fontSize={9} fill={MUTED} textAnchor="middle">
                  {f.date.slice(5)}
                </text>
              </g>
            );
          })}
        </svg>
      </section>

      <section style={{ margin: "26px 0" }}>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Flagged nights</h2>
        <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${INK}`, textAlign: "left" }}>
              {["Date", "Sleep", "Events", "Events/h", "Min SpO2", "Worst hour", "Arousals"].map((h) => (
                <th key={h} style={{ padding: "6px 8px", fontWeight: 600 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {history.filter((f) => f.eventsPerHour >= 3).map((f) => (
              <tr key={f.date} style={{ borderBottom: "1px solid #e2e8f0" }}>
                <td style={{ padding: "6px 8px" }}>{f.date}</td>
                <td style={{ padding: "6px 8px" }}>{f.sleepHours}h</td>
                <td style={{ padding: "6px 8px" }}>{f.desatEvents}</td>
                <td style={{ padding: "6px 8px" }}>{f.eventsPerHour}</td>
                <td style={{ padding: "6px 8px" }}>{f.minSpo2}%</td>
                <td style={{ padding: "6px 8px" }}>
                  {f.worstWindow ? `${f.worstWindow.startClock} (${f.worstWindow.events} ev)` : "—"}
                </td>
                <td style={{ padding: "6px 8px" }}>{f.arousals}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <footer style={{ marginTop: 30, paddingTop: 14, borderTop: "1px solid #e2e8f0", fontSize: 12, color: MUTED, lineHeight: 1.6 }}>
        Screening data from a consumer wearable — not a diagnostic study and not a diagnosis.
        Event detection: SpO2 ≤ 93.5% concurrent with respiration &lt; 10/min, per-minute
        resolution. Prepared to support a clinical conversation; polysomnography or a home sleep
        apnea test remains the appropriate diagnostic step.
      </footer>
      </div>
    </main>
  );
}
