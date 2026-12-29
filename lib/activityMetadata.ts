import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { activityPath, type Activity } from "@/data/activities";
import { alternatesFor } from "@/lib/alternates";

/**
 * Los metadatos de la ficha de una actividad. Los comparten la ficha general y la página de los tours,
 * que tiene ruta propia: el título y la descripción en Google no dependen de con qué diseño se dibuje.
 */
export async function buildActivityMetadata(locale: string, activity: Activity): Promise<Metadata> {
  const { slug } = activity;
  const tItem = await getTranslations({ locale, namespace: "activities.items" });
  const tMeta = await getTranslations({ locale, namespace: "metadata" });
  const name = tItem(`${slug}.name`);
  // El nombre de la actividad y su título en el buscador son cosas distintas.
  // «Lágrimas de invierno» es el nombre y no dice qué es: era lo único que se
  // leía en Google, y ahí nadie busca por nombre propio. `metaTitle` agrega las
  // palabras que sí se escriben («la poda de la parra») sin tocar la página, que
  // sigue mostrando el nombre. Por el mismo motivo el og se queda con el nombre:
  // quien recibe el link por WhatsApp ya sabe de qué viña le hablan.
  //
  // Se pregunta con `has` porque next-intl NO falla cuando falta una clave:
  // devuelve la ruta como texto, y el título del resultado diría
  // «activities.items.yoga.metaTitle». La paridad la cubre
  // `tests/actividades-i18n-parity.test.mjs`; esto es el cinturón.
  const searchTitle = tItem.has(`${slug}.metaTitle`)
    ? tItem(`${slug}.metaTitle`)
    : name;
  // Lo mismo con la descripción: la bajada del hero es una frase para leer
  // bajo el título, no un resumen para el buscador. Donde la actividad trae
  // una propia (el yoga, desde el documento de la viña), manda esa.
  const description = tItem.has(`${slug}.metaDescription`)
    ? tItem(`${slug}.metaDescription`)
    : tItem(`${slug}.tagline`);
  // `keywords` propias sólo donde la actividad las trae (el yoga, pedido de
  // Juan Francisco). Google no usa esta etiqueta para posicionar; lo que
  // posiciona "yoga cerca de San Fernando" es el título, la descripción y el
  // texto visible, que llevan las mismas palabras. Sin ellas manda la lista
  // general del layout.
  const keywords = tItem.has(`${slug}.metaKeywords`)
    ? tItem(`${slug}.metaKeywords`)
    : undefined;
  const heroAlt = tItem.has(`${slug}.photos.hero`) ? tItem(`${slug}.photos.hero`) : name;
  const path = activityPath(activity);
  // Ver la nota equivalente en vinos/[slug]: Open Graph no aplica la plantilla
  // de `title`, así que el título completo va escrito.
  const ogTitle = `${name} | ${tMeta("siteName")}`;
  return {
    title: searchTitle,
    description,
    ...(keywords && { keywords }),
    alternates: alternatesFor(locale, path),
    openGraph: {
      type: "website",
      title: ogTitle,
      description,
      url: `/${locale}${path}`,
      images: [{ url: activity.image, alt: heroAlt }],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: [activity.image],
    },
  };
}
