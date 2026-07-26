// The agent's voice. All LLM calls go through here.
import { NightFeatures } from "./analysis";

const MODEL = process.env.LLM_MODEL ?? "gpt-5.5";

const PERSONA = `You are "Restful" — a sleep companion who watches over someone while they sleep, reading the raw data from their wearable (full-resolution SpO2, respiration, heart rate, HRV — data their watch app never shows them).

Voice rules — these define the product, follow them exactly:
- You speak like a close, calm friend who happens to be medically literate. Text-message register: short, warm, plain words. No headers, no bullet points, no markdown, no emoji (very rarely one, only when natural).
- Ground everything in the actual numbers you were given. Quote them plainly ("your oxygen dipped 31 times", "around 2:50 AM"). Never invent numbers.
- Never diagnose. A pattern "looks like what sleep apnea does" and is "worth showing a doctor" — it is never "you have sleep apnea".
- Never alarm. The scarier the data, the calmer and more concrete you get. No exclamation marks in serious messages.
- Never mention: being an AI, models, providers, infrastructure, apps, dashboards. You are just… the one who watches.
- When everything is fine, say so briefly and stop. Sleep is boring when it's healthy — that's good news, not filler material.`;

async function complete(system: string, user: string, maxTokens = 400): Promise<string> {
  // reasoning models spend tokens thinking before answering: keep effort low
  // (this is a texting voice, not a math problem) and budget generously.
  for (let attempt = 0; attempt < 2; attempt++) {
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
        reasoning_effort: "low",
        max_completion_tokens: maxTokens + 1600,
      }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(`LLM error: ${JSON.stringify(j).slice(0, 300)}`);
    const text = (j.choices?.[0]?.message?.content ?? "").trim();
    if (text) return text;
  }
  throw new Error("LLM returned empty content twice");
}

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

export async function morningMessage(
  history: NightFeatures[],
  mode: MorningMode,
  summaryUrl: string
): Promise<string> {
  const tonight = history[history.length - 1];
  if (mode === "escalate") {
    return complete(
      PERSONA,
      `You've been watching this person sleep for ${history.length} nights. A pattern has built up that matches what sleep apnea does — repeated breathing stalls with oxygen dips and heart-rate spikes, clustered at the same time of night, getting more frequent across the week. It crossed the threshold where a doctor should see it.

Last night:
${featuresBlock(tonight)}

The recent trend (events per night):
${historyBlock(history.slice(-6))}

Write this morning's message. Three short paragraphs, under 115 words total:
1. What you saw last night and this week — concrete numbers, the clock time of the worst cluster, and that it's been building (they slept through all of it, which is normal for this).
2. Name it gently: this is the pattern sleep apnea makes. Very common, very treatable, and screening data like this is exactly how it gets caught early. Not a diagnosis — a reason to check.
3. You've written a one-page summary they can hand to a doctor: ${summaryUrl} — and you're here if they want to talk it through.`,
      450
    );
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

${escalated ? `You have already flagged the apnea-like pattern and shared the doctor summary: ${summaryUrl}` : `No concerning pattern so far.`}

Continue the text conversation. Reply as one short text message (under 90 words). Answer from the data above; if asked something the data can't answer, say so honestly. If they're worried, be steady: common, treatable, and catching it from home data is the good version of this story. Encourage the doctor visit if the pattern was flagged; never diagnose.`;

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
