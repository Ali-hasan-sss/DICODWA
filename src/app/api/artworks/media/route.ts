import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  artworkImageSrcs,
  artworkUploadDir,
  deleteArtworkFile,
} from "@/lib/artwork-files";
import { getArtworks } from "@/lib/store";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 80 * 1024 * 1024;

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
  if (ext === "jpeg") return allowed.includes("jpg") ? "jpg" : null;
  return allowed.includes(ext) ? ext : null;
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

  const kind = form.get("kind") === "video" ? "video" : form.get("kind") === "image" ? "image" : null;
  const file = form.get("file");
  if (!kind || !(file instanceof File) || file.size <= 0) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const ext =
    kind === "video"
      ? VIDEO_EXT[file.type] || extFromName(file.name, ["mp4", "webm", "mov"])
      : IMAGE_EXT[file.type] || extFromName(file.name, ["jpg", "png", "webp"]);
  if (!ext) {
    return NextResponse.json({ error: kind === "video" ? "bad_video" : "bad_poster" }, { status: 400 });
  }
  if (file.size > (kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) {
    return NextResponse.json(
      { error: kind === "video" ? "video_too_large" : "poster_too_large" },
      { status: 400 }
    );
  }

  const name = `art-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const dir = artworkUploadDir();
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  const url = `/api/uploads/artworks/${name}`;

  const replace = String(form.get("replace") || "").trim();
  if (replace && replace !== url) {
    const used = new Set((await getArtworks()).flatMap(artworkImageSrcs));
    if (!used.has(replace)) await deleteArtworkFile(replace);
  }

  return NextResponse.json({ url, type: kind });
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { url?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const url = String(body.url || "");
  const used = new Set((await getArtworks()).flatMap(artworkImageSrcs));
  if (!used.has(url)) await deleteArtworkFile(url);
  return NextResponse.json({ ok: true });
}
