// Garmin support (Venu 3, Venu 2 Plus, and anything that records Pulse Ox +
// respiration during sleep). Garmin has no public API without a partnership,
// so we do a transparent one-shot import from Garmin Connect: credentials are
// used for the login handshake only and NEVER stored — what we keep are the
// nights, persisted through Merge's GitHub connector like all other state.
// Unlike Oura's daily aggregates, Garmin gives us actual overnight curves, so
// imported watches get the FULL screening pipeline (worst-hour windows etc).
import { GarminConnect } from "garmin-connect";
import { callMergeTool } from "./merge";
import { Night, NightFeatures, analyzeNight } from "./analysis";

const OWNER = process.env.DATA_REPO_OWNER ?? "lxorb";
const REPO = process.env.DATA_REPO_NAME ?? "restful-nights";

interface Timestamped {
  epochTimestamp?: number;
  startTimeGMT?: string | number;
  startGMT?: string | number;
  spo2Reading?: number;
  respirationValue?: number;
  value?: number;
}

function ts(x: Timestamped): number | null {
  const raw = x.epochTimestamp ?? x.startTimeGMT ?? x.startGMT;
  if (raw == null) return null;
  const n = typeof raw === "number" ? raw : Date.parse(raw.endsWith?.("Z") ? raw : raw + "Z");
  if (Number.isNaN(n)) return null;
  return n < 1e12 ? n * 1000 : n; // seconds vs millis
}

/** Resample sparse timestamped readings onto a per-minute grid (forward-fill). */
function resample(
  points: { t: number; v: number }[],
  startMs: number,
  minutes: number,
  fallback: number
): number[] {
  const sorted = points.filter((p) => Number.isFinite(p.v)).sort((a, b) => a.t - b.t);
  const out: number[] = [];
  let i = 0;
  let last = fallback;
  for (let m = 0; m < minutes; m++) {
    const t = startMs + m * 60000;
    while (i < sorted.length && sorted[i].t <= t + 30000) {
      last = sorted[i].v;
      i++;
    }
    out.push(last);
  }
  return out;
}

function offsetTz(localMs: number, gmtMs: number): { iso: (ms: number) => string; tz: string } {
  const offH = Math.round((localMs - gmtMs) / 3600000);
  const sign = offH >= 0 ? "+" : "-";
  const pad = String(Math.abs(offH)).padStart(2, "0");
  return {
    iso: (ms: number) =>
      new Date(ms + offH * 3600000).toISOString().replace("Z", `${sign}${pad}:00`),
    tz: `Etc/GMT${offH <= 0 ? "+" : "-"}${Math.abs(offH)}`, // IANA Etc zones invert the sign
  };
}

export interface GarminImportResult {
  slug: string;
  nights: number;
  nightsWithSpo2: number;
  dates: string[];
}

