import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { heroUploadDir, localHeroFile } from "@/lib/hero-files";
import { normalizePlayback, sanitizeSlides } from "@/lib/hero-slides";
import { getSiteSettings, saveSiteSettings } from "@/lib/store";
import type { HeroSlide } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { slides?: unknown; autoplay?: unknown; intervalSeconds?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const slides = sanitizeSlides(body.slides);
  const heroPlayback = normalizePlayback({
    autoplay: body.autoplay !== false,
    intervalSeconds: Number(body.intervalSeconds),
  });
  const previous = await getSiteSettings();
  await saveSiteSettings({ ...previous, heroSlides: slides, heroPlayback });
  await removeUnreferenced(slides);

  return NextResponse.json({ heroSlides: slides, heroPlayback });
}

async function removeUnreferenced(slides: HeroSlide[]) {
  const keep = new Set<string>();
  for (const slide of slides) {
    for (const url of [slide.video, slide.image, slide.poster]) {
      const file = localHeroFile(url);
      if (file) keep.add(path.basename(file));
    }
  }
  const dir = heroUploadDir();
  const names = await fs.readdir(dir).catch(() => [] as string[]);
  for (const name of names) {
    if (keep.has(name)) continue;
    await fs.unlink(path.join(dir, name)).catch(() => {});
  }
}
