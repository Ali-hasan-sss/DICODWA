"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { whatsappHref } from "@/lib/whatsapp";

type Props = {
  artworkId: string;
  title: string;
  whatsapp: string;
  className?: string;
};

export function BuyButton({ artworkId, title, whatsapp, className }: Props) {
  const t = useTranslations("gallery");
  const locale = useLocale();
  const inquiry = t("whatsappInquiry", { title });
  const [href, setHref] = useState<string | null>(() => whatsappHref(whatsapp, inquiry));

  useEffect(() => {
    const page = `${window.location.origin}/${locale}/gallery/${artworkId}`;
    setHref(whatsappHref(whatsapp, `${inquiry}\n${page}`));
  }, [artworkId, inquiry, locale, whatsapp]);

  if (!href) return null;

  return (
    <a
      className={`btn-primary ${className || ""}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {t("buy")}
    </a>
  );
}
