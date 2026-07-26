// Onboarding: create a Merge registered user for a new person and hand back
// the Oura magic link. Anyone can connect their own ring — fully multi-user.
import { NextRequest, NextResponse } from "next/server";
import { callMergeTool } from "@/lib/merge";
import { upsertUser } from "@/lib/state";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { name } = (await req.json()) as { name?: string };
    const clean = (name ?? "").trim().slice(0, 40) || "sleeper";
    const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

    const r = await fetch("https://ah-api.merge.dev/api/v1/registered-users", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.MERGE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        origin_user_id: `${slug}-${Date.now().toString(36)}`,
        origin_user_name: clean,
      }),
    });
    const user = await r.json();
    if (!r.ok || !user.id) {
      return NextResponse.json({ error: JSON.stringify(user).slice(0, 200) }, { status: 502 });
    }

    const auth = await callMergeTool<{ magic_link_url?: string; message?: string }>(
      "authenticate_oura",
      {},
      { ru: user.id }
    );
    const link =
      auth?.magic_link_url ??
      (typeof auth === "string" ? (auth as string).match(/https:\S+magic-link\S+/)?.[0] : undefined);
    if (!link) return NextResponse.json({ error: "no magic link returned" }, { status: 502 });

    await upsertUser({ ru: user.id, name: clean }).catch((e) =>
      console.warn("[connect] registry write failed:", (e as Error).message)
    );

    return NextResponse.json({ ru: user.id, name: clean, magicLink: link, linkCode: user.id.slice(0, 8) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
