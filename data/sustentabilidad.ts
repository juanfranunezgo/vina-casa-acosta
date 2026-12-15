import type { AppLocale } from "@/i18n/routing";

export const SUSTENTABILIDAD_PATH = "/sustentabilidad";
export const VIDRIO_ID = "reciclaje-de-vidrio";
export const CERTIFICADOS_ID = "entregas-y-certificados";
export const ARBOLES_ID = "arboles-nativos";
export const VERALLIA_RECICLAJE_URL = "https://www.verallia.com/en/recycling/";
const MATERIAS_PRIMAS_POR_TONELADA = 1.2;

type TextoLocalizado = Record<AppLocale, string>;

type Entrega = {
  fecha: string;
  kilos: number;
  certificado: number;
};

export const entregas: readonly Entrega[] = [
  { fecha: "2025-07-14", kilos: 430, certificado: 137 },
  { fecha: "2026-01-07", kilos: 840, certificado: 164 },
  { fecha: "2026-06-16", kilos: 990, certificado: 169 },
];

type Punto = {
  id: "megaahorro" | "jr" | "dehesa";
  mapa?: string;
  materiales?: TextoLocalizado;
};

export const puntos: readonly Punto[] = [
  { id: "megaahorro" },
  { id: "jr" },
  { id: "dehesa" },
];

const especies = {
  quillay: {
    nombre: { es: "Quillay", en: "Quillay", pt: "Quilaia" },
    cientifico: "Quillaja saponaria",
  },
} satisfies Record<string, { nombre: TextoLocalizado; cientifico: string }>;

type Especie = keyof typeof especies;
type Plantacion = {
  id: string;
  fecha: string;
  especie: Especie;
  cantidad: number;
  tipo: "plantacion" | "reposicion";
  supervivientes?: number;
  evolucion?: TextoLocalizado;
  /** Cuántas fotos de esta plantación se esperan: se buscan como `<id>-1`, `<id>-2`… */
  fotos?: number;
};

export const plantaciones: readonly Plantacion[] = [
  { id: "quillay-2025", fecha: "2025", especie: "quillay", cantidad: 94, tipo: "plantacion", fotos: 2 },
];

export function resumenVidrio(registro: readonly Entrega[]) {
  const entregas = [...registro].sort((a, b) => a.fecha.localeCompare(b.fecha));
  const kilos = entregas.reduce((total, entrega) => total + entrega.kilos, 0);
  return { entregas, kilos, materiasPrimas: (kilos / 1000) * MATERIAS_PRIMAS_POR_TONELADA };
}

export function resumenPlantaciones(registro: readonly Plantacion[]) {
  const cantidades = new Map<Especie, number>();
  for (const plantacion of registro) {
    if (plantacion.tipo === "plantacion") {
      const { especie, cantidad } = plantacion;
      cantidades.set(especie, (cantidades.get(especie) ?? 0) + cantidad);
    }
  }
  return {
    especies: Array.from(cantidades, ([especie, cantidad]) => ({
      ...especies[especie],
      cantidad,
    })),
    total: Array.from(cantidades.values()).reduce((total, cantidad) => total + cantidad, 0),
  };
}

export function nombreEspecie(especie: Especie, locale: AppLocale) {
  return especies[especie].nombre[locale];
}

export const formatosSustentabilidad = {
  es: "es-CL",
  en: "en-US",
  pt: "pt-BR",
} satisfies Record<AppLocale, string>;

export function fechaSustentabilidad(fecha: string, locale: AppLocale, completa = true) {
  if (fecha.length === 4) return fecha;
  return new Intl.DateTimeFormat(formatosSustentabilidad[locale], {
    ...(completa ? { day: "numeric" } : {}),
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(fecha));
}
