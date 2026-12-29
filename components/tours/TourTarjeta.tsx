import Image from "next/image";
import Link from "next/link";
import { Check, Star } from "lucide-react";
import Button from "@/components/ui/Button";
import { activityPath } from "@/data/activities";
import type { Tour } from "@/data/tours";
import type { TextosCartel } from "./TourCartel";
import TourDibujo from "./TourDibujo";
import s from "./tours.module.css";

/**
 * La tarjeta de un tour en el índice de Actividades: la foto oscurecida con el dibujo de su etiqueta,
 * como en su página, pero con la letra y la forma de las otras tarjetas del índice. Toda la tarjeta lleva
 * a la página; el botón baja directo a la reserva.
 */
export default function TourTarjeta({
  tour,
  locale,
  textos,
  descripcion,
  incluye,
  reservar,
}: {
  tour: Tour;
  locale: string;
  textos: TextosCartel;
  descripcion: string;
  /** Todo lo que incluye, también lo que comparte con los otros: es lo que la gente compara. */
  incluye: string[];
  reservar: string;
}) {
  const href = `/${locale}${activityPath(tour)}`;
  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-xl bg-surface-container-low transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-12px_rgba(27,28,28,0.12)] ${
        tour.premium ? "ring-1 ring-primary/25 ambient-shadow-lg" : ""
      }`}
    >
      {/* No envuelve al botón: un enlace dentro de otro no es válido. */}
      <Link href={href} className="absolute inset-0 z-[1]" aria-label={textos.nombre} />
      <div className={s.tarjetaFoto} data-dibujo={tour.slug}>
        <div className={s.fondo} aria-hidden="true">
          <Image
            src={tour.image}
            alt=""
            fill
            sizes="(min-width: 768px) 33vw, 100vw"
            className="object-cover transition-transform duration-700 group-hover:scale-105"
            style={{ objectPosition: tour.heroPosition }}
          />
        </div>
        <h3 className="relative z-[1] font-display text-[1.75rem] leading-tight text-white lg:text-[2rem]">
          {textos.nombre}
        </h3>
        <div className={s.dibujo} aria-hidden="true">
          <TourDibujo slug={tour.slug} sizes="320px" />
        </div>
        {tour.premium && (
          <span className="absolute bottom-4 left-4 z-[1] inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/45 px-2.5 py-1 font-body text-[10px] font-medium uppercase tracking-[0.16em] text-white/90 backdrop-blur-md">
            <Star className="h-3 w-3 shrink-0" aria-hidden="true" />
            Premium
          </span>
        )}
      </div>
      <div className="flex grow flex-col p-6">
        <p className="font-body text-body-md tabular-nums text-on-surface-variant">
          {textos.precio && <span className="block font-semibold text-on-surface">{textos.precio}</span>}
          {textos.duracion}
        </p>
        {/* Piso de cuatro líneas, para que las tres listas partan a la misma altura. */}
        <p className="mt-3 font-body text-body-md text-on-surface-variant lg:min-h-24">{descripcion}</p>
        <ul className="mb-6 mt-4 grow space-y-2 border-t border-outline-variant/40 pt-4">
          {incluye.map((punto) => (
            <li key={punto} className="flex items-start gap-2.5 font-body text-body-md text-on-surface">
              <Check className="mt-1 h-4 w-4 shrink-0 text-wine-accent" aria-hidden="true" />
              {punto}
            </li>
          ))}
        </ul>
        <Button href={`${href}#reserva`} variant={tour.premium ? "primary" : "outline"} fullWidth className="z-[2]">
          {reservar}
        </Button>
      </div>
    </article>
  );
}
