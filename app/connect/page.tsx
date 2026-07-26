"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Logo from "@/components/Logo";
import { BackGlyph } from "@/components/Glyphs";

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
    <main className="relative min-h-dvh bg-[#EEF0FB] text-[#16173F] dark:bg-[#0B0B1E] dark:text-white">
      <a href="/" className="absolute left-3 top-4 z-10 p-2 text-[#16173F]/45 dark:text-white/45" aria-label="Back">
        <BackGlyph />
      </a>
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
        <div className="flex flex-col items-center gap-3">
          <Logo size={52} />
          <h1 className="text-[20px] font-semibold tracking-[-0.01em]">Connect your device</h1>
        </div>

        {!done ? (
          <>
            {/* who */}
            <label className="mt-8 block"><input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your first name"
                autoComplete="given-name"
                className={field}
              />
            </label>

            {/* device cards */}
            <div className="mt-3 grid grid-cols-2 gap-3">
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
                  Used once, never stored.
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
                  : "Connecting…"
                : "Connect"}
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
                    Authorize Oura →
                  </span>
                  <span className="block text-[13px] text-[#16173F]/50 dark:text-white/50">
                    Tick every permission box.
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
                  Step 2 — mornings by text
                </span>
                <span className="mt-1 block text-[14px] leading-relaxed">
                  Text the Restful line:{" "}
                  <code className="rounded-md bg-[#16173F]/8 px-1.5 py-0.5 font-mono text-[13px] dark:bg-white/15">
                    link {linkCode}
                  </code>{" "}
                 .
                </span>
              </div>
            </div>

            <button
              onClick={finish}
              className="mt-7 w-full rounded-2xl bg-gradient-to-b from-[#34359B] to-[#26277B] py-4 text-[16px] font-semibold text-white shadow-[0_10px_28px_-10px_rgba(46,47,143,0.6)]"
            >
              Done
            </button>
          </>
        )}
        
      </div>
    </main>
  );
}
