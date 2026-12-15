import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import type { Readable as NodeReadable } from "node:stream";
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

function openFileStream(file: string, signal: AbortSignal, start?: number, end?: number) {
  const node: NodeReadable =
    start === undefined ? createReadStream(file) : createReadStream(file, { start, end });
  const stop = () => {
    if (!node.destroyed) node.destroy();
  };
  node.on("error", () => stop());
  if (signal.aborted) stop();
  else signal.addEventListener("abort", stop, { once: true });

  return new ReadableStream<Uint8Array>({
    start(controller) {
      node.on("data", (chunk: Buffer | string) => {
        if (signal.aborted) {
          stop();
          return;
        }
        try {
          const bytes = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
          controller.enqueue(new Uint8Array(bytes));
        } catch {
          stop();
        }
      });
      node.on("end", () => {
        try {
          controller.close();
        } catch {
          stop();
        }
      });
      node.on("error", () => {
        stop();
        try {
          controller.error(new Error("upload stream failed"));
        } catch {
          /* The browser already closed the response. */
        }
      });
    },
    cancel() {
      stop();
    },
  });
}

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
    return new NextResponse(openFileStream(file, request.signal), {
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
  return new NextResponse(openFileStream(file, request.signal, start, end), {
    status: 206,
    headers: {
      ...headers,
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${size}`,
    },
  });
}
