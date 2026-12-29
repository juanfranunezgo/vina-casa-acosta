import "./alias-hook.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import sharp from "sharp";
import { createTranslator } from "use-intl/core";

/**
 * Las páginas de los tours (`/actividades/tours` y sus tres fichas), rediseñadas el 2026-12-29 con la
 * reserva por hora de Afeleia. La lógica de la agenda se prueba en `agenda.test.mjs`; acá, lo que la
 * página promete: que ningún dato de venta esté escrito en el repo, que textos, fotos y botellas calcen
 * en los tres idiomas, y que los datos de quien reserva no salgan del formulario.
 */

const { ESCENAS, TOURS, filasDeGaleria, fotosDeTour, galeriaDeTour, getTour } = await import("@/data/tours");
const { conPrecioDeAgenda } = await import("@/lib/agendaServidor");

const LOCALES = ["es", "en", "pt"];
const raiz = (ruta) => new URL(`../${ruta}`, import.meta.url);
const leer = (ruta) => readFile(raiz(ruta), "utf8");
const bundles = Object.fromEntries(
  await Promise.all(LOCALES.map(async (l) => [l, JSON.parse(await leer(`messages/${l}.json`))])),
);
const FUENTES = [
  "data/tours.ts",
  "app/[locale]/actividades/tours/page.tsx",
  "app/[locale]/actividades/tours/[slug]/page.tsx",
  "lib/agenda.ts",
  "lib/agendaServidor.ts",
  "lib/agendaTienda.ts",
  "lib/tourTextos.ts",
  ...(await readdir(raiz("components/tours"))).filter((f) => /\.tsx?$/.test(f)).map((f) => `components/tours/${f}`),
];
const sinComentarios = (texto) => texto.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$|\s\/\/ .*$/gm, "");

const hojas = (valor, ruta = "") =>
  typeof valor === "string"
    ? [[ruta, valor]]
    : Object.entries(valor).flatMap(([clave, hijo]) => hojas(hijo, ruta ? `${ruta}.${clave}` : clave));

test("los tres tours, en el orden del catálogo, sin precio ni mínimo ni anticipación escritos", () => {
  assert.deepEqual(TOURS.map(({ slug }) => slug), ["ombu", "bera", "carmenere"]);
  for (const tour of TOURS) {
    for (const campo of ["priceCLP", "minPeople", "minAdvanceDays"]) {
      assert.equal(tour[campo], undefined, `${tour.slug}.${campo} lo publica Afeleia`);
    }
  }
  assert.equal(getTour("pizzas"), undefined);
});

test("ningún precio, hora ni mínimo está escrito en el código ni en los textos", async () => {
  const PRECIO = /\$\s?\d|\b\d{1,3}\.\d{3}\b/;
  const HORA = /\b([01]?\d|2[0-3]):[0-5]\d\b/;
  const CUPO = /(m[ií]nim\w*|desde|from|a partir de|at least)\s+(de\s+)?\d+\s*(personas|people|pessoas|person)/i;
  for (const ruta of FUENTES) {
    const texto = sinComentarios(await leer(ruta));
    assert.doesNotMatch(texto, PRECIO, ruta);
    assert.doesNotMatch(texto, HORA, ruta);
  }
  for (const locale of LOCALES) {
    const { tours, items } = bundles[locale].activities;
    const textos = [...hojas(tours), ...TOURS.flatMap(({ slug }) => hojas(items[slug].tour, slug))];
    for (const [ruta, texto] of textos) {
      // La ley de alcoholes lleva su número, que no es un precio.
      const limpio = texto.replace("19.925", "").replace("19,925", "");
      for (const regla of [PRECIO, HORA, CUPO]) assert.doesNotMatch(limpio, regla, `${locale}: ${ruta}`);
    }
  }
});

