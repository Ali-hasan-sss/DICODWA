"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { getArtworkMedia } from "@/lib/artwork-media";
import { playableMediaUrl } from "@/lib/hero-slides";
import { artworkPrice } from "@/lib/whatsapp";
import type { Artwork } from "@/lib/types";
import { BuyButton } from "./BuyButton";

function cardImages(art: Artwork): string[] {
  const images = getArtworkMedia(art)
    .filter((item) => item.type === "image")
    .map((item) => playableMediaUrl(item.src));
  const cover = playableMediaUrl(art.image);
  const list = images.length ? images : [cover];
  if (cover && !list.includes(cover)) return [cover, ...list];
  return list;
}

function uploaded(src: string) {
  return src.startsWith("/api/uploads/") || src.startsWith("/uploads/");
}

type Props = {
  artworks: Artwork[];
  whatsapp?: string;
  limit?: number;
  layout?: "grid" | "editorial";
};

export function ArtworkGrid({ artworks, whatsapp = "", limit, layout = "grid" }: Props) {
  const t = useTranslations("gallery");
  const locale = useLocale() as "en" | "ar";
  const items = limit ? artworks.slice(0, limit) : artworks;

  if (items.length === 0) {
    return <p className="section-subtitle">{t("empty")}</p>;
  }

  return (
    <div className={`gallery-grid${layout === "editorial" ? " gallery-editorial" : ""}`}>
      {items.map((art, index) => (
        <ArtworkCard
          key={art.id}
          art={art}
          index={index}
          locale={locale}
          soldLabel={t("sold")}
          availableLabel={t("available")}
          currencyLabel={t("currency")}
          thumbLabel={(n) => t("imageThumb", { n })}
          whatsapp={whatsapp}
        />
      ))}
    </div>
  );
}

function ArtworkCard({
  art,
  index,
  locale,
  soldLabel,
  availableLabel,
  currencyLabel,
  thumbLabel,
  whatsapp,
}: {
  art: Artwork;
  index: number;
  locale: "en" | "ar";
  soldLabel: string;
  availableLabel: string;
  currencyLabel: string;
  thumbLabel: (n: number) => string;
  whatsapp: string;
}) {
  const images = cardImages(art);
  const [active, setActive] = useState(images[0]);
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const direction = getComputedStyle(el).direction === "rtl" ? -1 : 1;
      el.scrollLeft += event.deltaY * direction;
      event.preventDefault();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [images.length]);

  return (
    <article
      className="artwork-card"
      data-reveal="card"
      data-delay={String(Math.min(index + 2, 8))}
    >
      <Link href={`/gallery/${art.id}`} className="artwork-card-media">
        <div className="artwork-card-image">
          <Image
            src={active}
            alt=""
            fill
            unoptimized={uploaded(active)}
            sizes="(max-width:768px) 100vw, 33vw"
            style={{ objectFit: "cover" }}
          />
          <span className={`artwork-badge ${art.status === "sold" ? "sold" : ""}`}>
            {art.status === "sold" ? soldLabel : availableLabel}
          </span>
        </div>
      </Link>
      {images.length > 1 && (
        <div className="artwork-card-thumbs" ref={stripRef}>
          {images.map((src, imageIndex) => (
            <button
              key={src}
              type="button"
              className={`artwork-card-thumb ${src === active ? "is-active" : ""}`}
              aria-label={thumbLabel(imageIndex + 1)}
              onMouseEnter={() => setActive(src)}
              onFocus={() => setActive(src)}
            >
              <Image src={src} alt="" width={72} height={90} unoptimized={uploaded(src)} />
            </button>
          ))}
        </div>
      )}
      <Link href={`/gallery/${art.id}`} className="artwork-card-copy">
        <div className="artwork-card-body">
          <h3>{art.title[locale]}</h3>
          <p className="artwork-meta">
            {art.medium[locale]} · {art.dimensions}
          </p>
          {artworkPrice(art.price) !== null && (
            <p className="artwork-price">
              ${art.price} {currencyLabel}
            </p>
          )}
        </div>
      </Link>
      {art.status === "available" && (
        <div className="artwork-actions">
          <BuyButton
            artworkId={art.id}
            title={art.title[locale]}
            whatsapp={whatsapp}
            className="btn-buy"
          />
        </div>
      )}
    </article>
  );
}
