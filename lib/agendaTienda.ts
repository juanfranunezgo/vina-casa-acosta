"use client";

import { useSyncExternalStore } from "react";
import { agendaUrl, pedirAgenda, servicioDe, type Agenda, type Servicio } from "@/lib/agenda";
import { checkoutIniciarUrl } from "@/lib/checkout";

/**
 * La agenda leída en el navegador y compartida por la página: la portada, la reserva y la barra miran
 * la misma respuesta y se piden una sola vez.
 *
 * Se pide al abrir y cuando la persona vuelve a la pestaña, si la que hay ya tiene un minuto: así una
 * página que quedó abierta se entera de que un tour se activó o se apagó. **Nunca se sondea.**
 */

export const urlIniciar = checkoutIniciarUrl(process.env.NEXT_PUBLIC_AFELEIA_CHECKOUT_URL);
export const urlAgenda = agendaUrl(process.env.NEXT_PUBLIC_AFELEIA_CHECKOUT_URL);

export const pedirPorRed: { fetch: typeof fetch } = { fetch: (url, init) => fetch(url, init) };

export const VIGENCIA_MS = 60_000;

type Estado = { consultada: boolean; agenda: Agenda | null };

const INICIAL: Estado = { consultada: false, agenda: null };

type Pestana = Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;

/** Con el reloj, la red y la pestaña por parámetro, para probarla sin navegador. */
export function crearTiendaAgenda({
  pedir,
  ahora,
  pestana,
}: {
  pedir: () => Promise<Agenda | null>;
  ahora: () => number;
  /** Una función: en el servidor no hay `document`, y ahí nadie se suscribe. */
  pestana: () => Pestana;
}) {
  let estado = INICIAL;
  let pedidaEn = -Infinity;
  let turno = 0;
  const oyentes = new Set<() => void>();

  /**
   * Con `conservar`, una falla deja la agenda que había: un corte no puede borrarle el formulario a quien
   * lo está llenando. Y si salió otro pedido mientras tanto, manda el más nuevo.
   */
  async function consultar({ conservar }: { conservar: boolean }): Promise<void> {
    const mio = ++turno;
    pedidaEn = ahora();
    const agenda = await pedir();
    if (mio !== turno) return;
    if (agenda === null && conservar && estado.consultada) return;
    estado = { consultada: true, agenda };
    oyentes.forEach((oyente) => oyente());
  }

  const vencida = () => ahora() - pedidaEn > VIGENCIA_MS;
  const alVolver = () => {
    if (pestana().visibilityState === "visible" && vencida()) void consultar({ conservar: true });
  };

  return {
    leer: () => estado,
    suscribir(oyente: () => void) {
      if (oyentes.size === 0) pestana().addEventListener("visibilitychange", alVolver);
      oyentes.add(oyente);
      if (vencida()) void consultar({ conservar: false });
      return () => {
        oyentes.delete(oyente);
        if (oyentes.size === 0) pestana().removeEventListener("visibilitychange", alVolver);
      };
    },
    /** Cuando el checkout dice que un servicio cambió. */
    recargar: () => consultar({ conservar: true }),
  };
}

const tienda = crearTiendaAgenda({
  pedir: async () => (urlAgenda ? pedirAgenda(urlAgenda, pedirPorRed) : null),
  ahora: () => performance.now(),
  pestana: () => document,
});

export const recargarAgenda = tienda.recargar;

/**
 * El servicio del tour, o `null` si no se puede reservar por aquí. Hasta que el navegador recibe la
 * agenda vale la que trajo el servidor, para que la página no salte.
 */
export function useServicio(slug: string, inicial: Servicio | null): Servicio | null {
  const { consultada, agenda } = useSyncExternalStore(tienda.suscribir, tienda.leer, () => INICIAL);
  return consultada ? servicioDe(agenda, slug) : inicial;
}
