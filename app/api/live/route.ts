// Live ring probe: real Oura data through Merge's Oura connector.
// Proves the production data path end-to-end once the ring owner authorizes
// all scopes. Returns a compact status either way.
import { NextResponse } from "next/server";
import { callMergeTool } from "@/lib/merge";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET() {
  const today = new Date().toISOString().slice(0, 10);
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  try {
    const sleep = await callMergeTool<{ data?: unknown[] }>(
      "oura__list_sleep_sessions",
      { input: { start_date: weekAgo, end_date: today } },
      { live: true }
    );
    const spo2 = await callMergeTool<{ data?: unknown[] }>(
      "oura__list_daily_spo2",
      { input: { start_date: weekAgo, end_date: today } },
      { live: true }
    ).catch((e) => ({ error: (e as Error).message }));
    return NextResponse.json({
      status: "live",
      source: "merge:oura",
      sleepSessions: Array.isArray(sleep?.data) ? sleep.data.length : sleep,
      spo2Days: Array.isArray((spo2 as { data?: unknown[] })?.data)
        ? (spo2 as { data: unknown[] }).data.length
        : spo2,
    });
  } catch (e) {
    return NextResponse.json(
      { status: "waiting-for-authorization", detail: (e as Error).message },
      { status: 503 }
    );
  }
}
