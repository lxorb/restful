"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Device = "oura" | "garmin";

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

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 px-6 py-10 dark:bg-black dark:text-white">
      <div>
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-b from-teal-400 to-teal-600 text-xl font-semibold text-white">
          R
        </div>
        <h1 className="text-center text-2xl font-semibold">Connect your device</h1>
        <p className="mt-1 text-center text-sm text-black/50 dark:text-white/50">
          Restful watches your real nights. One minute, any device below.
        </p>
      </div>

      {!done ? (
        <>
          <div className="flex rounded-xl border border-black/15 p-1 dark:border-white/20">
            {(["oura", "garmin"] as Device[]).map((d) => (
              <button
                key={d}
                onClick={() => setDevice(d)}
                className={`flex-1 rounded-lg py-2 text-sm font-medium capitalize ${
                  device === d ? "bg-teal-600 text-white" : "opacity-60"
                }`}
              >
                {d === "oura" ? "Oura Ring" : "Garmin Watch"}
              </button>
            ))}
          </div>

          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your first name"
            className="rounded-xl border border-black/15 bg-transparent px-4 py-3 outline-none dark:border-white/20"
          />

          {device === "garmin" && (
            <>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Garmin Connect email"
                type="email"
                className="rounded-xl border border-black/15 bg-transparent px-4 py-3 outline-none dark:border-white/20"
              />
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Garmin Connect password"
                type="password"
                className="rounded-xl border border-black/15 bg-transparent px-4 py-3 outline-none dark:border-white/20"
              />
              <p className="text-xs text-black/45 dark:text-white/45">
                Works with Venu 3, Venu 2 Plus, and any Garmin that records Pulse Ox at night. Your
                password is used once to import your last two weeks of nights and is never stored.
              </p>
            </>
          )}

          <button
            onClick={connect}
            disabled={busy || !name.trim() || (device === "garmin" && (!email.trim() || !password))}
            className="rounded-xl bg-teal-600 py-3 font-medium text-white disabled:opacity-40"
          >
            {busy
              ? device === "garmin"
                ? "Importing your nights… (~30s)"
                : "Setting you up…"
              : device === "garmin"
                ? "Import my nights"
                : "Create my watcher"}
          </button>
          {error && <p className="text-sm text-red-500">{error}</p>}
        </>
      ) : (
        <>
          {oura ? (
            <ol className="space-y-3 text-[15px]">
              <li>
                <span className="font-semibold">1.</span> Authorize your Oura account (tick{" "}
                <span className="font-semibold">every</span> box):{" "}
                <a href={oura.magicLink} target="_blank" className="break-all text-teal-600 underline">
                  open the secure link
                </a>
              </li>
              <li>
                <span className="font-semibold">2.</span> Optional — mornings by text: message{" "}
                <a href="https://t.me/still_breathing28_bot" target="_blank" className="text-teal-600 underline">
                  the Restful bot
                </a>{" "}
                and send <code className="rounded bg-black/10 px-1 dark:bg-white/15">/link {oura.linkCode}</code>
              </li>
            </ol>
          ) : (
            <div className="space-y-3 text-[15px]">
              <p>
                Imported <span className="font-semibold">{garmin!.nights} nights</span> from your
                Garmin{garmin!.nightsWithSpo2 > 0 ? ` (${garmin!.nightsWithSpo2} with overnight SpO2)` : ""}.
              </p>
              {garmin!.note && <p className="text-amber-600 dark:text-amber-400">{garmin!.note}</p>}
              <p>
                Optional — mornings by text: message{" "}
                <a href="https://t.me/still_breathing28_bot" target="_blank" className="text-teal-600 underline">
                  the Restful bot
                </a>{" "}
                and send <code className="rounded bg-black/10 px-1 dark:bg-white/15">/link {garmin!.linkCode}</code>
              </p>
            </div>
          )}
          <button onClick={finish} className="rounded-xl bg-teal-600 py-3 font-medium text-white">
            Done — take me to my nights
          </button>
        </>
      )}
    </main>
  );
}
