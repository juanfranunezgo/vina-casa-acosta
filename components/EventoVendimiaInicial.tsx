"use client";

import type { ReactNode } from "react";
import { EventoInicial } from "@/lib/eventoVendimia";
import type { EventoReserva } from "@/lib/vendimiaReserva";

/** Entrega a la página de la vendimia el evento que leyó el servidor. No agrega ningún elemento. */
export default function EventoVendimiaInicial({
  evento,
  children,
}: {
  evento: EventoReserva | null;
  children: ReactNode;
}) {
  return <EventoInicial value={evento}>{children}</EventoInicial>;
}
