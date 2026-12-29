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

let estado: NoticiaEvento = INICIAL;
let pedido: Promise<void> | null = null;
const oyentes = new Set<() => void>();

function publicar(siguiente: NoticiaEvento) {
  estado = siguiente;
  oyentes.forEach((oyente) => oyente());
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

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  pedido ??= leerDelCatalogo("default").then(publicar);
  return () => {
    oyentes.delete(oyente);
  };
}

/**
 * Vuelve a pedir el catálogo después de un `400` o `409`. Si la respuesta no trae el evento se
 * conserva el que había: un corte de Afeleia esconde la clave unos minutos, y eso no puede borrarle
 * el formulario a quien lo está llenando.
 */
export async function recargarEventoVendimia(): Promise<void> {
  const noticia = await leerDelCatalogo("no-cache");
  if (noticia.tipo === "evento") publicar(noticia);
}

/** `sinFecha` es que se sabe que no hay; no es lo mismo que todavía no saberlo. */
export function useEventoVendimia(): { evento: EventoReserva | null; sinFecha: boolean } {
  const inicial = useContext(EventoInicial);
  return eventoVisible(useSyncExternalStore(suscribir, () => estado, () => INICIAL), inicial);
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
let revisando = false;

/** Quien espera con la página abierta entra solo: pasada la hora se vuelve a pedir el catálogo. */
function revisarApertura() {
  if (revisando || document.visibilityState !== "visible") return;
  if (estado.tipo !== "evento" || !debeRevisarApertura(estado.evento, aperturaVendimia, Date.now())) return;
  revisando = true;
  void recargarEventoVendimia().finally(() => {
    revisando = false;
  });
}

/** Un solo reloj para toda la página: varios componentes no multiplican los pedidos. */
function suscribirReloj(oyente: () => void) {
  oyentesReloj.add(oyente);
  reloj ??= setInterval(() => {
    revisarApertura();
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
