"use client";

import { DragEvent, PointerEvent, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { playableMediaUrl } from "@/lib/hero-slides";

export type ArtworkPhoto = {
  id: string;
  type: "image" | "video";
  src: string;
  poster?: string;
};

const MAX_ITEMS = 12;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 80 * 1024 * 1024;

type Props = {
  photos: ArtworkPhoto[];
  savedSrcs: string[];
  onChange: (photos: ArtworkPhoto[]) => void;
};

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4l1-2zm1 6h2v8h-2V9zm4 0h2v8h-2V9zM7 9h2v8H7V9z" />
    </svg>
  );
}

async function deleteUploaded(url: string) {
  await fetch("/api/artworks/media", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
}

function clipUrls(clip: Pick<ArtworkPhoto, "src" | "poster">) {
  return [clip.src, clip.poster].filter((url): url is string => Boolean(url));
}

function mediaKind(file: File): "image" | "video" | null {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (file.type.startsWith("image/") || ["jpg", "jpeg", "png", "webp"].includes(ext)) return "image";
  if (file.type.startsWith("video/") || ["mp4", "webm", "mov"].includes(ext)) return "video";
  return null;
}

export function ArtworkPhotoField({ photos, savedSrcs, onChange }: Props) {
  const t = useTranslations("admin");
  const fileRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ index: number; x: number; y: number; moved: boolean } | null>(null);
  const photosRef = useRef(photos);
  const aliveRef = useRef(true);
  photosRef.current = photos;
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  function reorder(from: number, to: number) {
    if (from === to || from < 0 || to < 0) return;
    const next = [...photosRef.current];
    if (to >= next.length) return;
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    photosRef.current = next;
    onChange(next);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>, index: number) {
    if (event.pointerType !== "touch" || event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button")) return;
    dragRef.current = { index, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 8) return;
    drag.moved = true;
    const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-photo-index]");
    const to = Number(hit?.dataset.photoIndex);
    if (!Number.isInteger(to) || to === drag.index) return;
    reorder(drag.index, to);
    drag.index = to;
  }

  function onDragStart(event: DragEvent<HTMLDivElement>, index: number) {
    if ((event.target as HTMLElement).closest("button")) {
      event.preventDefault();
      return;
    }
    dragRef.current = { index, x: event.clientX, y: event.clientY, moved: true };
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(index));
  }

  function onDragOver(event: DragEvent<HTMLDivElement>, index: number) {
    event.preventDefault();
    const drag = dragRef.current;
    if (!drag || drag.index === index) return;
    reorder(drag.index, index);
    drag.index = index;
  }

  async function removePhoto(photo: ArtworkPhoto) {
    onChange(photos.filter((item) => item.id !== photo.id));
    for (const url of clipUrls(photo)) {
      if (!savedSrcs.includes(url)) await deleteUploaded(url);
    }
  }

  async function onFiles(list: FileList | null) {
    const files = Array.from(list || []);
    if (!files.length) return;
    setError("");
    setUploading(true);
    for (const file of files) {
      if (!aliveRef.current) break;
      if (photosRef.current.length >= MAX_ITEMS) break;
      const kind = mediaKind(file);
      if (!kind) {
        setError("bad_type");
        break;
      }
      if (file.size > (kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) {
        setError(kind === "video" ? "video_large" : "too_large");
        break;
      }
      const data = new FormData();
      data.set("kind", kind);
      data.set("file", file);
      const res = await fetch("/api/artworks/media", { method: "POST", body: data });
      if (!aliveRef.current) {
        if (res.ok) {
          const abandoned = await res.json().catch(() => ({}));
          if (abandoned.url) await deleteUploaded(String(abandoned.url));
        }
        break;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(
          body.error === "bad_video"
            ? "bad_video"
            : body.error === "bad_poster"
              ? "bad_type"
              : body.error === "video_too_large"
                ? "video_large"
                : body.error === "poster_too_large"
                  ? "too_large"
                  : "error"
        );
        break;
      }
      const saved = await res.json();
      const src = String(saved.url || "");
      if (!src) continue;
      const next = [
        ...photosRef.current,
        {
          id: `media-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          type: saved.type === "video" ? "video" as const : "image" as const,
          src,
        },
      ];
      photosRef.current = next;
      onChange(next);
    }
    if (aliveRef.current) setUploading(false);
  }

  const message =
    error === "too_large"
      ? t("artworkPhotoLarge")
      : error === "video_large"
        ? t("artworkVideoLarge")
        : error === "bad_video"
          ? t("artworkVideoType")
          : error === "bad_type"
            ? t("artworkPhotoType")
            : error
              ? t("artworkPhotoError")
              : "";

  const coverId = photos.find((photo) => photo.type === "image")?.id;

  return (
    <div className="artwork-photos">
      <span>{t("artworkPhotos")}</span>
      <p>{t("artworkPhotosHelp")}</p>
      <div className="artwork-photo-grid">
        {photos.map((photo, index) => (
          <div
            key={photo.id}
            className="artwork-photo"
            data-photo-index={index}
            draggable
            tabIndex={0}
            aria-label={
              photo.id === coverId
                ? t("artworkCover")
                : photo.type === "video"
                  ? t("artworkVideo")
                  : String(index + 1)
            }
            onPointerDown={(event) => onPointerDown(event, index)}
            onPointerMove={onPointerMove}
            onPointerUp={(event) => {
              if (event.pointerType === "touch") dragRef.current = null;
            }}
            onPointerCancel={(event) => {
              if (event.pointerType === "touch") dragRef.current = null;
            }}
            onDragStart={(event) => onDragStart(event, index)}
            onDragOver={(event) => onDragOver(event, index)}
            onDrop={(event) => event.preventDefault()}
            onDragEnd={() => {
              dragRef.current = null;
            }}
          >
            {photo.type === "video" ? (
              <video src={playableMediaUrl(photo.src)} muted playsInline preload="metadata" draggable={false} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={playableMediaUrl(photo.src)} alt="" draggable={false} />
            )}
            {photo.id === coverId && <span className="artwork-photo-cover">{t("artworkCover")}</span>}
            {photo.type === "video" && <span className="artwork-photo-kind">{t("artworkVideo")}</span>}
            <button type="button" aria-label={t("delete")} onClick={() => removePhoto(photo)}>
              <TrashIcon />
            </button>
          </div>
        ))}
        {photos.length < MAX_ITEMS && (
          <button
            type="button"
            className="artwork-photo-add"
            aria-label={t("artworkAddPhoto")}
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            +
          </button>
        )}
      </div>
      <input
        ref={fileRef}
        className="frames-file"
        type="file"
        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mov"
        multiple
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          void onFiles(event.target.files);
          event.target.value = "";
        }}
      />
      {message && <p className="form-status err">{message}</p>}
    </div>
  );
}

export async function deleteUnsavedArtworkPhotos(photos: ArtworkPhoto[], savedSrcs: string[]) {
  const urls = photos.flatMap(clipUrls).filter((url) => !savedSrcs.includes(url));
  await Promise.all(urls.map((url) => deleteUploaded(url)));
}

export async function deleteRemovedArtworkPhotos(savedSrcs: string[], nextSrcs: string[]) {
  await Promise.all(
    savedSrcs
      .filter((src) => src && !nextSrcs.includes(src))
      .map((src) => deleteUploaded(src))
  );
}
