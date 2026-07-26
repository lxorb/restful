"use client";

// The stage remote. Open this on a SECOND phone; each button makes the demo
// iPhone buzz with a real iMessage — no slash commands, no typing on stage.
import { useState } from "react";
import Logo from "@/components/Logo";
import { BackGlyph } from "@/components/Glyphs";

const KEY = process.env.NEXT_PUBLIC_PUSH_KEY ?? "";

const CUES: {
  id: string;
  label: string;
  sub: string;
  day: number;
  graph: boolean;
}[] = [
  { id: "tip", label: "Good night + tip", sub: "night 3 — “heart settled at 1 AM, eat earlier”", day: 3, graph: false },
  { id: "watch", label: "Watching", sub: "night 9 — “a few dips, keeping an eye on it”", day: 9, graph: false },
  { id: "esc", label: "The escalation", sub: "night 13 — 4 texts, ends with the question", day: 13, graph: false },
  { id: "follow", label: "Follow-up", sub: "night 14", day: 14, graph: false },
  { id: "graph", label: "Graph picture", sub: "sends only the night chart", day: 13, graph: true },
];

export default function DemoRemote() {
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<Record<string, string>>({});

  async function fire(cue: (typeof CUES)[number]) {
    setBusy(cue.id);
    setStatus((s) => ({ ...s, [cue.id]: "sending…" }));
    try {
      const r = await fetch(
        `/api/push?day=${cue.day}&channel=imsg${cue.graph ? "&graph=1" : ""}&key=${encodeURIComponent(KEY)}`
      );
      const j = await r.json();
      setStatus((s) => ({
        ...s,
        [cue.id]: j.delivered ? `delivered ✓${cue.graph ? " + graph" : ""}` : (j.error ?? "failed"),
      }));
    } catch (e) {
      setStatus((s) => ({ ...s, [cue.id]: (e as Error).message }));
    }
    setBusy(null);
  }

  return (
    <main className="min-h-dvh bg-[#0B0B1E] text-white">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 py-8">
        <header className="flex items-center gap-3"><a href="/" className="-ml-2 p-2 text-white/45" aria-label="Back"><BackGlyph /></a>
          <Logo size={40} />
          <div>
            <h1 className="text-[18px] font-semibold leading-tight">Stage remote</h1>
            <p className="text-[13px] text-white/50">
              real iMessages → demo phone
            </p>
          </div>
        </header>

        <div className="mt-7 space-y-3">
          {CUES.map((cue) => (
            <button
              key={cue.id}
              onClick={() => fire(cue)}
              disabled={busy !== null}
              className="w-full rounded-2xl border border-white/12 bg-white/[0.05] px-5 py-4 text-left transition-colors active:bg-white/[0.12] disabled:opacity-50"
            >
              <span className="flex items-center justify-between">
                <span className="text-[16px] font-semibold">{cue.label}</span>
                <span className="text-[13px] text-[#5BD97E]">{cue.graph ? "graph 📈" : "texts"}</span>
              </span>
              <span className="mt-0.5 block text-[13px] text-white/45">{cue.sub}</span>
              {status[cue.id] && (
                <span
                  className={`mt-2 block text-[13px] ${
                    status[cue.id].startsWith("delivered") ? "text-[#5BD97E]" : "text-amber-300"
                  }`}
                >
                  {busy === cue.id ? "sending…" : status[cue.id]}
                </span>
              )}
            </button>
          ))}
        </div>

        <p className="mt-auto pt-8 text-center text-[12px] leading-relaxed text-white/35">
          escalation → talk → follow-up
          <br />
          locked? demo phone texts +1 415 579 6445 once
        </p>
      </div>
    </main>
  );
}
