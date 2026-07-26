// Telegram delivery channel — real push messages to a real phone, tonight.
// Same MessageChannel interface as the (env-gated, service-down) Photon adapter:
// the agent doesn't know or care which messenger carries it.
import type { MessageChannel, OutboundMessage } from "./index";

const API = () => `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;

export const telegramChannel: MessageChannel = {
  name: "telegram",
  enabled: Boolean(process.env.TELEGRAM_BOT_TOKEN),
  async send(msg: OutboundMessage): Promise<void> {
    const chatId = msg.to || process.env.TELEGRAM_CHAT_ID;
    if (!chatId) throw new Error("no telegram chat id");
    const r = await fetch(`${API()}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: msg.text, link_preview_options: { is_disabled: true } }),
    });
    if (!r.ok) throw new Error(`telegram send failed: ${r.status} ${await r.text()}`);
  },
};

export async function sendTyping(chatId: string): Promise<void> {
  await fetch(`${API()}/sendChatAction`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, action: "typing" }),
  }).catch(() => {});
}
