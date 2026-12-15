"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { isSafeHref, playableMediaUrl } from "@/lib/hero-slides";
import { ButtonSpinner, pushToast } from "@/components/Toast";
import type { HeroPlayback, HeroSlide } from "@/lib/types";

type Props = {
  initialSlides: HeroSlide[];
  initialPlayback: HeroPlayback;
  onUpdate?: (slides: HeroSlide[], playback: HeroPlayback) => void;
};

type Lang = "en" | "ar";
type EditTarget = { kind: "title" } | { kind: "subtitle" } | { kind: "button"; index: number };

function emptySlide(): HeroSlide {
  return {
    id: `slide-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    media: "image",
    video: "",
    image: "",
    poster: "",
    title: { en: "", ar: "" },
    subtitle: { en: "", ar: "" },
    buttons: [{ label: { en: "", ar: "" }, href: "#gallery" }],
  };
}

function hasBackground(slide: HeroSlide) {
  return slide.media === "image" ? Boolean(slide.image || slide.poster) : Boolean(slide.video);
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

function VideoIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
      <path fill="currentColor" d="M4 6h11a2 2 0 0 1 2 2v1.2l3-1.7v9l-3-1.7V16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />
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

export function HeroSlidesEditor({ initialSlides, initialPlayback, onUpdate }: Props) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [slides, setSlides] = useState<HeroSlide[]>(initialSlides);
  const [activeId, setActiveId] = useState(initialSlides[0]?.id || "");
  const [previewLang, setPreviewLang] = useState<Lang>(locale === "ar" ? "ar" : "en");
  const [edit, setEdit] = useState<EditTarget | null>(null);
  const [autoplay, setAutoplay] = useState(initialPlayback.autoplay);
  const [intervalSeconds, setIntervalSeconds] = useState(
    Math.min(60, Math.max(1, initialPlayback.intervalSeconds || 7))
  );
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState("");
  const [uploading, setUploading] = useState(false);
  const slidesRef = useRef(slides);
  const fileRef = useRef<HTMLInputElement>(null);
  const kindRef = useRef<"image" | "video">("image");
  const targetRef = useRef("");
  const playRef = useRef({ autoplay, intervalSeconds });
  slidesRef.current = slides;
  playRef.current = { autoplay, intervalSeconds };

  const active = slides.find((slide) => slide.id === activeId) || slides[0];
  const activeIndex = Math.max(0, slides.findIndex((slide) => slide.id === active?.id));

  useEffect(() => {
    setEdit(null);
  }, [activeId]);

  function publish(next: HeroSlide[], playback = playRef.current) {
    setSlides(next);
    onUpdate?.(next, playback);
  }

  function update(id: string, patch: Partial<HeroSlide>) {
    publish(slides.map((slide) => (slide.id === id ? { ...slide, ...patch } : slide)));
  }

  function move(id: string, direction: -1 | 1) {
    const index = slides.findIndex((slide) => slide.id === id);
    const to = index + direction;
    if (index < 0 || to < 0 || to >= slides.length) return;
    const next = [...slides];
    const [item] = next.splice(index, 1);
    next.splice(to, 0, item);
    publish(next);
  }

  function addSlide() {
    if (slides.length >= 8) return;
    const slide = emptySlide();
    publish([...slides, slide]);
    setActiveId(slide.id);
  }

  async function removeSlide(id: string) {
    if (slides.length < 2) return;
    if (!confirm(t("heroConfirmRemove"))) return;
    const slide = slides.find((item) => item.id === id);
    if (!slide) return;
    setRemovingId(id);
    const res = await fetch("/api/hero/media", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slideId: id,
        urls: [slide.video, slide.image, slide.poster].filter(Boolean),
      }),
    });
    setRemovingId("");
    if (!res.ok) {
      setStatus("error");
      pushToast("err", t("toastFailed"));
      return;
    }
    const next = slides.filter((item) => item.id !== id);
    publish(next);
    if (activeId === id) setActiveId(next[0]?.id || "");
    setStatus("");
    pushToast("ok", t("toastDeleted"));
  }

  function addButton() {
    if (!active || active.buttons.length >= 4) return;
    const buttons = [...active.buttons, { label: { en: "", ar: "" }, href: "#gallery" }];
    update(active.id, { buttons });
    setEdit({ kind: "button", index: buttons.length - 1 });
  }

  function chooseFile(kind: "image" | "video") {
    if (!active || uploading) return;
    kindRef.current = kind;
    targetRef.current = active.id;
    const input = fileRef.current;
    if (!input) return;
    input.accept =
      kind === "video"
        ? "video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        : "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
    input.value = "";
    input.click();
  }

  async function onFile(file: File | null) {
    const id = targetRef.current;
    const kind = kindRef.current;
    const slide = slides.find((item) => item.id === id);
    if (!file || !slide) return;
    if (kind === "video" && file.size > 80 * 1024 * 1024) {
      setStatus("too_large");
      return;
    }
    if (kind === "image" && file.size > 8 * 1024 * 1024) {
      setStatus("image_too_large");
      return;
    }
    const data = new FormData();
    data.set("file", file);
    data.set("kind", kind);
    data.set("slideId", id);
    const previous = kind === "video" ? slide.video : slide.image;
    if (previous) data.set("replace", previous);
    if (kind === "video" && slide.image) data.append("drop", slide.image);
    if (kind === "image" && slide.video) data.append("drop", slide.video);
    if (kind === "image" && slide.poster) data.append("drop", slide.poster);
    setUploading(true);
    setStatus("");
    const res = await fetch("/api/hero/media", { method: "POST", body: data });
    setUploading(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setStatus(body.error || "error");
      pushToast("err", t("heroError"));
      return;
    }
    const saved = await res.json();
    const url = String(saved.url || "");
    const next = slidesRef.current.map((item) =>
      item.id === id
        ? kind === "video"
          ? { ...item, media: "video" as const, video: url, image: "" }
          : { ...item, media: "image" as const, image: url, video: "", poster: "" }
        : item
    );
    publish(next);
    setStatus("uploaded");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    for (const slide of slides) {
      for (const button of slide.buttons) {
        const labeled = button.label.en.trim() || button.label.ar.trim();
        if (labeled && !isSafeHref(button.href)) {
          setStatus("bad_url");
          return;
        }
      }
    }
    const payload = slides.map((slide) => ({
      ...slide,
      buttons: slide.buttons.filter(
        (button) => button.label.en.trim() || button.label.ar.trim() || button.href.trim()
      ),
    }));
    setSaving(true);
    setStatus("");
    const res = await fetch("/api/hero", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slides: payload, autoplay, intervalSeconds }),
    });
    setSaving(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setStatus(body.error || "error");
      pushToast("err", t("heroError"));
      return;
    }
    const saved = await res.json();
    const next = (saved.heroSlides || payload) as HeroSlide[];
    const playback: HeroPlayback = saved.heroPlayback || { autoplay, intervalSeconds };
    setAutoplay(playback.autoplay !== false);
    setIntervalSeconds(playback.intervalSeconds || intervalSeconds);
    publish(next, playback);
    if (active && !next.some((slide) => slide.id === active.id)) setActiveId(next[0]?.id || "");
    setStatus("saved");
    pushToast("ok", t("heroSaved"));
  }

  function message(code: string) {
    if (code === "too_large") return t("heroTooLarge");
    if (code === "bad_type") return t("heroBadType");
    if (code === "bad_image") return t("heroBadImage");
    if (code === "image_too_large") return t("heroImageTooLarge");
    if (code === "bad_url") return t("heroBadUrl");
    if (code === "uploaded") return t("heroUploaded");
    if (code === "saved") return t("heroSaved");
    return t("heroError");
  }

  if (!active) return null;

  const title = active.title[previewLang];
  const subtitle = active.subtitle[previewLang];
  const editingButton = edit?.kind === "button" ? active.buttons[edit.index] : null;
  const sheetTitle =
    edit?.kind === "title"
      ? t("heroEditTitle")
      : edit?.kind === "subtitle"
        ? t("heroEditSubtitle")
        : edit?.kind === "button"
          ? t("heroEditButton")
          : "";

  return (
    <form className="hero-live-editor" onSubmit={save}>
      <section className={`hero-live ${slides.length > 1 ? "has-dots" : ""}`} aria-label={t("heroTitle")}>
        {active.media === "image" && (active.image || active.poster) ? (
          <img className="fs-hero-video" src={playableMediaUrl(active.image || active.poster)} alt="" />
        ) : active.media !== "image" && active.video ? (
          <video
            key={playableMediaUrl(active.video)}
            className="fs-hero-video"
            src={playableMediaUrl(active.video)}
            poster={active.poster ? playableMediaUrl(active.poster) : undefined}
            muted
            autoPlay
            playsInline
          />
        ) : (
          <div className="fs-hero-fallback hero-live-fallback" />
        )}
        <div className="fs-hero-scrim" />
        {!hasBackground(active) && <p className="hero-live-empty">{t("heroEmpty")}</p>}

        <div className="hero-live-bar">
          <div className="hero-live-play">
            <button
              type="button"
              role="switch"
              className={`hero-live-switch${autoplay ? " is-on" : ""}`}
              aria-checked={autoplay}
              aria-label={t("heroAutoplay")}
              onClick={() => {
                const next = !autoplay;
                setAutoplay(next);
                onUpdate?.(slides, { autoplay: next, intervalSeconds });
              }}
            >
              <span />
            </button>
            <span>{t("heroAutoplayShort")}</span>
          </div>
          {active.media === "image" ? (
            <label className={`hero-live-seconds${autoplay ? "" : " is-off"}`}>
              <input
                type="range"
                min={1}
                max={60}
                step={1}
                disabled={!autoplay}
                value={intervalSeconds}
                aria-label={t("heroInterval")}
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setIntervalSeconds(next);
                  onUpdate?.(slides, { autoplay, intervalSeconds: next });
                }}
              />
              <span>{t("heroSeconds", { n: intervalSeconds })}</span>
            </label>
          ) : (
            <p className="hero-live-once">{t("heroVideoOnce")}</p>
          )}
          <div className="hero-live-tools">
            <div className="hero-live-langs" role="group" aria-label={t("heroPreview")}>
              <button type="button" aria-pressed={previewLang === "en"} onClick={() => setPreviewLang("en")}>
                EN
              </button>
              <button type="button" aria-pressed={previewLang === "ar"} onClick={() => setPreviewLang("ar")}>
                AR
              </button>
            </div>
            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  className="hero-live-icon hero-live-earlier"
                  aria-label={t("heroEarlier")}
                  disabled={activeIndex === 0}
                  onClick={() => move(active.id, -1)}
                >
                  <Chevron dir="start" />
                </button>
                <button
                  type="button"
                  className="hero-live-icon hero-live-later"
                  aria-label={t("heroLater")}
                  disabled={activeIndex === slides.length - 1}
                  onClick={() => move(active.id, 1)}
                >
                  <Chevron dir="end" />
                </button>
              </>
            )}
            <button
              type="button"
              className={`hero-live-icon${active.media === "image" ? " is-on" : ""}`}
              aria-pressed={active.media === "image"}
              aria-label={t("mediaImage")}
              disabled={uploading}
              onClick={() => chooseFile("image")}
            >
              <ImageIcon />
            </button>
            <button
              type="button"
              className={`hero-live-icon${active.media !== "image" ? " is-on" : ""}`}
              aria-pressed={active.media !== "image"}
              aria-label={t("mediaVideo")}
              disabled={uploading}
              onClick={() => chooseFile("video")}
            >
              <VideoIcon />
            </button>
            {slides.length > 1 && (
              <button
                type="button"
                className="hero-live-icon"
                aria-label={t("removeSlide")}
                aria-busy={removingId === active.id}
                disabled={removingId === active.id}
                onClick={() => removeSlide(active.id)}
              >
                {removingId === active.id ? <ButtonSpinner /> : <TrashIcon />}
              </button>
            )}
            <button type="submit" className={`btn-primary hero-live-save${saving || uploading ? " is-busy" : ""}`} disabled={saving || uploading} aria-busy={saving || uploading}>
              {(saving || uploading) && <ButtonSpinner />}
              {t("heroSave")}
            </button>
          </div>
        </div>

        <div className="fs-hero-copy" dir={previewLang === "ar" ? "rtl" : "ltr"}>
          <span className="fs-hero-mark" aria-hidden />
          <div className="hero-live-line">
            <h1 className={`fs-hero-title${title ? "" : " is-empty"}`}>{title || t("heroEditTitle")}</h1>
            <button
              type="button"
              className="hero-pen"
              aria-label={`${t("heroEdit")} ${t("heroEditTitle")}`}
              onClick={() => setEdit({ kind: "title" })}
            >
              <PencilIcon />
            </button>
          </div>
          <div className="hero-live-line is-sub">
            <p className={`fs-hero-kicker${subtitle ? "" : " is-empty"}`}>{subtitle || t("heroEditSubtitle")}</p>
            <button
              type="button"
              className="hero-pen"
              aria-label={`${t("heroEdit")} ${t("heroEditSubtitle")}`}
              onClick={() => setEdit({ kind: "subtitle" })}
            >
              <PencilIcon />
            </button>
          </div>
          <div className="fs-hero-actions hero-live-actions">
            {active.buttons.map((button, index) => {
              const label = button.label[previewLang];
              return (
                <div key={`${active.id}-btn-${index}`} className="hero-live-action">
                  <span className={index === 0 ? "btn-pill" : "btn-pill btn-pill-ghost"}>
                    {label || t("heroEditButton")}
                  </span>
                  <button
                    type="button"
                    className="hero-pen"
                    aria-label={`${t("heroEdit")} ${t("heroEditButton")}`}
                    onClick={() => setEdit({ kind: "button", index })}
                  >
                    <PencilIcon />
                  </button>
                </div>
              );
            })}
            {active.buttons.length < 4 && (
              <button type="button" className="hero-pen hero-pen-add" aria-label={t("addButton")} onClick={addButton}>
                <PlusIcon />
              </button>
            )}
          </div>
        </div>

        {slides.length > 1 && (
          <>
            <button
              type="button"
              className="fs-hero-arrow prev"
              aria-label={`${t("slide")} ${((activeIndex - 1 + slides.length) % slides.length) + 1}`}
              onClick={() => setActiveId(slides[(activeIndex - 1 + slides.length) % slides.length].id)}
            >
              <Chevron dir="start" />
            </button>
            <button
              type="button"
              className="fs-hero-arrow next"
              aria-label={`${t("slide")} ${((activeIndex + 1) % slides.length) + 1}`}
              onClick={() => setActiveId(slides[(activeIndex + 1) % slides.length].id)}
            >
              <Chevron dir="end" />
            </button>
          </>
        )}

        <div className="hero-live-nav">
          {slides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              className={`fs-hero-dot${slide.id === active.id ? " active" : ""}`}
              aria-label={`${t("slide")} ${index + 1}`}
              aria-current={slide.id === active.id}
              onClick={() => setActiveId(slide.id)}
            />
          ))}
          {slides.length < 8 && (
            <button type="button" className="hero-live-plus" aria-label={t("addSlide")} onClick={addSlide}>
              <PlusIcon />
            </button>
          )}
        </div>

        {edit && (edit.kind !== "button" || editingButton) && (
          <div
            className="hero-edit"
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
            {edit.kind === "title" && (
              <>
                <label>
                  <span>{t("english")}</span>
                  <input
                    value={active.title.en}
                    onChange={(event) => update(active.id, { title: { ...active.title, en: event.target.value } })}
                  />
                </label>
                <label>
                  <span>{t("arabic")}</span>
                  <input
                    dir="rtl"
                    value={active.title.ar}
                    onChange={(event) => update(active.id, { title: { ...active.title, ar: event.target.value } })}
                  />
                </label>
              </>
            )}
            {edit.kind === "subtitle" && (
              <>
                <label>
                  <span>{t("english")}</span>
                  <textarea
                    rows={3}
                    value={active.subtitle.en}
                    onChange={(event) =>
                      update(active.id, { subtitle: { ...active.subtitle, en: event.target.value } })
                    }
                  />
                </label>
                <label>
                  <span>{t("arabic")}</span>
                  <textarea
                    dir="rtl"
                    rows={3}
                    value={active.subtitle.ar}
                    onChange={(event) =>
                      update(active.id, { subtitle: { ...active.subtitle, ar: event.target.value } })
                    }
                  />
                </label>
              </>
            )}
            {edit.kind === "button" && editingButton && (
              <>
                <label>
                  <span>{t("english")}</span>
                  <input
                    value={editingButton.label.en}
                    onChange={(event) => {
                      const buttons = active.buttons.map((item, index) =>
                        index === edit.index
                          ? { ...item, label: { ...item.label, en: event.target.value } }
                          : item
                      );
                      update(active.id, { buttons });
                    }}
                  />
                </label>
                <label>
                  <span>{t("arabic")}</span>
                  <input
                    dir="rtl"
                    value={editingButton.label.ar}
                    onChange={(event) => {
                      const buttons = active.buttons.map((item, index) =>
                        index === edit.index
                          ? { ...item, label: { ...item.label, ar: event.target.value } }
                          : item
                      );
                      update(active.id, { buttons });
                    }}
                  />
                </label>
                <label>
                  <span>{t("heroLink")}</span>
                  <input
                    value={editingButton.href}
                    onChange={(event) => {
                      const buttons = active.buttons.map((item, index) =>
                        index === edit.index ? { ...item, href: event.target.value } : item
                      );
                      update(active.id, { buttons });
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="hero-edit-remove"
                  onClick={() => {
                    update(active.id, {
                      buttons: active.buttons.filter((_, index) => index !== edit.index),
                    });
                    setEdit(null);
                  }}
                >
                  {t("removeButton")}
                </button>
              </>
            )}
            <button type="button" className="btn-primary hero-edit-done" onClick={() => setEdit(null)}>
              {t("heroDone")}
            </button>
          </div>
        )}

        <input
          ref={fileRef}
          className="hero-live-file"
          type="file"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const file = event.target.files?.[0] || null;
            void onFile(file);
          }}
        />
      </section>
      {status && (
        <p className={`form-status ${status === "saved" || status === "uploaded" ? "ok" : "err"}`}>
          {message(status)}
        </p>
      )}
    </form>
  );
}
