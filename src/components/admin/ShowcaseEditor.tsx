"use client";

import { FormEvent, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { playableMediaUrl } from "@/lib/hero-slides";
import { ButtonSpinner, pushToast } from "@/components/Toast";
import type { ShowcaseImage, ShowcaseSection } from "@/lib/types";

type Props = {
  initial: ShowcaseSection;
  onUpdate?: (section: ShowcaseSection) => void;
};

type Lang = "en" | "ar";
type EditTarget = { kind: "kicker" } | { kind: "title" } | { kind: "text" } | { kind: "caption" };

const MAX_IMAGES = 8;

function emptyImage(): ShowcaseImage {
  return {
    id: `frame-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    src: "",
    alt: { en: "", ar: "" },
    caption: { en: "", ar: "" },
  };
}

function PencilIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"
      />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z" />
    </svg>
  );
}

function ImageIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="currentColor"
        d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm0 2v7.2l3.4-3.1 2.8 2.5 3.2-3.4L19 14.6V7H5zm0 10h14v.2l-5.2-4.6-3.1 3.3-2.7-2.4L5 16.4V17zm3.2-6.2a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2z"
      />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M9 3h6l1 2h4v2H4V5h4l1-2zm1 6h2v8h-2V9zm4 0h2v8h-2V9zM7 9h2v8H7V9z" />
    </svg>
  );
}

function Chevron({ dir }: { dir: "start" | "end" }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
      {dir === "end" ? (
        <path fill="currentColor" d="m8.6 4.6 1.4-1.4L18.8 12 10 20.8l-1.4-1.4L16 12z" />
      ) : (
        <path fill="currentColor" d="M15.4 4.6 8 12l7.4 7.4-1.4 1.4L5.2 12 14 3.2z" />
      )}
    </svg>
  );
}

export function ShowcaseEditor({ initial, onUpdate }: Props) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [section, setSection] = useState<ShowcaseSection>({
    kicker: { ...initial.kicker },
    title: { ...initial.title },
    text: { ...initial.text },
    images: initial.images.map((image) => ({ ...image })),
  });
  const [activeId, setActiveId] = useState(initial.images[0]?.id || "");
  const [previewLang, setPreviewLang] = useState<Lang>(locale === "ar" ? "ar" : "en");
  const [edit, setEdit] = useState<EditTarget | null>(null);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef("");
  const pendingRef = useRef<ShowcaseImage | null>(null);
  const sectionRef = useRef(section);
  sectionRef.current = section;

  const images = section.images;
  const active = images.find((image) => image.id === activeId) || images[0];
  const activeIndex = Math.max(0, images.findIndex((image) => image.id === active?.id));

  function publish(next: ShowcaseSection) {
    setSection(next);
    onUpdate?.(next);
  }

  function patch(partial: Partial<ShowcaseSection>) {
    publish({ ...section, ...partial });
  }

  function updateImage(id: string, imagePatch: Partial<ShowcaseImage>) {
    publish({
      ...section,
      images: images.map((image) => (image.id === id ? { ...image, ...imagePatch } : image)),
    });
  }

  function move(direction: -1 | 1) {
    if (!active) return;
    const index = images.findIndex((image) => image.id === active.id);
    const to = index + direction;
    if (index < 0 || to < 0 || to >= images.length) return;
    const next = [...images];
    const [item] = next.splice(index, 1);
    next.splice(to, 0, item);
    patch({ images: next });
  }

  function openPicker(id: string, pending: ShowcaseImage | null = null) {
    if (uploading) return;
    pendingRef.current = pending;
    pickRef.current = id;
    const input = fileRef.current;
    if (!input) return;
    input.value = "";
    input.click();
  }

  function startAdd() {
    if (images.length >= MAX_IMAGES) return;
    const image = emptyImage();
    openPicker(image.id, image);
  }

  function replaceImage(id: string) {
    openPicker(id, null);
  }

  async function removeFrame(id: string) {
    const image = images.find((item) => item.id === id);
    if (!image) return;
    if (!confirm(t("showcaseConfirmRemove"))) return;
    setRemovingId(id);
    const res = await fetch("/api/showcase/media", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageId: id, urls: image.src ? [image.src] : [] }),
    });
    setRemovingId("");
    if (!res.ok) {
      setStatus("error");
      pushToast("err", t("toastFailed"));
      return;
    }
    const next = images.filter((item) => item.id !== id);
    publish({ ...section, images: next });
    if (activeId === id) setActiveId(next[0]?.id || "");
    setEdit(null);
    setStatus("");
    pushToast("ok", t("toastDeleted"));
  }

  async function onFile(file: File | null) {
    const id = pickRef.current;
    const pending = pendingRef.current;
    if (!file) {
      if (pending?.id === id) pendingRef.current = null;
      return;
    }
    const current = sectionRef.current;
    const existing = current.images.find((item) => item.id === id);
    const image = existing || (pending?.id === id ? pending : null);
    if (!image) return;
    if (file.size > 8 * 1024 * 1024) {
      setStatus("poster_too_large");
      return;
    }
    const data = new FormData();
    data.set("file", file);
    data.set("imageId", image.id);
    if (image.src) data.set("replace", image.src);
    setUploading(true);
    setStatus("");
    const res = await fetch("/api/showcase/media", { method: "POST", body: data });
    setUploading(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setStatus(body.error || "error");
      return;
    }
    const saved = await res.json();
    const url = String(saved.url || "");
    const latest = sectionRef.current;
    const list = latest.images.some((item) => item.id === id)
      ? latest.images
      : [...latest.images, image];
    publish({
      ...latest,
      images: list.map((item) => (item.id === id ? { ...item, src: url } : item)),
    });
    setActiveId(id);
    pendingRef.current = null;
    setStatus("uploaded");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (section.images.some((image) => !image.src.trim())) {
      setStatus("needs_image");
      return;
    }
    setSaving(true);
    setStatus("");
    const res = await fetch("/api/showcase", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ showcase: section }),
    });
    setSaving(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setStatus(body.error || "error");
      pushToast("err", t("toastFailed"));
      return;
    }
    const saved = await res.json();
    const next = saved.showcase as ShowcaseSection;
    publish(next);
    if (active && !next.images.some((image) => image.id === active.id)) {
      setActiveId(next.images[0]?.id || "");
    }
    setStatus("saved");
    pushToast("ok", t("showcaseSaved"));
  }

  function message(code: string) {
    if (code === "saved") return t("showcaseSaved");
    if (code === "uploaded") return t("showcaseUploaded");
    if (code === "needs_image") return t("showcaseNeedsImage");
    if (code === "poster_too_large") return t("heroPosterTooLarge");
    if (code === "bad_poster") return t("heroBadPoster");
    return t("heroError");
  }

  const kicker = section.kicker[previewLang];
  const title = section.title[previewLang];
  const text = section.text[previewLang];
  const caption = active?.caption[previewLang] || "";
  const sheetTitle =
    edit?.kind === "kicker"
      ? t("showcaseEditKicker")
      : edit?.kind === "title"
        ? t("showcaseEditTitle")
        : edit?.kind === "text"
          ? t("showcaseEditText")
          : edit?.kind === "caption"
            ? t("showcaseEditCaption")
            : "";

  return (
    <form className="frames-live home-block home-showcase" onSubmit={save}>
      <div className="frames-live-bar">
        <div className="frames-langs" role="group" aria-label={t("heroPreview")}>
          <button type="button" aria-pressed={previewLang === "en"} onClick={() => setPreviewLang("en")}>
            EN
          </button>
          <button type="button" aria-pressed={previewLang === "ar"} onClick={() => setPreviewLang("ar")}>
            AR
          </button>
        </div>
        {images.length > 1 && active && (
          <>
            <button
              type="button"
              className="frames-icon frames-move"
              aria-label={t("heroEarlier")}
              disabled={activeIndex === 0}
              onClick={() => move(-1)}
            >
              <Chevron dir="start" />
            </button>
            <button
              type="button"
              className="frames-icon frames-move"
              aria-label={t("heroLater")}
              disabled={activeIndex === images.length - 1}
              onClick={() => move(1)}
            >
              <Chevron dir="end" />
            </button>
          </>
        )}
        <div className="frames-tools">
          <button type="submit" className={`btn-primary frames-save${saving || uploading ? " is-busy" : ""}`} disabled={saving || uploading} aria-busy={saving || uploading}>
            {(saving || uploading) && <ButtonSpinner />}
            {t("showcaseSave")}
          </button>
        </div>
      </div>

      <div className="section-content">
        <div className="showcase-intro" dir={previewLang === "ar" ? "rtl" : "ltr"}>
          <div className="frames-line">
            <p className={`eyebrow${kicker ? "" : " is-empty"}`}>{kicker || t("showcaseEditKicker")}</p>
            <button
              type="button"
              className="frames-pen"
              aria-label={`${t("heroEdit")} ${t("showcaseEditKicker")}`}
              onClick={() => setEdit({ kind: "kicker" })}
            >
              <PencilIcon />
            </button>
          </div>
          <div className="frames-line">
            <h2 className={`section-title${title ? "" : " is-empty"}`}>{title || t("showcaseEditTitle")}</h2>
            <button
              type="button"
              className="frames-pen"
              aria-label={`${t("heroEdit")} ${t("showcaseEditTitle")}`}
              onClick={() => setEdit({ kind: "title" })}
            >
              <PencilIcon />
            </button>
          </div>
          <div className="frames-line is-text">
            <p className={`section-lead${text ? "" : " is-empty"}`}>{text || t("showcaseEditText")}</p>
            <button
              type="button"
              className="frames-pen"
              aria-label={`${t("heroEdit")} ${t("showcaseEditText")}`}
              onClick={() => setEdit({ kind: "text" })}
            >
              <PencilIcon />
            </button>
          </div>
        </div>

        <div className="showcase-layout">
          <figure className="showcase-stage">
            {active?.src ? (
              <img src={playableMediaUrl(active.src)} alt={active.alt[previewLang] || ""} />
            ) : (
              <button type="button" className="frames-slot-add" aria-label={t("showcaseAdd")} onClick={startAdd}>
                <PlusIcon />
              </button>
            )}
            {active?.src && (
              <div className="frames-photo-actions">
                <button
                  type="button"
                  aria-label={t("showcaseFile")}
                  disabled={uploading}
                  onClick={() => openPicker(active.id)}
                >
                  <ImageIcon />
                </button>
                <button
                  type="button"
                  aria-label={t("showcaseRemove")}
                  aria-busy={removingId === active.id}
                  disabled={removingId === active.id}
                  onClick={() => removeFrame(active.id)}
                >
                  {removingId === active.id ? <ButtonSpinner /> : <TrashIcon />}
                </button>
              </div>
            )}
            {active && (
              <figcaption className="showcase-caption frames-caption" dir={previewLang === "ar" ? "rtl" : "ltr"}>
                <span className={caption ? "" : "is-empty"}>{caption || t("showcaseEditCaption")}</span>
                <button
                  type="button"
                  className="frames-pen on-photo"
                  aria-label={`${t("heroEdit")} ${t("showcaseEditCaption")}`}
                  onClick={() => setEdit({ kind: "caption" })}
                >
                  <PencilIcon />
                </button>
              </figcaption>
            )}
          </figure>

          {images.length > 0 && (
          <div className="showcase-thumbs">
            {images.map((image, index) => (
              <div
                key={image.id}
                className={`showcase-thumb${image.id === active?.id ? " active" : ""}`}
              >
                <button
                  type="button"
                  className="frames-thumb-select"
                  aria-pressed={image.id === active?.id}
                  aria-label={`${t("showcaseImage")} ${index + 1}`}
                  onClick={() => {
                    setActiveId(image.id);
                    setEdit(null);
                  }}
                />
                {image.src ? (
                  <img src={playableMediaUrl(image.src)} alt="" />
                ) : (
                  <span className="frames-thumb-empty">{index + 1}</span>
                )}
                {image.src && (
                  <div className="frames-photo-actions">
                    <button
                      type="button"
                      aria-label={t("showcaseFile")}
                      disabled={uploading}
                      onClick={() => openPicker(image.id)}
                    >
                      <ImageIcon />
                    </button>
                    <button
                      type="button"
                      aria-label={t("showcaseRemove")}
                      aria-busy={removingId === image.id}
                      disabled={removingId === image.id}
                      onClick={() => removeFrame(image.id)}
                    >
                      {removingId === image.id ? <ButtonSpinner /> : <TrashIcon />}
                    </button>
                  </div>
                )}
              </div>
            ))}
            {images.length < MAX_IMAGES && (
              <button type="button" className="frames-plus" aria-label={t("showcaseAdd")} onClick={startAdd}>
                <PlusIcon />
              </button>
            )}
          </div>
          )}
        </div>
      </div>

      {edit && (
        <div
          className="frames-edit"
          role="dialog"
          aria-modal="true"
          aria-label={sheetTitle}
          onKeyDown={(event) => {
            if (event.key === "Escape") setEdit(null);
            if (event.key === "Enter" && !(event.target instanceof HTMLTextAreaElement)) {
              event.preventDefault();
              setEdit(null);
            }
          }}
        >
          <h2>{sheetTitle}</h2>
          <p>{t("heroBoth")}</p>
          {edit.kind === "kicker" && (
            <PairFields
              en={section.kicker.en}
              ar={section.kicker.ar}
              english={t("english")}
              arabic={t("arabic")}
              onEn={(value) => patch({ kicker: { ...section.kicker, en: value } })}
              onAr={(value) => patch({ kicker: { ...section.kicker, ar: value } })}
            />
          )}
          {edit.kind === "title" && (
            <PairFields
              en={section.title.en}
              ar={section.title.ar}
              english={t("english")}
              arabic={t("arabic")}
              onEn={(value) => patch({ title: { ...section.title, en: value } })}
              onAr={(value) => patch({ title: { ...section.title, ar: value } })}
            />
          )}
          {edit.kind === "text" && (
            <PairFields
              multiline
              en={section.text.en}
              ar={section.text.ar}
              english={t("english")}
              arabic={t("arabic")}
              onEn={(value) => patch({ text: { ...section.text, en: value } })}
              onAr={(value) => patch({ text: { ...section.text, ar: value } })}
            />
          )}
          {edit.kind === "caption" && active && (
            <>
              <PairFields
                en={active.caption.en}
                ar={active.caption.ar}
                english={t("english")}
                arabic={t("arabic")}
                onEn={(value) => updateImage(active.id, { caption: { ...active.caption, en: value } })}
                onAr={(value) => updateImage(active.id, { caption: { ...active.caption, ar: value } })}
              />
              <p className="frames-edit-note">{t("showcaseEditAlt")}</p>
              <PairFields
                en={active.alt.en}
                ar={active.alt.ar}
                english={t("english")}
                arabic={t("arabic")}
                onEn={(value) => updateImage(active.id, { alt: { ...active.alt, en: value } })}
                onAr={(value) => updateImage(active.id, { alt: { ...active.alt, ar: value } })}
              />
            </>
          )}
          <button type="button" className="btn-primary frames-done" onClick={() => setEdit(null)}>
            {t("heroDone")}
          </button>
        </div>
      )}

      <input
        ref={fileRef}
        className="frames-file"
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          void onFile(event.target.files?.[0] || null);
        }}
      />
      {status && (
        <p className={`form-status ${status === "saved" || status === "uploaded" ? "ok" : "err"}`}>
          {message(status)}
        </p>
      )}
    </form>
  );
}

function PairFields({
  en,
  ar,
  english,
  arabic,
  onEn,
  onAr,
  multiline,
}: {
  en: string;
  ar: string;
  english: string;
  arabic: string;
  onEn: (value: string) => void;
  onAr: (value: string) => void;
  multiline?: boolean;
}) {
  return (
    <>
      <label>
        <span>{english}</span>
        {multiline ? (
          <textarea rows={3} value={en} onChange={(event) => onEn(event.target.value)} />
        ) : (
          <input value={en} onChange={(event) => onEn(event.target.value)} />
        )}
      </label>
      <label>
        <span>{arabic}</span>
        {multiline ? (
          <textarea dir="rtl" rows={3} value={ar} onChange={(event) => onAr(event.target.value)} />
        ) : (
          <input dir="rtl" value={ar} onChange={(event) => onAr(event.target.value)} />
        )}
      </label>
    </>
  );
}
