import type { ReactNode } from "react";
import FotoBorrosa from "@/components/FotoBorrosa";
import type { FotoPortada } from "@/data/tours";
import { FUENTE_TOURS } from "@/lib/fuenteTours";
import s from "./tours.module.css";

/**
 * La portada: la foto oscurecida por detrás, el dibujo al medio y los textos al centro (pedido de Juan
 * Francisco, 2026-12-29: que no fuera un negro liso). La usan los tres tours y la página que los reúne.
 */
export default function TourPortada({
  tour,
  foto,
  alt,
  position,
  borrosa,
  titulo,
  bajada,
  dibujo,
  children,
}: {
  tour?: string;
  foto: FotoPortada;
  alt: string;
  /** `object-position` del encuadre apaisado; el vertical ya viene recortado en su lugar. */
  position?: string;
  /** Las miniaturas borrosas, mientras baja la foto. */
  borrosa: { movil?: string; escritorio?: string };
  titulo: string;
  bajada: string;
  dibujo?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section
      data-tour={tour}
      className={`${s.tour} ${s.portada} ${dibujo ? "" : s.portadaBaja} ${FUENTE_TOURS}`}
      style={{ "--foco": position } as React.CSSProperties}
    >
      <div className={s.fondo}>
        <FotoBorrosa {...borrosa} className={s.fondoFoto} />
        {/* Posicionada como la miniatura: si no, la miniatura queda encima. */}
        <picture className="absolute inset-0">
          {/* `sizes` lleva el alto: con `object-cover` la foto se estira hasta cubrirlo. */}
          <source media="(min-aspect-ratio: 3/4)" srcSet={foto.escritorio} sizes="(max-aspect-ratio: 3/2) 150vh, 100vw" />
          <source srcSet={foto.movil} sizes="100vw" />
          <img src={foto.respaldo} alt={alt} fetchPriority="high" decoding="async" className={s.fondoFoto} />
        </picture>
      </div>
      <div className={s.portadaTexto} data-hero-text>
        <h1>{titulo}</h1>
        <p className={s.bajada}>{bajada}</p>
      </div>
      {dibujo && (
        <div className={s.dibujo} aria-hidden="true">
          {dibujo}
        </div>
      )}
      {children}
    </section>
  );
}
