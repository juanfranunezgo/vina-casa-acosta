import "./alias-hook.mjs";
import test from "node:test";
import assert from "node:assert/strict";

/**
 * La agenda compartida de una página de tour (`lib/agendaTienda.ts`): cuándo se vuelve a pedir y qué se
 * publica. Con un reloj y una pestaña de mentira.
 */

const { crearTiendaAgenda, VIGENCIA_MS } = await import("@/lib/agendaTienda");

const agenda = (...slugs) => ({ moneda: "CLP", servicios: slugs.map((slug) => ({ slug })) });
const turno = () => new Promise((listo) => setImmediate(listo));

function armar() {
  const pestana = new EventTarget();
  pestana.visibilityState = "visible";
  const pedidos = [];
  let ahora = 1_000;
  const tienda = crearTiendaAgenda({
    pedir: () => new Promise((responder) => pedidos.push(responder)),
    ahora: () => ahora,
    pestana: () => pestana,
  });
  return {
    tienda,
    pedidos,
    pasar: (ms) => { ahora += ms; },
    mirar: (estado) => {
      pestana.visibilityState = estado;
      pestana.dispatchEvent(new Event("visibilitychange"));
    },
    async responder(i, valor) {
      pedidos[i](valor);
      await turno();
    },
  };
}

test("al abrir se pide una sola vez, aunque la miren varias piezas", async () => {
  const { tienda, pedidos, responder } = armar();
  tienda.suscribir(() => {});
  tienda.suscribir(() => {});
  assert.equal(pedidos.length, 1);
  assert.equal(tienda.leer().consultada, false);
  await responder(0, agenda("ombu"));
  assert.deepEqual(tienda.leer(), { consultada: true, agenda: agenda("ombu") });
});

test("si la primera no contesta, no hay agenda", async () => {
  const { tienda, responder } = armar();
  tienda.suscribir(() => {});
  await responder(0, null);
  assert.deepEqual(tienda.leer(), { consultada: true, agenda: null });
});

test("al volver a la pestaña después de un minuto se entera de lo que se activó o apagó", async () => {
  const { tienda, pedidos, pasar, mirar, responder } = armar();
  let avisos = 0;
  tienda.suscribir(() => avisos++);
  await responder(0, agenda("ombu"));

  pasar(VIGENCIA_MS - 1);
  mirar("visible");
  assert.equal(pedidos.length, 1, "antes del minuto no se vuelve a pedir");

  pasar(2);
  mirar("hidden");
  assert.equal(pedidos.length, 1, "irse no pide nada");
  mirar("visible");
  assert.equal(pedidos.length, 2);
  await responder(1, agenda("bera"));
  assert.deepEqual(tienda.leer().agenda, agenda("bera"));
  assert.equal(avisos, 2);
});

test("una falla al volver no le quita el formulario a quien lo está llenando", async () => {
  const { tienda, pasar, mirar, responder } = armar();
  tienda.suscribir(() => {});
  await responder(0, agenda("ombu"));
  pasar(VIGENCIA_MS + 1);
  mirar("visible");
  await responder(1, null);
  assert.deepEqual(tienda.leer().agenda, agenda("ombu"));
});

test("una respuesta vieja que llega tarde no pisa a la nueva", async () => {
  const { tienda, pedidos, responder } = armar();
  tienda.suscribir(() => {});
  const recarga = tienda.recargar();
  assert.equal(pedidos.length, 2);
  await responder(1, agenda("nueva"));
  await recarga;
  await responder(0, agenda("vieja"));
  assert.deepEqual(tienda.leer().agenda, agenda("nueva"));
});

test("cuando nadie la mira, deja de escuchar la pestaña", async () => {
  const { tienda, pedidos, pasar, mirar, responder } = armar();
  const dejar = tienda.suscribir(() => {});
  await responder(0, agenda("ombu"));
  dejar();
  pasar(VIGENCIA_MS + 1);
  mirar("visible");
  assert.equal(pedidos.length, 1);
});
