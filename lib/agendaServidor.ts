import { cache } from "react";
import type { Activity } from "@/data/activities";
import { agendaUrl, leerAgenda, servicioDe, type Agenda } from "@/lib/agenda";

const TIMEOUT_MS = 5_000;

/**
 * La agenda para el HTML: con ella el precio llega servido, y Google lo lee. El navegador la vuelve a
 * pedir al abrir la página (`lib/agendaTienda.ts`), así que acá un minuto de atraso no importa.
 *
 * `null` es «no se vende por hora» y también «no contestó»: en las dos la página se ve completa y ofrece
 * WhatsApp. Nunca tira: una caída de Afeleia no puede romper el build ni la página.
 *
 * ⚠️ Toda ruta que la use declara su propio `export const revalidate = 60`, como con el catálogo.
 */
export const leerAgendaServidor = cache(async (): Promise<Agenda | null> => {
  const url = agendaUrl(process.env.NEXT_PUBLIC_AFELEIA_CHECKOUT_URL);
  if (!url) return null;
  try {
    const res = await fetch(url, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.ok ? leerAgenda(await res.json()) : null;
  } catch {
    return null;
  }
});

/** El tour con el precio que publica Afeleia, o sin precio si hoy no se vende por hora. */
export function conPrecioDeAgenda<T extends Activity>(tour: T, agenda: Agenda | null): T {
  return { ...tour, priceCLP: servicioDe(agenda, tour.slug)?.precioAdulto };
}
