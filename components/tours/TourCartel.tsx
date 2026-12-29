import Image from "next/image";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/buttonClasses";
import { activityPath } from "@/data/activities";
import type { Tour } from "@/data/tours";
import TourDibujo from "./TourDibujo";
import s from "./tours.module.css";

export type TextosCartel = {
  nombre: string;
  corto: string;
  duracion: string;
  /** «$X por persona», o `null` si hoy no se vende por hora. */
  precio: string | null;
  ver: string;
};

/** El cartel de un tour: su portada en chico. Todo él es el enlace. */
export default function TourCartel({
  tour,
  locale,
  textos,
}: {
  tour: Tour;
  locale: string;
  textos: TextosCartel;
}) {
  return (
    <Link href={`/${locale}${activityPath(tour)}`} data-dibujo={tour.slug} className={s.cartel}>
      <div className={s.fondo} aria-hidden="true">
        <Image
          src={tour.image}
          alt=""
          fill
          sizes="(min-width: 761px) 50vw, 100vw"
          quality={65}
          className={s.fondoFoto}
          style={{ objectPosition: tour.heroPosition }}
        />
      </div>
      <div className={s.portadaTexto}>
        <h3 className={s.cartelNombre}>{textos.nombre}</h3>
        <p>{textos.corto}</p>
      </div>
      <div className={s.dibujo} aria-hidden="true">
        <TourDibujo slug={tour.slug} sizes="340px" />
      </div>
      <div className={s.cartelPie}>
        <span>
          {textos.precio && <span className={s.cartelPrecio}>{textos.precio}</span>}
          {textos.duracion}
        </span>
        {/* No es un botón aparte: el cartel entero ya es el enlace. */}
        <span className={buttonClasses({ variant: "claro", size: "pildora", className: s.cartelBoton })}>
          {textos.ver}
        </span>
      </div>
    </Link>
  );
}
