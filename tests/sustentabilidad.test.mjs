import "./alias-hook.mjs";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";

const {
  entregas, fechaSustentabilidad, plantaciones, resumenPlantaciones, resumenVidrio,
  SUSTENTABILIDAD_PATH,
} = await import("@/data/sustentabilidad");
const { sitemapEntries, sitemapPaths } = await import("@/lib/sitemap");

test("el peso publicado se deriva de entregas fechadas y con PDF", async () => {
  const resumen = resumenVidrio([...entregas].reverse());
  assert.equal(resumen.kilos, 2260);
  assert.equal(resumen.materiasPrimas.toFixed(1), "2.7");
  assert.deepEqual(resumen.entregas.map((entrega) => entrega.certificado), [137, 164, 169]);
  assert.equal(fechaSustentabilidad("2025-07-14", "es"), "14 de julio de 2025");

  for (const { certificado } of entregas) {
    const archivo = await readFile(new URL(
      `../public/documentos/sustentabilidad/certificado-${certificado}.pdf`,
      import.meta.url,
    ));
    assert.equal(archivo.toString("ascii", 0, 5), "%PDF-");
  }
});

test("los nuevos ejemplares se agrupan por especie y las reposiciones no incrementan el total", () => {
  assert.equal(resumenPlantaciones(plantaciones).total, 94);
  const registro = [...plantaciones,
    { id: "quillay-2026", fecha: "2026", especie: "quillay", cantidad: 6, tipo: "plantacion" },
    { id: "reposicion-2026", fecha: "2026", especie: "quillay", cantidad: 4, tipo: "reposicion" },
  ];
  const resumen = resumenPlantaciones(registro);
  assert.equal(resumen.total, 100);
  assert.deepEqual(resumen.especies.map(({ cientifico, cantidad }) => [cientifico, cantidad]), [
    ["Quillaja saponaria", 100],
  ]);
});

test("la página anuncia canónicas y alternates en los tres idiomas", () => {
  const entradas = sitemapEntries(sitemapPaths([])).filter(({ url }) => url.endsWith(SUSTENTABILIDAD_PATH));
  assert.equal(entradas.length, 3);
  for (const { alternates } of entradas) {
    for (const locale of ["es", "en", "pt"]) {
      assert.ok(alternates.languages[locale].endsWith(`/${locale}${SUSTENTABILIDAD_PATH}`));
    }
    assert.equal(alternates.languages["x-default"], alternates.languages.es);
  }
});
