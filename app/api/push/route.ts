// The real scheduler target. Vercel Cron hits this daily (auto mode): every
// linked user gets THEIR ring's morning report pushed to their own chat —
// nobody presses anything. Manual mode (?day&key) pushes a demo morning to the
// demo chat for filming.
import { NextRequest, NextResponse } from "next/server";
import { getHistory } from "@/lib/nights";
import { historyForUser } from "@/lib/users";
import { shouldEscalate, firstEscalationDay } from "@/lib/analysis";
import { morningMessage, morningMessages, morningMode } from "@/lib/agent";
import { telegramChannel } from "@/lib/channels/telegram";
import { photonChannel, sendPhotonImage, sendPhotonBurst } from "@/lib/channels/photon";
import { listUsers, getDemoChat } from "@/lib/state";
import { requestOrigin } from "@/lib/origin";

export const maxDuration = 300;

function authorized(req: NextRequest): boolean {
  if (process.env.PUSH_KEY && req.nextUrl.searchParams.get("key") === process.env.PUSH_KEY) return true;
  if (process.env.CRON_SECRET && req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`) return true;
  if (req.headers.get("x-vercel-cron")) return true;
  return false;
}

export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const origin = requestOrigin(req);

  // auto mode — the daily product behavior
  if (req.nextUrl.searchParams.get("auto")) {
    const users = (await listUsers().catch(() => [])).filter((u) => u.chatId);
    const results: Record<string, string> = {};
    for (const u of users) {
      try {
        const history = await historyForUser(u);
        if (!history.length) {
          results[u.name] = "no nights yet";
          continue;
        }
        const mode = morningMode(history, shouldEscalate(history), firstEscalationDay(history), history.length);
        const text = await morningMessage(history, mode, `${origin}/summary/14`);
        if (u.chatId!.startsWith("imsg:")) {
          await photonChannel.send({ to: u.chatId!.slice(5), text });
        } else {
          await telegramChannel.send({ to: u.chatId!, text });
        }
        results[u.name] = `sent (${mode})`;
      } catch (e) {
        results[u.name] = `error: ${(e as Error).message.slice(0, 80)}`;
      }
    }
    return NextResponse.json({ auto: true, users: users.length, results });
  }

  // manual mode — the on-stage remote control
  const day = Math.max(1, Math.min(14, Number(req.nextUrl.searchParams.get("day") ?? 13)));
  const channel = req.nextUrl.searchParams.get("channel") ?? "imsg";
  const withGraph = req.nextUrl.searchParams.get("graph") === "1";
  try {
    const history = await getHistory(day);
    const mode = morningMode(history, shouldEscalate(history), firstEscalationDay(history), day);

    if (channel === "imsg") {
      const to = process.env.DEMO_PHONE ?? "";
      if (withGraph) {
        // dedicated graph cue: image only
        const png = await fetch(`${origin}/api/graph/${day}`).then((r) => r.arrayBuffer());
        await sendPhotonImage(to, Buffer.from(png), `restful-night-${day}.png`);
        return NextResponse.json({ day, channel: "imessage", graph: true, delivered: true });
      }
      const texts = await morningMessages(history, mode, `${origin}/summary/${day}`);
      await sendPhotonBurst(to, texts);
      return NextResponse.json({ day, mode, channel: "imessage", messages: texts.length, delivered: true });
    }

    const chat = (await getDemoChat().catch(() => null)) ?? process.env.TELEGRAM_CHAT_ID ?? "";
    if (!chat) return NextResponse.json({ error: "no demo chat linked yet — /start the bot first" }, { status: 409 });
    const text = await morningMessage(history, mode, `${origin}/summary/${day}`);
    await telegramChannel.send({ to: chat, text });
    return NextResponse.json({ day, mode, channel: "telegram", delivered: true, text });
  } catch (e) {
    const msg = (e as Error).message;
    const friendly = /Target not allowed/i.test(msg)
      ? "iMessage locked: the demo phone must text the Restful number once first (+1 415 579 6445)."
      : msg;
    return NextResponse.json({ error: friendly }, { status: 500 });
  }
}
