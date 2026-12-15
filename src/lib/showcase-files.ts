import { promises as fs } from "fs";
import path from "path";

export function showcaseUploadDir() {
  return path.join(process.cwd(), "public", "uploads", "showcase");
}

export function localShowcaseFile(urlPath: string): string | null {
  if (!urlPath) return null;
  const stored =
    urlPath.startsWith("/uploads/showcase/") || urlPath.startsWith("/api/uploads/showcase/");
  if (!stored || urlPath.includes("..")) return null;
  const name = path.basename(urlPath);
  if (!name || name === "." || name === "..") return null;
  return path.join(showcaseUploadDir(), name);
}

export async function deleteShowcaseFile(urlPath: string) {
  const file = localShowcaseFile(urlPath);
  if (!file) return;
  await fs.unlink(file).catch(() => {});
}
