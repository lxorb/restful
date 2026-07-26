// Night data access. Primary path: Merge Agent Handler GitHub connector.
// Fallback: raw.githubusercontent.com (demo insurance only — logged loudly).
import { callMergeTool, MergeToolError } from "./merge";
import { Night, NightFeatures, analyzeNight } from "./analysis";

const OWNER = process.env.DATA_REPO_OWNER ?? "lxorb";
const REPO = process.env.DATA_REPO_NAME ?? "restful-nights";
// pin the fallback to a commit SHA — raw.githubusercontent caches branch paths
const REF = process.env.DATA_REF ?? "main";

const nightCache = new Map<string, Night>();
let indexCache: string[] | null = null;
export let lastDataSource: "merge" | "fallback" = "merge";

interface GhFileResult {
  content?: string;
  encoding?: string;
  data?: { content?: string; encoding?: string };
}

function decodeGhContent(res: unknown): string | null {
  const r = res as GhFileResult;
  const node = r?.content !== undefined ? r : r?.data;
  if (!node?.content) return null;
  return Buffer.from(node.content, (node.encoding as BufferEncoding) ?? "base64").toString("utf8");
}

async function fetchFile(path: string): Promise<string> {
  try {
    const res = await callMergeTool("github__get_file_contents", {
      input: { owner: OWNER, repo: REPO, path, ref: REF },
    });
    const text = typeof res === "string" ? res : decodeGhContent(res) ?? JSON.stringify(res);
    const trimmed = text.trim();
    // Auth-needed / connector messages come back as successful JSON results — reject them.
    if (/magic_link_url|must authenticate|error_reason/i.test(trimmed)) {
      throw new MergeToolError("GitHub connector not authenticated");
    }
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      lastDataSource = "merge";
      return text;
    }
    throw new MergeToolError("Unexpected github__get_file_contents shape");
  } catch (e) {
    console.warn(`[nights] Merge path failed (${(e as Error).message}); using raw fallback for ${path}`);
    lastDataSource = "fallback";
    const r = await fetch(`https://raw.githubusercontent.com/${OWNER}/${REPO}/${REF}/${path}`, {
      cache: "no-store",
    });
    if (!r.ok) throw new Error(`fallback fetch failed: ${r.status}`);
    return r.text();
  }
}

export async function listDates(): Promise<string[]> {
  if (indexCache) return indexCache;
  const idx = JSON.parse(await fetchFile("nights/index.json")) as { dates?: string[] };
  if (!Array.isArray(idx.dates)) throw new Error("night index has no dates");
  indexCache = idx.dates;
  return idx.dates;
}

export async function getNight(date: string): Promise<Night> {
  const cached = nightCache.get(date);
  if (cached) return cached;
  const night = JSON.parse(await fetchFile(`nights/${date}.json`)) as Night;
  nightCache.set(date, night);
  return night;
}

/** Features for nights 1..day (1-based day index into the demo timeline). */
export async function getHistory(day: number): Promise<NightFeatures[]> {
  const dates = await listDates();
  const upTo = dates.slice(0, Math.min(day, dates.length));
  const nights = await Promise.all(upTo.map(getNight));
  return nights.map(analyzeNight);
}

export async function getRawNight(day: number): Promise<Night> {
  const dates = await listDates();
  return getNight(dates[Math.min(day, dates.length) - 1]);
}
