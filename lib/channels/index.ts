// Delivery channels. The agent's messages are channel-agnostic; the web chat
// renders them today, Photon carries them to iMessage the moment their service
// is back (adapter below is complete but env-gated).

export interface OutboundMessage {
  to: string; // E.164 or chat id
  text: string;
}

export interface MessageChannel {
  name: string;
  enabled: boolean;
  send(msg: OutboundMessage): Promise<void>;
}

import { photonChannel } from "./photon";
import { telegramChannel } from "./telegram";

export function activeChannels(): MessageChannel[] {
  return [photonChannel, telegramChannel].filter((c) => c.enabled);
}

/** Fan a proactive agent message out to every live channel (web chat pulls; these push).
 *  `to` is empty — each adapter resolves its own default recipient from env. */
export async function broadcast(text: string): Promise<void> {
  await Promise.allSettled(activeChannels().map((c) => c.send({ to: "", text })));
}
