"use client";

import { FormEvent, PointerEvent, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { HeroPlayback, HeroSlide } from "@/lib/types";
import { playableMediaUrl } from "@/lib/hero-slides";

type Draft = HeroSlide & {
  videoFile?: File | null;
  imageFile?: File | null;
  posterFile?: File | null;
};

type Props = {
  initialSlides: HeroSlide[];
  initialPlayback: HeroPlayback;
};

type Lang = "en" | "ar";

function emptySlide(): Draft {
  return {
    id: `slide-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    media: "video",
    video: "",
    image: "",
    poster: "",
    title: { en: "", ar: "" },
    subtitle: { en: "", ar: "" },
    buttons: [{ label: { en: "", ar: "" }, href: "#gallery" }],
    videoFile: null,
    imageFile: null,
    posterFile: null,
  };
}

function useObjectUrl(file?: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function SlideMedia({ slide, playing }: { slide: Draft; playing?: boolean }) {
  const imageUrl = useObjectUrl(slide.imageFile);
  const videoUrl = useObjectUrl(slide.videoFile);
  const posterUrl = useObjectUrl(slide.posterFile);
  const image = imageUrl || playableMediaUrl(slide.image);
  const video = videoUrl || playableMediaUrl(slide.video);
  const poster = posterUrl || playableMediaUrl(slide.poster);

  if (slide.media === "image" && (image || poster)) {
    return <img className="hero-desk-media" src={image || poster} alt="" draggable={false} />;
  }
  if (slide.media !== "image" && video) {
    return (
      <video
        className="hero-desk-media"
        src={video}
        poster={poster || undefined}
        muted
        playsInline
        loop={playing}
        autoPlay={playing}
        preload={playing ? "auto" : "metadata"}
        draggable={false}
      />
    );
  }
  return (
    <div
      className="hero-desk-media hero-desk-empty"
      style={{ backgroundImage: "url('/images/parallax-bg-01.jpg')" }}
    />
  );
}

export function HeroSlidesEditor({ initialSlides, initialPlayback }: Props) {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [slides, setSlides] = useState<Draft[]>(
    initialSlides.map((slide) => ({
      ...slide,
      media: slide.media === "image" ? "image" : "video",
      image: slide.image || "",
      videoFile: null,
      imageFile: null,
      posterFile: null,
    }))
  );
  const [activeId, setActiveId] = useState(initialSlides[0]?.id || "");
  const [editLang, setEditLang] = useState<Lang>(locale === "ar" ? "ar" : "en");
  const [autoplay, setAutoplay] = useState(initialPlayback.autoplay);
  const [intervalSeconds, setIntervalSeconds] = useState(initialPlayback.intervalSeconds);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const dragRef = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  const overRef = useRef<string | null>(null);

  const active = slides.find((slide) => slide.id === activeId) || slides[0];
  const otherLang: Lang = editLang === "ar" ? "en" : "ar";

  function update(id: string, patch: Partial<Draft>) {
    setSlides((current) =>
      current.map((slide) => (slide.id === id ? { ...slide, ...patch } : slide))
    );
  }

  function reorder(fromId: string, toId: string) {
    if (!fromId || !toId || fromId === toId) return;
    setSlides((current) => {
      const from = current.findIndex((slide) => slide.id === fromId);
      const to = current.findIndex((slide) => slide.id === toId);
      if (from < 0 || to < 0) return current;
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }

  function markOver(id: string | null) {
    overRef.current = id;
    setOverId(id);
  }

  function onStripPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || event.pointerType === "mouse") return;
    const card = (event.target as HTMLElement).closest<HTMLElement>("[data-slide-id]");
    if (!card) return;
    const id = card.dataset.slideId || "";
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* Synthetic events cannot capture the pointer. */
    }
    dragRef.current = { id, x: event.clientX, y: event.clientY, moved: false };
  }

  function onStripPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 8) return;
    drag.moved = true;
    setDraggingId(drag.id);
    const hit = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-slide-id]");
    markOver(hit?.dataset.slideId || null);
  }

  function onStripPointerUp() {
    const drag = dragRef.current;
    if (!drag) return;
    if (drag.moved) reorder(drag.id, overRef.current || "");
    setActiveId(drag.id);
    dragRef.current = null;
    setDraggingId(null);
    markOver(null);
  }

  function addSlide() {
    const slide = emptySlide();
    setSlides((current) => [...current, slide]);
    setActiveId(slide.id);
  }

  function removeSlide(id: string) {
    if (slides.length < 2) return;
    const next = slides.filter((slide) => slide.id !== id);
    setSlides(next);
    if (activeId === id) setActiveId(next[0]?.id || "");
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const videoTooLarge = slides.some((slide) => slide.videoFile && slide.videoFile.size > 80 * 1024 * 1024);
    const imageTooLarge = slides.some((slide) => slide.imageFile && slide.imageFile.size > 8 * 1024 * 1024);
    if (videoTooLarge || imageTooLarge) {
      setStatus(videoTooLarge ? "too_large" : "image_too_large");
      return;
    }
    const data = new FormData();
    data.set("autoplay", autoplay ? "1" : "0");
    data.set("intervalSeconds", String(intervalSeconds));
    data.set(
      "slides",
      JSON.stringify(
        slides.map(({ videoFile: _video, imageFile: _image, posterFile: _poster, ...slide }) => slide)
      )
    );
    slides.forEach((slide) => {
      if (slide.media !== "image" && slide.videoFile) data.set(`video:${slide.id}`, slide.videoFile);
      if (slide.media === "image" && slide.imageFile) data.set(`image:${slide.id}`, slide.imageFile);
      if (slide.media !== "image" && slide.posterFile) data.set(`poster:${slide.id}`, slide.posterFile);
    });
    setSaving(true);
    setStatus("");
    const res = await fetch("/api/hero", { method: "POST", body: data });
    setSaving(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setStatus(body.error || "error");
      return;
    }
    const saved = await res.json();
    setSlides(
      (saved.heroSlides || []).map((slide: HeroSlide) => ({
        ...slide,
        videoFile: null,
        imageFile: null,
        posterFile: null,
      }))
    );
    if (saved.heroPlayback) {
      setAutoplay(saved.heroPlayback.autoplay !== false);
      setIntervalSeconds(saved.heroPlayback.intervalSeconds || 7);
    }
    setStatus("saved");
  }

  function message(code: string) {
    if (code === "too_large") return t("heroTooLarge");
    if (code === "bad_type") return t("heroBadType");
    if (code === "bad_poster") return t("heroBadPoster");
    if (code === "poster_too_large") return t("heroPosterTooLarge");
    if (code === "bad_image") return t("heroBadImage");
    if (code === "image_too_large") return t("heroImageTooLarge");
    if (code === "bad_url") return t("heroBadUrl");
    if (code === "saved") return t("heroSaved");
    return t("heroError");
  }

  if (!active) return null;

  return (
    <form className="admin-form hero-desk" onSubmit={save}>
      <div className="hero-desk-bar">
        <label className="hero-desk-check">
          <input
            type="checkbox"
            checked={autoplay}
            onChange={(e) => setAutoplay(e.target.checked)}
          />
          <span>{t("heroAutoplay")}</span>
        </label>
        <label className="hero-desk-seconds">
          <span>{t("heroInterval")}</span>
          <input
            type="number"
            min={2}
            max={120}
            step={1}
            disabled={!autoplay}
            value={intervalSeconds}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (!Number.isFinite(next)) return;
              setIntervalSeconds(Math.min(120, Math.max(2, Math.round(next))));
            }}
          />
        </label>
        <p>{autoplay ? t("heroAutoplayOn") : t("heroAutoplayOff")}</p>
      </div>

      <section className="hero-desk-stage" aria-label={t("heroTitle")}>
        <SlideMedia slide={active} playing />
        <div className="hero-desk-scrim" />
        <div className="hero-desk-tools">
          <div className="media-choice" role="group" aria-label={t("slideMedia")}>
            <button
              type="button"
              className="hero-desk-glass"
              aria-pressed={active.media !== "image"}
              onClick={() => update(active.id, { media: "video" })}
            >
              {t("mediaVideo")}
            </button>
            <button
              type="button"
              className="hero-desk-glass"
              aria-pressed={active.media === "image"}
              onClick={() => update(active.id, { media: "image" })}
            >
              {t("mediaImage")}
            </button>
          </div>
          <div className="media-choice" role="group" aria-label={t("slideMedia")}>
            <button
              type="button"
              className={`hero-desk-glass ${editLang === "en" ? "is-on" : ""}`}
              aria-pressed={editLang === "en"}
              onClick={() => setEditLang("en")}
            >
              {t("english")}
            </button>
            <button
              type="button"
              className={`hero-desk-glass ${editLang === "ar" ? "is-on" : ""}`}
              aria-pressed={editLang === "ar"}
              onClick={() => setEditLang("ar")}
            >
              {t("arabic")}
            </button>
          </div>
          {slides.length > 1 && (
            <button type="button" className="hero-desk-glass" onClick={() => removeSlide(active.id)}>
              {t("removeSlide")}
            </button>
          )}
        </div>

        <div className={`hero-desk-copy ${editLang === "ar" ? "is-ar" : ""}`}>
          <span className="hero-desk-mark" aria-hidden />
          <input
            className="hero-desk-title"
            dir={editLang === "ar" ? "rtl" : "ltr"}
            value={active.title[editLang]}
            placeholder={editLang === "ar" ? t("slideTitleAr") : t("slideTitleEn")}
            onChange={(e) =>
              update(active.id, { title: { ...active.title, [editLang]: e.target.value } })
            }
          />
          <textarea
            className="hero-desk-kicker"
            dir={editLang === "ar" ? "rtl" : "ltr"}
            rows={2}
            value={active.subtitle[editLang]}
            placeholder={editLang === "ar" ? t("slideSubAr") : t("slideSubEn")}
            onChange={(e) =>
              update(active.id, { subtitle: { ...active.subtitle, [editLang]: e.target.value } })
            }
          />
          <button type="button" className="hero-desk-other" onClick={() => setEditLang(otherLang)}>
            {otherLang === "ar" ? t("arabic") : t("english")}: {active.title[otherLang] || "—"}
          </button>
          <div className="hero-desk-actions">
            {active.buttons.map((button, buttonIndex) => (
              <div key={`${active.id}-btn-${buttonIndex}`} className="hero-desk-action">
                <input
                  className={`hero-desk-pill ${buttonIndex === 0 ? "is-solid" : ""}`}
                  dir={editLang === "ar" ? "rtl" : "ltr"}
                  value={button.label[editLang]}
                  placeholder={editLang === "ar" ? t("buttonLabelAr") : t("buttonLabelEn")}
                  onChange={(e) => {
                    const buttons = active.buttons.map((item, i) =>
                      i === buttonIndex
                        ? { ...item, label: { ...item.label, [editLang]: e.target.value } }
                        : item
                    );
                    update(active.id, { buttons });
                  }}
                />
                <input
                  className="hero-desk-href"
                  value={button.href}
                  placeholder={t("heroLink")}
                  onChange={(e) => {
                    const buttons = active.buttons.map((item, i) =>
                      i === buttonIndex ? { ...item, href: e.target.value } : item
                    );
                    update(active.id, { buttons });
                  }}
                />
                <button
                  type="button"
                  className="hero-desk-x"
                  aria-label={t("removeButton")}
                  onClick={() =>
                    update(active.id, {
                      buttons: active.buttons.filter((_, i) => i !== buttonIndex),
                    })
                  }
                >
                  ×
                </button>
              </div>
            ))}
            {active.buttons.length < 4 && (
              <button
                type="button"
                className="hero-desk-pill is-add"
                onClick={() =>
                  update(active.id, {
                    buttons: [...active.buttons, { label: { en: "", ar: "" }, href: "#" }],
                  })
                }
              >
                {t("addButton")}
              </button>
            )}
          </div>
        </div>

      </section>

      <div className="hero-desk-panel">
        <div className="hero-desk-panel-row">
          <div className="media-choice" role="group" aria-label={t("slideMedia")}>
            <button
              type="button"
              className="btn-primary"
              aria-pressed={active.media !== "image"}
              onClick={() => update(active.id, { media: "video" })}
            >
              {t("mediaVideo")}
            </button>
            <button
              type="button"
              className="btn-primary"
              aria-pressed={active.media === "image"}
              onClick={() => update(active.id, { media: "image" })}
            >
              {t("mediaImage")}
            </button>
          </div>
          {slides.length > 1 && (
            <button type="button" className="btn-primary" onClick={() => removeSlide(active.id)}>
              {t("removeSlide")}
            </button>
          )}
        </div>
        {active.media === "image" ? (
          <>
            <label className="admin-file">
              <span>{t("replaceFile")}</span>
              <input
                key={`${active.id}-image`}
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                onChange={(e) => update(active.id, { imageFile: e.target.files?.[0] || null })}
              />
            </label>
            {active.imageFile && <p className="hero-desk-picked">{active.imageFile.name}</p>}
            <input
              className="hero-desk-field"
              placeholder={t("heroImageUrl")}
              value={active.image}
              onChange={(e) => update(active.id, { image: e.target.value })}
            />
          </>
        ) : (
          <>
            <label className="admin-file">
              <span>{t("replaceFile")}</span>
              <input
                key={`${active.id}-video`}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                onChange={(e) => update(active.id, { videoFile: e.target.files?.[0] || null })}
              />
            </label>
            {active.videoFile && <p className="hero-desk-picked">{active.videoFile.name}</p>}
            <input
              className="hero-desk-field"
              placeholder={t("heroVideoUrl")}
              value={active.video}
              onChange={(e) => update(active.id, { video: e.target.value })}
            />
            <label className="admin-file">
              <span>{t("heroPoster")}</span>
              <input
                key={`${active.id}-poster`}
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                onChange={(e) => update(active.id, { posterFile: e.target.files?.[0] || null })}
              />
            </label>
            {active.posterFile && <p className="hero-desk-picked">{active.posterFile.name}</p>}
          </>
        )}
      </div>

      <p className="hero-desk-hint">{t("dragHint")}</p>
      <div
        className="hero-desk-strip"
        onPointerDown={onStripPointerDown}
        onPointerMove={onStripPointerMove}
        onPointerUp={onStripPointerUp}
        onPointerCancel={onStripPointerUp}
      >
        {slides.map((slide, index) => (
          <div
            key={slide.id}
            data-slide-id={slide.id}
            className={`hero-desk-thumb ${slide.id === active.id ? "is-active" : ""} ${
              slide.id === draggingId ? "is-dragging" : ""
            } ${slide.id === overId && slide.id !== draggingId ? "is-over" : ""}`}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", slide.id);
              setDraggingId(slide.id);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              markOver(slide.id);
            }}
            onDrop={(event) => {
              event.preventDefault();
              const fromId = event.dataTransfer.getData("text/plain");
              reorder(fromId, slide.id);
              if (fromId) setActiveId(fromId);
              setDraggingId(null);
              markOver(null);
            }}
            onDragEnd={() => {
              setDraggingId(null);
              markOver(null);
            }}
            role="button"
            tabIndex={0}
            onClick={() => setActiveId(slide.id)}
            aria-current={slide.id === active.id ? "true" : undefined}
            aria-label={`${t("slide")} ${index + 1}`}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setActiveId(slide.id);
              }
            }}
          >
            <SlideMedia slide={slide} />
            <span className="hero-desk-index">{index + 1}</span>
            <span className="hero-desk-kind">
              {slide.media === "image" ? t("mediaImage") : t("mediaVideo")}
            </span>
          </div>
        ))}
        {slides.length < 8 && (
          <button type="button" className="hero-desk-thumb hero-desk-add" onClick={addSlide}>
            {t("addSlide")}
          </button>
        )}
      </div>

      <button type="submit" className="btn-primary" disabled={saving}>
        {saving ? t("heroUploading") : t("heroSave")}
      </button>
      {status && (
        <p className={`form-status ${status === "saved" ? "ok" : "err"}`}>{message(status)}</p>
      )}
    </form>
  );
}
