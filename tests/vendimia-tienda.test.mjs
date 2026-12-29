import "./alias-hook.mjs";
import test from "node:test";
import assert from "node:assert/strict";

/**
 * El evento compartido de la página de la vendimia (`lib/eventoVendimia.ts`): qué respuesta manda cuando
 * llegan varias, cuándo se cree que ya no hay fecha y qué mira el reloj de la apertura. Con un catálogo
 * de mentira que contesta cuando se le dice.
 */

const { crearTiendaEvento } = await import("@/lib/eventoVendimia");
const { cerrarFechas } = await import("@/lib/vendimiaReserva");

const con = (disponible) => ({
  slug: "vendimia-2027",
  fechas: [{ clave: "2027-04-03", disponible }, { clave: "2027-04-17", disponible }],
});
const ABIERTO = { tipo: "evento", evento: con(true) };
const CERRADO = { tipo: "evento", evento: con(false) };
const NINGUNO = { tipo: "ninguno" };
const SIN_NOTICIA = { tipo: "sin_noticia" };
const turno = () => new Promise((listo) => setImmediate(listo));

function armar() {
  const pedidos = [];
  const tienda = crearTiendaEvento(
    (cache) => new Promise((responder) => pedidos.push({ cache, responder })),
  );
  return {
    tienda,
    pedidos,
    async responder(i, noticia) {
      pedidos[i].responder(noticia);
      await turno();
    },
  };
}

test("una respuesta pedida antes no reemplaza a una pedida después", async () => {
  const { tienda, pedidos, responder } = armar();
  tienda.suscribir(() => {});
  void tienda.recargar();
  assert.deepEqual(pedidos.map(({ cache }) => cache), ["default", "no-cache"]);
  await responder(1, CERRADO);
  await responder(0, ABIERTO);
  assert.deepEqual(tienda.leer(), CERRADO, "la fecha agotada no se vuelve a habilitar");
});

test("si la pedida después no trajo nada, la de antes todavía sirve", async () => {
  const { tienda, responder } = armar();
  tienda.suscribir(() => {});
  void tienda.recargar();
  await responder(1, SIN_NOTICIA);
  await responder(0, ABIERTO);
  assert.deepEqual(tienda.leer(), ABIERTO);
});

test("el refresco también apaga una vendimia despublicada, y una falla no", async () => {
  const { tienda, responder } = armar();
  tienda.suscribir(() => {});
  await responder(0, ABIERTO);
  void tienda.recargar();
  await responder(1, SIN_NOTICIA);
  assert.deepEqual(tienda.leer(), ABIERTO, "un corte no la apaga");
  void tienda.recargar();
  await responder(2, NINGUNO);
  assert.deepEqual(tienda.leer(), NINGUNO);
});

test("si contradice lo que trajo el servidor, se pregunta otra vez antes de decir que no hay", async () => {
  for (const [segunda, queda] of [
    [ABIERTO, ABIERTO],
    [NINGUNO, NINGUNO],
    [SIN_NOTICIA, SIN_NOTICIA],
  ]) {
    const { tienda, pedidos, responder } = armar();
    let avisos = 0;
    tienda.suscribir(() => avisos++);
    tienda.fijarInicial(con(true));
    await responder(0, NINGUNO);
    assert.deepEqual(tienda.leer(), SIN_NOTICIA, "todavía no se dice nada");
    assert.equal(avisos, 0);
    assert.equal(pedidos[1].cache, "no-cache");
    await responder(1, segunda);
    assert.deepEqual(tienda.leer(), queda);
    assert.equal(pedidos.length, 2, "una sola vez");
  }
});

test("sin nada del servidor, una sola respuesta alcanza para saber que no hay", async () => {
  const { tienda, pedidos, responder } = armar();
  tienda.suscribir(() => {});
  await responder(0, NINGUNO);
  assert.deepEqual(tienda.leer(), NINGUNO);
  assert.equal(pedidos.length, 1);
});

test("el reloj de la apertura mira el evento que se muestra, aunque sea el del servidor", async () => {
  const APERTURA = 1_000_000;
  const { tienda, pedidos, responder } = armar();
  tienda.suscribir(() => {});
  tienda.fijarInicial(con(false));
  await responder(0, SIN_NOTICIA);

  tienda.revisarApertura(APERTURA, APERTURA - 1);
  assert.equal(pedidos.length, 1, "antes de la hora no");
  tienda.revisarApertura(APERTURA, APERTURA + 1);
  tienda.revisarApertura(APERTURA, APERTURA + 2);
  assert.equal(pedidos.length, 2, "y de a una");
  await responder(1, ABIERTO);
  assert.deepEqual(tienda.leer(), ABIERTO);
  tienda.revisarApertura(APERTURA, APERTURA + 3);
  assert.equal(pedidos.length, 2, "con una fecha abierta ya no hay nada que esperar");
});

test("al salir de la página se olvida lo que trajo su servidor", async () => {
  const { tienda, pedidos, responder } = armar();
  tienda.suscribir(() => {});
  tienda.fijarInicial(con(false));
  await responder(0, SIN_NOTICIA);
  tienda.fijarInicial(null);
  tienda.revisarApertura(1_000_000, 1_000_001);
  assert.equal(pedidos.length, 1);
});

test("cerrar las fechas deja el evento entero, sin ninguna a la venta", () => {
  const evento = con(true);
  const cerrado = cerrarFechas(evento);
  assert.deepEqual(cerrado, con(false));
  assert.equal(evento.fechas[0].disponible, true, "sin tocar el original");
});
