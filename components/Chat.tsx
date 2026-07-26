"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Msg =
  | { kind: "chip"; text: string; id: string }
  | { kind: "msg"; role: "user" | "assistant"; content: string; id: string };

interface Store {
  day: number;
  items: Msg[];
}

const KEY = "restful-v1";
const uid = () => Math.random().toString(36).slice(2);

function linkify(text: string) {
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
          append({ kind: "chip", text: `⚠ ${j.error}`, id: uid() });
        } else {
          const d = new Date(`${j.date}T12:00:00`);
          append(
            {
              kind: "chip",
              text: `${d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · morning`,
              id: uid(),
            },
            { kind: "msg", role: "assistant", content: j.text, id: uid() }
          );
        }
      } catch (e) {
        setTyping(false);
        append({ kind: "chip", text: `⚠ ${(e as Error).message}`, id: uid() });
      }
      setBusy(false);
    },
    [busy, store.day, append, source, ru, gu]
  );

  // first visit: night 1 arrives on its own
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
      append(
        j.error
          ? { kind: "chip", text: `⚠ ${j.error}`, id: uid() }
          : { kind: "msg", role: "assistant", content: j.text, id: uid() }
      );
    } catch (e) {
      setTyping(false);
      append({ kind: "chip", text: `⚠ ${(e as Error).message}`, id: uid() });
    }
    setBusy(false);
  }

  function reset() {
    localStorage.removeItem(KEY);
    setStore({ day: 0, items: [] });
  }

  const lastUserIdx = [...store.items].reverse().findIndex((m) => m.kind === "msg" && m.role === "user");

  return (
    <div className="flex h-dvh flex-col bg-white text-black dark:bg-black dark:text-white">
      {/* header */}
      <header className="flex flex-col items-center border-b border-black/10 pb-2 pt-3 dark:border-white/15">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-b from-teal-400 to-teal-600 text-lg font-semibold text-white shadow-sm">
          SB
        </div>
        <div className="mt-1 text-[13px] font-medium">Restful</div>
        <div className="text-[11px] text-black/40 dark:text-white/40">
          watching over your nights ·{" "}
          <a href="/connect" className="underline">
            connect your device
          </a>
        </div>
      </header>

      {/* demo control */}
      <div className="pointer-events-none absolute right-3 top-3 z-10 flex items-center gap-1">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-black/5 px-3 py-1.5 text-[12px] backdrop-blur dark:bg-white/10">
          {(ru || gu) && (
            <button
              onClick={() => {
                const personal = ru ? "live" : "garmin";
                const next = source === "demo" ? personal : "demo";
                setSource(next as typeof source);
                localStorage.setItem("restful-source", next);
              }}
              className="rounded-full bg-black/10 px-2 py-0.5 font-medium dark:bg-white/15"
              title="Switch between the demo timeline and your real device"
            >
              {source === "live" ? "my ring" : source === "garmin" ? "my watch" : "demo"}
            </button>
          )}
          <span className="tabular-nums">
            {source !== "demo" ? "live" : store.day === 0 ? "—" : `Night ${store.day} / 14`}
          </span>
          <button
            onClick={() => advanceDay()}
            disabled={busy || (source === "demo" && store.day >= 14)}
            className="rounded-full bg-black/10 px-2 py-0.5 font-medium disabled:opacity-30 dark:bg-white/15"
            title="Get the morning report"
          >
            {source !== "demo" ? "morning ▸" : "wake up ▸"}
          </button>
          <button onClick={reset} className="opacity-40 hover:opacity-80" title="Reset demo">
            ↺
          </button>
        </div>
      </div>

      {/* messages */}
      <div className="flex-1 space-y-1 overflow-y-auto px-4 py-3">
        {store.items.map((m, i) =>
          m.kind === "chip" ? (
            <div key={m.id} className="py-2 text-center text-[11px] font-medium text-black/40 dark:text-white/40">
              {m.text}
            </div>
          ) : (
            <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[78%] whitespace-pre-wrap rounded-[18px] px-3.5 py-2 text-[15px] leading-snug ${
                  m.role === "user"
                    ? "bg-[#0A84FF] text-white"
                    : "bg-[#E9E9EB] text-black dark:bg-[#26252A] dark:text-white"
                }`}
              >
                {linkify(m.content)}
              </div>
            </div>
          )
        )}
        {typing && (
          <div className="flex justify-start">
            <div className="rounded-[18px] bg-[#E9E9EB] px-4 py-3 dark:bg-[#26252A]">
              <span className="typing-dots inline-flex gap-1">
                <i /><i /><i />
              </span>
            </div>
          </div>
        )}
        {!typing && lastUserIdx === 0 && store.items.at(-1)?.kind === "msg" && (
          <div className="pr-1 text-right text-[11px] text-black/35 dark:text-white/35">Delivered</div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* input */}
      <div className="flex items-end gap-2 border-t border-black/10 px-3 py-2 dark:border-white/15">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="iMessage"
          className="min-h-9 flex-1 rounded-full border border-black/15 bg-transparent px-4 text-[15px] outline-none placeholder:text-black/30 dark:border-white/20 dark:placeholder:text-white/30"
        />
        <button
          onClick={send}
          disabled={!draft.trim() || busy}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0A84FF] text-white transition-opacity disabled:opacity-0"
          aria-label="Send"
        >
          ↑
        </button>
      </div>
    </div>
  );
}
