import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/**
 * Cena Sensorial es la unica actividad del catalogo sin inclusiones ni
 * programa: el cliente describe "cinco tiempos" y no los enumera. Inventarlos
 * seria marcado falso, del mismo tipo que inventar un precio.
 *
 * Lo que queda por resolver es la pagina: un encabezado "Que incluye?" seguido
 * de nada promete una lista que no existe. Se afirma sobre la fuente y no
 * renderizando porque lo que importa es la decision de estructura.
 */

const fuente = await readFile(
  new URL(
    "../app/[locale]/actividades/[categoria]/[slug]/page.tsx",
    import.meta.url,
  ),
  "utf8",
);

test("el encabezado de la lista solo se dibuja cuando hay lista", () => {
  assert.match(
    fuente,
    /hasDetail\s*=\s*includes\.length\s*>\s*0\s*\|\|\s*program\.length\s*>\s*0/,
  );
  assert.match(fuente, /\{hasDetail\s*&&\s*\(/);
});

test("los tours tienen su propia ruta y la ficha general ya no los genera", () => {
  // `actividades/tours/[slug]` gana sobre `[categoria]/[slug]`. Generarlos en las dos dejaria una copia
  // vieja del tour esperando el dia en que alguien mueva la carpeta.
  assert.match(fuente, /activity\.category !== "tours"/);
  assert.doesNotMatch(fuente, /isTour/);
});