test("el precio del tour es el de la agenda, y sin agenda no hay precio", () => {
  const ombu = getTour("ombu");
  const agenda = { moneda: "CLP", servicios: [{ slug: "ombu", precioAdulto: 1234 }] };
  assert.equal(conPrecioDeAgenda(ombu, agenda).priceCLP, 1234);
  assert.equal(conPrecioDeAgenda(ombu, null).priceCLP, undefined);
  assert.equal(conPrecioDeAgenda(getTour("bera"), agenda).priceCLP, undefined);
});

test("cada parada y cada botella tiene su texto en los tres idiomas", () => {
  for (const locale of LOCALES) {
    for (const { slug } of TOURS) {
      const { tour } = bundles[locale].activities.items[slug];
      assert.equal(tour.pasos.length, ESCENAS[slug].pasos.length, `${locale}.${slug}: paradas`);
      assert.equal(tour.botellas.length, ESCENAS[slug].botellas.length, `${locale}.${slug}: botellas`);
      for (const { titulo, texto } of tour.pasos) assert.ok(titulo && texto, `${locale}.${slug}`);
      for (const campo of ["corto", "recorrido", "vinosTitulo", "vinos"]) assert.ok(tour[campo], `${locale}.${slug}.${campo}`);
    }
  }
});

test("la copa de bienvenida se llama Berá Rosé, y el Berá lleva la bajada de la viña", () => {
  // Las dos correcciones de Damián del 2026-10-12 valen también acá.
  for (const locale of LOCALES) {
    for (const { slug } of TOURS) {
      assert.match(bundles[locale].activities.items[slug].tour.pasos[0].texto, /Berá Rosé/, `${locale}.${slug}`);
    }
    assert.equal(bundles[locale].activities.items.bera.tour.bajada, undefined, `${locale}: manda la tagline`);
  }
});

test("cada foto tiene su alt en los tres idiomas y cada botella mide lo que dice", async () => {
  const buscar = (objeto, ruta) => ruta.split(".").reduce((o, clave) => o?.[clave], objeto);
  for (const tour of TOURS) {
    const { pasos, botellas } = ESCENAS[tour.slug];
    for (const { src, alt } of [...pasos, ...fotosDeTour(tour)]) {
      await sharp(await readFile(raiz(`public${src}`))).metadata();
      for (const locale of LOCALES) {
        assert.equal(typeof buscar(bundles[locale].activities.items, alt), "string", `${locale}: ${alt}`);
      }
    }
    for (const { src, width, height } of botellas) {
      const real = await sharp(await readFile(raiz(`public${src}`))).metadata();
      assert.deepEqual([real.width, real.height], [width, height], src);
      assert.ok(real.hasAlpha, `${src}: sin fondo transparente`);
    }
  }
});

test("la galería muestra lo que sobra del recorrido, sin repetir, y nunca queda pelada", () => {
  for (const tour of TOURS) {
    const galeria = galeriaDeTour(tour);
    assert.ok(galeria.length >= 3, tour.slug);
    assert.equal(new Set(galeria.map(({ src }) => src)).size, galeria.length, tour.slug);
    const enRecorrido = new Set(ESCENAS[tour.slug].pasos.map(({ src }) => src));
    const sobran = fotosDeTour(tour).filter(({ src }) => !enRecorrido.has(src));
    for (const { src } of sobran) assert.ok(galeria.some((foto) => foto.src === src), src);
  }
});

test("una foto nueva en `more` aparece sola en la galería", () => {
  const ombu = getTour("ombu");
  const nueva = { src: "/images/actividades/nueva.webp", alt: "nueva", vertical: true };
  const conNueva = { ...ombu, photos: { ...ombu.photos, gallery: { ...ombu.photos.gallery, more: [nueva] } } };
  const foto = galeriaDeTour(conNueva).find(({ src }) => src === nueva.src);
  assert.equal(foto.alt, "ombu.photos.nueva");
  assert.equal(foto.proporcion, 2 / 3);
});

