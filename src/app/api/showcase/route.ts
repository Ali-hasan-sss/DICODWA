import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { localShowcaseFile, showcaseUploadDir } from "@/lib/showcase-files";
import { normalizeShowcase } from "@/lib/showcase";
import { getSiteSettings, saveSiteSettings } from "@/lib/store";
import type { ShowcaseImage } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { showcase?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const showcase = normalizeShowcase(body.showcase);
  const previous = await getSiteSettings();
  await saveSiteSettings({ ...previous, showcase });
  await removeUnreferenced(showcase.images);

  return NextResponse.json({ showcase });
}

async function removeUnreferenced(images: ShowcaseImage[]) {
  const keep = new Set<string>();
  for (const image of images) {
    const file = localShowcaseFile(image.src);
    if (file) keep.add(path.basename(file));
  }
  const dir = showcaseUploadDir();
  const names = await fs.readdir(dir).catch(() => [] as string[]);
  for (const name of names) {
    if (keep.has(name)) continue;
    await fs.unlink(path.join(dir, name)).catch(() => {});
  }
}
