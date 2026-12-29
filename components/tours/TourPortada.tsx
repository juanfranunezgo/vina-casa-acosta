import Image from "next/image";
import type { ReactNode } from "react";
import FotoBorrosa from "@/components/FotoBorrosa";
import { fotoBorrosa } from "@/lib/fotoBorrosa";
import { FUENTE_TOURS } from "@/lib/fuenteTours";
import s from "./tours.module.css";

/**
 * La portada: la foto oscurecida por detrás, el dibujo al medio y los textos al centro (pedido de Juan
 * Francisco, 2026-12-29: que no fuera un negro liso). La usan los tres tours y la página que los reúne.
 */
export default function TourPortada({
  tour,
  foto,
  titulo,
  bajada,
  dibujo,
  children,
}: {
  tour?: string;
  foto: { src: string; alt: string; position?: string };
  titulo: string;
  bajada: string;
  dibujo?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section
      data-tour={tour}
      className={`${s.tour} ${s.portada} ${dibujo ? "" : s.portadaBaja} ${FUENTE_TOURS}`}
      style={{ "--foco": foto.position } as React.CSSProperties}
    >
      <div className={s.fondo}>
        <FotoBorrosa escritorio={fotoBorrosa(foto.src)} className={s.fondoFoto} />
        <Image src={foto.src} alt={foto.alt} fill preload sizes="100vw" quality={70} className={s.fondoFoto} />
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
