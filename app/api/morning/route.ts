import { NextRequest, NextResponse } from "next/server";
import { requestOrigin } from "@/lib/origin";
import { getHistory, lastDataSource } from "@/lib/nights";
import { getLiveHistory } from "@/lib/oura";
import { getGarminHistory } from "@/lib/garmin";
import { shouldEscalate, firstEscalationDay } from "@/lib/analysis";
import { morningMessages, morningMode } from "@/lib/agent";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const day = Math.max(1, Math.min(14, Number(q.get("day") ?? 14)));
  const source = (["live", "garmin"].includes(q.get("source") ?? "") ? q.get("source") : "demo") as
    | "live"
    | "garmin"
    | "demo";
  const ru = q.get("ru") ?? undefined;
  const gu = q.get("gu") ?? undefined;
  try {
    const history =
      source === "live"
        ? await getLiveHistory({ ru })
        : source === "garmin" && gu
          ? await getGarminHistory(gu)
          : await getHistory(day);
    if (!history.length) {
      return NextResponse.json(
        { error: "no nights yet — wear the ring tonight and I'll have something in the morning" },
        { status: 404 }
      );
    }
    const escalated = shouldEscalate(history);
    const firstDay = firstEscalationDay(history);
    const effectiveDay = source === "demo" ? day : history.length;
    const mode = morningMode(history, escalated, firstDay, effectiveDay);
    const origin = requestOrigin(req);
    const summaryUrl = `${origin}/summary/${day}`;
    const texts = await morningMessages(history, mode, summaryUrl);
    return NextResponse.json(
      {
        day: effectiveDay,
        date: history[history.length - 1].date,
        source,
        mode,
        summaryUrl: mode === "escalate" || mode === "followup" ? summaryUrl : null,
        texts,
        text: texts.join("\n\n"),
      },
      { headers: { "x-data-source": source === "live" ? "merge:oura" : source === "garmin" ? "merge:github(garmin-import)" : lastDataSource } }
    );
  } catch (e) {
    console.error("[morning]", e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
