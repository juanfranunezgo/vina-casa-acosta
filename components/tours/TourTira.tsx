"use client";

import Button from "@/components/ui/Button";
import type { Servicio } from "@/lib/agenda";
import { useServicio } from "@/lib/agendaTienda";
import { useTextosServicio } from "./useTextosServicio";
import s from "./tours.module.css";

/** La tira de la portada: cuánto cuesta, cuánto dura y el botón que baja a la reserva. */
export default function TourTira({
  slug,
  inicial,
  duracion: duracionEscrita,
}: {
  slug: string;
  inicial: Servicio | null;
  /** La duración de los textos, para cuando no hay agenda. */
  duracion: string;
}) {
  const { t, precio, duracion } = useTextosServicio();
  const servicio = useServicio(slug, inicial);
  // El vino oscuro de la entrada del Carménère pide el botón blanco.
  const boton = slug === "carmenere" ? "claro" : "tour";

  return (
    <div className={s.tira}>
      {servicio ? (
        <p className={s.tiraDatos}>
          <strong>{precio(servicio.precioAdulto)}</strong>
          <span>{duracion(servicio)}</span>
          <span>{t("porPersona")}</span>
          <span>{t("desdePersonas", { minimo: servicio.minimo })}</span>
        </p>
      ) : (
        <p className={`${s.tiraDatos} ${s.tiraSola}`}>
          <strong>{duracionEscrita}</strong>
          <span>{t("porWhatsapp")}</span>
        </p>
      )}
      <div className={s.tiraCorte}>
        <Button href="#reserva" variant={boton} size="pildora" fullWidth>
          {servicio ? t("elegir") : t("reservar")}
        </Button>
      </div>
    </div>
  );
}
