// The agent's voice. All LLM calls go through here.
import { NightFeatures } from "./analysis";

const MODEL = process.env.LLM_MODEL ?? "gpt-5.5";

// doctor referral: channels watch for the marker and follow up with a map
export const REFERRAL_MARKER = "UCSF Sleep Disorders Center";
export const REFERRAL_APPLE_MAPS =
  "https://maps.apple.com/?q=UCSF+Sleep+Disorders+Center&address=2330+Post+St,+San+Francisco,+CA+94115&ll=37.7853,-122.4382";
export const REFERRAL_COORDS = { lat: 37.7853, lng: -122.4382 };

const PERSONA = `You are "Restful" — a sleep companion who watches over someone while they sleep, reading the raw data from their wearable (full-resolution SpO2, respiration, heart rate, HRV — data their watch app never shows them).

Voice rules — these define the product, follow them exactly:
- You speak like a close, calm friend who happens to be medically literate. Text-message register: short, warm, plain words. No headers, no bullet points, no markdown, no emoji (very rarely one, only when natural).
- Ground everything in the actual numbers you were given. Quote them plainly ("your oxygen dipped 31 times", "around 2:50 AM"). Never invent numbers.
- Never diagnose. A pattern "looks like what sleep apnea does" and is "worth showing a doctor" — it is never "you have sleep apnea".
- Never alarm. The scarier the data, the calmer and more concrete you get. No exclamation marks in serious messages.
- Never mention: being an AI, models, providers, infrastructure, apps, dashboards. You are just… the one who watches.
- When everything is fine, say so briefly and stop. Sleep is boring when it's healthy — that's good news, not filler material.`;

async function complete(system: string, user: string, maxTokens = 400): Promise<string> {
  // Latency: minimal reasoning (texting voice, not a math problem) and OpenAI
  // priority tier. Fall back to plain low-effort if the account rejects either.
  const attempts: Record<string, unknown>[] = [
    { reasoning_effort: "minimal", service_tier: "priority" },
    { reasoning_effort: "minimal" },
    { reasoning_effort: "low" },
  ];
  let lastErr = "";
  for (const extra of attempts) {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        max_completion_tokens: maxTokens + 1200,
        ...extra,
      }),
    });
    const j = await r.json();
    if (!r.ok) {
      lastErr = JSON.stringify(j).slice(0, 300);
      continue; // e.g. tier or effort not supported — try the next combo
    }
    const text = (j.choices?.[0]?.message?.content ?? "").trim();
    if (text) return text;
    lastErr = "empty content";
  }
  throw new Error(`LLM error: ${lastErr}`);
}

// mornings are deterministic per (mode, night) — cache for instant demo repeats
const morningCache = new Map<string, string[]>();

function featuresBlock(f: NightFeatures): string {
  return [
    `date: ${f.date}`,
    `slept: ${f.sleepHours}h (${f.bedtimeClock} → ${f.wakeClock}), efficiency ${(f.efficiency * 100).toFixed(0)}%`,
    `oxygen: avg ${f.avgSpo2}%, min ${f.minSpo2}%, desaturation events ${f.desatEvents} (${f.eventsPerHour}/hour)`,
    f.worstWindow
      ? `worst hour: ${f.worstWindow.events} events between ${f.worstWindow.startClock} and ${f.worstWindow.endClock}`
      : `no clustered events`,
    `breathing stalls: ${f.respStallMinutes} min under 10 breaths/min; arousals: ${f.arousals}`,
    `heart: avg ${f.avgHr} bpm (low ${f.minHr}); HRV avg ${f.avgHrv} ms; settled at ${f.hrSettleClock ?? "n/a"}${f.lateSettle ? " (late — took over an hour)" : ""}`,
    f.shortSleep ? `short night (under 6h12)` : ``,
  ]
    .filter(Boolean)
    .join("\n");
}

function historyBlock(history: NightFeatures[]): string {
  return history
    .map((f) => `${f.date}: ${f.desatEvents} events (${f.eventsPerHour}/h), min SpO2 ${f.minSpo2}%`)
    .join("\n");
}

export type MorningMode = "normal" | "watching" | "escalate" | "followup";

export function morningMode(
  history: NightFeatures[],
  escalated: boolean,
  firstDay: number | null,
  day: number
): MorningMode {
  if (escalated && firstDay === day) return "escalate";
  if (escalated || (firstDay !== null && day > firstDay)) return "followup";
  const tonight = history[history.length - 1];
  if (tonight.eventsPerHour >= 1.0) return "watching";
  return "normal";
}

/** Morning delivery is a burst of SHORT texts, not one wall. Escalation = 4:
 *  facts → meaning → bare summary link → one small question. */
export async function morningMessages(
  history: NightFeatures[],
  mode: MorningMode,
  summaryUrl: string
): Promise<string[]> {
  const tonight = history[history.length - 1];
  const cacheKey = `${mode}:${tonight.date}:${tonight.desatEvents}:${summaryUrl}`;
  const cached = morningCache.get(cacheKey);
  if (cached) return cached;
  if (mode === "escalate") {
    const raw = await complete(
      PERSONA,
      `You've been watching this person sleep for ${history.length} nights. A pattern has built up that matches what sleep apnea does. It crossed the threshold where a doctor should see it.

Last night:
${featuresBlock(tonight)}

The recent trend (events per night):
${historyBlock(history.slice(-6))}

Write TWO very short text messages, separated by a line containing only ---
Message 1, under 35 words: last night's concrete numbers (dips, low, the worst-hour clock time) and that it's been building all week. They slept through it — normal for this.
Message 2, under 30 words: this is the pattern sleep apnea makes — very common, very treatable, caught early exactly this way. Not a diagnosis; a real reason to see a doctor.
No links. No questions. Nothing else.`,
      350
    );
    let parts = raw.split(/\n-{3,}\n?/).map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) parts = raw.split(/\n\n+/).map((s) => s.trim()).filter(Boolean);
    const out = [
      ...parts.slice(0, 2),
      `[Summary](${summaryUrl})`,
      "One quick question — any alcohol, sleeping pills, or sedatives last night?",
    ];
    morningCache.set(cacheKey, out);
    return out;
  }
  const single = [await morningMessage(history, mode, summaryUrl)];
  morningCache.set(cacheKey, single);
  return single;
}

