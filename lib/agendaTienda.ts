"use client";

import { useSyncExternalStore } from "react";
import { agendaUrl, pedirAgenda, servicioDe, type Agenda, type Servicio } from "@/lib/agenda";
import { checkoutIniciarUrl } from "@/lib/checkout";

/**
 * La agenda leída en el navegador y compartida por la página: la portada, la reserva y la barra miran
 * la misma respuesta y se piden una sola vez.
 *
 * Se pide al abrir y cuando la persona vuelve a la pestaña, si la que hay ya tiene un minuto: así una
 * página que quedó abierta se entera de que un tour se activó o se apagó.
 *
 * **Una falla no cambia nada** (`429`, `5xx`, plazo vencido, sin señal): sigue lo que se mostraba, que al
 * abrir es lo que trajo el servidor, y se vuelve a pedir unas pocas veces. Solo una respuesta buena sin
 * el servicio lo apaga. Con la agenda al día no se sondea.
 */

export const urlIniciar = checkoutIniciarUrl(process.env.NEXT_PUBLIC_AFELEIA_CHECKOUT_URL);
export const urlAgenda = agendaUrl(process.env.NEXT_PUBLIC_AFELEIA_CHECKOUT_URL);

export const pedirPorRed: { fetch: typeof fetch } = { fetch: (url, init) => fetch(url, init) };

export const VIGENCIA_MS = 60_000;

/** Cuánto se espera después de cada falla seguida. Al terminar la lista, no se insiste más. */
export const REINTENTOS_MS = [5_000, 15_000, 45_000];

type Pestana = Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;

/** Con el reloj, la red, los plazos y la pestaña por parámetro, para probarla sin navegador. */
export function crearTiendaAgenda({
  pedir,
  ahora,
  pestana,
  programar,
}: {
  pedir: () => Promise<Agenda | null>;
  ahora: () => number;
  /** Una función: en el servidor no hay `document`, y ahí nadie se suscribe. */
  pestana: () => Pestana;
  /** Hace algo después de un plazo, y devuelve cómo cancelarlo. */
  programar: (hacer: () => void, ms: number) => () => void;
}) {
  /** La última respuesta buena, o `null` mientras no haya ninguna. */
  let agenda: Agenda | null = null;
  let pedidaEn = -Infinity;
  let turno = 0;
  let fallas = 0;
  let cancelar = () => {};
  const oyentes = new Set<() => void>();

  async function consultar(): Promise<void> {
    const mio = ++turno;
    cancelar();
    pedidaEn = ahora();
    const respuesta = await pedir();
    // Si salió otro pedido mientras tanto, manda el más nuevo.
    if (mio !== turno) return;
    if (respuesta === null) {
      const espera = REINTENTOS_MS[fallas++];
      if (espera !== undefined && oyentes.size > 0) cancelar = programar(() => void consultar(), espera);
      return;
    }
    fallas = 0;
    agenda = respuesta;
    oyentes.forEach((oyente) => oyente());
  }

  /** Un pedido nuevo, con todos sus reintentos por delante. */
  const empezar = () => {
    fallas = 0;
    return consultar();
  };
  const vencida = () => ahora() - pedidaEn > VIGENCIA_MS;
  const alVolver = () => {
    if (pestana().visibilityState === "visible" && vencida()) void empezar();
  };

  return {
    leer: () => agenda,
    suscribir(oyente: () => void) {
      if (oyentes.size === 0) pestana().addEventListener("visibilitychange", alVolver);
      oyentes.add(oyente);
      if (vencida() || fallas > 0) void empezar();
      return () => {
        oyentes.delete(oyente);
        if (oyentes.size > 0) return;
        pestana().removeEventListener("visibilitychange", alVolver);
        cancelar();
      };
    },
    /** Cuando el checkout dice que un servicio cambió. */
    recargar: empezar,
  };
}

const tienda = crearTiendaAgenda({
  pedir: async () => (urlAgenda ? pedirAgenda(urlAgenda, pedirPorRed) : null),
  ahora: () => performance.now(),
  pestana: () => document,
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
