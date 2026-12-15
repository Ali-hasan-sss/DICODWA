import { promises as fs } from "fs";
import path from "path";
import { artworkMediaSrcs } from "./artwork-media";
import type { Artwork } from "./types";

export function artworkUploadDir() {
  return path.join(process.cwd(), "public", "uploads", "artworks");
}

export function artworkImageSrcs(artwork: Pick<Artwork, "image" | "media">): string[] {
  return artworkMediaSrcs(artwork);
}

export function localArtworkFile(urlPath: string): string | null {
  if (!urlPath) return null;
  const stored =
    urlPath.startsWith("/uploads/artworks/") || urlPath.startsWith("/api/uploads/artworks/");
  if (!stored || urlPath.includes("..")) return null;
  const name = path.basename(urlPath);
  if (!name || name === "." || name === "..") return null;
  return path.join(artworkUploadDir(), name);
}

export async function deleteArtworkFile(urlPath: string) {
  const file = localArtworkFile(urlPath);
  if (!file) return;
  await fs.unlink(file).catch(() => {});
}
