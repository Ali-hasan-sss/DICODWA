import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { deleteShowcaseFile, showcaseUploadDir } from "@/lib/showcase-files";
import { getSiteSettings, saveSiteSettings } from "@/lib/store";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function extFromName(filename: string): string | null {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  if (ext === "jpeg" || ext === "jpg") return "jpg";
  if (ext === "png" || ext === "webp") return ext;
  return null;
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

  const file = form.get("file");
  if (!(file instanceof File) || file.size <= 0) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const ext = IMAGE_EXT[file.type] || extFromName(file.name);
  if (!ext) return NextResponse.json({ error: "bad_poster" }, { status: 400 });
  if (file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "poster_too_large" }, { status: 400 });
  }

  const imageId = String(form.get("imageId") || "").replace(/[^\w-]/g, "").slice(0, 40);
  const name = `frame-${imageId || "new"}-${Date.now()}.${ext}`;
  const dir = showcaseUploadDir();
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  const url = `/api/uploads/showcase/${name}`;

  const drop = new Set<string>();
  const replace = String(form.get("replace") || "").trim();
  if (replace) drop.add(replace);

  const settings = await getSiteSettings();
  const image = imageId ? settings.showcase.images.find((item) => item.id === imageId) : undefined;
  if (image) {
    if (image.src) drop.add(image.src);
    image.src = url;
    await saveSiteSettings(settings);
  }

  const stillUsed = new Set(settings.showcase.images.map((item) => item.src));
  for (const previous of drop) {
    if (!previous || previous === url || stillUsed.has(previous)) continue;
    await deleteShowcaseFile(previous);
  }

  return NextResponse.json({ url });
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { urls?: unknown; imageId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const urls = Array.isArray(body.urls) ? body.urls.map((item) => String(item || "")) : [];
  for (const url of urls) await deleteShowcaseFile(url);

  const imageId = String(body.imageId || "").replace(/[^\w-]/g, "");
  if (imageId) {
    const settings = await getSiteSettings();
    const index = settings.showcase.images.findIndex((item) => item.id === imageId);
    if (index >= 0) {
      const image = settings.showcase.images[index];
      await deleteShowcaseFile(image.src);
      settings.showcase.images.splice(index, 1);
      await saveSiteSettings(settings);
    }
  }

  return NextResponse.json({ ok: true });
}
