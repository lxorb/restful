"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Logo, { BreathLine } from "@/components/Logo";

type Device = "oura" | "garmin";

const field =
  "w-full rounded-2xl border border-[#23246B]/15 bg-white px-4 py-3.5 text-[15px] text-[#16173F] outline-none transition-shadow placeholder:text-[#16173F]/35 focus:border-[#2E2F8F]/40 focus:shadow-[0_0_0_4px_rgba(46,47,143,0.08)] dark:border-white/15 dark:bg-white/[0.06] dark:text-white dark:placeholder:text-white/35";

export default function ConnectPage() {
  const [device, setDevice] = useState<Device>("oura");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [oura, setOura] = useState<{ ru: string; magicLink: string; linkCode: string } | null>(null);
  const [garmin, setGarmin] = useState<{
    ru: string;
    slug: string;
    nights: number;
    nightsWithSpo2: number;
    linkCode: string;
    note?: string;
  } | null>(null);
  const router = useRouter();

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      if (device === "oura") {
        const r = await fetch("/api/connect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        });
        const j = await r.json();
        if (j.error) setError(j.error);
        else setOura(j);
      } else {
        const r = await fetch("/api/garmin-import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });
        const j = await r.json();
        if (j.error) setError(j.error);
        else setGarmin(j);
        setPassword("");
      }
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  function finish() {
    if (oura) {
      localStorage.setItem("restful-ru", oura.ru);
      localStorage.setItem("restful-source", "live");
    } else if (garmin) {
      localStorage.setItem("restful-gu", garmin.slug);
      localStorage.setItem("restful-source", "garmin");
    }
    router.push("/");
  }

  const done = oura ?? garmin;
  const linkCode = oura?.linkCode ?? garmin?.linkCode;

  return (
    <main className="min-h-dvh bg-[#EEF0FB] text-[#16173F] dark:bg-[#0B0B1E] dark:text-white">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 py-6">
        {/* night panel — the wave leaves the tile and becomes the breathing line */}
        <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-b from-[#34359B] to-[#1E1F5C] px-7 pb-8 pt-9 text-white shadow-[0_18px_50px_-18px_rgba(30,31,92,0.55)]">
          <BreathLine className="absolute inset-x-0 bottom-6 h-8 w-full text-white/15" />
          <Logo size={56} className="drop-shadow-sm" />
          <h1 className="mt-4 text-[26px] font-semibold leading-tight tracking-[-0.02em]">
            Someone should be
            <br />
            watching your nights.
          </h1>
          <p className="mt-2 max-w-[36ch] text-[14px] leading-relaxed text-white/65">
            Restful reads the sleep data your wearable already records — and texts you when it
            matters.
          </p>
        </section>

        {!done ? (
          <>
            {/* who */}
            <label className="mt-7 block">
              <span className="mb-2 block text-[13px] font-medium text-[#16173F]/55 dark:text-white/55">
                Who&apos;s sleeping?
              </span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your first name"
                autoComplete="given-name"
                className={field}
              />
            </label>

            {/* device cards */}
            <span className="mb-2 mt-6 block text-[13px] font-medium text-[#16173F]/55 dark:text-white/55">
              Your device
            </span>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { id: "oura", title: "Oura Ring", sub: "connects in one tap", glyph: "◍" },
                  { id: "garmin", title: "Garmin Watch", sub: "Venu 3 · Venu 2 Plus", glyph: "◔" },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  onClick={() => setDevice(d.id)}
                  aria-pressed={device === d.id}
                  className={`rounded-2xl border px-4 py-4 text-left transition-all ${
                    device === d.id
                      ? "border-[#2E2F8F] bg-white shadow-[0_8px_24px_-12px_rgba(46,47,143,0.45)] dark:bg-white/10"
                      : "border-[#23246B]/12 bg-white/60 hover:border-[#23246B]/25 dark:border-white/10 dark:bg-white/[0.04]"
                  }`}
                >
                  <span
                    className={`text-[22px] leading-none ${device === d.id ? "text-[#2E2F8F] dark:text-white" : "text-[#16173F]/30 dark:text-white/30"}`}
                  >
                    {d.glyph}
                  </span>
                  <span className="mt-2 block text-[15px] font-semibold">{d.title}</span>
                  <span className="block text-[12px] text-[#16173F]/45 dark:text-white/45">{d.sub}</span>
                </button>
              ))}
            </div>

            {/* device-specific */}
            {device === "garmin" && (
              <div className="mt-4 space-y-3">
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Garmin Connect email"
                  type="email"
                  autoComplete="email"
                  className={field}
                />
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Garmin Connect password"
                  type="password"
                  className={field}
                />
                <p className="px-1 text-[12px] leading-relaxed text-[#16173F]/45 dark:text-white/45">
                  Used once to import your last two weeks of nights, never stored. Needs all-night
                  Pulse Ox turned on.
                </p>
              </div>
            )}

            <button
              onClick={connect}
              disabled={busy || !name.trim() || (device === "garmin" && (!email.trim() || !password))}
              className="mt-7 w-full rounded-2xl bg-gradient-to-b from-[#34359B] to-[#26277B] py-4 text-[16px] font-semibold text-white shadow-[0_10px_28px_-10px_rgba(46,47,143,0.6)] transition-opacity disabled:opacity-35"
            >
              {busy
                ? device === "garmin"
                  ? "Importing your nights…"
                  : "Waking your watcher…"
                : "Start watching my nights"}
            </button>
            {error && (
              <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-[13px] text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {error}
              </p>
            )}
          </>
        ) : (
          <>
            <div className="mt-7 space-y-3">
              {oura ? (
                <a
                  href={oura.magicLink}
                  target="_blank"
                  className="block rounded-2xl border border-[#2E2F8F]/25 bg-white px-5 py-4 shadow-sm transition-transform active:scale-[0.99] dark:bg-white/[0.07]"
                >
                  <span className="text-[13px] font-semibold uppercase tracking-wide text-[#2E2F8F] dark:text-[#9B9CE8]">
                    Step 1 — required
                  </span>
                  <span className="mt-1 block text-[15px] font-medium">
                    Authorize your Oura account →
                  </span>
                  <span className="block text-[13px] text-[#16173F]/50 dark:text-white/50">
                    Tick every permission box — that&apos;s the data I watch.
                  </span>
                </a>
              ) : (
                <div className="rounded-2xl border border-[#2E2F8F]/25 bg-white px-5 py-4 shadow-sm dark:bg-white/[0.07]">
                  <span className="text-[13px] font-semibold uppercase tracking-wide text-[#2E2F8F] dark:text-[#9B9CE8]">
                    Imported
                  </span>
                  <span className="mt-1 block text-[15px] font-medium">
                    {garmin!.nights} nights from your Garmin
                    {garmin!.nightsWithSpo2 > 0 ? ` — ${garmin!.nightsWithSpo2} with overnight SpO2` : ""}
                  </span>
                  {garmin!.note && (
                    <span className="block text-[13px] text-amber-600 dark:text-amber-400">{garmin!.note}</span>
                  )}
                </div>
              )}

              <div className="rounded-2xl border border-[#34C759]/30 bg-[#34C759]/[0.07] px-5 py-4">
                <span className="text-[13px] font-semibold uppercase tracking-wide text-[#1E9E44] dark:text-[#5BD97E]">
                  Step 2 — get your mornings by text
                </span>
                <span className="mt-1 block text-[14px] leading-relaxed">
                  Message the Restful line and send{" "}
                  <code className="rounded-md bg-[#16173F]/8 px-1.5 py-0.5 font-mono text-[13px] dark:bg-white/15">
                    link {linkCode}
                  </code>{" "}
                  — after that, your mornings arrive on their own.
                </span>
              </div>
            </div>

            <button
              onClick={finish}
              className="mt-7 w-full rounded-2xl bg-gradient-to-b from-[#34359B] to-[#26277B] py-4 text-[16px] font-semibold text-white shadow-[0_10px_28px_-10px_rgba(46,47,143,0.6)]"
            >
              Done — show me my nights
            </button>
          </>
        )}

        <p className="mt-auto pt-8 text-center text-[12px] text-[#16173F]/35 dark:text-white/35">
          Screening, not diagnosis — Restful gets you to a doctor sooner, it never replaces one.
        </p>
      </div>
    </main>
  );
}
