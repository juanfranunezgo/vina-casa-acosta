"use client";

import { useLocale, useTranslations } from "next-intl";
import { partesDuracion, type Servicio } from "@/lib/agenda";
import { formatoPrecio } from "@/lib/vendimiaReserva";

/** Los datos del servicio como se leen en pantalla. Los tours se cobran en pesos. */
export function useTextosServicio() {
  const t = useTranslations("activities.tours");
  const locale = useLocale();
  return {
    t,
    locale,
    precio: (monto: number) => formatoPrecio(monto, "CLP", locale),
    duracion: (servicio: Servicio) => t("duracion", partesDuracion(servicio.duracionMin)),
  };
}
