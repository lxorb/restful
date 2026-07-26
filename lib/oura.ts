// Live ring source: real Oura data through Merge's Oura connector, mapped to
// the same NightFeatures the demo timeline produces. Works for ANY registered
// user (multi-user): pass their Merge registered-user id.
import { callMergeTool } from "./merge";
import { NightFeatures } from "./analysis";

interface OuraSleepSession {
  day: string;
  type?: string;
  bedtime_start: string; // ISO with wearer's UTC offset
  bedtime_end: string;
  total_sleep_duration?: number; // seconds
  efficiency?: number; // percent
  average_heart_rate?: number;
  average_hrv?: number;
  lowest_heart_rate?: number;
  heart_rate?: { interval: number; items: (number | null)[] };
}

interface OuraSpo2Day {
  day: string;
  breathing_disturbance_index: number | null;
  spo2_percentage: { average: number } | null;
}

/** "2026-07-19T03:07:04.000+02:00" -> minutes-of-day in the wearer's local time */
function localMinutes(iso: string): number {
  const hh = Number(iso.slice(11, 13));
  const mm = Number(iso.slice(14, 16));
  return hh * 60 + mm;
}

function fmtClock(minutesOfDay: number): string {
  const m = ((minutesOfDay % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m % 60).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`;
}

export async function getLiveHistory(opts?: { ru?: string; days?: number }): Promise<NightFeatures[]> {
  const days = opts?.days ?? 14;
  const end = new Date().toISOString().slice(0, 10);
  const start = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const callOpts = opts?.ru ? { ru: opts.ru } : { live: true };

  const sleep = await callMergeTool<{ data?: OuraSleepSession[] }>(
    "oura__list_sleep_sessions",
    { input: { start_date: start, end_date: end } },
    callOpts
  );
  const spo2 = await callMergeTool<{ data?: OuraSpo2Day[] }>(
    "oura__list_daily_spo2",
    { input: { start_date: start, end_date: end } },
    callOpts
  ).catch(() => ({ data: [] as OuraSpo2Day[] }));

  const spo2ByDay = new Map((spo2.data ?? []).map((d) => [d.day, d]));
  const sessions = (sleep.data ?? [])
    .filter((s) => (s.total_sleep_duration ?? 0) > 3 * 3600) // skip naps
    .sort((a, b) => a.day.localeCompare(b.day));

  return sessions.map((s, i) => {
    const o2 = spo2ByDay.get(s.day);
    const sleepHours = (s.total_sleep_duration ?? 0) / 3600;
    const bdi = o2?.breathing_disturbance_index ?? 0; // disturbances per hour
    const avgSpo2 = o2?.spo2_percentage?.average ?? 0;

    // HR settle from the 5-min series: first stretch of 2 samples near the low
    const hr = s.heart_rate?.items?.filter((v): v is number => v != null) ?? [];
    const interval = s.heart_rate?.interval ?? 300; // seconds
    const low = s.lowest_heart_rate ?? (hr.length ? Math.min(...hr) : 0);
    let settleIdx: number | null = null;
    for (let j = 0; j < hr.length - 1; j++) {
      if (hr[j] <= low + 8 && hr[j + 1] <= low + 8) {
        settleIdx = j;
        break;
      }
    }
    const bedMin = localMinutes(s.bedtime_start);
    const settleMin = settleIdx !== null ? Math.round((settleIdx * interval) / 60) : null;

    return {
      date: s.day,
      nightIndex: i + 1,
      sleepHours: Number(sleepHours.toFixed(2)),
      efficiency: (s.efficiency ?? 0) / 100,
      desatEvents: Math.round(bdi * sleepHours),
      eventsPerHour: Number(bdi.toFixed(2)),
      minSpo2: avgSpo2, // Oura API exposes the daily average, not the curve minimum
      avgSpo2: Number(avgSpo2.toFixed(1)),
      worstWindow: null,
      respStallMinutes: 0,
      arousals: 0,
      avgHr: Math.round(s.average_heart_rate ?? 0),
      minHr: Math.round(low),
      avgHrv: Math.round(s.average_hrv ?? 0),
      hrSettleClock: settleMin !== null ? fmtClock(bedMin + settleMin) : null,
      lateSettle: settleMin !== null && settleMin > 60,
      shortSleep: sleepHours < 6.2,
      bedtimeClock: fmtClock(bedMin),
      wakeClock: fmtClock(localMinutes(s.bedtime_end)),
    } satisfies NightFeatures;
  });
}
