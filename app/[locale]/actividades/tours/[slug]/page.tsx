import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  ArrowUpRight,
  Footprints,
  Grape,
  Leaf,
  MapPin,
  MessageCircle,
  Pipette,
  Ticket,
  Users,
  Utensils,
  Warehouse,
  Wine,
  type LucideIcon,
} from "lucide-react";
import ActivityBreadcrumbs from "@/components/ActivityBreadcrumbs";
import JsonLd from "@/components/JsonLd";
import TourBarra from "@/components/tours/TourBarra";
import TourCartel from "@/components/tours/TourCartel";
import TourDibujo from "@/components/tours/TourDibujo";
import TourPortada from "@/components/tours/TourPortada";
import TourReserva from "@/components/tours/TourReserva";
import TourTira from "@/components/tours/TourTira";
import s from "@/components/tours/tours.module.css";
import Button from "@/components/ui/Button";
import IconBadge from "@/components/ui/IconBadge";
import { activityPath, categoryIndexHref } from "@/data/activities";
import {
  ESCENAS,
  filasDeGaleria,
  fotosDeTour,
  galeriaDeTour,
  getTour,
  portadaDeTour,
  TOURS,
  type IconoPaso,
} from "@/data/tours";
import { routing } from "@/i18n/routing";
import { buildActivityJsonLd } from "@/lib/activityJsonLd";
import { buildActivityMetadata } from "@/lib/activityMetadata";
import { servicioDe } from "@/lib/agenda";
import { conPrecioDeAgenda, leerAgendaServidor } from "@/lib/agendaServidor";
import { CONTACT_WHATSAPP_URL, GOOGLE_MAPS_URL } from "@/lib/contact";
import { fotoBorrosa } from "@/lib/fotoBorrosa";
import { FUENTE_TOURS } from "@/lib/fuenteTours";
import { textosDeCarteles } from "@/lib/tourTextos";

/**
 * Dt — La página de un tour, con su reserva por hora. Diseño aprobado por Juan Francisco el 2026-12-29:
 * el mundo de los correos de la reserva (el dibujo de la etiqueta, la entrada con letra cobre) y lo que
 * ya funcionaba en la Vendimia.
 *
 * **Ningún precio, hora, mínimo ni fecha está escrito en este repo.** Los publica la agenda de Afeleia:
 * el servidor la lee para el HTML y el navegador la vuelve a pedir. Sin agenda la página se ve completa y
 * ofrece WhatsApp.
 */
// Con la misma ventana que el catálogo: ver `lib/agendaServidor.ts`.
export const revalidate = 60;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => TOURS.map(({ slug }) => ({ locale, slug })));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/actividades/tours/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const tour = getTour(slug);
  return tour ? buildActivityMetadata(locale, tour) : { title: "—" };
}

type Paso = { titulo: string; texto: string };

const ICONO_PASO: Record<IconoPaso, LucideIcon> = {
  copa: Wine,
  caminata: Footprints,
  parra: Leaf,
  bodega: Warehouse,
  barrica: Pipette,
  cata: Grape,
  tabla: Utensils,
};