/** Pull the last `days` nights from Garmin Connect and persist them as Night JSON. */
export async function importGarminNights(
  email: string,
  password: string,
  slug: string,
  days = 14
): Promise<GarminImportResult> {
  const gc = new GarminConnect({ username: email, password });
  await gc.login();

  const nights: Night[] = [];
  let withSpo2 = 0;
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(Date.now() - i * 86400000);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw: any = await gc.getSleepData(date);
      const dto = raw?.dailySleepDTO ?? raw;
      const startGmt = ts({ startTimeGMT: dto?.sleepStartTimestampGMT });
      const endGmt = ts({ startTimeGMT: dto?.sleepEndTimestampGMT });
      const startLocal = ts({ startTimeGMT: dto?.sleepStartTimestampLocal }) ?? startGmt;
      if (!startGmt || !endGmt || endGmt - startGmt < 3 * 3600000) continue; // no real sleep

      const minutes = Math.min(720, Math.round((endGmt - startGmt) / 60000));
      const { iso, tz } = offsetTz(startLocal!, startGmt);

      const spo2Pts = ((raw?.wellnessEpochSPO2DataDtoList ?? []) as Timestamped[])
        .map((p) => ({ t: ts(p) ?? 0, v: Number(p.spo2Reading) }))
        .filter((p) => p.t && p.v > 60);
      const respPts = ((raw?.wellnessEpochRespirationDataDtoList ?? []) as Timestamped[])
        .map((p) => ({ t: ts(p) ?? 0, v: Number(p.respirationValue) }))
        .filter((p) => p.t && p.v > 0);
      const hrPts = ((raw?.sleepHeartRate ?? []) as Timestamped[])
        .map((p) => ({ t: ts(p) ?? 0, v: Number(p.value) }))
        .filter((p) => p.t && p.v > 20);

      if (spo2Pts.length > 10) withSpo2++;
      const avgSpo2 = Number(dto?.averageSpO2Value) || 96.5;
      const avgResp = Number(dto?.averageRespirationValue) || 14;

      const night: Night = {
        date: new Date(endGmt).toISOString().slice(0, 10),
        night_index: nights.length + 1,
        bedtime_start: iso(startGmt),
        bedtime_end: iso(endGmt),
        timezone: tz,
        total_sleep_minutes: Math.round((dto?.sleepTimeSeconds ?? (endGmt - startGmt) / 1000) / 60),
        sleep_efficiency: (Number(dto?.sleepScores?.overall?.value) || 85) / 100,
        skin_temp_delta_c: 0,
        series_interval_seconds: 60,
        spo2: resample(spo2Pts, startGmt, minutes, avgSpo2),
        respiration_rate: resample(respPts, startGmt, minutes, avgResp),
        heart_rate: resample(hrPts, startGmt, minutes, Number(dto?.averageHeartRate) || 60),
        hrv_rmssd: new Array(minutes).fill(Number(raw?.avgOvernightHrv) || 45),
        movement_arousal_minutes: [],
      };
      nights.push(night);
    } catch {
      // day without sleep data — skip
    }
  }

  if (!nights.length) throw new Error("No sleep data found on this Garmin account (is sleep tracking on?)");

  // persist through Merge's GitHub connector
  const write = async (path: string, obj: unknown) => {
    let sha: string | null = null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const existing: any = await callMergeTool("github__get_file_contents", {
        input: { owner: OWNER, repo: REPO, path, ref: "main" },
      });
      sha = existing?.sha ?? null;
    } catch {}
    await callMergeTool("github__create_or_update_file", {
      input: {
        owner: OWNER,
        repo: REPO,
        path,
        message: `garmin import ${slug}`,
        content: Buffer.from(JSON.stringify(obj)).toString("base64"),
        sha,
        branch: "main",
        committer: null,
        author: null,
      },
    });
  };

  for (const n of nights) await write(`garmin/${slug}/${n.date}.json`, n);
  const dates = nights.map((n) => n.date);
  await write(`garmin/${slug}/index.json`, { slug, dates, imported: new Date().toISOString() });

  return { slug, nights: nights.length, nightsWithSpo2: withSpo2, dates };
}

/** History for an imported Garmin user — full pipeline, real curves. */
export async function getGarminHistory(slug: string): Promise<NightFeatures[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const idxRaw: any = await callMergeTool("github__get_file_contents", {
    input: { owner: OWNER, repo: REPO, path: `garmin/${slug}/index.json`, ref: "main" },
  });
  const idx = JSON.parse(Buffer.from(idxRaw.content, "base64").toString("utf8")) as { dates: string[] };
  const nights = await Promise.all(
    idx.dates.map(async (d) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw: any = await callMergeTool("github__get_file_contents", {
        input: { owner: OWNER, repo: REPO, path: `garmin/${slug}/${d}.json`, ref: "main" },
      });
      return JSON.parse(Buffer.from(raw.content, "base64").toString("utf8")) as Night;
    })
  );
  return nights.map(analyzeNight);
}
