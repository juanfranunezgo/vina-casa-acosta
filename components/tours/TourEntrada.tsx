"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { partesDia } from "@/lib/agenda";
import s from "./tours.module.css";

/** La letra cobre de la entrada, con el degradado del Figma de los correos. */
function Cobre({ ancho, alto, tamano, children, className = "" }: {
  ancho: number;
  alto: number;
  tamano: number;
  children: string;
  className?: string;
}) {
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className={`${s.cobre} ${className}`}>
      <text x={ancho / 2} y={alto * 0.74} textAnchor="middle" fontSize={tamano}>
        {children}
      </text>
    </svg>
  );
}

/**
 * La entrada que se escribe sola mientras se elige: la misma tarjeta que después llega por correo. Es
 * decorativa: cada dato está en el formulario y en el resumen, así que un lector de pantalla la salta.
 */
export default function TourEntrada({
  tour,
  dibujo,
  quien,
  fecha,
  hora,
  personas,
}: {
  tour: string;
  dibujo: ReactNode;
  quien: string;
  fecha: string;
  hora: string;
  /** «3 personas», o `null` sin agenda. */
  personas: string | null;
}) {
  const t = useTranslations("activities.tours.reserva.entrada");
  const locale = useLocale();
  const partes = fecha ? partesDia(fecha, locale) : null;

  return (
    <div className={`${s.entrada} ${fecha && hora ? s.entradaLista : ""}`} aria-hidden="true">
      <div className={s.papel}>
        <svg width="0" height="0" className="absolute">
          <linearGradient id="cobre-tour" x1="0" x2="1" y1="0" y2="0.25">
            <stop stopColor="#844e34" />
            <stop offset="0.2" stopColor="#d6966c" />
            <stop offset="0.42" stopColor="#eebe96" />
            <stop offset="0.6" stopColor="#b06e4a" />
            <stop offset="0.8" stopColor="#dea278" />
            <stop offset="1" stopColor="#8c5438" />
          </linearGradient>
        </svg>
        <div className={s.grabado}>{dibujo}</div>
        {/* «Tour Carménère» es más largo: baja un punto para caber en el papel. */}
        <Cobre ancho={324} alto={66} tamano={tour.length > 12 ? 54 : 60} className={s.cobreNombre}>
          {tour}
        </Cobre>
        <p className={s.quien}>
          {quien ? <span>{quien}</span> : <span className={s.vacio}>{t("nombre")}</span>}
        </p>
        <div className={s.talon}>
          {partes ? (
            <div key={fecha} className={`${s.talonDia} ${s.escrito}`}>
              <Cobre ancho={partes.dia.length > 1 ? 74 : 42} alto={72} tamano={62}>
                {partes.dia}
              </Cobre>
              <span>
                {partes.mes}
                <br />
                {partes.anio}
              </span>
            </div>
          ) : (
            <span className={s.vacio}>{t("dia")}</span>
          )}
          <div className={s.talonHora}>
            {hora ? (
              <span key={hora} className={`block ${s.escrito}`}>
                {hora}
              </span>
            ) : (
              <span className={`block ${s.vacio}`}>{t("hora")}</span>
            )}
            {personas}
          </div>
        </div>
      </div>
    </div>
  );
}
