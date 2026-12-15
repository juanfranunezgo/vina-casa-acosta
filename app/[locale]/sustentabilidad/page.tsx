import Image from "next/image";
import type { Metadata, ResolvingMetadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import ActivityBreadcrumbs from "@/components/ActivityBreadcrumbs";
import ActivitySectionNav from "@/components/ActivitySectionNav";
import FotoBorrosa from "@/components/FotoBorrosa";
import JsonLd from "@/components/JsonLd";
import Button from "@/components/ui/Button";
import { ARBOLES_ID, CERTIFICADOS_ID, SUSTENTABILIDAD_PATH, VIDRIO_ID } from "@/data/sustentabilidad";
import { routing } from "@/i18n/routing";
import { alternatesFor } from "@/lib/alternates";
import { buildSustentabilidadJsonLd } from "@/lib/siteJsonLd";
import portada from "../../../public/images/home/cta-parras.jpg";
import ArbolesNativos from "./arboles";
import ReciclajeVidrio from "./vidrio";
import { textosSustentabilidad } from "./textos";

type Props = PageProps<"/[locale]/sustentabilidad">;

export async function generateMetadata({ params }: Props, parent: ResolvingMetadata): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const [t, inherited] = await Promise.all([textosSustentabilidad(locale), parent]);
  const title = t("title");
  const description = t("description");
  const social = { title, description };
  return {
    title: t("metaTitle"),
    description,
    alternates: alternatesFor(locale, SUSTENTABILIDAD_PATH),
    openGraph: { ...inherited.openGraph, ...social, url: `/${locale}${SUSTENTABILIDAD_PATH}` },
    twitter: { ...inherited.twitter, ...social, card: "summary_large_image" },
  };
}

export default async function SustentabilidadPage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [t, nav] = await Promise.all([textosSustentabilidad(locale), getTranslations("nav")]);
  const breadcrumbs = [
    { href: `/${locale}`, label: nav("home") },
    { href: `/${locale}${SUSTENTABILIDAD_PATH}`, label: t("metaTitle") },
  ];

  return (
    <>
      <JsonLd data={buildSustentabilidadJsonLd(locale, {
        name: t("title"),
        description: t("description"),
      }, breadcrumbs)} />

      <section className="relative flex min-h-[92svh] w-full items-center overflow-hidden md:min-h-screen">
        <FotoBorrosa escritorio={portada.blurDataURL} className="h-full w-full object-cover object-center" />
        <Image
          src={portada}
          alt={t("heroAlt")}
          fill
          sizes="(max-aspect-ratio: 3/2) 150vh, 100vw"
          preload
          className="object-cover object-center motion-safe:animate-[heroZoom_20s_ease-out_forwards]"
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/40 to-black/15" />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/50" />
        <div className="relative z-10 w-full px-margin-mobile py-24 md:px-margin-desktop lg:pl-20">
          <div data-hero-text className="mx-auto max-w-2xl text-center md:mx-0 md:text-left">
            <h1 className="mb-5 font-display text-[clamp(2.05rem,6.4vw,4.5rem)] leading-[1.14] tracking-[-0.015em] text-on-primary drop-shadow-[0_4px_24px_rgba(0,0,0,0.55)]">
              {t("metaTitle")}
            </h1>
            <p className="mx-auto max-w-xl font-body text-body-lg text-on-primary/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.5)] md:mx-0">
              {t("heroTitle")}
            </p>
          </div>
        </div>
      </section>

      <div className="bg-surface px-margin-mobile pt-7 md:px-margin-desktop md:pt-9">
        <ActivityBreadcrumbs items={breadcrumbs} aria={t("breadcrumbs")} tone="papel" align="center" />
      </div>

      <div className="relative bg-surface">
        <ActivitySectionNav
          items={[
            { id: VIDRIO_ID, label: t("sections.glass") },
            { id: CERTIFICADOS_ID, label: t("sections.certificates") },
            { id: ARBOLES_ID, label: t("sections.trees") },
          ]}
          aria={t("contents")}
        />
        <ReciclajeVidrio locale={locale} t={t} />
        <ArbolesNativos locale={locale} t={t} />
        <section className="border-t border-outline-variant/40 px-margin-mobile py-16 md:px-margin-desktop md:py-20">
          <div className="mx-auto flex max-w-(--container-max) flex-col items-start gap-5 md:flex-row md:items-center md:justify-between md:gap-12">
            <p className="max-w-xl font-display text-xl leading-relaxed text-primary md:text-2xl">{t("contact.text")}</p>
            <Button href={`/${locale}/contacto`} variant="outline">{t("contact.button")}</Button>
          </div>
        </section>
      </div>
    </>
  );
}
