import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { normalizeFilmUrl } from "@/lib/film";
import { getSiteSettings, saveSiteSettings } from "@/lib/store";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const raw = String((body as { filmUrl?: unknown }).filmUrl ?? "").trim();
  const filmUrl = normalizeFilmUrl((body as { filmUrl?: unknown }).filmUrl);
  if (raw && !filmUrl) {
    return NextResponse.json({ error: "bad_url" }, { status: 400 });
  }

  const previous = await getSiteSettings();
  await saveSiteSettings({ ...previous, filmUrl });
  return NextResponse.json({ filmUrl });
}