export default async function TourPage({ params }: PageProps<"/[locale]/actividades/tours/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const tour = getTour(slug);
  if (!tour) notFound();

  const t = await getTranslations("activities.tours");
  const tItem = await getTranslations("activities.items");
  const tLabels = await getTranslations("activities.labels");
  const tCategories = await getTranslations("activities.categories");
  const agenda = await leerAgendaServidor();
  const servicio = servicioDe(agenda, tour.slug);

  const escena = ESCENAS[tour.slug];
  const nombre = tItem(`${slug}.name`);
  const tagline = tItem(`${slug}.tagline`);
  // El Berá lleva la bajada que corrigió la viña (2026-10-12); los otros dos, la de la página nueva.
  const bajada = tItem.has(`${slug}.tour.bajada`) ? tItem(`${slug}.tour.bajada`) : tagline;
  const pasos = tItem.raw(`${slug}.tour.pasos`) as Paso[];
  const botellas = tItem.raw(`${slug}.tour.botellas`) as string[];
  const fotos = fotosDeTour(tour);
  const galeria = filasDeGaleria(galeriaDeTour(tour));
  const duracion = tItem(`${slug}.duration`);
  const otros = await textosDeCarteles(
    locale,
    TOURS.filter((otro) => otro.slug !== tour.slug),
    agenda,
  );

  // Las mismas palabras en la miga visible y en el BreadcrumbList.
  const migas = {
    home: tLabels("breadcrumbHome"),
    activities: tLabels("breadcrumbActivities"),
    category: tCategories("tours.name"),
  };

  const datosPracticos = [
    { clave: "llegar", Icono: MapPin, href: GOOGLE_MAPS_URL },
    { clave: "grupo", Icono: Users },
    { clave: "cata", Icono: Wine },
    { clave: "entrada", Icono: Ticket },
  ] as const;

  const bloque = `${s.tour} ${FUENTE_TOURS}`;

  return (
    <>
      <JsonLd
        data={buildActivityJsonLd(
          locale,
          conPrecioDeAgenda(tour, agenda),
          { name: nombre, description: tagline, image: [tour.image, ...fotos.map(({ src }) => src)] },
          migas,
        )}
      />

      {/* Dt1 — Portada */}
      <TourPortada
        tour={slug}
        foto={portadaDeTour(tour.slug)}
        alt={tItem(`${slug}.photos.hero`)}
        position={tour.heroPosition}
        borrosa={{ escritorio: fotoBorrosa(tour.image) }}
        titulo={nombre}
        bajada={bajada}
        dibujo={<TourDibujo slug={tour.slug} sizes="(min-width: 760px) 480px, 90vw" prioridad />}
      >
        <TourTira
          slug={slug}
          inicial={servicio}
          duracion={duracion.charAt(0).toLocaleUpperCase() + duracion.slice(1)}
        />
      </TourPortada>

      <div className={s.migas}>
        <ActivityBreadcrumbs
          aria={tLabels("breadcrumbAria")}
          tone="papel"
          align="center"
          items={[
            { href: `/${locale}`, label: migas.home },
            { href: `/${locale}/actividades`, label: migas.activities },
            { href: categoryIndexHref(locale, "tours"), label: migas.category },
            { href: `/${locale}${activityPath(tour)}`, label: nombre },
          ]}
        />
      </div>

      {/* Dt2 — El recorrido */}
      <section data-tour={slug} className={`${bloque} ${s.seccion}`}>
        <header className={s.cabecera}>
          <h2 className={s.titulo}>{t("recorridoTitulo")}</h2>
          <p>{tItem(`${slug}.tour.recorrido`)}</p>
        </header>
        <ol className={s.pasos}>
          {escena.pasos.map(({ src, alt, position, icono }, i) => {
            const Icono = ICONO_PASO[icono];
            return (
              <li key={icono} className={s.paso}>
                <IconBadge>
                  <Icono />
                </IconBadge>
                <div className={s.pasoFoto}>
                  <Image
                    src={src}
                    alt={tItem(alt)}
                    fill
                    sizes="(min-width: 761px) 20vw, 50vw"
                    style={{ objectPosition: position }}
                  />
                </div>
                <h3 className={s.subtitulo}>{pasos[i].titulo}</h3>
                <p>{pasos[i].texto}</p>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Dt3 — Los vinos, sobre el papel de la entrada */}
      <section data-tour={slug} className={`${bloque} ${s.vinos}`}>
        <div className={s.vinosTexto}>
          <h2 className={s.titulo}>{tItem(`${slug}.tour.vinosTitulo`)}</h2>
          <p>{tItem(`${slug}.tour.vinos`)}</p>
        </div>
        <ul className={s.botellas} style={{ "--cuantas": escena.botellas.length } as React.CSSProperties}>
          {escena.botellas.map(({ src, width, height }, i) => (
            <li key={src} className={s.botella}>
              <Image src={src} alt="" width={width} height={height} sizes="200px" quality={95} />
              <span>{botellas[i]}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Dt4 — La reserva (#reserva) */}
      <TourReserva
        key={slug}
        slug={slug}
        nombre={nombre}
        inicial={servicio}
        dibujo={<TourDibujo slug={tour.slug} tinta sizes="220px" />}
      />

      {/* Dt5 — Antes de venir */}
      <section data-tour={slug} className={`${bloque} ${s.seccion}`}>
        <h2 className={`${s.titulo} ${s.tituloSolo}`}>{t("antesTitulo")}</h2>
        <div className={s.fichas}>
          {datosPracticos.map(({ clave, Icono, ...resto }) => {
            const contenido = (
              <>
                <span className={s.fichaIconos}>
                  <Icono aria-hidden="true" className="h-6.5 w-6.5" strokeWidth={1.8} />
                  {"href" in resto && <ArrowUpRight aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />}
                </span>
                <h3 className={s.subtitulo}>{t(`antes.${clave}.titulo`)}</h3>
                <p>{t(`antes.${clave}.texto`)}</p>
              </>
            );
            return "href" in resto ? (
              <a key={clave} className={s.ficha} href={resto.href} target="_blank" rel="noopener noreferrer">
                {contenido}
              </a>
            ) : (
              <div key={clave} className={s.ficha}>
                {contenido}
              </div>
            );
          })}
        </div>
      </section>

      {/* Dt6 — Galería: las fotos que sobran del recorrido, y las que lleguen */}
      <section data-tour={slug} className={`${bloque} ${s.seccion}`}>
        <h2 className={`${s.titulo} ${s.tituloSolo}`}>{tLabels("galleryTitle")}</h2>
        <div className={s.galeria}>
          {galeria.map((fila) => (
            <div key={fila[0].src} className={s.fila}>
              {fila.map(({ src, alt, position, proporcion }) => (
                <div
                  key={src}
                  className={s.fotoGaleria}
                  style={{ "--proporcion": proporcion } as React.CSSProperties}
                >
                  <Image
                    src={src}
                    alt={tItem(alt)}
                    fill
                    sizes="(min-width: 761px) 45vw, 92vw"
                    style={{ objectPosition: position }}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* Dt7 — Los otros dos tours */}
      <section className={`${bloque} ${s.seccion}`}>
        <h2 className={`${s.titulo} ${s.tituloSolo}`}>{t("otrosTitulo")}</h2>
        <div className={s.carteles} style={{ "--cuantos": otros.length } as React.CSSProperties}>
          {otros.map((cartel) => (
            <TourCartel key={cartel.tour.slug} locale={locale} {...cartel} />
          ))}
        </div>
      </section>

      {/* Dt8 — Cierre */}
      <section data-tour={slug} className={`${bloque} ${s.dudas}`}>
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

      <TourBarra slug={slug} nombre={nombre} inicial={servicio} />
    </>
  );
}
