import type { HeroButton, HeroMedia, HeroPlayback, HeroSlide, LocalizedString } from "./types";

export const DEFAULT_HERO_VIDEO =
  "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";

const MAX_SLIDES = 8;
const MAX_BUTTONS = 4;

export const DEFAULT_PLAYBACK: HeroPlayback = {
  autoplay: true,
  intervalSeconds: 7,
};

export function normalizePlayback(raw: unknown): HeroPlayback {
  const source = raw && typeof raw === "object" ? (raw as Partial<HeroPlayback>) : {};
  const parsed = Number(source.intervalSeconds);
  const intervalSeconds = Number.isFinite(parsed)
    ? Math.min(120, Math.max(2, Math.round(parsed)))
    : DEFAULT_PLAYBACK.intervalSeconds;
  return {
    autoplay: source.autoplay !== false,
    intervalSeconds,
  };
}

export function defaultHeroSlides(): HeroSlide[] {
  return [
    {
      id: "slide-default",
      media: "video",
      video: DEFAULT_HERO_VIDEO,
      image: "",
      poster: "",
      title: { en: "DICODWA", ar: "DICODWA" },
      subtitle: {
        en: "Decorative Pieces & More by DeemaW Ali",
        ar: "قطع ديكور والمزيد — بإبداع ديما علي",
      },
      buttons: [
        {
          label: { en: "Explore Gallery", ar: "استكشف المعرض" },
          href: "#gallery",
        },
        {
          label: { en: "About Us", ar: "من نحن" },
          href: "#about",
        },
      ],
    },
  ];
}

export function isSafeMediaUrl(value: string): boolean {
  if (
    value.startsWith("/uploads/hero/") ||
    value.startsWith("/uploads/backgrounds/") ||
    value.startsWith("/uploads/showcase/") ||
    value.startsWith("/api/uploads/") ||
    value.startsWith("/images/")
  ) {
    return !value.includes("..");
  }
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function playableMediaUrl(value: string): string {
  if (value.startsWith("/uploads/")) return `/api/uploads/${value.slice("/uploads/".length)}`;
  return value;
}

export function isSafeHref(value: string): boolean {
  const href = value.trim();
  if (!href || href.length > 300) return false;
  const lower = href.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("data:")) return false;
  if (href.startsWith("#") || href.startsWith("/")) return !href.includes("..");
  try {
    const url = new URL(href);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/\u0000/g, "").slice(0, max);
}

function pair(value: unknown, max: number): LocalizedString {
  const source = value && typeof value === "object" ? (value as LocalizedString) : { en: "", ar: "" };
  return { en: text(source.en, max), ar: text(source.ar, max) };
}

function button(value: unknown): HeroButton | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as HeroButton;
  const href = text(raw.href, 300);
  if (!isSafeHref(href)) return null;
  return { label: pair(raw.label, 80), href };
}

export function sanitizeSlides(raw: unknown): HeroSlide[] {
  if (!Array.isArray(raw)) return defaultHeroSlides();
  const slides: HeroSlide[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const source = item as Partial<HeroSlide>;
    const id = text(source.id, 40).replace(/[^a-zA-Z0-9_-]/g, "");
    if (!id) continue;
    const video = text(source.video, 500);
    const image = text(source.image, 500);
    const poster = text(source.poster, 500);
    const safeVideo = video && isSafeMediaUrl(video) ? video : "";
    const safeImage = image && isSafeMediaUrl(image) ? image : "";
    const safePoster = poster && isSafeMediaUrl(poster) ? poster : "";
    const media: HeroMedia =
      source.media === "image" || source.media === "video"
        ? source.media
        : safeVideo
          ? "video"
          : safeImage || safePoster
            ? "image"
            : "video";
    const buttons = Array.isArray(source.buttons)
      ? source.buttons.map(button).filter((entry): entry is HeroButton => !!entry).slice(0, MAX_BUTTONS)
      : [];
    slides.push({
      id,
      media,
      video: safeVideo,
      image: media === "image" && !safeImage && safePoster ? safePoster : safeImage,
      poster: safePoster,
      title: pair(source.title, 160),
      subtitle: pair(source.subtitle, 400),
      buttons,
    });
    if (slides.length >= MAX_SLIDES) break;
  }
  return slides.length ? slides : defaultHeroSlides();
}

type LegacySite = {
  heroSlides?: unknown;
  heroVideo?: string;
  heroPoster?: string;
};

export function normalizeSlides(data: LegacySite | null | undefined): HeroSlide[] {
  const slides = sanitizeSlides(data?.heroSlides);
  const hasStoredSlides = Array.isArray(data?.heroSlides) && data.heroSlides.length > 0;
  if (hasStoredSlides) return slides;
  const legacyVideo = text(data?.heroVideo, 500);
  if (legacyVideo && isSafeMediaUrl(legacyVideo)) {
    const legacyPoster = text(data?.heroPoster, 500);
    return [
      {
        ...defaultHeroSlides()[0],
        video: legacyVideo,
        poster: legacyPoster && isSafeMediaUrl(legacyPoster) ? legacyPoster : "",
      },
    ];
  }
  return defaultHeroSlides();
}
