"use client";

import { useEffect, useState } from "react";
import { BackGlyph } from "@/components/Glyphs";
import type { NightFeatures } from "@/lib/analysis";

export default function Trends() {
  const [nights, setNights] = useState<NightFeatures[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const source = localStorage.getItem("restful-source") ?? "demo";
    const ru = localStorage.getItem("restful-ru");
    const gu = localStorage.getItem("restful-gu");
    const qs =
      source === "live"
        ? `source=live${ru ? `&ru=${ru}` : ""}`
        : source === "garmin"
          ? `source=garmin&gu=${gu ?? ""}`
          : `day=14`;
    fetch(`/api/nights?${qs}`)
      .then((r) => r.json())
      .then((j) => (j.error ? setError(j.error) : setNights(j.nights)))
      .catch((e) => setError(e.message));
  }, []);

  const maxEvents = Math.max(...(nights ?? []).map((n) => n.desatEvents), 1);
  const latest = nights?.[nights.length - 1];

  return (
    <main className="min-h-dvh bg-[#EEF0FB] text-[#16173F] dark:bg-[#0B0B1E] dark:text-white">
      <div className="mx-auto max-w-md px-5 pb-14 pt-3">
        <header className="grid grid-cols-3 items-center">
          <a href="/" className="justify-self-start p-2 text-[#16173F]/45 dark:text-white/45" aria-label="Back">
            <BackGlyph />
          </a>
          <span className="justify-self-center text-[15px] font-semibold">Trends</span>
        </header>

        {error && (
          <p className="mt-8 rounded-2xl bg-white px-5 py-4 text-[14px] text-[#16173F]/60 shadow-sm dark:bg-white/[0.07] dark:text-white/60">
            {error}
          </p>
        )}

        {!nights && !error && (
          <div className="mt-8 h-64 animate-pulse rounded-3xl bg-white/60 dark:bg-white/[0.05]" />
        )}

        {nights && latest && (
          <>
            {/* stat tiles */}
            <div className="mt-6 grid grid-cols-3 gap-2.5">
              {[
                { v: `${latest.desatEvents}`, l: "dips" },
                { v: `${latest.minSpo2}%`, l: "low O₂" },
                { v: `${latest.sleepHours}h`, l: "slept" },
              ].map((s) => (
                <div
                  key={s.l}
                  className="rounded-2xl bg-white px-4 py-3.5 shadow-[0_2px_10px_-4px_rgba(30,31,92,0.15)] dark:bg-white/[0.07] dark:shadow-none"
                >
                  <div className="text-[22px] font-bold tabular-nums tracking-[-0.02em]">{s.v}</div>
                  <div className="text-[12px] text-[#16173F]/45 dark:text-white/45">{s.l}</div>
                </div>
              ))}
            </div>

            {/* per-night bars */}
            <div className="mt-2.5 rounded-3xl bg-white p-5 shadow-[0_2px_10px_-4px_rgba(30,31,92,0.15)] dark:bg-white/[0.07] dark:shadow-none">
              <div className="flex h-40 items-end gap-1.5">
                {nights.map((n) => {
                  const flagged = n.eventsPerHour >= 3;
                  return (
                    <div key={n.date} className="flex flex-1 flex-col items-center gap-1.5">
                      {flagged && (
                        <span className="text-[10px] font-bold text-[#E8604F]">{n.desatEvents}</span>
                      )}
                      <div
                        title={`${n.date} · ${n.desatEvents} events`}
                        style={{ height: `${Math.max(4, (n.desatEvents / maxEvents) * 110)}px` }}
                        className={`w-full rounded-md ${flagged ? "bg-[#E8604F]" : "bg-[#C7C9EE] dark:bg-white/25"}`}
                      />
                      <span className="text-[9px] text-[#16173F]/35 dark:text-white/35">{n.date.slice(8)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 border-t border-[#16173F]/8 pt-2.5 text-[12px] text-[#16173F]/45 dark:border-white/10 dark:text-white/45">
                oxygen dips per night
              </div>
            </div>

            {/* night list */}
            <div className="mt-2.5 overflow-hidden rounded-3xl bg-white shadow-[0_2px_10px_-4px_rgba(30,31,92,0.15)] dark:bg-white/[0.07] dark:shadow-none">
              {[...nights].reverse().map((n, i) => (
                <div
                  key={n.date}
                  className={`flex items-center justify-between px-5 py-3 text-[14px] ${
                    i > 0 ? "border-t border-[#16173F]/6 dark:border-white/8" : ""
                  }`}
                >
                  <span className="tabular-nums text-[#16173F]/70 dark:text-white/70">{n.date}</span>
                  <span className="flex items-center gap-3 tabular-nums">
                    <span className="text-[#16173F]/40 dark:text-white/40">{n.sleepHours}h</span>
                    <span
                      className={
                        n.eventsPerHour >= 3 ? "font-semibold text-[#E8604F]" : "text-[#16173F]/40 dark:text-white/40"
                      }
                    >
                      {n.desatEvents}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
