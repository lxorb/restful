"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Logo from "@/components/Logo";
import { TrendsGlyph, GearGlyph } from "@/components/Glyphs";

type Msg =
  | { kind: "chip"; text: string; id: string }
  | { kind: "img"; src: string; id: string }
  | { kind: "msg"; role: "user" | "assistant"; content: string; id: string };

interface Store {
  day: number;
  items: Msg[];
}

const KEY = "restful-v1";
const uid = () => Math.random().toString(36).slice(2);

function linkify(text: string) {
  const md = text.split(/(\[[^\]]+\]\(https?:[^)\s]+\))/g);
  if (md.length > 1) {
    return md.map((p, i) => {
      const m = p.match(/^\[([^\]]+)\]\((https?:[^)\s]+)\)$/);
      return m ? (
        <a key={i} href={m[2]} className="font-medium underline" target="_blank">
          {m[1]}
        </a>
      ) : (
        <span key={i}>{p}</span>
      );
    });
  }
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((p, i) =>
    /^https?:\/\//.test(p) ? (
      <a key={i} href={p.replace(/[).,]$/, "")} className="underline break-all" target="_blank">
        {p.replace(/[).,]$/, "")}
      </a>
    ) : (
      <span key={i}>{p}</span>
    )
  );
}

export default function Chat() {
  const [store, setStore] = useState<Store>({ day: 0, items: [] });
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState<"demo" | "live" | "garmin">("demo");
  const [ru, setRu] = useState<string | null>(null);
  const [gu, setGu] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  useEffect(() => {
    setRu(localStorage.getItem("restful-ru"));
    setGu(localStorage.getItem("restful-gu"));
    const s = localStorage.getItem("restful-source");
    if (s === "live" || s === "garmin") setSource(s);
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        setStore(JSON.parse(raw));
        loaded.current = true;
        return;
      }
    } catch {}
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (loaded.current) localStorage.setItem(KEY, JSON.stringify(store));
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [store]);

  const append = useCallback((...msgs: Msg[]) => {
    setStore((s) => ({ ...s, items: [...s.items, ...msgs] }));
  }, []);

  const advanceDay = useCallback(
    async (target?: number) => {
      if (busy) return;
      const next = target ?? Math.min(14, store.day + 1);
      if (source === "demo" && next <= store.day && target === undefined) return;
      setBusy(true);
      setStore((s) => ({ ...s, day: next }));
      setTyping(true);
      try {
        const qs =
          source === "live"
            ? `source=live${ru ? `&ru=${ru}` : ""}`
            : source === "garmin"
              ? `source=garmin&gu=${gu ?? ""}`
              : `day=${next}`;
        const r = await fetch(`/api/morning?${qs}`);
        const j = await r.json();
        setTyping(false);
        if (j.error) {
          append({ kind: "chip", text: j.error, id: uid() });
        } else {
          const d = new Date(`${j.date}T12:00:00`);
          const bubbles = ((j.texts as string[] | undefined) ?? [j.text]).map(
            (t: string) => ({ kind: "msg", role: "assistant", content: t, id: uid() }) as Msg
          );
          append(
            {
              kind: "chip",
              text: d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }),
              id: uid(),
            },
            ...bubbles
          );
        }
      } catch (e) {
        setTyping(false);
        append({ kind: "chip", text: (e as Error).message, id: uid() });
      }
      setBusy(false);
    },
    [busy, store.day, append, source, ru, gu]
  );

  // first visit: the first morning arrives on its own
  useEffect(() => {
    if (loaded.current && store.day === 0 && store.items.length === 0) {
      const t = setTimeout(() => advanceDay(1), 600);
      return () => clearTimeout(t);
    }
  }, [store, advanceDay]);

  async function send() {
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    append({ kind: "msg", role: "user", content: text, id: uid() });
    setBusy(true);
    setTyping(true);
    try {
      const messages = [...store.items, { kind: "msg", role: "user", content: text }]
        .filter((m): m is Extract<Msg, { kind: "msg" }> => m.kind === "msg")
        .map((m) => ({ role: m.role, content: m.content }));
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          day: Math.max(1, store.day),
          source,
          ru: ru ?? undefined,
          gu: gu ?? undefined,
          messages,
        }),
      });
      const j = await r.json();
      setTyping(false);
      if (j.error) append({ kind: "chip", text: j.error, id: uid() });
      else {
        if (j.graphUrl) append({ kind: "img", src: j.graphUrl, id: uid() });
        append({ kind: "msg", role: "assistant", content: j.text, id: uid() });
      }
    } catch (e) {
      setTyping(false);
      append({ kind: "chip", text: (e as Error).message, id: uid() });
    }
    setBusy(false);
  }

  return (
    <div className="flex h-dvh flex-col bg-[#EEF0FB] text-[#16173F] dark:bg-[#0B0B1E] dark:text-white">
      {/* top bar */}
      <header className="grid grid-cols-3 items-center px-4 pb-2 pt-3">
        <a href="/trends" className="justify-self-start p-2 text-[#16173F]/45 dark:text-white/45" aria-label="Trends">
          <TrendsGlyph />
        </a>
        <div className="flex flex-col items-center">
          <Logo size={40} className="shadow-sm" />
          <span className="mt-1 text-[12px] font-semibold tracking-[-0.01em]">Restful</span>
        </div>
        <a href="/settings" className="justify-self-end p-2 text-[#16173F]/45 dark:text-white/45" aria-label="Settings">
          <GearGlyph />
        </a>
      </header>

      {/* demo timeline control */}
      {source === "demo" && (
        <div className="pointer-events-none absolute right-3 top-[84px] z-10">
          <button
            onClick={() => advanceDay()}
            disabled={busy || store.day >= 14}
            className="pointer-events-auto rounded-full bg-white/70 px-3 py-1.5 text-[12px] font-medium tabular-nums text-[#16173F]/70 shadow-sm backdrop-blur disabled:opacity-30 dark:bg-white/10 dark:text-white/70"
          >
            {store.day === 0 ? "▸" : `${store.day}/14 ▸`}
          </button>
        </div>
      )}
      {source !== "demo" && (
        <div className="pointer-events-none absolute right-3 top-[84px] z-10">
          <button
            onClick={() => advanceDay()}
            disabled={busy}
            className="pointer-events-auto rounded-full bg-white/70 px-3 py-1.5 text-[12px] font-medium text-[#16173F]/70 shadow-sm backdrop-blur disabled:opacity-30 dark:bg-white/10 dark:text-white/70"
          >
            morning ▸
          </button>
        </div>
      )}

      {/* messages */}
      <div className="flex-1 space-y-1.5 overflow-y-auto px-4 py-3">
        {store.items.map((m) =>
          m.kind === "chip" ? (
            <div key={m.id} className="py-2 text-center text-[11px] font-medium text-[#16173F]/35 dark:text-white/35">
              {m.text}
            </div>
          ) : m.kind === "img" ? (
            <div key={m.id} className="flex justify-start">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={m.src}
                alt="Night graph"
                className="max-w-[80%] rounded-[20px] shadow-[0_2px_10px_-4px_rgba(30,31,92,0.25)]"
              />
            </div>
          ) : (
            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] whitespace-pre-wrap rounded-[20px] px-4 py-2.5 text-[15px] leading-snug ${
                  m.role === "user"
                    ? "bg-gradient-to-b from-[#34359B] to-[#26277B] text-white"
                    : "bg-white text-[#16173F] shadow-[0_2px_10px_-4px_rgba(30,31,92,0.18)] dark:bg-white/[0.08] dark:text-white dark:shadow-none"
                }`}
              >
                {linkify(m.content)}
              </div>
            </div>
          )
        )}
        {typing && (
          <div className="flex justify-start">
            <div className="rounded-[20px] bg-white px-4 py-3 shadow-[0_2px_10px_-4px_rgba(30,31,92,0.18)] dark:bg-white/[0.08] dark:shadow-none">
              <span className="typing-dots inline-flex gap-1">
                <i /><i /><i />
              </span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* input */}
      <div className="flex items-end gap-2 px-3 pb-4 pt-1">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="Message"
          className="min-h-11 flex-1 rounded-full border-0 bg-white px-4 text-[15px] text-[#16173F] shadow-[0_2px_10px_-4px_rgba(30,31,92,0.18)] outline-none placeholder:text-[#16173F]/30 dark:bg-white/[0.08] dark:text-white dark:shadow-none dark:placeholder:text-white/30"
        />
        <button
          onClick={send}
          disabled={!draft.trim() || busy}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-b from-[#34359B] to-[#26277B] text-white transition-opacity disabled:opacity-0"
          aria-label="Send"
        >
          ↑
        </button>
      </div>
    </div>
  );
}
