// Photon (iMessage) webhook: verified per Spectrum's signing scheme, then the
// same conversational brain as every other channel. Sender identity is their
// phone number; /link ties it to a connected device like on Telegram.
import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getHistory } from "@/lib/nights";
import { shouldEscalate, firstEscalationDay } from "@/lib/analysis";
import { chatReply, morningMessages, morningMode, REFERRAL_MARKER, REFERRAL_APPLE_MAPS } from "@/lib/agent";
import { photonChannel, sendPhotonImage, sendPhotonBurst } from "@/lib/channels/photon";
import { requestOrigin } from "@/lib/origin";
import { listUsers, upsertUser } from "@/lib/state";
import { historyForUser } from "@/lib/users";

export const maxDuration = 60;

const chatDay = new Map<string, number>();
const chatLog = new Map<string, { role: "user" | "assistant"; content: string }[]>();
const DEFAULT_DAY = 12;

function verify(raw: string, timestamp: string | null, signature: string | null): boolean {
  const secret = process.env.PHOTON_WEBHOOK_SECRET;
  if (!secret) return true; // not yet configured — accept during setup
  if (!timestamp || !signature) return false;
  const expected =
    "v0=" + createHmac("sha256", secret).update(`v0:${timestamp}:${raw}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!verify(raw, req.headers.get("x-spectrum-timestamp"), req.headers.get("x-spectrum-signature"))) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  let payload: { message?: { sender?: { id?: string }; content?: { type?: string; text?: string } } };
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: true });
  }
  const sender = payload?.message?.sender?.id ?? "";
  const text = (payload?.message?.content?.type === "text" ? payload.message.content.text : "")?.trim() ?? "";
  if (!sender || !text) return NextResponse.json({ ok: true });
  console.log(`[photon] from=${sender} text=${text.slice(0, 40)}`);

  const reply = (t: string) => photonChannel.send({ to: sender, text: t });
  const origin = requestOrigin(req);

  try {
    let day = chatDay.get(sender) ?? DEFAULT_DAY;

    const linkCmd = text.match(/^\/?link\s+([0-9a-f-]{4,})/i);
    if (linkCmd) {
      const code = linkCmd[1].toLowerCase();
      const users = await listUsers().catch(() => []);
      const user = users.find((u) => u.ru.startsWith(code));
      if (user) {
        await upsertUser({ ru: user.ru, chatId: `imsg:${sender}` });
        await reply(`Linked, ${user.name}. Your mornings arrive here now — and you can just text me anytime.`);
      } else {
        await reply("I couldn't find that code — it's shown right after you connect your device.");
      }
      return NextResponse.json({ ok: true });
    }

    if (/^\/?wake$/i.test(text)) {
      day = Math.min(14, day + 1);
      chatDay.set(sender, day);
      const history = await getHistory(day);
      const mode = morningMode(history, shouldEscalate(history), firstEscalationDay(history), day);
      const texts = await morningMessages(history, mode, `${origin}/summary/${day}`);
      chatLog.set(sender, [{ role: "assistant", content: texts.join("\n\n") }]);
      await sendPhotonBurst(sender, texts);
      return NextResponse.json({ ok: true });
    }

    const dayCmd = text.match(/^\/?day\s+(\d+)/i);
    if (dayCmd) {
      day = Math.max(1, Math.min(14, Number(dayCmd[1])));
      chatDay.set(sender, day);
      chatLog.set(sender, []);
      await reply(`(demo) timeline set — night ${day} of 14. Text "wake" for the next morning.`);
      return NextResponse.json({ ok: true });
    }

    const log = chatLog.get(sender) ?? [];
    log.push({ role: "user", content: text });
    const users = await listUsers().catch(() => []);
    const linked = users.find((u) => u.chatId === `imsg:${sender}`);
    const history = linked ? await historyForUser(linked) : await getHistory(day);
    if (!history.length) {
      await reply("I don't have any nights from your device yet — wear it tonight and talk to me tomorrow.");
      return NextResponse.json({ ok: true });
    }
    const escalatedNow = shouldEscalate(history);
    if (escalatedNow && /detail|more|graph|chart|show|see|picture|image|data|numbers|visual/i.test(text)) {
      const png = await fetch(`${origin}/api/graph/${day}`).then((r) => r.arrayBuffer());
      await sendPhotonImage(sender, Buffer.from(png), `restful-night-${day}.png`);
    }
    const t = await chatReply(history, escalatedNow, log.slice(-12), `${origin}/summary/${day}`);
    log.push({ role: "assistant", content: t });
    chatLog.set(sender, log.slice(-20));
    await reply(t);
  } catch (e) {
    console.error("[photon]", e);
    await reply("(something hiccuped on my side — try that again in a moment)").catch(() => {});
  }
  return NextResponse.json({ ok: true });
}
