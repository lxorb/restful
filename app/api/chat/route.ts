import { NextRequest, NextResponse } from "next/server";
import { requestOrigin } from "@/lib/origin";
import { getHistory } from "@/lib/nights";
import { getLiveHistory } from "@/lib/oura";
import { getGarminHistory } from "@/lib/garmin";
import { shouldEscalate } from "@/lib/analysis";
import { chatReply } from "@/lib/agent";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      day?: number;
      source?: "demo" | "live" | "garmin";
      ru?: string;
      gu?: string;
      messages: { role: "user" | "assistant"; content: string }[];
    };
    const day = Math.max(1, Math.min(14, body.day ?? 14));
    const history =
      body.source === "live"
        ? await getLiveHistory({ ru: body.ru })
        : body.source === "garmin" && body.gu
          ? await getGarminHistory(body.gu)
          : await getHistory(day);
    if (!history.length) {
      return NextResponse.json({ text: "I don't have any nights from your ring yet — wear it tonight and talk to me in the morning." });
    }
    const escalated = shouldEscalate(history);
    const origin = requestOrigin(req);
    const lastUser = body.messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
    const wantsGraph =
      escalated && /detail|more|graph|chart|show|see|picture|image|data|numbers|visual/i.test(lastUser);
    const text = await chatReply(
      history,
      escalated,
      body.messages.slice(-12),
      `${origin}/summary/${day}`
    );
    return NextResponse.json({ text, graphUrl: wantsGraph ? `/api/graph/${day}` : null });
  } catch (e) {
    console.error("[chat]", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