test("las filas de la galería llevan todas las fotos, en orden y parejas", () => {
  const proporciones = [4 / 3, 16 / 10, 16 / 9, 2 / 3, 2 / 3, 3 / 2];
  for (let cuantas = 1; cuantas <= 40; cuantas++) {
    const fotos = Array.from({ length: cuantas }, (_, i) => ({ src: `${i}`, proporcion: proporciones[i % 6] }));
    const filas = filasDeGaleria(fotos);
    assert.deepEqual(filas.flat(), fotos, `${cuantas} fotos`);
    if (cuantas < 3) continue;
    const anchos = filas.map((fila) => fila.reduce((suma, foto) => suma + foto.proporcion, 0));
    assert.ok(Math.max(...anchos) / Math.min(...anchos) < 2, `${cuantas} fotos: ${anchos.map((a) => a.toFixed(1))}`);
  }
});

test("todos los textos de la reserva se arman en los tres idiomas", () => {
  const valores = {
    adultos: 2, menores: 1, cuantos: 3, cuantas: 2, minimo: 2, maximo: 12, max: 500, horas: 2, minutos: 30,
    precio: "P", quien: "Q", tour: "T", servicio: "T", dia: "D", fecha: "D", hora: "H", termino: "F", personas: 3,
  };
  for (const locale of LOCALES) {
    const t = createTranslator({
      locale,
      messages: bundles[locale].activities,
      namespace: "tours",
      onError: (error) => { throw error; },
    });
    for (const [clave, texto] of hojas(bundles[locale].activities.tours)) {
      const armado = texto.includes("<enlace>") ? t.markup(clave, { enlace: (c) => c }) : t(clave, valores);
      assert.doesNotMatch(armado, /[{}]/, `${locale}: ${clave}`);
    }
    assert.notEqual(t("duracion", { horas: 2, minutos: 0 }), t("duracion", { horas: 2, minutos: 30 }), locale);
  }
  const es = createTranslator({ locale: "es", messages: bundles.es.activities, namespace: "tours" });
  assert.equal(es("duracion", { horas: 2, minutos: 30 }), "2 horas y media");
  assert.equal(es("duracion", { horas: 1, minutos: 0 }), "1 hora");
  assert.equal(es("reserva.cuantosConMenores", { adultos: 1, menores: 2 }), "1 adulto y 2 menores");
});

test("nombre, correo, teléfono y mensaje no salen del formulario", async () => {
  const reserva = sinComentarios(await leer("components/tours/TourReserva.tsx"));
  assert.doesNotMatch(reserva, /localStorage|sessionStorage|document\.cookie|console\.|gtag|dataLayer|fbq/);
  // Los datos entran al cuerpo del envío y a la entrada en pantalla: a ningún enlace.
  for (const [llamada] of reserva.matchAll(/(urlWhatsApp|urlRespaldoAgenda)\([\s\S]*?\)\s*\}/g)) {
    assert.doesNotMatch(llamada, /contacto/, llamada);
  }
  assert.doesNotMatch(reserva, /history\.|searchParams|location\.(hash|search)/);
});

