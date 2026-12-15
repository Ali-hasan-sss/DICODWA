import { promises as fs } from "fs";
import path from "path";

export function heroUploadDir() {
  return path.join(process.cwd(), "public", "uploads", "hero");
}

export function localHeroFile(urlPath: string): string | null {
  if (!urlPath) return null;
  const stored =
    urlPath.startsWith("/uploads/hero/") || urlPath.startsWith("/api/uploads/hero/");
  if (!stored || urlPath.includes("..")) return null;
  const name = path.basename(urlPath);
  if (!name || name === "." || name === "..") return null;
  return path.join(heroUploadDir(), name);
}

export async function deleteHeroFile(urlPath: string) {
  const file = localHeroFile(urlPath);
  if (!file) return;
  await fs.unlink(file).catch(() => {});
}
