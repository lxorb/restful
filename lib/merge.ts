// Merge Agent Handler MCP client (streamable HTTP, JSON-RPC 2.0).
// One session per lambda instance, re-handshakes on session loss.

type Json = Record<string, unknown>;

interface McpSession {
  sessionId: string | null;
  initialized: boolean;
}

const sessions = new Map<string, McpSession>();
let rpcId = 100;

function headers(url: string, key: string): Record<string, string> {
  const s = sessions.get(url);
  const h: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (s?.sessionId) h["Mcp-Session-Id"] = s.sessionId;
  return h;
}

function parseBody(text: string): Json[] {
  const datas = text
    .split("\n")
    .filter((l) => l.startsWith("data:"))
    .map((l) => JSON.parse(l.slice(5).trim()));
  if (datas.length) return datas;
  try {
    return [JSON.parse(text)];
  } catch {
    return [];
  }
}

async function post(url: string, key: string, body: Json): Promise<Json[]> {
  const r = await fetch(url, {
    method: "POST",
    headers: headers(url, key),
    body: JSON.stringify(body),
  });
  const sid = r.headers.get("mcp-session-id");
  if (sid) {
    const s = sessions.get(url) ?? { sessionId: null, initialized: false };
    s.sessionId = sid;
    sessions.set(url, s);
  }
  return parseBody(await r.text());
}

async function ensureSession(url: string, key: string): Promise<void> {
  const s = sessions.get(url);
  if (s?.initialized) return;
  await post(url, key, {
    jsonrpc: "2.0",
    id: rpcId++,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "restful", version: "1.0.0" },
    },
  });
  await post(url, key, { jsonrpc: "2.0", method: "notifications/initialized", params: {} });
  const s2 = sessions.get(url) ?? { sessionId: null, initialized: false };
  s2.initialized = true;
  sessions.set(url, s2);
}

export class MergeToolError extends Error {
  constructor(message: string, public detail?: unknown) {
    super(message);
  }
}

/** Call a Merge Agent Handler tool over MCP; returns the parsed JSON text content. */
/** Build the MCP URL for an arbitrary registered user (multi-user support). */
export function mcpUrlFor(registeredUserId: string): string {
  const base = process.env.MERGE_MCP_URL ?? "";
  return base.replace(/registered-users\/[0-9a-f-]+\/mcp/, `registered-users/${registeredUserId}/mcp`);
}

export async function callMergeTool<T = unknown>(
  toolName: string,
  args: Json,
  opts?: { live?: boolean; ru?: string }
): Promise<T> {
  const url = opts?.ru
    ? mcpUrlFor(opts.ru)
    : opts?.live
      ? process.env.MERGE_MCP_URL_LIVE
      : process.env.MERGE_MCP_URL;
  const key = process.env.MERGE_API_KEY;
  if (!url || !key) throw new MergeToolError("Merge env not configured");

  await ensureSession(url, key);
  const payloads = await post(url, key, {
    jsonrpc: "2.0",
    id: rpcId++,
    method: "tools/call",
    params: { name: toolName, arguments: args },
  });
  const result = payloads.find((p) => p.result || p.error) as
    | { result?: { content?: { type: string; text?: string }[]; isError?: boolean }; error?: { message?: string } }
    | undefined;

  if (!result) throw new MergeToolError(`No MCP response for ${toolName}`);
  if (result.error) {
    // stale session → retry once with a fresh handshake
    if (/session/i.test(result.error.message ?? "")) {
      sessions.delete(url);
      return callMergeTool<T>(toolName, args, opts);
    }
    throw new MergeToolError(result.error.message ?? "MCP error");
  }
  const text = result.result?.content?.find((c) => c.type === "text")?.text ?? "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = text;
  }
  if (parsed && typeof parsed === "object" && "error_reason" in (parsed as Json)) {
    throw new MergeToolError(
      String((parsed as Json).error_message ?? (parsed as Json).error_reason),
      parsed
    );
  }
  return parsed as T;
}
