"use client";

import { type ReactNode, useEffect } from "react";
import { EventoInicial, fijarEventoInicial } from "@/lib/eventoVendimia";
import type { EventoReserva } from "@/lib/vendimiaReserva";

/** Entrega a la página de la vendimia el evento que leyó el servidor. No agrega ningún elemento. */
export default function EventoVendimiaInicial({
  evento,
  children,
}: {
  evento: EventoReserva | null;
  children: ReactNode;
}) {
  // La consulta del navegador y el reloj de la apertura también tienen que saber qué se está mostrando.
  useEffect(() => {
    fijarEventoInicial(evento);
    return () => fijarEventoInicial(null);
  }, [evento]);

  return <EventoInicial value={evento}>{children}</EventoInicial>;
}
