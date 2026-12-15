import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { deleteHeroFile, heroUploadDir } from "@/lib/hero-files";
import { getSiteSettings, saveSiteSettings } from "@/lib/store";

export const runtime = "nodejs";

const MAX_VIDEO_BYTES = 80 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const VIDEO_EXT: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

const IMAGE_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function extFromName(filename: string, allowed: string[]): string | null {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  return allowed.includes(ext) ? ext : null;
}

function collectUrls(value: FormDataEntryValue | null, extra: FormDataEntryValue[]): string[] {
  const urls = extra.map((item) => String(item || "").trim()).filter(Boolean);
  const replace = String(value || "").trim();
  if (replace) urls.push(replace);
  return urls;
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const kind = form.get("kind") === "image" ? "image" : form.get("kind") === "video" ? "video" : null;
  const file = form.get("file");
  if (!kind || !(file instanceof File) || file.size <= 0) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const ext =
    kind === "video"
      ? VIDEO_EXT[file.type] || extFromName(file.name, ["mp4", "webm", "mov"])
      : IMAGE_EXT[file.type] || extFromName(file.name, ["jpg", "jpeg", "png", "webp"]);
  if (!ext) {
    return NextResponse.json({ error: kind === "video" ? "bad_type" : "bad_image" }, { status: 400 });
  }
  if (file.size > (kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) {
    return NextResponse.json(
      { error: kind === "video" ? "too_large" : "image_too_large" },
      { status: 400 }
    );
  }

  const slideId = String(form.get("slideId") || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
  const storedExt = ext === "jpeg" ? "jpg" : ext;
  const name = `hero-${kind}-${slideId || "new"}-${Date.now()}.${storedExt}`;
  const dir = heroUploadDir();
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  const url = `/api/uploads/hero/${name}`;

  const drop = new Set(collectUrls(form.get("replace"), form.getAll("drop")));
  const settings = await getSiteSettings();
  const slide = slideId ? settings.heroSlides.find((item) => item.id === slideId) : undefined;
  if (slide) {
    if (kind === "video") {
      if (slide.video) drop.add(slide.video);
      if (slide.image) drop.add(slide.image);
      slide.media = "video";
      slide.video = url;
      slide.image = "";
    } else {
      if (slide.image) drop.add(slide.image);
      if (slide.video) drop.add(slide.video);
      if (slide.poster) drop.add(slide.poster);
      slide.media = "image";
      slide.image = url;
      slide.video = "";
      slide.poster = "";
    }
    await saveSiteSettings(settings);
  }

  for (const previous of drop) {
    if (previous !== url) await deleteHeroFile(previous);
  }

  return NextResponse.json({ url });
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { urls?: unknown; slideId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const urls = Array.isArray(body.urls) ? body.urls.map((item) => String(item || "")) : [];
  for (const url of urls) await deleteHeroFile(url);

  const slideId = String(body.slideId || "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (slideId) {
    const settings = await getSiteSettings();
    const index = settings.heroSlides.findIndex((item) => item.id === slideId);
    if (index >= 0) {
      if (settings.heroSlides.length > 1) {
        settings.heroSlides.splice(index, 1);
      } else {
        const slide = settings.heroSlides[0];
        for (const url of [slide.video, slide.image, slide.poster]) await deleteHeroFile(url);
        slide.video = "";
        slide.image = "";
        slide.poster = "";
      }
      await saveSiteSettings(settings);
    }
  }

  return NextResponse.json({ ok: true });
}
