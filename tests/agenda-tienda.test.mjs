import "./alias-hook.mjs";
import test from "node:test";
import assert from "node:assert/strict";

/**
 * La agenda compartida de una página de tour (`lib/agendaTienda.ts`): cuándo se vuelve a pedir y qué se
 * publica. Con un reloj, una pestaña y unos plazos de mentira. Mientras `leer()` da `null`, la página
 * muestra lo que trajo el servidor.
 */

const { crearTiendaAgenda, REINTENTOS_MS, VIGENCIA_MS } = await import("@/lib/agendaTienda");

const agenda = (...slugs) => ({ moneda: "CLP", servicios: slugs.map((slug) => ({ slug })) });
const turno = () => new Promise((listo) => setImmediate(listo));

function armar() {
  const pestana = new EventTarget();
  pestana.visibilityState = "visible";
  const pedidos = [];
  const plazos = [];
  let ahora = 1_000;
  const tienda = crearTiendaAgenda({
    pedir: () => new Promise((responder) => pedidos.push(responder)),
    ahora: () => ahora,
    pestana: () => pestana,
    programar: (hacer, ms) => {
      const plazo = { hacer, ms, vivo: true };
      plazos.push(plazo);
      return () => {
        plazo.vivo = false;
      };
    },
  });
  const vivos = () => plazos.filter((plazo) => plazo.vivo);
  return {
    tienda,
    pedidos,
    vivos,
    pasar: (ms) => { ahora += ms; },
    mirar: (estado) => {
      pestana.visibilityState = estado;
      pestana.dispatchEvent(new Event("visibilitychange"));
    },
    async responder(i, valor) {
      pedidos[i](valor);
      await turno();
    },
    /** Se cumple el único plazo pendiente. */
    cumplir() {
      const [plazo, ...otros] = vivos();
      assert.equal(otros.length, 0, "nunca hay dos plazos a la vez");
      plazo.vivo = false;
      ahora += plazo.ms;
      plazo.hacer();
    },
  };
}

test("al abrir se pide una sola vez, aunque la miren varias piezas", async () => {
  const { tienda, pedidos, vivos, responder } = armar();
  tienda.suscribir(() => {});
  tienda.suscribir(() => {});
  assert.equal(pedidos.length, 1);
  assert.equal(tienda.leer(), null);
  await responder(0, agenda("ombu"));
  assert.deepEqual(tienda.leer(), agenda("ombu"));
  assert.equal(vivos().length, 0, "con respuesta no queda nada por pedir");
});

test("si la primera falla, se conserva lo del servidor y se vuelve a pedir, con límite", async () => {
  const { tienda, pedidos, vivos, responder, cumplir } = armar();
  let avisos = 0;
  tienda.suscribir(() => avisos++);
  await responder(0, null);
  assert.equal(tienda.leer(), null, "sigue mandando lo que trajo el HTML");
  assert.equal(avisos, 0);

  const esperas = [];
  for (let i = 1; i <= REINTENTOS_MS.length; i++) {
    esperas.push(vivos()[0].ms);
    cumplir();
    assert.equal(pedidos.length, i + 1);
    await responder(i, null);
  }
  assert.deepEqual(esperas, REINTENTOS_MS);
  assert.deepEqual([...REINTENTOS_MS].sort((a, b) => a - b), REINTENTOS_MS, "cada vez más espaciados");
  assert.equal(vivos().length, 0, "después del último se detiene");
  assert.equal(tienda.leer(), null);
});

test("cuando un reintento contesta, manda esa respuesta y no hay más", async () => {
  const { tienda, pedidos, vivos, responder, cumplir } = armar();
  tienda.suscribir(() => {});
  await responder(0, null);
  cumplir();
  await responder(1, agenda("bera"));
  assert.deepEqual(tienda.leer(), agenda("bera"));
  assert.equal(pedidos.length, 2);
  assert.equal(vivos().length, 0);
});

test("solo una respuesta buena sin el servicio lo apaga", async () => {
  const { tienda, responder } = armar();
  tienda.suscribir(() => {});
  await responder(0, agenda());
  assert.deepEqual(tienda.leer(), agenda());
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
  assert.deepEqual(tienda.leer(), agenda("bera"));
  assert.equal(avisos, 2);
});

test("una falla al volver no le quita el formulario a quien lo está llenando", async () => {
  const { tienda, vivos, pasar, mirar, responder } = armar();
  tienda.suscribir(() => {});
  await responder(0, agenda("ombu"));
  pasar(VIGENCIA_MS + 1);
  mirar("visible");
  await responder(1, null);
  assert.deepEqual(tienda.leer(), agenda("ombu"));
  assert.equal(vivos()[0].ms, REINTENTOS_MS[0], "y se vuelve a pedir");
});

test("una respuesta vieja que llega tarde no pisa a la nueva", async () => {
  const { tienda, pedidos, vivos, responder } = armar();
  tienda.suscribir(() => {});
  const recarga = tienda.recargar();
  assert.equal(pedidos.length, 2);
  await responder(1, agenda("nueva"));
  await recarga;
  await responder(0, agenda("vieja"));
  assert.deepEqual(tienda.leer(), agenda("nueva"));

  // Tampoco una falla vieja deja un reintento andando.
  void tienda.recargar();
  void tienda.recargar();
  await responder(3, agenda("última"));
  await responder(2, null);
  assert.equal(vivos().length, 0);
});

test("cuando nadie la mira, deja de escuchar la pestaña y de reintentar", async () => {
  const { tienda, pedidos, vivos, pasar, mirar, responder } = armar();
  const dejar = tienda.suscribir(() => {});
  await responder(0, null);
  assert.equal(vivos().length, 1);
  dejar();
  assert.equal(vivos().length, 0);
  pasar(VIGENCIA_MS + 1);
  mirar("visible");
  assert.equal(pedidos.length, 1);
});

test("pasar a otro tour después de una falla vuelve a pedir, sin esperar el minuto", async () => {
  const { tienda, pedidos, pasar, responder } = armar();
  const dejar = tienda.suscribir(() => {});
  await responder(0, null);
  dejar();
  pasar(3_000);
  tienda.suscribir(() => {});
  tienda.suscribir(() => {});
  assert.equal(pedidos.length, 2);
});
