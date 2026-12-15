import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Las fotos de /sustentabilidad no tienen ruta fija en el código: cada una es un
 * "lugar" con nombre. Si existe `public/images/sustentabilidad/<lugar>.webp`
 * (o .jpg, .jpeg, .png, .avif) la página la muestra; si no, muestra un marco
 * gris con su descripción. Se resuelve al compilar. Los nombres de cada lugar
 * están en `docs/FOTOS-SUSTENTABILIDAD.md`.
 */
export const CARPETA_FOTOS_SUSTENTABILIDAD = "images/sustentabilidad";
const EXTENSIONES = ["webp", "jpg", "jpeg", "png", "avif"];

export function rutaFoto(lugar: string): string | null {
  for (const extension of EXTENSIONES) {
    const archivo = `${lugar}.${extension}`;
    if (existsSync(path.join(process.cwd(), "public", CARPETA_FOTOS_SUSTENTABILIDAD, archivo))) {
      return `/${CARPETA_FOTOS_SUSTENTABILIDAD}/${archivo}`;
    }
  }
  return null;
}
