// Deja livianos los dibujos y las botellas de las páginas de los tours, en `public/images/tours/`.
//
// Las fuentes viven en `_fuentes-fotos/tours/`, fuera del repo, y nunca se sobrescriben:
// - los dibujos de las etiquetas (el ombú claro y en tinta, el ñandú, el letrero y su queltehue);
// - `../actividades/<tour>/`: la foto de portada de siempre, que acá va oscurecida por detrás del dibujo;
// - `botellas/`: las fotos de estudio de la viña (5304×7952) recortadas sobre transparente. El recorte
//   no redibuja nada ni cambia el color: solo saca el fondo y reduce (`botellas/recortar.py`).
//
// Uso: npm run fotos:tours
// Desde un worktree, donde la carpeta no queda al lado: FUENTES_FOTOS=<ruta de _fuentes-fotos>

import sharp from "sharp";
import { mkdir, readFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = join(process.env.FUENTES_FOTOS ?? join(ROOT, "..", "_fuentes-fotos"), "tours");
const OUTPUT = join(ROOT, "public", "images", "tours");

// El doble de lo que miden en la pantalla más grande, para que un retina los vea nítidos. `next/image`
// sirve a cada pantalla el tamaño que pide.
const dibujos = [
  // Blanco y negro con medio tono: el alfa soporta más compresión que en una foto.
  { source: "ombu-claro.png", output: "ombu-claro.webp", height: 1100, webp: { quality: 60, alphaQuality: 50 } },
  { source: "ombu-tinta.png", output: "ombu-tinta.webp", height: 520, webp: { quality: 60, alphaQuality: 60 } },
  { source: "bera.png", output: "bera.webp", height: 1300, webp: { quality: 82, alphaQuality: 85 } },
  { source: "carmenere.png", output: "carmenere.webp", height: 1000, webp: { quality: 80, alphaQuality: 85 } },
  { source: "carmenere-pajaro.svg", output: "queltehue.webp", height: 420, webp: { quality: 85 }, density: 300 },
];
const ALTO_BOTELLA = 1100;
// Las que usan las tres páginas (`data/tours.ts`). En la carpeta de fuentes hay más.
const botellas = [
  "bera",
  "estacion-francia-carmenere",
  "guidai",
  "lajau-betum",
  "lajau-deti",
  "lajau-sam",
  "ombu-carmenere",
  "ombu-tannat",
  "yaray-gua-tinto",
];

// La portada, en dos encuadres: el apaisado y uno vertical para celular, centrado donde está la gente
// (`foco`, el mismo eje de `heroPosition`). Van bajo un velo oscuro, así que aguantan más compresión que una
// foto a la vista: en un celular con mala señal son varios segundos menos.
const portadas = [
  { slug: "ombu", source: "_MG_1027.jpg", foco: 0.5, quality: 62 },
  // Follaje y grava: a la calidad de las otras pesaba el triple.
  { slug: "bera", source: "DSC08589.jpg", foco: 0.5, quality: 46 },
  { slug: "carmenere", source: "DSC08581.jpg", foco: 0.72, quality: 54 },
];
const ANCHOS = { escritorio: [1280, 1920], movil: [540, 720] };
const PROPORCION_MOVIL = 9 / 17;

const guardarPortada = async ({ slug, source, foco, quality }) => {
  const foto = await sharp(await readFile(join(SOURCE, "..", "actividades", slug, source))).rotate().toBuffer();
  const { width, height } = await sharp(foto).metadata();
  const angosto = Math.round(height * PROPORCION_MOVIL);
  const left = Math.round(Math.min(Math.max(width * foco - angosto / 2, 0), width - angosto));
  const vertical = await sharp(foto).extract({ left, top: 0, width: angosto, height }).toBuffer();
  await Promise.all(
    Object.entries(ANCHOS).flatMap(([encuadre, anchos]) =>
      anchos.map(async (ancho) => {
        const salida = `portada-${slug}-${encuadre}-${ancho}.webp`;
        const info = await sharp(encuadre === "movil" ? vertical : foto)
          .resize({ width: ancho })
          .webp({ quality, effort: 6 })
          .toFile(join(OUTPUT, salida));
        console.log(`✓ ${salida} ${info.width}×${info.height} · ${Math.round(info.size / 1024)} KB`);
      }),
    ),
  );
};

const guardar = async (entrada, salida, height, webp, density) => {
  // `trim` saca la transparencia de alrededor: el tamaño en pantalla es el del dibujo, no el del lienzo.
  const recortada = await sharp(entrada, density ? { density } : {}).trim({ threshold: 1 }).toBuffer();
  const info = await sharp(recortada)
    .resize({ height, withoutEnlargement: true })
    .webp({ effort: 6, ...webp })
    .toFile(join(OUTPUT, salida));
  console.log(`✓ ${salida} ${info.width}×${info.height} · ${Math.round(info.size / 1024)} KB`);
};

await stat(SOURCE).catch(() => {
  console.error(`No está ${SOURCE}. Define FUENTES_FOTOS con la ruta de _fuentes-fotos.`);
  process.exit(1);
});
await mkdir(OUTPUT, { recursive: true });

await Promise.all([
  ...portadas.map(guardarPortada),
  ...dibujos.map(async ({ source, output, height, webp, density }) =>
    guardar(await readFile(join(SOURCE, source)), output, height, webp, density),
  ),
  ...botellas.map(async (nombre) =>
    guardar(
      await readFile(join(SOURCE, "botellas", `${nombre}.png`)),
      `botella-${nombre}.webp`,
      ALTO_BOTELLA,
      { quality: 88, alphaQuality: 95 },
    ),
  ),
]);
