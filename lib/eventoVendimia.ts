"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import { catalogEndpoint, isOwnCatalog, isValidCatalog } from "@/lib/afeleia/contract";
import {
  aperturaPendiente,
  checkoutDeReservas,
  debeRevisarApertura,
  leerApertura,
  eventoVisible,
  leerNoticiaEvento,
  type EventoReserva,
  type NoticiaEvento,
} from "@/lib/vendimiaReserva";

/**
 * El evento de la vendimia, compartido por la página.
 *
 * La página ya lo trae del servidor (`EventoInicial`), para que las fechas y «Reservar» se vean de
 * entrada. El navegador lo vuelve a leer porque la disponibilidad cambia en minutos. Si no lo consigue,
 * queda lo del servidor.
 */

/** Lo que trajo el servidor. Fuera de la página de la vendimia (el popup) no hay nada. */
export const EventoInicial = createContext<EventoReserva | null>(null);

const INICIAL = { tipo: "sin_noticia" } as const satisfies NoticiaEvento;

/** Con la lectura del catálogo por parámetro, para probarla sin red. */
export function crearTiendaEvento(leerCatalogo: (cache: RequestCache) => Promise<NoticiaEvento>) {
  let estado: NoticiaEvento = INICIAL;
  let inicial: EventoReserva | null = null;
  let primera: Promise<void> | null = null;
  let revisando = false;
  /** Los pedidos se numeran: una respuesta pedida antes no reemplaza a una pedida después. */
  let pedidos = 0;
  let publicado = 0;
  const oyentes = new Set<() => void>();

  const mostrado = () => eventoVisible(estado, inicial).evento;

  async function pedir(cache: RequestCache) {
    const numero = ++pedidos;
    return { numero, noticia: await leerCatalogo(cache) };
  }

  function publicar({ numero, noticia }: { numero: number; noticia: NoticiaEvento }) {
    // «Sin noticia» no cambia nada: un corte de Afeleia no puede borrar lo que se estaba viendo.
    if (noticia.tipo === "sin_noticia" || numero < publicado) return;
    publicado = numero;
    estado = noticia;
    oyentes.forEach((oyente) => oyente());
  }

  async function consultar() {
    let respuesta = await pedir("default");
    // El servidor traía fechas y esta respuesta, que puede venir de la caché, dice que no hay: antes de
    // decir «Avísame» se pregunta una vez más, sin caché.
    if (respuesta.noticia.tipo === "ninguno" && mostrado()) respuesta = await pedir("no-cache");
    publicar(respuesta);
  }

  async function recargar() {
    publicar(await pedir("no-cache"));
  }

  return {
    leer: () => estado,
    suscribir(oyente: () => void) {
      oyentes.add(oyente);
      primera ??= consultar();
      return () => {
        oyentes.delete(oyente);
      };
    },
    /** El evento que trajo el servidor, o `null` al salir de la página. */
    fijarInicial(evento: EventoReserva | null) {
      inicial = evento;
    },
    recargar,
    /** Quien espera con la página abierta entra solo: pasada la hora se vuelve a pedir el catálogo. */
    revisarApertura(apertura: number | null, ahora: number) {
      const evento = mostrado();
      if (revisando || !evento || !debeRevisarApertura(evento, apertura, ahora)) return;
      revisando = true;
      void recargar().finally(() => {
        revisando = false;
      });
    },
  };
}

async function leerDelCatalogo(cache: RequestCache): Promise<NoticiaEvento> {
  const endpoint = catalogEndpoint();
  if (!endpoint) return INICIAL;
  try {
    const res = await fetch(endpoint, { cache, signal: AbortSignal.timeout(5_000) });
    if (!res.ok) return INICIAL;
    const catalogo: unknown = await res.json();
    if (!isValidCatalog(catalogo)) return INICIAL;
    if (!isOwnCatalog(catalogo, process.env.NEXT_PUBLIC_AFELEIA_SITIO)) return INICIAL;
    return leerNoticiaEvento(catalogo);
  } catch {
    return INICIAL;
  }
}

const tienda = crearTiendaEvento(leerDelCatalogo);

export const fijarEventoInicial = tienda.fijarInicial;

/**
 * Vuelve a pedir el catálogo después de un `400` o `409`. Si la vendimia se despublicó, también se
 * entera: quien está llenando la reserva la conserva con las fechas cerradas (`VendimiaReserva`).
 */
export const recargarEventoVendimia = tienda.recargar;

/** `sinFecha` es que se sabe que no hay; no es lo mismo que todavía no saberlo. */
export function useEventoVendimia(): { evento: EventoReserva | null; sinFecha: boolean } {
  const inicial = useContext(EventoInicial);
  return eventoVisible(useSyncExternalStore(tienda.suscribir, tienda.leer, () => INICIAL), inicial);
}

/** Con la venta cerrada es `null`, y la página queda con la consulta. Ver `checkoutDeReservas`. */
export const urlCheckoutVendimia = checkoutDeReservas(
  process.env.NEXT_PUBLIC_VENDIMIA_RESERVAS,
  process.env.NEXT_PUBLIC_AFELEIA_CHECKOUT_URL,
);

/** La hora anunciada de apertura (`NEXT_PUBLIC_VENDIMIA_APERTURA`, con zona), o `null`. */
export const aperturaVendimia = leerApertura(process.env.NEXT_PUBLIC_VENDIMIA_APERTURA);

const RELOJ_MS = 30_000;
const oyentesReloj = new Set<() => void>();
let reloj: ReturnType<typeof setInterval> | null = null;

/** Un solo reloj para toda la página: varios componentes no multiplican los pedidos. */
function suscribirReloj(oyente: () => void) {
  oyentesReloj.add(oyente);
  reloj ??= setInterval(() => {
    if (document.visibilityState === "visible") tienda.revisarApertura(aperturaVendimia, Date.now());
    oyentesReloj.forEach((avisar) => avisar());
  }, RELOJ_MS);
  return () => {
    oyentesReloj.delete(oyente);
    if (oyentesReloj.size === 0 && reloj !== null) {
      clearInterval(reloj);
      reloj = null;
    }
  };
}

/** Si la página debe decir «abre tal día». Lee la hora en el navegador, nunca en el servidor. */
export function useAperturaPendiente(evento: EventoReserva | null): boolean {
  return useSyncExternalStore(
    suscribirReloj,
    () => evento !== null && aperturaPendiente(evento, aperturaVendimia, Date.now()),
    () => false,
  );
}

// La fecha que se elige en la entrada del hero llega ya marcada al formulario.
let fechaElegida = "";
const oyentesFecha = new Set<() => void>();

export function elegirFechaVendimia(clave: string): void {
  fechaElegida = clave;
  oyentesFecha.forEach((oyente) => oyente());
}

export function useFechaVendimia(): string {
  return useSyncExternalStore(
    (oyente) => {
      oyentesFecha.add(oyente);
      return () => {
        oyentesFecha.delete(oyente);
      };
    },
    () => fechaElegida,
    () => "",
  );
}
