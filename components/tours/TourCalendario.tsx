"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  diaSemana,
  diasDelMes,
  fechaReservable,
  formatoDia,
  formatoMes,
  mesInicial,
  moverDia,
  nombresSemana,
  sumarMeses,
  type Servicio,
} from "@/lib/agenda";
import s from "./tours.module.css";

/**
 * El calendario de la reserva: solo se eligen los días que el servicio atiende, entre la primera y la
 * última fecha que publica Afeleia. Con teclado se entra una vez y se mueve con las flechas, saltando
 * los días cerrados; Re Pág y Av Pág cambian de mes.
 */
export default function TourCalendario({
  servicio,
  fecha,
  onElegir,
  id,
  errorId,
}: {
  servicio: Servicio;
  fecha: string;
  onElegir: (fecha: string) => void;
  /** Queda en el día que recibe el foco, para llevar ahí a quien olvidó elegirlo. */
  id: string;
  errorId?: string;
}) {
  const t = useTranslations("activities.tours.reserva");
  const locale = useLocale();
  const [mesElegido, setMesElegido] = useState<string | null>(null);
  const [foco, setFoco] = useState<string | null>(null);
  const porEnfocar = useRef(false);
  const tabla = useRef<HTMLTableElement>(null);

  const primerMes = servicio.primeraFecha.slice(0, 7);
  const ultimoMes = servicio.ultimaFecha.slice(0, 7);
  const pedido = mesElegido ?? mesInicial(servicio);
  const mes = pedido < primerMes ? primerMes : pedido > ultimoMes ? ultimoMes : pedido;

  const dias = diasDelMes(mes);
  const casillas: (string | null)[] = [
    ...Array.from({ length: diaSemana(dias[0]) - 1 }, () => null),
    ...dias,
  ];
  const semanas = Array.from({ length: Math.ceil(casillas.length / 7) }, (_, i) =>
    Array.from({ length: 7 }, (_, j) => casillas[i * 7 + j] ?? null),
  );
  const reservables = dias.filter((dia) => fechaReservable(servicio, dia));
  const conFoco = [foco, fecha].find((dia) => dia && reservables.includes(dia)) ?? reservables[0];

  useEffect(() => {
    if (!porEnfocar.current) return;
    porEnfocar.current = false;
    tabla.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  }, [mes, conFoco]);

  const alTeclear = (evento: KeyboardEvent, dia: string) => {
    const siguiente = moverDia(servicio, dia, evento.key);
    if (siguiente === null) return;
    evento.preventDefault();
    if (siguiente === dia) return;
    porEnfocar.current = true;
    setFoco(siguiente);
    setMesElegido(siguiente.slice(0, 7));
  };

  return (
    <div className={s.mes}>
      <div className={s.mesCabecera}>
        <button
          type="button"
          className={s.redondo}
          aria-label={t("mesAnterior")}
          disabled={mes <= primerMes}
          onClick={() => setMesElegido(sumarMeses(mes, -1))}
        >
          <ChevronLeft aria-hidden="true" className="h-5 w-5" />
        </button>
        <span aria-live="polite">{formatoMes(mes, locale)}</span>
        <button
          type="button"
          className={s.redondo}
          aria-label={t("mesSiguiente")}
          disabled={mes >= ultimoMes}
          onClick={() => setMesElegido(sumarMeses(mes, 1))}
        >
          <ChevronRight aria-hidden="true" className="h-5 w-5" />
        </button>
      </div>
      <table ref={tabla} className={s.dias} aria-label={formatoMes(mes, locale)} aria-describedby={errorId}>
        <thead>
          <tr>
            {nombresSemana(locale).map(({ corto, largo }) => (
              <th key={largo} scope="col" abbr={largo}>
                {corto}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {semanas.map((semana, i) => (
            <tr key={i}>
              {semana.map((dia, j) => (
                <td key={j}>
                  {dia && (
                    <button
                      type="button"
                      id={dia === conFoco ? id : undefined}
                      className={s.dia}
                      disabled={!fechaReservable(servicio, dia)}
                      aria-label={formatoDia(dia, locale)}
                      aria-pressed={dia === fecha}
                      tabIndex={dia === conFoco ? 0 : -1}
                      onClick={() => {
                        setFoco(dia);
                        onElegir(dia);
                      }}
                      onKeyDown={(evento) => alTeclear(evento, dia)}
                    >
                      {Number(dia.slice(8))}
                    </button>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
