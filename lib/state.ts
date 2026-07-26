// Connected-user registry and channel links.
// Azure Table Storage: one entity per user, so upserts are atomic per row and
// two people connecting at once can't clobber each other.
import { TableClient, odata } from "@azure/data-tables";

export interface ConnectedUser {
  ru: string; // Merge registered-user id (oura) or generated id (garmin)
  name: string;
  source?: "oura" | "garmin";
  slug?: string; // garmin: blob prefix for imported nights
  chatId?: string; // "imsg:+1555…" or a Telegram chat id, once linked
  connectedAt: string;
}

const PARTITION = "users";
const SETTINGS = "settings";

let client: TableClient | null = null;
function table(): TableClient {
  if (!client) {
    const cs = process.env.AZURE_STORAGE_CONNECTION_STRING;
    if (!cs) throw new Error("AZURE_STORAGE_CONNECTION_STRING not set");
    client = TableClient.fromConnectionString(cs, "users", { allowInsecureConnection: false });
  }
  return client;
}

// Table keys can't contain / \ # ?
const keyOf = (s: string) => s.replace(/[/\\#?]/g, "-");

interface UserEntity {
  partitionKey: string;
  rowKey: string;
  name?: string;
  source?: string;
  slug?: string;
  chatId?: string;
  connectedAt?: string;
}

function toUser(e: UserEntity): ConnectedUser {
  return {
    ru: e.rowKey,
    name: e.name ?? "someone",
    source: e.source as ConnectedUser["source"],
    slug: e.slug,
    chatId: e.chatId,
    connectedAt: e.connectedAt ?? "",
  };
}

export async function listUsers(): Promise<ConnectedUser[]> {
  const out: ConnectedUser[] = [];
  const iter = table().listEntities<UserEntity>({
    queryOptions: { filter: odata`PartitionKey eq ${PARTITION}` },
  });
  for await (const e of iter) out.push(toUser(e));
  return out;
}

export async function upsertUser(user: Partial<ConnectedUser> & { ru: string }): Promise<void> {
  const { ru, ...rest } = user;
  await table().upsertEntity(
    {
      partitionKey: PARTITION,
      rowKey: keyOf(ru),
      connectedAt: new Date().toISOString(),
      ...rest,
    },
    "Merge" // patch semantics: /link keeps the name, connect keeps the chatId
  );
}

export async function getDemoChat(): Promise<string | null> {
  try {
    const e = await table().getEntity<{ chatId?: string }>(SETTINGS, "demo-chat");
    return e.chatId ?? null;
  } catch {
    return null;
  }
}

export async function setDemoChat(chatId: string): Promise<void> {
  await table().upsertEntity({ partitionKey: SETTINGS, rowKey: "demo-chat", chatId }, "Replace");
}
