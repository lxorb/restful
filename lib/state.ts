// Tiny persistent state, stored as JSON files in the data repo THROUGH Merge's
// GitHub connector (no extra infra). Used for the connected-user registry and
// Telegram chat links. Hackathon-scale: last-write-wins with one retry.
import { callMergeTool } from "./merge";

const OWNER = process.env.DATA_REPO_OWNER ?? "lxorb";
const REPO = process.env.DATA_REPO_NAME ?? "restful-nights";

export interface ConnectedUser {
  ru: string; // Merge registered-user id (oura) or generated id (garmin)
  name: string;
  source?: "oura" | "garmin";
  slug?: string; // garmin: path key under garmin/<slug>/ in the data repo
  chatId?: string; // Telegram chat once /link'ed
  connectedAt: string;
}

interface GhFile {
  sha?: string;
  content?: string;
  encoding?: string;
}

async function readFile(path: string): Promise<{ sha: string | null; text: string | null }> {
  try {
    const res = await callMergeTool<GhFile>("github__get_file_contents", {
      input: { owner: OWNER, repo: REPO, path, ref: "main" },
    });
    if (res?.content) {
      return { sha: res.sha ?? null, text: Buffer.from(res.content, "base64").toString("utf8") };
    }
    return { sha: null, text: null };
  } catch {
    return { sha: null, text: null };
  }
}

async function writeFile(path: string, text: string, sha: string | null, message: string): Promise<void> {
  await callMergeTool("github__create_or_update_file", {
    input: {
      owner: OWNER,
      repo: REPO,
      path,
      message,
      content: Buffer.from(text, "utf8").toString("base64"),
      sha,
      branch: "main",
      committer: null,
      author: null,
    },
  });
}

export async function listUsers(): Promise<ConnectedUser[]> {
  const { text } = await readFile("state/users.json");
  if (!text) return [];
  try {
    return (JSON.parse(text).users ?? []) as ConnectedUser[];
  } catch {
    return [];
  }
}

export async function upsertUser(user: Partial<ConnectedUser> & { ru: string }): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { sha, text } = await readFile("state/users.json");
    let users: ConnectedUser[] = [];
    try {
      users = text ? (JSON.parse(text).users ?? []) : [];
    } catch {}
    const idx = users.findIndex((u) => u.ru === user.ru);
    if (idx >= 0) users[idx] = { ...users[idx], ...user };
    else users.push({ name: "someone", connectedAt: new Date().toISOString(), ...user } as ConnectedUser);
    try {
      await writeFile("state/users.json", JSON.stringify({ users }, null, 2), sha, "update users");
      return;
    } catch (e) {
      if (attempt === 1) throw e;
    }
  }
}

export async function getDemoChat(): Promise<string | null> {
  const { text } = await readFile("state/telegram.json");
  try {
    return text ? (JSON.parse(text).chatId ?? null) : null;
  } catch {
    return null;
  }
}

export async function setDemoChat(chatId: string): Promise<void> {
  const { sha } = await readFile("state/telegram.json");
  await writeFile("state/telegram.json", JSON.stringify({ chatId }), sha, "telegram chat");
}