test("cada bloque de primer nivel lleva la letra de los tours, sin un envoltorio", async () => {
  // El Navbar busca la portada como `main > section`: ver `lib/fuenteTours.ts`.
  const pagina = await leer("app/[locale]/actividades/tours/[slug]/page.tsx");
  assert.match(pagina, /return \(\s*<>\s*<JsonLd/);
  for (const [, clases] of pagina.matchAll(/<section [^>]*className=\{`([^`]*)`\}/g)) {
    assert.match(clases, /\$\{bloque\}/, clases);
  }
  assert.match(await leer("components/tours/TourPortada.tsx"), /<section[\s\S]*?\$\{FUENTE_TOURS\}/);
  assert.match(await leer("components/tours/TourReserva.tsx"), /<section id="reserva"[^>]*\$\{FUENTE_TOURS\}/);
});

test("las páginas de los tours se renuevan solas y piden la agenda en el servidor", async () => {
  for (const ruta of [
    "app/[locale]/actividades/tours/page.tsx",
    "app/[locale]/actividades/tours/[slug]/page.tsx",
    "app/[locale]/actividades/page.tsx",
    "app/llms.txt/route.ts",
  ]) {
    const texto = await leer(ruta);
    assert.match(texto, /leerAgendaServidor\(\)/, ruta);
    assert.match(texto, /export const revalidate = 60;/, ruta);
  }
});

test("la foto de la portada va encima de su miniatura borrosa", async () => {
  // La miniatura va posicionada: una foto sin posicionar se pinta debajo y la portada queda borrosa para siempre.
  const portada = await leer("components/tours/TourPortada.tsx");
  assert.match(portada, /<FotoBorrosa[\s\S]*?<picture className="absolute inset-0">/);
});

test("los dibujos de los correos siguen en su dirección, tal como se subieron", async () => {
  // Los correos de la reserva los piden por su enlace directo, que queda escrito en Afeleia: renombrar,
  // mover u optimizar uno rompe correos que la gente ya recibió. Los dos colores son parte del nombre.
  const carpeta = "public/images/correos-tours";
  const nombres = [
    ["bera", "f3e4da-1d1d42"],
    ["carmenere", "2c151a-ffffff"],
    ["ombu", "ede6db-15100e"],
  ].flatMap(([tour, colores]) =>
    [`escena-${colores}`, "logo", "tarjeta", "velada"].map((pieza) => `${tour}.${pieza}.png`),
  );
  assert.deepEqual((await readdir(raiz(carpeta))).sort(), nombres.sort());
  for (const nombre of nombres) {
    const { format, width } = await sharp(await readFile(raiz(`${carpeta}/${nombre}`))).metadata();
    assert.equal(format, "png", nombre);
    assert.equal(width, nombre.includes("logo") ? 156 : nombre.includes("tarjeta") ? 576 : 700, nombre);
  }
});

test("los vinos del Ombú y el Berá no prometen las dos líneas: son «y/o»", () => {
  const YO = { es: "y/o", en: "and/or", pt: "e/ou" };
  for (const locale of LOCALES) {
    for (const slug of ["ombu", "bera"]) {
      const { pasos, vinos } = bundles[locale].activities.items[slug].tour;
      const frases = [vinos, ...pasos.map(({ texto }) => texto)]
        .flatMap((texto) => texto.split(". "))
        .filter((frase) => frase.includes("Ombú") && frase.includes("Lajau"));
      assert.equal(frases.length, 2, `${locale}: ${slug}`);
      for (const frase of frases) assert.ok(frase.includes(YO[locale]), `${locale}: ${slug}: ${frase}`);
    }
  }
});

test("con un solo precio, la página dice que los niños también cuentan", () => {
  const NINOS = { es: /niños/, en: /children/, pt: /crianças/ };
  for (const locale of LOCALES) {
    const { reserva } = bundles[locale].activities.tours;
    assert.match(reserva.rango, NINOS[locale]);
    // Con precio para menores ya hay un contador aparte: ahí sobra.
    assert.doesNotMatch(reserva.rangoConMenores, NINOS[locale]);
  }
  assert.equal(bundles.pt.activities.tours.reserva.hasta, "até às {hora}");
});

test("en Actividades, lo que comparten los tres tours va una vez y cada tarjeta dice lo suyo", async () => {
  const { incluyenTodos } = await import("@/data/tours");
  const propios = { ombu: 1, bera: 2, carmenere: 3 };
  for (const locale of LOCALES) {
    const listas = TOURS.map(({ slug }) => bundles[locale].activities.items[slug].highlights);
    const comunes = incluyenTodos(listas);
    // Si alguien reescribe uno solo de los tres, dejarían de ser iguales y volvería la lista repetida.
    assert.equal(comunes.length, 4, `${locale}: ${comunes}`);
    TOURS.forEach(({ slug }, i) => {
      const suyos = listas[i].filter((punto) => !comunes.includes(punto));
      assert.equal(suyos.length, propios[slug], `${locale}: ${slug}`);
    });
  }
  assert.deepEqual(incluyenTodos([]), []);
});
