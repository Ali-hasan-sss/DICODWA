import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { getSiteSettings, saveSiteSettings } from "@/lib/store";
import { normalizeWhatsapp } from "@/lib/whatsapp";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const whatsapp = normalizeWhatsapp((body as { whatsapp?: unknown }).whatsapp);
  const raw = String((body as { whatsapp?: unknown }).whatsapp || "").trim();
  if (raw && !whatsapp) {
    return NextResponse.json({ error: "bad_number" }, { status: 400 });
  }

  const previous = await getSiteSettings();
  await saveSiteSettings({ ...previous, whatsapp });
  return NextResponse.json({ whatsapp });
}
