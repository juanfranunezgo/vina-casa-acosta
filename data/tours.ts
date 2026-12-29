/**
 * Lo que las páginas de los tours muestran además de `data/activities.ts`: las paradas con su foto, las
 * botellas de la cata y el papel de su entrada. Los textos viven en `activities.items.{slug}.tour`,
 * emparejados por posición (`tests/tours-pagina.test.mjs` cuida los largos).
 *
 * **Ni precios, ni horas, ni mínimos, ni fechas:** los publica Afeleia (`lib/agenda.ts`).
 */

import { activitiesByCategory, type Activity } from "@/data/activities";

export type TourSlug = "ombu" | "bera" | "carmenere";

export type FotoTour = {
  src: string;
  /** Clave bajo `activities.items`, con el slug: una foto puede venir de otro tour. */
  alt: string;
  position?: string;
};

export type BotellaTour = { src: string; width: number; height: number };

/** Los íconos de las paradas: los mismos que la viña ya conocía de la ficha anterior. */
export type IconoPaso = "copa" | "caminata" | "parra" | "bodega" | "barrica" | "cata" | "tabla";

export type PasoTour = FotoTour & { icono: IconoPaso };

export type EscenaTour = { pasos: PasoTour[]; botellas: BotellaTour[] };

const foto = (nombre: string, alt: string, position?: string): FotoTour => ({
  src: `/images/actividades/${nombre}.webp`,
  alt,
  position,
});

const paso = (icono: IconoPaso, ...datos: Parameters<typeof foto>): PasoTour => ({
  icono,
  ...foto(...datos),
});
// El anfitrión en el viñedo, con la copa de rosé. Es del Berá y sirve a los tres: ni el Ombú ni el
// Carménère tienen todavía una foto propia entre las parras, y el recorrido es el mismo.
const VINEDO = ["bera-vinedo-wide", "bera.photos.vinedo", "38% 50%"] as const;

// Fotos de estudio de la viña, recortadas: ver `scripts/optimize-tours.mjs`.
const botella = (nombre: string, width: number): BotellaTour => ({
  src: `/images/tours/botella-${nombre}.webp`,
  width,
  height: 1100,
});
const BERA = botella("bera", 274);
const FRANCIA = botella("estacion-francia-carmenere", 282);
const OMBU_CARMENERE = botella("ombu-carmenere", 291);

export const ESCENAS: Record<TourSlug, EscenaTour> = {
  ombu: {
    pasos: [
      paso("copa", "ombu-rosado", "ombu.photos.rosado", "45% 42%"),
      paso("caminata", ...VINEDO),
      paso("bodega", "ombu-barricas", "ombu.photos.barricas", "42% 50%"),
      paso("cata", "ombu-copas", "ombu.photos.hero"),
      paso("tabla", "ombu-mesa", "ombu.photos.mesa", "50% 60%"),
    ],
    botellas: [BERA, OMBU_CARMENERE, botella("lajau-betum", 288)],
  },
  bera: {
    pasos: [
      paso("copa", "bera-camino-hero", "bera.photos.hero", "45% 60%"),
      paso("caminata", ...VINEDO),
      paso("bodega", "bera-sala-barricas", "bera.photos.salaBarricas", "20% 50%"),
      paso("barrica", "bera-pipeta", "bera.photos.pipeta", "50% 30%"),
      paso("cata", "bera-mesa", "bera.photos.mesa", "50% 60%"),
    ],
    botellas: [BERA, botella("ombu-tannat", 286), botella("lajau-deti", 289), FRANCIA],
  },
  carmenere: {
    pasos: [
      paso("copa", "carmenere-grupo", "carmenere.photos.hero", "88% 50%"),
      paso("parra", ...VINEDO),
      paso("bodega", "carmenere-barricas", "carmenere.photos.barricas", "80% 50%"),
      paso("barrica", "carmenere-pipeta", "carmenere.photos.pipeta"),
      paso("cata", "carmenere-copas", "carmenere.photos.copas", "50% 35%"),
    ],
    botellas: [
      BERA,
      OMBU_CARMENERE,
      botella("lajau-sam", 290),
      FRANCIA,
      botella("guidai", 326),
      botella("yaray-gua-tinto", 232),
    ],
  },
};

/** Los dos encuadres de una portada: el apaisado y el vertical para celular. */
export type FotoPortada = { escritorio: string; movil: string; respaldo: string };

