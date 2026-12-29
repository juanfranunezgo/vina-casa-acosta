import "./alias-hook.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const A = await import("@/lib/agenda");

/** El ejemplo del contrato («Reservas por hora», manual de conexión de Afeleia). */
const crudo = (extra = {}) => ({
  slug: "ombu",
  nombre: "Recorrido Ombú",
  lugar: "Camino Uno 100, San Vicente",
  duracion_min: 120,
  minimo: 2,
  maximo: 12,
  precio_adulto: 1000,
  precio_menor: 700,
  primera_fecha: "2026-12-25",
  ultima_fecha: "2027-03-23",
  dias: [1, 2, 3, 4, 5, 6, 7],
  condiciones: { url: "https://vinacasaacosta.cl/a.pdf", version: "1.0" },
  terminos: { url: "https://vinacasaacosta.cl/b.pdf", version: "1.3" },
  ...extra,
});
const agenda = (...servicios) => ({ moneda: "CLP", servicios });
const servicio = (extra) => A.leerAgenda(agenda(crudo(extra))).servicios[0];
const respuesta = (status, cuerpo) =>
  new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), { status });
const CHECKOUT = "https://checkout.ejemplo.cl/iniciar";
const AGENDA = "https://checkout.ejemplo.cl/agenda";

const datos = (extra = {}) => ({
  personas: { adultos: 2, menores: 1 },
  fecha: "2027-01-14",
  hora: "14:00",
  nombre: " Ana Pérez ",
  email: "ana@ejemplo.cl",
  telefono: "+56 9 1234-5678",
  mensaje: "",
  ...extra,
});
const HORAS = ["10:00", "14:00"];
const validar = (extra, s = servicio(), horas = HORAS) => A.validarReservaHora(s, datos(extra), horas);

test("lee la agenda del contrato e ignora las claves que no conoce", () => {
  const leida = A.leerAgenda({ ...agenda(crudo({ nueva: true })), otra: 1 });
  assert.equal(leida.servicios.length, 1);
  assert.equal(leida.servicios[0].precioAdulto, 1000);
  assert.equal(leida.servicios[0].precioMenor, 700);
  assert.ok(!("nueva" in leida.servicios[0]));
});

test("un servicio roto se salta y los demás quedan", () => {
  const rotos = [
    { precio_adulto: "1000" }, { precio_adulto: 0 }, { precio_menor: undefined }, { minimo: 0 },
    { maximo: 1 }, { dias: [] }, { dias: [0] }, { dias: [8] }, { primera_fecha: "2027-02-30" },
    { primera_fecha: "2027-04-01" }, { slug: "Ombú" }, { nombre: " " }, { duracion_min: 0 },
  ];
  for (const roto of rotos) {
    const leida = A.leerAgenda(agenda(crudo(roto), crudo({ slug: "bera" })));
    assert.deepEqual(leida.servicios.map((s) => s.slug), ["bera"], JSON.stringify(roto));
  }
});

test("una respuesta sin la forma de la agenda no es una agenda", () => {
  for (const valor of [null, [], "x", {}, { moneda: "USD", servicios: [] }, { moneda: "CLP" }]) {
    assert.equal(A.leerAgenda(valor), null);
  }
  assert.deepEqual(A.leerAgenda(agenda()), { moneda: "CLP", servicios: [] });
});

test("la URL de la agenda sale de la del checkout, y sin checkout no hay agenda", () => {
  assert.equal(A.agendaUrl(CHECKOUT), AGENDA);
  assert.equal(A.agendaUrl(undefined), null);
  assert.equal(A.agendaUrl("http://checkout.ejemplo.cl/iniciar"), null);
});

test("404, 503, HTML, corte de red y timeout dejan la página sin agenda", async () => {
  const casos = [
    async () => respuesta(404, { error: "agenda_no_disponible" }),
    async () => respuesta(404, "<!DOCTYPE html><h1>Esta página no existe</h1>"),
    async () => respuesta(200, "<!DOCTYPE html>"),
    async () => respuesta(429, { error: "demasiadas_solicitudes" }),
    async () => respuesta(503, { error: "no_disponible" }),
    async () => { throw new TypeError("Failed to fetch"); },
  ];
  for (const fetch of casos) assert.equal(await A.pedirAgenda(AGENDA, { fetch }), null);
  const colgado = (_url, { signal }) =>
    new Promise((_, no) => signal.addEventListener("abort", () => no(signal.reason)));
  assert.equal(await A.pedirAgenda(AGENDA, { fetch: colgado, timeoutMs: 20 }), null);
});

