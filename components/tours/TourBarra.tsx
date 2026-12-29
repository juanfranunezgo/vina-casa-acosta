"use client";

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import type { Servicio } from "@/lib/agenda";
import { useServicio } from "@/lib/agendaTienda";
import { FUENTE_TOURS } from "@/lib/fuenteTours";
import { useTextosServicio } from "./useTextosServicio";
import s from "./tours.module.css";

/**
 * La barra que acompaña en celular desde que la portada sale de pantalla, y se esconde mientras se ve la
 * reserva. Los dos atributos los lee `globals.css`: el carrito flotante sube para no quedar debajo, y se
 * esconde mientras la barra no está, porque tapaba el botón de la portada y los campos del formulario.
 */
export default function TourBarra({
  slug,
  nombre,
  inicial,
}: {
  slug: string;
  nombre: string;
  inicial: Servicio | null;
}) {
  const { t, precio } = useTextosServicio();
  const servicio = useServicio(slug, inicial);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const portada = document.querySelector("main > section");
    const reserva = document.getElementById("reserva");
    if (!portada || !reserva) return;
    const aLaVista = new Set<Element>([portada]);
    const vigia = new IntersectionObserver((entradas) => {
      for (const { target, isIntersecting } of entradas) {
        if (isIntersecting) aLaVista.add(target);
        else aLaVista.delete(target);
      }
      setVisible(aLaVista.size === 0);
    });
    vigia.observe(portada);
    vigia.observe(reserva);
    return () => vigia.disconnect();
  }, []);

  return (
    <div
      data-subnav-abajo={visible ? "visible" : "oculta"}
      data-tour-barra={visible ? "visible" : "oculta"}
      className={`${s.barra} ${visible ? "" : s.barraOculta} ${FUENTE_TOURS}`}
    >
      <p>
        <strong>{servicio ? precio(servicio.precioAdulto) : nombre}</strong>
        <small>{servicio ? t("porPersona") : t("porWhatsapp")}</small>
      </p>
      <Button href="#reserva" variant="claro" size="pildora">
        {servicio ? t("elegirHora") : t("reservar")}
      </Button>
    </div>
  );
}
