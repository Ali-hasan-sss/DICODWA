"use client";

import { useEffect, useRef, useState } from "react";
import { playableMediaUrl } from "@/lib/hero-slides";

export type HeroSlideView = {
  id: string;
  media: "video" | "image";
  video: string;
  image: string;
  poster: string;
  title: string;
  subtitle: string;
  buttons: { label: string; href: string }[];
};

type Props = {
  slides: HeroSlideView[];
  autoplay: boolean;
  intervalSeconds: number;
  playLabel: string;
  prevLabel: string;
  nextLabel: string;
  slideLabel: string;
  scrim: string;
};

export function HeroStage({
  slides,
  autoplay,
  intervalSeconds,
  playLabel,
  prevLabel,
  nextLabel,
  slideLabel,
  scrim,
}: Props) {
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const [index, setIndex] = useState(0);
  const [reduce, setReduce] = useState(false);
  const count = slides.length;
  const active = slides[index] || slides[0];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduce(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    videoRefs.current.forEach((el, i) => {
      if (!el) return;
      el.muted = true;
      if (i === index && !reduce) {
        if (el.currentTime > 0.05) {
          try {
            el.currentTime = 0;
          } catch {
            /* Metadata may not be ready yet. */
          }
        }
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    });
  }, [index, reduce, slides]);

  useEffect(() => {
    if (!autoplay || count < 2 || reduce) return;
    const slide = slides[index];
    if (!slide || slide.media !== "image") return;
    const ms = Math.min(60, Math.max(1, intervalSeconds)) * 1000;
    const timer = window.setTimeout(() => {
      setIndex((current) => (current + 1) % count);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [autoplay, count, reduce, index, intervalSeconds, slides]);

  function finishVideo(slideIndex: number, video: HTMLVideoElement) {
    if (slideIndex !== index || !autoplay || count < 2 || reduce) return;
    if (!Number.isFinite(video.duration) || video.duration < 0.4) return;
    setIndex((current) => (current + 1) % count);
  }

  function go(next: number) {
    if (!count) return;
    setIndex((next + count) % count);
  }

  function play() {
    const el = videoRefs.current[index];
    if (!el) return;
    el.play().catch(() => {});
  }

  if (!active) return null;

  return (
    <section id="home" className={`fs-hero ${count > 1 ? "has-dots" : ""}`} data-motion="hero">
      {slides.map((slide, i) => (
        <div
          key={slide.id}
          className={`fs-hero-slide ${i === index ? "active" : ""}`}
          aria-hidden={i !== index}
        >
          {slide.media === "image" && (slide.image || slide.poster) ? (
            <img
              className="fs-hero-video"
              src={playableMediaUrl(slide.image || slide.poster)}
              alt=""
            />
          ) : slide.media !== "image" && slide.video ? (
            <video
              key={playableMediaUrl(slide.video)}
              ref={(node) => {
                videoRefs.current[i] = node;
              }}
              className="fs-hero-video"
              src={playableMediaUrl(slide.video)}
              poster={slide.poster ? playableMediaUrl(slide.poster) : undefined}
              autoPlay={i === index}
              muted
              playsInline
              onEnded={(event) => finishVideo(i, event.currentTarget)}
              preload={i === index ? "auto" : "metadata"}
            />
          ) : (
            <div
              className="fs-hero-fallback"
              style={{
                backgroundImage: `url('${slide.poster || "/images/parallax-bg-01.jpg"}')`,
              }}
            />
          )}
        </div>
      ))}
      <div className="fs-hero-scrim" style={{ background: scrim }} />
      <div className="fs-hero-copy" key={active.id}>
        <span className="fs-hero-mark" aria-hidden />
        {active.title && <h1 className="fs-hero-title">{active.title}</h1>}
        {active.subtitle && <p className="fs-hero-kicker">{active.subtitle}</p>}
        {active.buttons.length > 0 && (
          <div className="fs-hero-actions">
            {active.buttons.map((button, i) => (
              <a
                key={`${button.href}-${button.label}`}
                className={i === 0 ? "btn-pill" : "btn-pill btn-pill-ghost"}
                href={button.href}
                {...(button.href.startsWith("http")
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
              >
                {button.label}
              </a>
            ))}
          </div>
        )}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            className="fs-hero-arrow prev"
            onClick={() => go(index - 1)}
            aria-label={prevLabel}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
              <path fill="currentColor" d="M15.4 4.6 8 12l7.4 7.4-1.4 1.4L5.2 12 14 3.2z" />
            </svg>
          </button>
          <button
            type="button"
            className="fs-hero-arrow next"
            onClick={() => go(index + 1)}
            aria-label={nextLabel}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
              <path fill="currentColor" d="m8.6 4.6 1.4-1.4L18.8 12 10 20.8l-1.4-1.4L16 12z" />
            </svg>
          </button>
          <div className="fs-hero-dots">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                className={`fs-hero-dot ${i === index ? "active" : ""}`}
                aria-label={slideLabel.replace("{n}", String(i + 1))}
                aria-current={i === index}
                onClick={() => go(i)}
              />
            ))}
          </div>
        </>
      )}

      {active.media !== "image" && active.video && reduce && (
        <button type="button" className="fs-hero-play" onClick={play}>
          {playLabel}
        </button>
      )}
    </section>
  );
}
