import "./alias-hook.mjs";
import test from "node:test";
import assert from "node:assert/strict";

/**
 * La agenda compartida de una página de tour (`lib/agendaTienda.ts`): cuándo se vuelve a pedir y qué se
 * publica. Con un reloj y unos plazos de mentira. Mientras `leer()` da `null`, la página
 * muestra lo que trajo el servidor.
 */

const { crearTiendaAgenda, REINTENTOS_MS, VIGENCIA_MS } = await import("@/lib/agendaTienda");

const agenda = (...slugs) => ({ moneda: "CLP", servicios: slugs.map((slug) => ({ slug })) });
const turno = () => new Promise((listo) => setImmediate(listo));

function armar() {
  const pedidos = [];
  const plazos = [];
  let ahora = 1_000;
  const tienda = crearTiendaAgenda({
    pedir: () => new Promise((responder) => pedidos.push(responder)),
    ahora: () => ahora,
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

test("una falla posterior no le quita el formulario a quien lo está llenando", async () => {
  const { tienda, vivos, responder } = armar();
  tienda.suscribir(() => {});
  await responder(0, agenda("ombu"));
  void tienda.recargar();
  await responder(1, null);
  assert.deepEqual(tienda.leer(), agenda("ombu"));
  assert.equal(vivos()[0].ms, REINTENTOS_MS[0], "y se vuelve a pedir");
});

test("hay una sola consulta en vuelo: quien llega se suma a la que hay", async () => {
  const { tienda, pedidos, vivos, responder } = armar();
  tienda.suscribir(() => {});
  const recarga = tienda.recargar();
  assert.equal(pedidos.length, 1);
  await responder(0, agenda("ombu"));
  await recarga;
  assert.deepEqual(tienda.leer(), agenda("ombu"));
  assert.equal(vivos().length, 0);
});

test("recargar con un reintento en espera lo reemplaza", async () => {
  const { tienda, pedidos, vivos, responder } = armar();
  tienda.suscribir(() => {});
  await responder(0, null);
  assert.equal(vivos().length, 1);
  void tienda.recargar();
  assert.equal(vivos().length, 0);
  assert.equal(pedidos.length, 2);
});

test("salir con un reintento en curso y volver enseguida no pide dos veces", async () => {
  const { tienda, pedidos, vivos, responder, cumplir } = armar();
  const dejar = tienda.suscribir(() => {});
  await responder(0, null);
  cumplir();
  assert.equal(pedidos.length, 2, "el reintento va en camino");
  dejar();
  let avisos = 0;
  tienda.suscribir(() => avisos++);
  assert.equal(pedidos.length, 2);
  // Si falla, los reintentos siguen; si contesta, le llega a quien volvió.
  await responder(1, null);
  assert.equal(vivos().length, 1);
  cumplir();
  await responder(2, agenda("ombu"));
  assert.equal(avisos, 1);
});

test("cuando nadie la mira, no se reintenta", async () => {
  const { tienda, pedidos, vivos, responder } = armar();
  const dejar = tienda.suscribir(() => {});
  await responder(0, null);
  assert.equal(vivos().length, 1);
  dejar();
  assert.equal(vivos().length, 0);

  // Tampoco si la falla llega después de irse.
  const dejarOtra = tienda.suscribir(() => {});
  dejarOtra();
  await responder(1, null);
  assert.equal(vivos().length, 0);
  assert.equal(pedidos.length, 2);
});

test("al pasar a otro tour vale la respuesta buena del último minuto", async () => {
  const { tienda, pedidos, pasar, responder } = armar();
  const dejar = tienda.suscribir(() => {});
  await responder(0, agenda("ombu"));
  dejar();
  pasar(VIGENCIA_MS - 1);
  tienda.suscribir(() => {})();
  assert.equal(pedidos.length, 1);

  // Un intento fallido no la rejuvenece: el minuto se cuenta desde la última buena.
  void tienda.recargar();
  await responder(1, null);
  pasar(2);
  tienda.suscribir(() => {});
  assert.equal(pedidos.length, 3);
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