test("se piden las horas de un servicio y un día, sin cabeceras propias", async () => {
  let pedido;
  const fetch = async (url, init) => {
    pedido = { url, init };
    return respuesta(200, { servicio: "ombu", fecha: "2027-01-14", horas: ["10:30", "14:00"] });
  };
  const res = await A.pedirHoras(AGENDA, "ombu", "2027-01-14", { fetch });
  // Tal cual, también las que no son en punto.
  assert.deepEqual(res, { tipo: "horas", horas: ["10:30", "14:00"] });
  assert.equal(pedido.url, `${AGENDA}?servicio=ombu&fecha=2027-01-14`);
  assert.equal(pedido.init.headers, undefined);
  assert.equal(pedido.init.cache, "no-store");
});

test("una lista vacía es «no quedan horas»; un error, no", async () => {
  const horas = (r) => A.pedirHoras(AGENDA, "ombu", "2027-01-14", { fetch: async () => r });
  assert.deepEqual(await horas(respuesta(200, { horas: [] })), { tipo: "horas", horas: [] });
  assert.equal((await horas(respuesta(404, { error: "agenda_no_disponible" }))).tipo, "no_disponible");
  assert.equal((await horas(respuesta(503, {}))).tipo, "falla");
  assert.equal((await horas(respuesta(429, {}))).tipo, "falla");
  assert.equal((await horas(respuesta(200, { horas: null }))).tipo, "falla");
  assert.equal((await horas(respuesta(200, { horas: [1400] }))).tipo, "falla");
});

test("solo se eligen los días que se atienden, entre la primera y la última fecha", () => {
  const s = servicio({ primera_fecha: "2027-01-04", ultima_fecha: "2027-01-31", dias: [6, 7] });
  assert.equal(A.diaSemana("2027-01-04"), 1);
  assert.equal(A.diaSemana("2027-01-10"), 7);
  assert.ok(A.fechaReservable(s, "2027-01-09"));
  assert.ok(!A.fechaReservable(s, "2027-01-08"));
  assert.ok(!A.fechaReservable(s, "2027-01-02"));
  assert.ok(!A.fechaReservable(s, "2027-02-06"));
});

test("el calendario abre en el mes siguiente si al primero le quedan muy pocos días", () => {
  assert.equal(A.mesInicial(servicio({ primera_fecha: "2026-12-31" })), "2027-01");
  assert.equal(A.mesInicial(servicio({ primera_fecha: "2026-12-20" })), "2026-12");
  assert.equal(
    A.mesInicial(servicio({ primera_fecha: "2026-12-30", ultima_fecha: "2026-12-31" })),
    "2026-12",
  );
  assert.equal(A.diasDelMes("2028-02").length, 29);
  assert.equal(A.sumarMeses("2026-12", 1), "2027-01");
});

test("con el teclado se salta los días cerrados y no se sale del rango", () => {
  const s = servicio({ primera_fecha: "2027-01-04", ultima_fecha: "2027-01-31", dias: [5, 6] });
  assert.equal(A.moverDia(s, "2027-01-09", "ArrowRight"), "2027-01-15");
  assert.equal(A.moverDia(s, "2027-01-15", "ArrowLeft"), "2027-01-09");
  assert.equal(A.moverDia(s, "2027-01-09", "ArrowDown"), "2027-01-16");
  assert.equal(A.moverDia(s, "2027-01-08", "ArrowLeft"), "2027-01-08");
  assert.equal(A.moverDia(s, "2027-01-30", "ArrowDown"), "2027-01-30");
  assert.equal(A.moverDia(s, "2027-01-16", "Home"), "2027-01-15");
  assert.equal(A.moverDia(s, "2027-01-15", "End"), "2027-01-16");
  assert.equal(A.moverDia(s, "2027-01-09", "a"), null);
});

