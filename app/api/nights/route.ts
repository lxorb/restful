// Night features for the trends screen.
import { NextRequest, NextResponse } from "next/server";
import { getHistory } from "@/lib/nights";
import { getLiveHistory } from "@/lib/oura";
import { getGarminHistory } from "@/lib/garmin";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const day = Math.max(1, Math.min(14, Number(q.get("day") ?? 14)));
  const source = q.get("source") ?? "demo";
  const ru = q.get("ru") ?? undefined;
  const gu = q.get("gu") ?? undefined;
  try {
    const history =
      source === "live"
        ? await getLiveHistory({ ru })
        : source === "garmin" && gu
          ? await getGarminHistory(gu)
          : await getHistory(day);
    return NextResponse.json({ source, nights: history });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
