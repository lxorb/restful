// Garmin onboarding: one-shot import from Garmin Connect (Venu 3 / Venu 2 Plus
// and any Pulse-Ox-at-night Garmin). Credentials are used for this login only
// and never stored anywhere — the imported nights are what persists.
import { NextRequest, NextResponse } from "next/server";
import { importGarminNights } from "@/lib/garmin";
import { upsertUser } from "@/lib/state";

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const { name, email, password } = (await req.json()) as {
      name?: string;
      email?: string;
      password?: string;
    };
    if (!email || !password) {
      return NextResponse.json({ error: "email and password required" }, { status: 400 });
    }
    const clean = (name ?? "").trim().slice(0, 40) || "sleeper";
    const slug =
      clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") +
      "-" +
      Date.now().toString(36).slice(-4);

    const result = await importGarminNights(email, password, slug);

    const ru = crypto.randomUUID();
    await upsertUser({ ru, name: clean, source: "garmin", slug }).catch((e) =>
      console.warn("[garmin-import] registry write failed:", (e as Error).message)
    );

    return NextResponse.json({
      ...result,
      ru,
      linkCode: ru.slice(0, 8),
      note:
        result.nightsWithSpo2 === 0
          ? "Heads up: no SpO2 readings found — turn on all-night Pulse Ox on the watch for apnea screening."
          : undefined,
    });
  } catch (e) {
    const msg = (e as Error).message;
    const friendly = /401|403|credential|password|login/i.test(msg)
      ? "Garmin didn't accept that login. Double-check email and password (MFA-protected accounts aren't supported)."
      : msg;
    return NextResponse.json({ error: friendly }, { status: 502 });
  }
}
