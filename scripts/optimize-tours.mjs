// Deja livianos los dibujos y las botellas de las páginas de los tours, en `public/images/tours/`.
//
// Las fuentes viven en `_fuentes-fotos/tours/`, fuera del repo, y nunca se sobrescriben:
// - los dibujos de las etiquetas (el ombú claro y en tinta, el ñandú, el letrero y su queltehue);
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
