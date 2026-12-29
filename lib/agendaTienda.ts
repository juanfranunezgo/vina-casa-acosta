"use client";

import { useSyncExternalStore } from "react";
import { agendaUrl, pedirAgenda, servicioDe, type Agenda, type Servicio } from "@/lib/agenda";
import { checkoutIniciarUrl } from "@/lib/checkout";

/**
 * La agenda leída en el navegador y compartida por la página: la portada, la reserva y la barra miran
 * la misma respuesta y se piden una sola vez.
 *
 * Se pide al abrir la página, y otra vez al pasar a otro tour si la que hay ya tiene un minuto. Con la
 * agenda al día no se sondea: si algo cambió con la página abierta, lo dicen la consulta de horas o el
 * checkout, que revisa todo de nuevo antes de cobrar, y entonces se recarga.
 *
 * **Una falla no cambia nada** (`429`, `5xx`, plazo vencido, sin señal): sigue lo que se mostraba, que al
 * abrir es lo que trajo el servidor, y se vuelve a pedir unas pocas veces. Solo una respuesta buena sin
 * el servicio lo apaga.
 */

export const urlIniciar = checkoutIniciarUrl(process.env.NEXT_PUBLIC_AFELEIA_CHECKOUT_URL);
export const urlAgenda = agendaUrl(process.env.NEXT_PUBLIC_AFELEIA_CHECKOUT_URL);

export const pedirPorRed: { fetch: typeof fetch } = { fetch: (url, init) => fetch(url, init) };

export const VIGENCIA_MS = 60_000;

/** Cuánto se espera después de cada falla seguida. Al terminar la lista, no se insiste más. */
export const REINTENTOS_MS = [5_000, 15_000, 45_000];

/** Con el reloj, la red y los plazos por parámetro, para probarla sin navegador. */
export function crearTiendaAgenda({
  pedir,
  ahora,
  programar,
}: {
  pedir: () => Promise<Agenda | null>;
  ahora: () => number;
  /** Hace algo después de un plazo, y devuelve cómo cancelarlo. */
  programar: (hacer: () => void, ms: number) => () => void;
}) {
  /** La última respuesta buena, o `null` mientras no haya ninguna, y cuándo llegó. */
  let agenda: Agenda | null = null;
  let buenaEn = -Infinity;
  /** Una sola consulta a la vez: quien pide mientras hay otra se suma a ella. */
  let enVuelo: Promise<void> | null = null;
  let fallas = 0;
  let cancelar = () => {};
  const oyentes = new Set<() => void>();

  function consultar(): Promise<void> {
    enVuelo ??= pedir().then((respuesta) => {
      enVuelo = null;
      if (respuesta === null) {
        const espera = REINTENTOS_MS[fallas++];
        if (espera !== undefined && oyentes.size > 0) cancelar = programar(() => void consultar(), espera);
        return;
      }
      fallas = 0;
      buenaEn = ahora();
      agenda = respuesta;
      oyentes.forEach((oyente) => oyente());
    });
    return enVuelo;
  }

  /** Con todos los reintentos por delante. */
  const empezar = () => {
    cancelar();
    fallas = 0;
    return consultar();
  };

  return {
    leer: () => agenda,
    suscribir(oyente: () => void) {
      const primero = oyentes.size === 0;
      oyentes.add(oyente);
      if (primero && ahora() - buenaEn > VIGENCIA_MS) void empezar();
      return () => {
        oyentes.delete(oyente);
        if (oyentes.size === 0) cancelar();
      };
    },
    /** Cuando el checkout dice que un servicio cambió. */
    recargar: empezar,
  };
}

const tienda = crearTiendaAgenda({
  pedir: async () => (urlAgenda ? pedirAgenda(urlAgenda, pedirPorRed) : null),
  // No `performance.now()`, que puede no contar el rato con el celular dormido.
  ahora: () => Date.now(),
  programar: (hacer, ms) => {
    const plazo = setTimeout(hacer, ms);
    return () => clearTimeout(plazo);
  },
});

export const recargarAgenda = tienda.recargar;

/**
 * El servicio del tour, o `null` si no se puede reservar por aquí. Hasta que el navegador recibe la
 * agenda vale la que trajo el servidor.
 */
export function useServicio(slug: string, inicial: Servicio | null): Servicio | null {
  const agenda = useSyncExternalStore(tienda.suscribir, tienda.leer, () => null);
  return agenda ? servicioDe(agenda, slug) : inicial;
}