test("las fechas se leen igual en cualquier zona horaria", () => {
  assert.equal(A.formatoDia("2027-01-09", "es"), "sábado 9 de enero");
  assert.equal(A.formatoMes("2027-01", "es"), "Enero de 2027");
  assert.deepEqual(A.partesDia("2027-01-09", "es"), { dia: "9", mes: "Enero", anio: "2027" });
  assert.deepEqual(A.nombresSemana("es").map((d) => d.corto), ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"]);
  // Con dos letras, en portugués se repetían «Qu» y «Se».
  assert.deepEqual(A.nombresSemana("pt").map((d) => d.corto), ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"]);
  for (const locale of ["es", "en", "pt"]) {
    assert.equal(new Set(A.nombresSemana(locale).map((d) => d.corto)).size, 7, locale);
  }
  assert.match(A.formatoDia("2027-01-09", "en"), /Saturday, January 9/);
  assert.match(A.formatoDia("2027-01-09", "pt"), /sábado, 9 de janeiro/);
});

test("la hora de término sale de la duración", () => {
  assert.equal(A.horaTermino("14:00", 150), "16:30");
  assert.equal(A.horaTermino("23:30", 60), "00:30");
  assert.equal(A.horaTermino("17:00", 180), "20:00");
  assert.deepEqual(A.partesDuracion(210), { horas: 3, minutos: 30 });
});

test("el total cuenta adultos y menores con su precio", () => {
  assert.equal(A.totalOrientativo(servicio(), { adultos: 2, menores: 1 }), 2700);
  assert.equal(A.totalOrientativo(servicio({ precio_menor: null }), { adultos: 3, menores: 0 }), 3000);
  assert.equal(A.totalOrientativo(servicio({ precio_menor: 0 }), { adultos: 1, menores: 4 }), 1000);
});

test("las personas se ajustan al mínimo y al máximo, siempre con un adulto", () => {
  const s = servicio({ minimo: 4, maximo: 6 });
  assert.deepEqual(A.ajustarPersonas(s, { adultos: 0, menores: 0 }), { adultos: 4, menores: 0 });
  assert.deepEqual(A.ajustarPersonas(s, { adultos: 9, menores: 3 }), { adultos: 6, menores: 0 });
  assert.deepEqual(A.ajustarPersonas(s, { adultos: 2, menores: 3 }), { adultos: 2, menores: 3 });
  // El servicio dejó de distinguir menores: siguen viniendo los mismos.
  const sin = servicio({ precio_menor: null });
  assert.deepEqual(A.ajustarPersonas(sin, { adultos: 2, menores: 3 }), { adultos: 5, menores: 0 });
});

test("cada cantidad tiene su tope según las demás, y siempre va un adulto", () => {
  const s = servicio({ minimo: 2, maximo: 3 });
  assert.deepEqual(A.limitesDe(s, { adultos: 2, menores: 0 }, "adultos"), { minimo: 2, maximo: 3 });
  assert.deepEqual(A.limitesDe(s, { adultos: 2, menores: 0 }, "menores"), { minimo: 0, maximo: 1 });
  assert.deepEqual(A.limitesDe(s, { adultos: 1, menores: 2 }, "adultos"), { minimo: 1, maximo: 1 });
  assert.deepEqual(A.limitesDe(s, { adultos: 1, menores: 1 }, "menores"), { minimo: 1, maximo: 2 });
  const grande = servicio({ minimo: 4, maximo: 150, precio_menor: null });
  assert.deepEqual(A.limitesDe(grande, { adultos: 4, menores: 0 }, "adultos"), { minimo: 4, maximo: 150 });
});

test("arma el cuerpo del contrato, con los textos limpios", () => {
  const res = validar({ mensaje: " Llegamos\r\nen\tbicicleta. " });
  assert.deepEqual(res, {
    ok: true,
    cuerpo: {
      agenda: {
        servicio: "ombu", fecha: "2027-01-14", hora: "14:00", adultos: 2, menores: 1,
        contacto: { nombre: "Ana Pérez", email: "ana@ejemplo.cl", telefono: "+56 9 1234 5678" },
        mensaje: "Llegamos\nen bicicleta.",
      },
    },
  });
});

test("sin precio de menor no se manda `menores`, y sin mensaje no se manda `mensaje`", () => {
  const res = validar({ personas: { adultos: 3, menores: 0 } }, servicio({ precio_menor: null }));
  assert.ok(res.ok);
  assert.deepEqual(Object.keys(res.cuerpo.agenda), ["servicio", "fecha", "hora", "adultos", "contacto"]);
  assert.equal(validar({}, servicio({ precio_menor: null })).errores.personas, "formato");
});

test("cada límite del checkout, justo en el borde", () => {
  const error = (campo, valor) => validar({ [campo]: valor }).errores?.[campo] ?? null;
  assert.equal(error("nombre", ""), "requerido");
  assert.equal(error("nombre", "A"), "formato");
  assert.equal(error("nombre", "Al"), null);
  assert.equal(error("nombre", "a".repeat(120)), null);
  assert.equal(error("nombre", "a".repeat(121)), "muy_largo");
  assert.equal(error("nombre", "😀".repeat(120)), null);
  assert.equal(error("nombre", "Ana https://malo.cl"), "enlace");
  assert.equal(error("nombre", "Ana WWW.malo.cl"), "enlace");
  assert.equal(error("nombre", "Ana\u200BPérez"), "formato");
  assert.equal(error("nombre", "Ana 👨\u200D👩\u200D👧"), null);
  assert.equal(error("nombre", "Ana \uD83D"), "formato");
  assert.equal(error("email", "ana@ejemplo"), "formato");
  assert.equal(error("email", "ana@ejemplo.cl,otra@ejemplo.cl"), "formato");
  assert.equal(error("email", `${"a".repeat(244)}@ejemplo.cl`), "formato");
  assert.equal(error("email", `${"a".repeat(243)}@ejemplo.cl`), null);
  assert.equal(error("telefono", "1234567"), "formato");
  assert.equal(error("telefono", "12345678"), null);
  assert.equal(error("telefono", "+123456789012345678901"), "formato");
  assert.equal(error("telefono", "        "), "requerido");
  assert.equal(error("mensaje", "a".repeat(500)), null);
  assert.equal(error("mensaje", "a".repeat(501)), "muy_largo");
  assert.equal(error("mensaje", "hola\u0007"), "formato");
});

test("solo se envía una hora que se está ofreciendo y un día que se puede elegir", () => {
  assert.equal(validar({ hora: "11:00" }).errores.hora, "requerido");
  assert.equal(validar({ hora: "" }).errores.hora, "requerido");
  assert.equal(validar({ fecha: "2027-06-01" }).errores.fecha, "requerido");
  assert.equal(validar({ fecha: "" }).errores.fecha, "requerido");
});

test("cada respuesta del checkout lleva a lo que la persona puede hacer", async () => {
  const { cuerpo } = validar({});
  const enviar = (r) => A.iniciarReservaHora(CHECKOUT, cuerpo, { fetch: async () => r });
  assert.deepEqual(await enviar(respuesta(200, { url: "https://checkout.ejemplo.cl/c/1" })), {
    ok: true, url: "https://checkout.ejemplo.cl/c/1",
  });
  const casos = [
    [200, { url: "https://otro.cl/c/1" }, { tipo: "respaldo" }],
    [200, "<html>", { tipo: "respaldo" }],
    [409, { error: "hora_no_disponible" }, { tipo: "hora" }],
    [409, { error: "servicio_no_disponible" }, { tipo: "servicio" }],
    [400, { error: "personas_fuera_de_rango", detalle: { minimo: 4, maximo: 9 } }, { tipo: "personas" }],
    [400, { error: "reserva_invalida", detalle: { campo: "menores" } }, { tipo: "servicio" }],
    [400, { error: "reserva_invalida", detalle: { campo: "contacto.email" } }, { tipo: "campo", campo: "email" }],
    [400, { error: "reserva_invalida", detalle: { motivo: "forma" } }, { tipo: "respaldo" }],
    [404, { error: "sitio_desconocido" }, { tipo: "respaldo" }],
    [429, { error: "demasiadas_solicitudes" }, { tipo: "respaldo" }],
    [503, { error: "checkout_apagado", whatsapp: "569" }, { tipo: "respaldo" }],
  ];
  for (const [status, json, esperado] of casos) {
    assert.deepEqual(await enviar(respuesta(status, json)), { ok: false, ...esperado }, `${status} ${JSON.stringify(json)}`);
  }
  const sinRed = async () => { throw new TypeError("Failed to fetch"); };
  assert.deepEqual(await A.iniciarReservaHora(CHECKOUT, cuerpo, { fetch: sinRed }), { ok: false, tipo: "respaldo" });
});

test("los datos de quien reserva viajan en el cuerpo y nunca en la dirección", async () => {
  let pedido;
  const { cuerpo } = validar({ mensaje: "silla de ruedas" });
  await A.iniciarReservaHora(CHECKOUT, cuerpo, { fetch: async (url, init) => ((pedido = { url, init }), respuesta(503, {})) });
  assert.equal(pedido.url, CHECKOUT);
  assert.equal(pedido.init.method, "POST");
  const url = A.urlRespaldoAgenda("https://wa.me/1", (d) => JSON.stringify(d), {
    servicio: "Tour", fecha: "9 de enero", hora: "14:00", personas: 3, nombre: "Ana Pérez", mensaje: "silla",
  });
  assert.doesNotMatch(decodeURIComponent(url), /Ana|silla/);
});

test("lib/agenda.ts no guarda ni registra nada", async () => {
  const texto = await readFile(new URL("../lib/agenda.ts", import.meta.url), "utf8");
  assert.doesNotMatch(texto, /localStorage|sessionStorage|console\.|document\.cookie/);
});

test("una hora que no existe hace fallar la respuesta entera", async () => {
  const horas = (lista) =>
    A.pedirHoras(AGENDA, "ombu", "2027-01-14", { fetch: async () => respuesta(200, { horas: lista }) });
  for (const mala of ["25:99", "24:00", "10:60", "9:00", "10:00:00", " 10:00", "10", "a las 2"]) {
    assert.deepEqual(await horas(["10:00", mala]), { tipo: "falla" }, mala);
  }
  assert.equal((await horas(["00:00", "10:30", "23:59"])).tipo, "horas");
});

test("un servicio sin ningún día elegible no se ofrece", () => {
  // Del martes 5 al jueves 7 de enero, y solo atiende los sábados: un calendario entero apagado.
  const sinDias = crudo({ primera_fecha: "2027-01-05", ultima_fecha: "2027-01-07", dias: [6] });
  assert.deepEqual(A.leerAgenda(agenda(sinDias, crudo({ slug: "bera" }))).servicios.map((s) => s.slug), ["bera"]);
  const conUno = crudo({ primera_fecha: "2027-01-05", ultima_fecha: "2027-01-09", dias: [6] });
  assert.equal(A.leerAgenda(agenda(conUno)).servicios.length, 1);
});

test("las horas de un día no se ofrecen en otro", () => {
  const delCuatro = { tipo: "horas", fecha: "2027-01-04", horas: ["10:00", "11:00"] };
  assert.deepEqual(A.horasDelDia(delCuatro, "2027-01-04"), ["10:00", "11:00"]);
  assert.deepEqual(A.horasDelDia(delCuatro, "2027-01-05"), []);
  assert.deepEqual(A.horasDelDia(delCuatro, ""), []);
  assert.deepEqual(A.horasDelDia({ tipo: "buscando", fecha: "2027-01-04" }, "2027-01-04"), []);
});

test("se sabe cuándo una agenda nueva cambia lo elegido", () => {
  const leer = (cambios) => A.leerAgenda(agenda(crudo({ minimo: 2, maximo: 12, precio_menor: null, dias: [1, 2, 3, 4, 5, 6, 7], primera_fecha: "2027-01-04", ultima_fecha: "2027-03-31", ...cambios }))).servicios[0];
  const antes = leer({});
  const cinco = { adultos: 5, menores: 0 };
  const cambia = (cambios, personas = cinco, fecha = "2027-01-05") => A.cambiaLoElegido(antes, leer(cambios), personas, fecha);

  assert.equal(cambia({}), false, "la misma agenda, leída de nuevo");
  assert.equal(cambia({ maximo: 3 }), true, "ya no caben cinco");
  assert.equal(cambia({ maximo: 8 }), false, "cinco todavía caben");
  assert.equal(cambia({ minimo: 4 }, { adultos: 0, menores: 0 }), true, "sin tocarlo se veían dos");
  assert.equal(cambia({ primera_fecha: "2027-01-06" }), true, "el día se fue");
  assert.equal(cambia({ primera_fecha: "2027-01-06" }, cinco, ""), false, "no había elegido día");
  assert.equal(cambia({ precio_adulto: antes.precioAdulto + 1000 }), true, "cambió el total que estaba viendo");
});
