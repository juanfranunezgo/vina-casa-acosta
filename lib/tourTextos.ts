import { getTranslations } from "next-intl/server";
import type { TextosCartel } from "@/components/tours/TourCartel";
import type { Tour } from "@/data/tours";
import { partesDuracion, servicioDe, type Agenda } from "@/lib/agenda";
import { formatoPrecio } from "@/lib/vendimiaReserva";

const conMayuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase() + texto.slice(1);

/** Los textos del cartel de cada tour, con el precio y la duración que publica Afeleia. */
export async function textosDeCarteles(
  locale: string,
  tours: Tour[],
  agenda: Agenda | null,
): Promise<{ tour: Tour; textos: TextosCartel }[]> {
  const t = await getTranslations({ locale, namespace: "activities.tours" });
  const tItem = await getTranslations({ locale, namespace: "activities.items" });
  return tours.map((tour) => {
    const servicio = servicioDe(agenda, tour.slug);
    return {
      tour,
      textos: {
        nombre: tItem(`${tour.slug}.name`),
        corto: tItem(`${tour.slug}.tour.corto`),
        duracion: servicio
          ? t("duracion", partesDuracion(servicio.duracionMin))
          : conMayuscula(tItem(`${tour.slug}.duration`)),
        precio:
          servicio && `${formatoPrecio(servicio.precioAdulto, "CLP", locale)} ${t("porPersona")}`,
        ver: t("verTour"),
      },
    };
  });
}
