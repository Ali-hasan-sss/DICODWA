import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Premiere } from "@/components/Premiere";
import { getSiteSettings } from "@/lib/store";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "meta" });
  return {
    title: t("title"),
    description: t("description"),
  };
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const site = await getSiteSettings();
  return <Premiere filmUrl={site.filmUrl} whatsapp={site.whatsapp} />;
}
