// Telegram delivery channel — real push messages to a real phone, tonight.
// Same MessageChannel interface as the (env-gated, service-down) Photon adapter:
// the agent doesn't know or care which messenger carries it.
import type { MessageChannel, OutboundMessage } from "./index";

const API = () => `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;

const MD_LINK = /\[([^\]]+)\]\((https?:[^)\s]+)\)/g;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const telegramChannel: MessageChannel = {
  name: "telegram",
  enabled: Boolean(process.env.TELEGRAM_BOT_TOKEN),
  async send(msg: OutboundMessage): Promise<void> {
    const chatId = msg.to || process.env.TELEGRAM_CHAT_ID;
    if (!chatId) throw new Error("no telegram chat id");
    // markdown links -> native tappable links
    const hasLink = MD_LINK.test(msg.text);
    MD_LINK.lastIndex = 0;
    const body = hasLink
      ? {
          chat_id: chatId,
          text: esc(msg.text).replace(MD_LINK, (_, t, u) => `<a href="${u}">${t}</a>`),
          parse_mode: "HTML",
        }
      : { chat_id: chatId, text: msg.text, link_preview_options: { is_disabled: true } };
    const r = await fetch(`${API()}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(`telegram send failed: ${r.status} ${await r.text()}`);
  },
};

export async function sendTelegramLocation(chatId: string, lat: number, lng: number): Promise<void> {
  await fetch(`${API()}/sendLocation`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, latitude: lat, longitude: lng }),
  });
}

export async function sendTelegramPhoto(chatId: string, photoUrl: string): Promise<void> {
  await fetch(`${API()}/sendPhoto`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, photo: photoUrl }),
  });
}

export async function sendTyping(chatId: string): Promise<void> {
  await fetch(`${API()}/sendChatAction`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, action: "typing" }),
  }).catch(() => {});
}