/** La foto de siempre de cada tour, que va oscurecida detrás del dibujo (`npm run fotos:tours`). */
export function portadaDeTour(slug: TourSlug): FotoPortada {
  const archivo = (encuadre: string, ancho: number) =>
    `/images/tours/portada-${slug}-${encuadre}-${ancho}.webp`;
  const juego = (encuadre: string, anchos: number[]) =>
    anchos.map((ancho) => `${archivo(encuadre, ancho)} ${ancho}w`).join(", ");
  return {
    escritorio: juego("escritorio", [1280, 1920]),
    movil: juego("movil", [540, 720]),
    respaldo: archivo("escritorio", 1280),
  };
}

export type Tour = Activity & { slug: TourSlug };

const esTour = (activity: Activity): activity is Tour => activity.slug in ESCENAS;

/** Los tres tours, en el orden del catálogo. */
export const TOURS: Tour[] = activitiesByCategory("tours").filter(esTour);

export function getTour(slug: string): Tour | undefined {
  return TOURS.find((tour) => tour.slug === slug);
}

/** Una foto de la galería, con la proporción de su ranura (`tests/actividades-fotos.test.mjs`). */
export type FotoGaleria = FotoTour & { proporcion: number };

const MINIMO_EN_GALERIA = 3;

/** Todas las fotos propias del tour, sin repetir. */
export function fotosDeTour(tour: Tour): FotoGaleria[] {
  const { photos } = tour;
  const ranuras = [
    photos?.intro && { ...photos.intro, proporcion: 4 / 3 },
    photos?.card && { ...photos.card, proporcion: 16 / 10 },
    photos?.gallery && { ...photos.gallery.wide, proporcion: 16 / 9 },
    { src: tour.image, alt: "hero", position: undefined, proporcion: 3 / 2 },
    ...(photos?.gallery?.portraits ?? []).map((foto) => ({ ...foto, proporcion: 2 / 3 })),
    photos?.reserve && { ...photos.reserve, proporcion: 2 / 3 },
    ...(photos?.gallery?.more ?? []).map((foto) => ({ ...foto, proporcion: foto.vertical ? 2 / 3 : 3 / 2 })),
  ];
  return ranuras
    .filter((foto) => foto !== undefined)
    .map(({ src, alt, position, proporcion }) => ({
      src,
      alt: `${tour.slug}.photos.${alt}`,
      position,
      proporcion,
    }));
}

/**
 * La galería: las fotos que sobran del recorrido. **Es el lugar para las que lleguen:** se agregan en
 * `photos.gallery.more` de `data/activities.ts` y aparecen solas. Si sobran muy pocas, se completa con las
 * apaisadas del recorrido, que ahí salen recortadas.
 */
export function galeriaDeTour(tour: Tour): FotoGaleria[] {
  const enRecorrido = new Set(ESCENAS[tour.slug].pasos.map(({ src }) => src));
  const fotos = fotosDeTour(tour);
  const sobran = fotos.filter(({ src }) => !enRecorrido.has(src));
  const relleno = fotos.filter(({ src, proporcion }) => enRecorrido.has(src) && proporcion > 1);
  return [...sobran, ...relleno.slice(0, Math.max(MINIMO_EN_GALERIA - sobran.length, 0))];
}

/** Cuánto mide una fila de la galería en escritorio, en veces su alto: unas cuatro fotos. */
const ANCHO_DE_FILA = 4.2;

/**
 * La galería repartida en filas parejas: cada una llena el ancho sin recortar ni dejar huecos, sean
 * tres fotos o treinta. Prueba dónde cortar para que la fila más alta y la más baja se parezcan.
 */
export function filasDeGaleria(fotos: FotoGaleria[]): FotoGaleria[][] {
  const suma = (grupo: FotoGaleria[]) => grupo.reduce((total, { proporcion }) => total + proporcion, 0);
  const cuantas = Math.max(Math.round(suma(fotos) / ANCHO_DE_FILA), 1);
  const filas: FotoGaleria[][] = [];
  let quedan = fotos;
  for (let faltan = cuantas; faltan > 1; faltan--) {
    const meta = suma(quedan) / faltan;
    let corte = 1;
    while (
      corte < quedan.length - (faltan - 1) &&
      Math.abs(suma(quedan.slice(0, corte + 1)) - meta) < Math.abs(suma(quedan.slice(0, corte)) - meta)
    ) {
      corte++;
    }
    filas.push(quedan.slice(0, corte));
    quedan = quedan.slice(corte);
  }
  return [...filas, quedan].filter((fila) => fila.length > 0);
}

/** Lo que incluyen todos los tours, en el orden del primero. El resto es lo propio de cada uno. */
export function incluyenTodos(listas: readonly (readonly string[])[]): string[] {
  const [primera = [], ...otras] = listas;
  return primera.filter((punto) => otras.every((lista) => lista.includes(punto)));
}
