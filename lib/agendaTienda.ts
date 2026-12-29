"use client";

import { useSyncExternalStore } from "react";
import { agendaUrl, pedirAgenda, servicioDe, type Agenda, type Servicio } from "@/lib/agenda";
import { checkoutIniciarUrl } from "@/lib/checkout";

/**
 * La agenda leída en el navegador y compartida por la página: la portada, la reserva y la barra miran
 * la misma respuesta y se piden una sola vez.
 */

export const urlIniciar = checkoutIniciarUrl(process.env.NEXT_PUBLIC_AFELEIA_CHECKOUT_URL);
export const urlAgenda = agendaUrl(process.env.NEXT_PUBLIC_AFELEIA_CHECKOUT_URL);

export const pedirPorRed: { fetch: typeof fetch } = { fetch: (url, init) => fetch(url, init) };

type Estado = { consultada: boolean; agenda: Agenda | null };

/** Al pasar de un tour a otro se vuelve a pedir solo si la respuesta ya tiene un minuto. */
const VIGENCIA_MS = 60_000;

const INICIAL: Estado = { consultada: false, agenda: null };
let estado = INICIAL;
let pedidaEn = -Infinity;
const oyentes = new Set<() => void>();

function publicar(siguiente: Estado) {
  estado = siguiente;
  oyentes.forEach((oyente) => oyente());
}

async function consultar(): Promise<Agenda | null> {
  pedidaEn = performance.now();
  return urlAgenda ? pedirAgenda(urlAgenda, pedirPorRed) : null;
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  if (performance.now() - pedidaEn > VIGENCIA_MS) {
    void consultar().then((agenda) => publicar({ consultada: true, agenda }));
  }
  return () => {
    oyentes.delete(oyente);
  };
}

/**
 * Vuelve a pedir la agenda cuando el checkout dice que un servicio cambió. Si no contesta se conserva la
 * que había: un corte no puede borrarle el formulario a quien lo está llenando.
 */
export async function recargarAgenda(): Promise<void> {
  const agenda = await consultar();
  if (agenda) publicar({ consultada: true, agenda });
}

/**
 * El servicio del tour, o `null` si no se puede reservar por aquí. Hasta que el navegador recibe la
 * agenda vale la que trajo el servidor, para que la página no salte.
 */
export function useServicio(slug: string, inicial: Servicio | null): Servicio | null {
  const { consultada, agenda } = useSyncExternalStore(suscribir, () => estado, () => INICIAL);
  return consultada ? servicioDe(agenda, slug) : inicial;
}
