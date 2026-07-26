// Photon (tryphoton.ai) iMessage channel — LIVE via spectrum-ts.
// Shared-line rules: a recipient must text the assigned number once, after
// which proactive sends into that thread work. Registered users get their
// assigned number from POST /projects/{id}/users/.
import type { MessageChannel, OutboundMessage } from "./index";

type ImNarrowed = {
  user: (addr: string) => Promise<unknown>;
  space: { create: (u: unknown) => Promise<{ send: (t: string) => Promise<unknown> }> };
};

let imPromise: Promise<ImNarrowed> | null = null;

async function getIm(): Promise<ImNarrowed> {
  if (!imPromise) {
    imPromise = (async () => {
      const { Spectrum } = await import("spectrum-ts");
      const { imessage } = await import("spectrum-ts/providers");
      const app = await Spectrum({
        projectId: process.env.PHOTON_PROJECT_ID!,
        projectSecret: process.env.PHOTON_PROJECT_SECRET!,
        providers: [imessage.config()],
      });
      return imessage(app) as unknown as ImNarrowed;
    })();
  }
  return imPromise;
}

export const photonChannel: MessageChannel = {
  name: "photon-imessage",
  enabled:
    process.env.PHOTON_ENABLED === "1" &&
    Boolean(process.env.PHOTON_PROJECT_ID && process.env.PHOTON_PROJECT_SECRET),
  async send(msg: OutboundMessage): Promise<void> {
    const to = msg.to || process.env.DEMO_PHONE || "";
    if (!to) throw new Error("photon: no recipient");
    const im = await getIm();
    const user = await im.user(to);
    const dm = await im.space.create(user);
    // iMessage has no titled hyperlinks — a bare URL renders as a tappable preview
    await dm.send(msg.text.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, "$2"));
  },
};

/** Send several texts as separate bubbles, in order. */
export async function sendPhotonBurst(to: string, texts: string[]): Promise<void> {
  for (const t of texts) {
    await photonChannel.send({ to, text: t });
    await new Promise((r) => setTimeout(r, 700));
  }
}

/** Send a PNG into the thread (the graph that rides along with the morning text). */
export async function sendPhotonImage(to: string, png: Buffer, name = "nights.png"): Promise<void> {
  const { attachment } = await import("spectrum-ts");
  const im = await getIm();
  const user = await im.user(to || process.env.DEMO_PHONE || "");
  const dm = await im.space.create(user);
  await dm.send(attachment(png, { mimeType: "image/png", name }) as never);
}
