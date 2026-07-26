// Deterministic feature extraction over a night's raw series.
// The LLM never sees raw arrays — it sees these features (plus tiny excerpts),
// which keeps the screening decision reproducible.

export interface Night {
  date: string;
  night_index: number;
  bedtime_start: string;
  bedtime_end: string;
  timezone: string;
  total_sleep_minutes: number;
  sleep_efficiency: number;
  skin_temp_delta_c: number;
  series_interval_seconds: number;
  spo2: number[];
  respiration_rate: number[];
  heart_rate: number[];
  hrv_rmssd: number[];
  movement_arousal_minutes: number[];
}

export interface NightFeatures {
  date: string;
  nightIndex: number;
  sleepHours: number;
  efficiency: number;
  // apnea signature
  desatEvents: number; // SpO2 <= 93.5 with respiration stall
  eventsPerHour: number;
  minSpo2: number;
  avgSpo2: number;
  worstWindow: { startClock: string; endClock: string; events: number; startMinute: number } | null;
  respStallMinutes: number;
  arousals: number;
  // general
  avgHr: number;
  minHr: number;
  avgHrv: number;
  hrSettleClock: string | null; // when HR first dropped below settle threshold
  lateSettle: boolean; // HR still elevated 60+ min after bedtime
  shortSleep: boolean;
  bedtimeClock: string;
  wakeClock: string;
}

function clockAt(startIso: string, minute: number, tz: string): string {
  const d = new Date(new Date(startIso).getTime() + minute * 60000);
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: tz,
  });
}

export function analyzeNight(n: Night): NightFeatures {
  const mins = n.spo2.length;
  const eventIdx: number[] = [];
  for (let i = 0; i < mins; i++) {
    if (n.spo2[i] <= 93.5 && n.respiration_rate[i] < 10) eventIdx.push(i);
  }
  // worst 60-minute window
  let worst: NightFeatures["worstWindow"] = null;
  if (eventIdx.length) {
    let best = 0;
    let bestStart = eventIdx[0];
    for (let i = 0; i < eventIdx.length; i++) {
      const count = eventIdx.filter((m) => m >= eventIdx[i] && m < eventIdx[i] + 60).length;
      if (count > best) {
        best = count;
        bestStart = eventIdx[i];
      }
    }
    worst = {
      startClock: clockAt(n.bedtime_start, bestStart, n.timezone),
      endClock: clockAt(n.bedtime_start, bestStart + 60, n.timezone),
      events: best,
      startMinute: bestStart,
    };
  }

  // HR settle: first minute where HR stays under (min + 15% of range) for 10 min
  const settleThreshold = Math.min(...n.heart_rate) + 8;
  let settleMinute: number | null = null;
  for (let i = 0; i < mins - 10; i++) {
    if (n.heart_rate.slice(i, i + 10).every((h) => h <= settleThreshold)) {
      settleMinute = i;
      break;
    }
  }

  const sleepHours = n.total_sleep_minutes / 60;
  return {
    date: n.date,
    nightIndex: n.night_index,
    sleepHours: Number(sleepHours.toFixed(2)),
    efficiency: n.sleep_efficiency,
    desatEvents: eventIdx.length,
    eventsPerHour: Number((eventIdx.length / sleepHours).toFixed(2)),
    minSpo2: Math.min(...n.spo2),
    avgSpo2: Number((n.spo2.reduce((a, b) => a + b, 0) / mins).toFixed(1)),
    worstWindow: worst,
    respStallMinutes: n.respiration_rate.filter((r) => r < 10).length,
    arousals: n.movement_arousal_minutes.length,
    avgHr: Math.round(n.heart_rate.reduce((a, b) => a + b, 0) / mins),
    minHr: Math.min(...n.heart_rate),
    avgHrv: Math.round(n.hrv_rmssd.reduce((a, b) => a + b, 0) / mins),
    hrSettleClock: settleMinute !== null ? clockAt(n.bedtime_start, settleMinute, n.timezone) : null,
    lateSettle: settleMinute !== null && settleMinute > 60,
    shortSleep: sleepHours < 6.2,
    bedtimeClock: clockAt(n.bedtime_start, 0, n.timezone),
    wakeClock: clockAt(n.bedtime_start, n.total_sleep_minutes, n.timezone),
  };
}

/** Escalate when >=3 of the last 5 nights show >=3 events/hour AND the latest night >=5. */
export function shouldEscalate(history: NightFeatures[]): boolean {
  const last5 = history.slice(-5);
  if (!last5.length) return false;
  const over3 = last5.filter((f) => f.eventsPerHour >= 3).length;
  const latest = last5[last5.length - 1].eventsPerHour;
  return over3 >= 3 && latest >= 5;
}

/** First day index (1-based) at which escalation fires, or null. */
export function firstEscalationDay(all: NightFeatures[]): number | null {
  for (let d = 1; d <= all.length; d++) {
    if (shouldEscalate(all.slice(0, d))) return d;
  }
  return null;
}
