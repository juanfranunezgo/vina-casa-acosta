import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { MessageCircle } from "lucide-react";
import ActivityBreadcrumbs from "@/components/ActivityBreadcrumbs";
import JsonLd from "@/components/JsonLd";
import TourCartel from "@/components/tours/TourCartel";
import TourPortada from "@/components/tours/TourPortada";
import s from "@/components/tours/tours.module.css";
import Button from "@/components/ui/Button";
import { activityPath, categoryIndexHref } from "@/data/activities";
import { TOURS, type FotoPortada } from "@/data/tours";
import { buildToursJsonLd } from "@/lib/activityJsonLd";
import { conPrecioDeAgenda, leerAgendaServidor } from "@/lib/agendaServidor";
import { alternatesFor } from "@/lib/alternates";
import { CONTACT_WHATSAPP_URL } from "@/lib/contact";
import { fotoBorrosa } from "@/lib/fotoBorrosa";
import { FUENTE_TOURS } from "@/lib/fuenteTours";
import { textosDeCarteles } from "@/lib/tourTextos";

/**
 * Dc — La portada de los tres tours, un solo enlace para compartirlos. Aprobada con el rediseño
 * (2026-12-29). Hasta ese día `/actividades/tours` redirigía a la sección del índice.
 */
export const revalidate = 60;

/** La portada que ya tenía Actividades, oscurecida por detrás. */
const FOTO = "/images/actividades/hero-grupal.webp";
const PORTADA: FotoPortada = {
  escritorio:
    "/images/actividades/hero-grupal-1280.webp 1280w, /images/actividades/hero-grupal-1920.webp 1920w",
  movil: "/images/actividades/hero-grupal-movil-828.webp 828w",
  respaldo: "/images/actividades/hero-grupal-1280.webp",
};
const RUTA = "/actividades/tours";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/actividades/tours">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "metadata" });
  const title = t("tours.title");
  const description = t("tours.description");
  const ogTitle = `${title} | ${t("siteName")}`;
  return {
    title,
    description,
    alternates: alternatesFor(locale, RUTA),
    openGraph: { type: "website", title: ogTitle, description, url: `/${locale}${RUTA}`, images: [FOTO] },
    twitter: { card: "summary_large_image", title: ogTitle, description, images: [FOTO] },
  };
}

export default async function ToursPage({ params }: PageProps<"/[locale]/actividades/tours">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("activities.tours");
  const tItem = await getTranslations("activities.items");
  const tLabels = await getTranslations("activities.labels");
  const tCategories = await getTranslations("activities.categories");
  const tActividades = await getTranslations("actividades");
  const agenda = await leerAgendaServidor();
  const carteles = await textosDeCarteles(locale, TOURS, agenda);
  const migas = {
    home: tLabels("breadcrumbHome"),
    activities: tLabels("breadcrumbActivities"),
    category: tCategories("tours.name"),
  };
  const bloque = `${s.tour} ${FUENTE_TOURS}`;

  return (
    <>
      <JsonLd
        data={buildToursJsonLd(
          locale,
          { name: t("portada.titulo"), description: t("portada.bajada") },
          TOURS.map((tour) => ({
            slug: tour.slug,
            name: tItem(`${tour.slug}.name`),
            description: tItem(`${tour.slug}.description`),
            path: activityPath(tour),
            priceCLP: conPrecioDeAgenda(tour, agenda).priceCLP,
            image: tour.image,
          })),
          migas,
        )}
      />

      <TourPortada
        foto={PORTADA}
        alt={tActividades("hero.imageAlt")}
        borrosa={{
          movil: fotoBorrosa("/images/actividades/hero-grupal-movil-828.webp"),
          escritorio: fotoBorrosa("/images/actividades/hero-grupal-1280.webp"),
        }}
        titulo={t("portada.titulo")}
        bajada={t("portada.bajada")}
      />

      <section className={`${bloque} px-2`}>
        <h2 className="sr-only">{migas.category}</h2>
        <div
          className={`${s.carteles} ${s.cartelesPortada}`}
          style={{ "--cuantos": carteles.length } as React.CSSProperties}
        >
          {carteles.map((cartel) => (
            <TourCartel key={cartel.tour.slug} locale={locale} {...cartel} />
          ))}
        </div>
      </section>

      <div className={s.migas}>
        <ActivityBreadcrumbs
          aria={tLabels("breadcrumbAria")}
          tone="papel"
          align="center"
          items={[
            { href: `/${locale}`, label: migas.home },
            { href: `/${locale}/actividades`, label: migas.activities },
            { href: categoryIndexHref(locale, "tours"), label: migas.category },
          ]}
        />
      </div>

      <section className={`${bloque} ${s.dudas}`}>
        <div>
          <h2 className={s.titulo}>{t("dudas.titulo")}</h2>
          <p>{t("dudas.texto")}</p>
        </div>
        <Button
          href={`${CONTACT_WHATSAPP_URL}?text=${encodeURIComponent(t("dudas.mensaje"))}`}
          variant="tour"
          size="pildora"
          multiline
          target="_blank"
          rel="noopener noreferrer"
          iconLeft={<MessageCircle className="h-5 w-5" />}
        >
          {t("dudas.boton")}
        </Button>
      </section>
    </>
  );
}
