import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const TYPES: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

type Props = {
  params: Promise<{ path: string[] }>;
};

export async function GET(request: Request, { params }: Props) {
  const { path: parts } = await params;
  if (
    !parts?.length ||
    parts.some((part) => !part || part === "." || part === ".." || part.includes("\\") || part.includes("/"))
  ) {
    return new NextResponse(null, { status: 404 });
  }

  const root = path.resolve(process.cwd(), "public", "uploads");
  const file = path.resolve(root, ...parts);
  const relative = path.relative(root, file);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return new NextResponse(null, { status: 404 });
  }

  const type = TYPES[path.extname(file).slice(1).toLowerCase()];
  if (!type) return new NextResponse(null, { status: 404 });

  let size = 0;
  try {
    const info = await stat(file);
    if (!info.isFile()) return new NextResponse(null, { status: 404 });
    size = info.size;
  } catch {
    return new NextResponse(null, { status: 404 });
  }

  const headers = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=86400",
  };
  const range = request.headers.get("range");
  if (!range) {
    return new NextResponse(Readable.toWeb(createReadStream(file)) as ReadableStream, {
      headers: { ...headers, "Content-Length": String(size) },
    });
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!match) {
    return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  const start = match[1] ? Number(match[1]) : 0;
  let end = match[2] ? Number(match[2]) : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= size || start > end) {
    return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  end = Math.min(end, size - 1);
  return new NextResponse(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, {
    status: 206,
    headers: {
      ...headers,
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${size}`,
    },
  });
}
