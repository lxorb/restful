// Telegram webhook: the agent's inbound side on a real phone. Multi-user:
// /link <code> ties this chat to a connected ring; /morning delivers YOUR real
// morning report; /wake and /day drive the demo timeline; anything else talks.
import { NextRequest, NextResponse } from "next/server";
import { getHistory } from "@/lib/nights";
import { historyForUser } from "@/lib/users";
import { shouldEscalate, firstEscalationDay } from "@/lib/analysis";
import { chatReply, morningMessage, morningMessages, morningMode, REFERRAL_MARKER, REFERRAL_COORDS } from "@/lib/agent";
import { telegramChannel, sendTyping, sendTelegramPhoto, sendTelegramLocation } from "@/lib/channels/telegram";
import { photonChannel, sendPhotonImage, sendPhotonBurst } from "@/lib/channels/photon";
import { requestOrigin } from "@/lib/origin";
import { listUsers, upsertUser, setDemoChat } from "@/lib/state";

export const maxDuration = 60;

// warm-instance conversational state (registry in the data repo is the durable part)
const chatDay = new Map<string, number>();
const chatLog = new Map<string, { role: "user" | "assistant"; content: string }[]>();
const DEFAULT_DAY = 12; // first /wake lands on night 13 — the escalation

async function linkedUser(chatId: string) {
  const users = await listUsers().catch(() => []);
  return users.find((u) => u.chatId === chatId) ?? null;
}

export async function POST(req: NextRequest) {
  if (
    process.env.TELEGRAM_WEBHOOK_SECRET &&
    req.headers.get("x-telegram-bot-api-secret-token") !== process.env.TELEGRAM_WEBHOOK_SECRET
  ) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const update = await req.json();
  const msg = update?.message;
  const chatId = String(msg?.chat?.id ?? "");
  const text: string = (msg?.text ?? "").trim();
  if (!chatId || !text) return NextResponse.json({ ok: true });
  console.log(`[telegram] chat=${chatId} text=${text.slice(0, 40)}`);

  const reply = (t: string) => telegramChannel.send({ to: chatId, text: t });
  const origin = requestOrigin(req);

  try {
    await sendTyping(chatId);
    let day = chatDay.get(chatId) ?? DEFAULT_DAY;

    if (text === "/start") {
      chatDay.set(chatId, DEFAULT_DAY);
      chatLog.set(chatId, []);
      setDemoChat(chatId).catch(() => {});
      await reply(
        "Hey. I'm Restful — I watch over your nights and text you when it matters.\n\nConnected your ring at " +
          origin +
          "/connect? Send /link <your code> and your mornings arrive here on their own.\n\nOr try the demo timeline: /wake wakes you into the next morning."
      );
      return NextResponse.json({ ok: true });
    }

    const linkCmd = text.match(/^\/link\s+([0-9a-f-]{4,})/i);
    if (linkCmd) {
      const code = linkCmd[1].toLowerCase();
      const users = await listUsers().catch(() => []);
      const user = users.find((u) => u.ru.startsWith(code));
      if (!user) {
        await reply("I couldn't find that code. It's on the connect page, right after you create your watcher.");
      } else {
        await upsertUser({ ru: user.ru, chatId });
        await reply(
          `Linked, ${user.name}. From now on your mornings arrive here on their own — and you can just text me anytime. Try /morning for your latest night.`
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (text === "/morning") {
      const user = await linkedUser(chatId);
      if (!user) {
        await reply("Link your ring first: connect at " + origin + "/connect, then send /link <your code>.");
        return NextResponse.json({ ok: true });
      }
      const history = await historyForUser(user);
      if (!history.length) {
        await reply("No nights from your ring yet — wear it tonight and I'll have your first morning ready.");
        return NextResponse.json({ ok: true });
      }
      const mode = morningMode(history, shouldEscalate(history), firstEscalationDay(history), history.length);
      const t = await morningMessage(history, mode, `${origin}/summary/14`);
      chatLog.set(chatId, [{ role: "assistant", content: t }]);
      await reply(t);
      return NextResponse.json({ ok: true });
    }

    // stage remote: /send <night> pushes that morning to the demo iPhone (iMessage)
    const sendCmd = text.match(/^\/send\s+(\d+)/);
    if (sendCmd) {
      const target = Math.max(1, Math.min(14, Number(sendCmd[1])));
      const history = await getHistory(target);
      const mode = morningMode(history, shouldEscalate(history), firstEscalationDay(history), target);
      const texts = await morningMessages(history, mode, `${origin}/summary/${target}`);
      const to = process.env.DEMO_PHONE ?? "";
      await sendPhotonBurst(to, texts);
      await reply(`night ${target} → demo phone ✓ (${mode}, ${texts.length} messages)`);
      return NextResponse.json({ ok: true });
    }

    const dayCmd = text.match(/^\/day\s+(\d+)/);
    if (dayCmd) {
      day = Math.max(1, Math.min(14, Number(dayCmd[1])));
      chatDay.set(chatId, day);
      chatLog.set(chatId, []);
      await reply(`(demo) timeline set — night ${day} of 14. Send /wake for the next morning.`);
      return NextResponse.json({ ok: true });
    }

    if (text === "/wake") {
      day = Math.min(14, day + 1);
      chatDay.set(chatId, day);
      const history = await getHistory(day);
      const mode = morningMode(history, shouldEscalate(history), firstEscalationDay(history), day);
      const texts = await morningMessages(history, mode, `${origin}/summary/${day}`);
      chatLog.set(chatId, [{ role: "assistant", content: texts.join("\n\n") }]);
      for (const t of texts) await reply(t);
      return NextResponse.json({ ok: true });
    }

    // conversation — grounded in the linked ring if there is one, else the demo timeline
    const log = chatLog.get(chatId) ?? [];
    log.push({ role: "user", content: text });
    const user = await linkedUser(chatId);
    const history = user ? await historyForUser(user) : await getHistory(day);
    if (!history.length) {
      await reply("I don't have any nights from your ring yet — wear it tonight and talk to me tomorrow.");
      return NextResponse.json({ ok: true });
    }
    const escalatedNow = shouldEscalate(history);
    if (escalatedNow && /detail|more|graph|chart|show|see|picture|image|data|numbers|visual/i.test(text)) {
      await sendTelegramPhoto(chatId, `${origin}/api/graph/${day}`);
    }
    const t = await chatReply(history, escalatedNow, log.slice(-12), `${origin}/summary/${day}`);
    log.push({ role: "assistant", content: t });
    chatLog.set(chatId, log.slice(-20));
    await reply(t);
  } catch (e) {
    console.error("[telegram]", e);
    await reply("(something hiccuped on my side — try that again in a moment)").catch(() => {});
  }
  return NextResponse.json({ ok: true });
}