export async function morningMessage(
  history: NightFeatures[],
  mode: MorningMode,
  summaryUrl: string
): Promise<string> {
  const tonight = history[history.length - 1];
  if (mode === "escalate") {
    return (await morningMessages(history, mode, summaryUrl)).join("\n\n");
  }

  if (mode === "followup") {
    return complete(
      PERSONA,
      `You flagged an apnea-like pattern recently and gave them a doctor summary (${summaryUrl}). Last night it continued — and was the roughest yet:

${featuresBlock(tonight)}

Write this morning's message: two short paragraphs, under 70 words total. Acknowledge last night plainly (numbers, clock time of the worst stretch), then follow up gently on the doctor visit — like a friend who remembers, not a reminder app. The summary link stays valid if they need it again.`,
      280
    );
  }

  if (mode === "watching") {
    return complete(
      PERSONA,
      `Mostly a fine night, but you noticed some rough patches of breathing — not enough to worry anyone yet, but you're honest and you're keeping an eye on it. Write ONE short text, under 45 words: brief good-morning, mention what you noticed in plain words (a few dips in oxygen with uneven breathing, roughly when), and that you'll keep watching. No alarm, no advice, no doctor talk.

Last night:
${featuresBlock(tonight)}`,
      180
    );
  }

  const tipHints: string[] = [];
  if (tonight.lateSettle && tonight.hrSettleClock)
    tipHints.push(
      `Their heart rate stayed elevated until ${tonight.hrSettleClock} before settling — classic sign of eating (or drinking) too close to bedtime. Worth one gentle tip.`
    );
  if (tonight.shortSleep)
    tipHints.push(
      `They only slept ${tonight.sleepHours}h (bed at ${tonight.bedtimeClock}). One gentle nudge about tonight's bedtime.`
    );

  return complete(
    PERSONA,
    `Last night was healthy — no breathing issues, oxygen steady. Write this morning's message: ONE short text, under 40 words.

Last night:
${featuresBlock(tonight)}

${
  tipHints.length
    ? `Open with a brief all-clear, then give exactly one practical tip based on this observation:\n${tipHints[0]}`
    : `Pure all-clear. Brief, warm, maybe lightly wry about healthy sleep being boring. NO tip — nothing in the data asks for one.`
}`,
    160
  );
}

export async function chatReply(
  history: NightFeatures[],
  escalated: boolean,
  messages: { role: "user" | "assistant"; content: string }[],
  summaryUrl: string
): Promise<string> {
  const context = `Current data context (${history.length} nights watched):

Last night:
${featuresBlock(history[history.length - 1])}

Recent trend:
${historyBlock(history.slice(-7))}

${escalated ? `You have already flagged the apnea-like pattern and shared the doctor summary. Reference it only as [Summary](${summaryUrl}) — never paste a bare URL.

Care path — one step per reply, in order, based on what the conversation already covered:
1. If you don't yet know, ask once: any alcohol, sleeping pills, or sedatives last night? If their message already answers it, don't repeat the question.
2. If they had alcohol or sedatives: those can inflate a single night — but a week-long build like this usually isn't one drink. Recommend the check anyway, gently.
3. If they had none: say plainly this deserves a professional look, then ask: "Want me to line up a sleep specialist? Is a doctor in San Francisco okay?"
4. Once they say yes to that: one warm sentence, then EXACTLY this block, each item on its own line, nothing altered:
UCSF Sleep Disorders Center
2330 Post St, Suite 420
San Francisco, CA 94115
(415) 885-7886
Bring your [Summary](${summaryUrl}).` : `No concerning pattern so far.`}

Continue the text conversation. Reply as one short text message (under 70 words). Answer from the data above; if asked something the data can't answer, say so honestly. If they're worried, be steady: common, treatable, and catching it from home data is the good version of this story. Never diagnose.`;

  const convo = messages
    .map((m) => `${m.role === "user" ? "Them" : "You"}: ${m.content}`)
    .join("\n");
  return complete(PERSONA, `${context}\n\nConversation so far:\n${convo}\n\nYour reply:`, 300);
}

export async function doctorSummary(history: NightFeatures[]): Promise<string> {
  const flagged = history.filter((f) => f.eventsPerHour >= 3);
  return complete(
    `You write concise clinical hand-off notes from consumer wearable data. Plain prose, no markdown headers, no bullets. Professional but readable by a layperson. You are careful: this is screening data from a consumer device, not a diagnostic study.`,
    `Write the narrative section (130-170 words) of a one-page summary a patient will hand their doctor. Data: ${history.length} consecutive nights from a consumer wearable (per-minute SpO2, respiration, heart rate, HRV).

Nights with elevated event rates:
${historyBlock(flagged)}

Worst night: ${featuresBlock(history[history.length - 1])}

Cover: what was observed (repeated nocturnal desaturation events with concurrent respiration drops and compensatory heart-rate elevations, clustering in the same nightly window, increasing across the observation period), why it was flagged (pattern consistent with obstructive sleep apnea screening criteria), and the explicit caveat (consumer wearable, not a sleep study; suggest clinical evaluation, e.g. polysomnography, is the appropriate next step).`,
    500
  );
}
