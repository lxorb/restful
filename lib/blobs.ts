// Imported wearable nights live in Azure Blob Storage — one JSON blob per
// night, keyed by user slug. Plain object storage: no commits, no SHAs, no
// read-modify-write races.
import { ContainerClient } from "@azure/storage-blob";

let container: ContainerClient | null = null;
function client(): ContainerClient {
  if (!container) {
    const cs = process.env.AZURE_STORAGE_CONNECTION_STRING;
    if (!cs) throw new Error("AZURE_STORAGE_CONNECTION_STRING not set");
    const { BlobServiceClient } = require("@azure/storage-blob") as typeof import("@azure/storage-blob");
    container = BlobServiceClient.fromConnectionString(cs).getContainerClient("nights");
  }
  return container;
}

export async function putJson(path: string, value: unknown): Promise<void> {
  const body = JSON.stringify(value);
  await client().getBlockBlobClient(path).upload(body, Buffer.byteLength(body), {
    blobHTTPHeaders: { blobContentType: "application/json" },
  });
}

export async function getJson<T>(path: string): Promise<T> {
  const buf = await client().getBlockBlobClient(path).downloadToBuffer();
  return JSON.parse(buf.toString("utf8")) as T;
}

export async function listPrefix(prefix: string): Promise<string[]> {
  const names: string[] = [];
  for await (const b of client().listBlobsFlat({ prefix })) names.push(b.name);
  return names;
}
