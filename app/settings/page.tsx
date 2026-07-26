"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Logo from "@/components/Logo";
import { BackGlyph } from "@/components/Glyphs";

const row =
  "flex w-full items-center justify-between rounded-2xl bg-white px-5 py-4 text-left text-[15px] shadow-[0_2px_10px_-4px_rgba(30,31,92,0.15)] dark:bg-white/[0.07] dark:shadow-none";
const label = "mb-2 mt-7 block px-1 text-[12px] font-semibold uppercase tracking-wide text-[#16173F]/40 dark:text-white/40";

export default function Settings() {
  const [ru, setRu] = useState<string | null>(null);
  const [gu, setGu] = useState<string | null>(null);
  const [source, setSource] = useState<string>("demo");
  const router = useRouter();

  useEffect(() => {
    setRu(localStorage.getItem("restful-ru"));
    setGu(localStorage.getItem("restful-gu"));
    setSource(localStorage.getItem("restful-source") ?? "demo");
  }, []);

  const connected = ru ? "Oura Ring" : gu ? "Garmin Watch" : null;
  const linkCode = (ru ?? gu ?? "").slice(0, 8);

  function setSrc(s: string) {
    localStorage.setItem("restful-source", s);
    setSource(s);
  }

  function disconnect() {
    ["restful-ru", "restful-gu", "restful-source"].forEach((k) => localStorage.removeItem(k));
    setRu(null);
    setGu(null);
    setSource("demo");
  }

  function resetChat() {
    localStorage.removeItem("restful-v1");
    router.push("/");
  }

  return (
    <main className="min-h-dvh bg-[#EEF0FB] text-[#16173F] dark:bg-[#0B0B1E] dark:text-white">
      <div className="mx-auto max-w-md px-5 pb-14 pt-3">
        <header className="grid grid-cols-3 items-center">
          <a href="/" className="justify-self-start p-2 text-[#16173F]/45 dark:text-white/45" aria-label="Back">
            <BackGlyph />
          </a>
          <span className="justify-self-center text-[15px] font-semibold">Settings</span>
        </header>

        <span className={label}>Device</span>
        {connected ? (
          <div className="space-y-2.5">
            <div className={row}>
              <span>{connected}</span>
              <span className="text-[13px] font-medium text-[#1E9E44] dark:text-[#5BD97E]">Connected</span>
            </div>
            <button onClick={disconnect} className={`${row} text-red-600 dark:text-red-400`}>
              Disconnect
            </button>
          </div>
        ) : (
          <a href="/connect" className={row}>
            <span>Connect a device</span>
            <span className="text-[#16173F]/30 dark:text-white/30">→</span>
          </a>
        )}

        <span className={label}>Nights</span>
        <div className="space-y-2.5">
          <button onClick={() => setSrc(ru ? "live" : gu ? "garmin" : "demo")} className={row} disabled={!connected}>
            <span>My device</span>
            {source !== "demo" && <Check />}
          </button>
          <button onClick={() => setSrc("demo")} className={row}>
            <span>Demo timeline</span>
            {source === "demo" && <Check />}
          </button>
        </div>

        <span className={label}>Mornings</span>
        <div className="space-y-2.5">
          <div className={row}>
            <span>Daily report</span>
            <span className="text-[13px] text-[#16173F]/45 dark:text-white/45">7:00 AM</span>
          </div>
          {connected && (
            <div className={`${row} flex-col items-start gap-1`}>
              <span>Get it by text</span>
              <span className="text-[13px] leading-relaxed text-[#16173F]/45 dark:text-white/45">
                Message the Restful line:{" "}
                <code className="rounded bg-[#16173F]/8 px-1.5 py-0.5 font-mono text-[12px] dark:bg-white/15">
                  link {linkCode}
                </code>
              </span>
            </div>
          )}
        </div>

        <span className={label}>Conversation</span>
        <button onClick={resetChat} className={row}>
          <span>Clear history</span>
        </button>

        <div className="mt-10 flex flex-col items-center gap-1.5">
          <Logo size={34} />
          <span className="text-[12px] text-[#16173F]/35 dark:text-white/35">
            Restful 1.0 · screening, not diagnosis
          </span>
        </div>
      </div>
    </main>
  );
}

function Check() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-label="selected" className="text-[#2E2F8F] dark:text-[#9B9CE8]">
      <path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
