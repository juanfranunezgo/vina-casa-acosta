/**
 * La reserva por hora de los tours contra Afeleia: leer `GET /agenda`, armar el calendario, calcular
 * el total orientativo, validar, armar el cuerpo y clasificar la respuesta de `POST /iniciar`. Puro:
 * sin React ni `window`, y por eso se prueba con `node --test`.
 *
 * El contrato es «Reservas por hora» del manual de conexión de Afeleia. Tres reglas lo resumen:
 *
 * - **Precios, horas, mínimo, máximo y fechas salen de Afeleia.** Ninguno se escribe en este repo.
 * - **Las `horas` se ofrecen tal como llegan**, sin calcular ninguna ni suponer que son en punto.
 * - **Las claves que no se conocen se ignoran**, para que lo que se agregue al contrato no rompa la web.
 *
 * **Las reglas de los campos son copia de `apps/checkout/src/lib/agenda-input.ts` de Afeleia.** El
 * checkout mira la forma antes de saber de qué tienda es, así que esos rechazos salen sin CORS y un
 * `fetch` los ve como un corte de red.
 *
 * **Datos de quien reserva:** nombre, correo, teléfono y mensaje existen solo en el estado del
 * formulario y en el cuerpo del `POST`. El mensaje puede traer datos de salud.
 */

import { checkoutIniciarUrl, mismoOrigen, postIniciar } from "@/lib/checkout";

const TIMEOUT_MS = 5_000;
/** Lo más que admite una reserva, sumando a los menores. */
export const MAX_PERSONAS = 150;
export const MAX_MENSAJE = 500;

const LOCALE_INTL: Record<string, string> = { es: "es-CL", en: "en-US", pt: "pt-BR" };

const SLUG_RE = /^[a-z0-9-]{1,120}$/;
const FECHA_RE = /^20\d{2}-\d{2}-\d{2}$/;
/** Una hora del reloj, no necesariamente en punto: mañana puede venir `10:30`. */
const HORA_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

// Copias exactas del checkout. «Invisibles» son los controles y las marcas que entran al pegar desde
// un chat, salvo U+200C y U+200D, que usan algunos emoji; y medio emoji suelto.
const INVISIBLE_RE = /(?![\u200C\u200D])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]|\p{Cs}/u;
const MENSAJE_RE = /[^\P{Cc}\n]|\p{Cs}/u;
const EMAIL_RE = /^[^@\s",;<>()]+@[^@\s",;<>()]+\.[^@\s",;<>()]+$/;
const TELEFONO_RE = /^\+?[0-9 ]{8,20}$/;
const ENLACE_RE = /:\/\/|www\./i;

export type Documento = { url: string; version: string };

export type Servicio = {
  slug: string;
  nombre: string;
  lugar: string;
  duracionMin: number;
  minimo: number;
  maximo: number;
  precioAdulto: number;
  /** `null`: el servicio no distingue menores y se pregunta solo «Personas». */
  precioMenor: number | null;
  primeraFecha: string;
  ultimaFecha: string;
  /** Los días que se atiende, de 1 (lunes) a 7 (domingo). */
  dias: number[];
  condiciones: Documento | null;
  terminos: Documento | null;
};

export type Agenda = { moneda: string; servicios: Servicio[] };

// --- Lectura de la agenda -------------------------------------------------------

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

const esTexto = (valor: unknown): valor is string =>
  typeof valor === "string" && valor.trim() !== "";

const esEntero = (valor: unknown, min: number, max: number): valor is number =>
  typeof valor === "number" && Number.isInteger(valor) && valor >= min && valor <= max;

/** Un día que existe. JavaScript corre el 30 de febrero a marzo: un día real vuelve igual. */
export function esFecha(valor: unknown): valor is string {
  if (typeof valor !== "string" || !FECHA_RE.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(valor);
}

const esHora = (valor: unknown): valor is string => typeof valor === "string" && HORA_RE.test(valor);

function leerDocumento(valor: unknown): Documento | null {
  if (!esObjeto(valor) || !esTexto(valor.url) || !esTexto(valor.version)) return null;
  return { url: valor.url, version: valor.version };
}

/**
 * Todo o nada: un servicio con una pieza rota no se puede vender a medias. Tampoco uno sin ningún día
 * elegible en su rango: sería un calendario entero apagado, y WhatsApp sirve más.
 */
function leerServicio(valor: unknown): Servicio | null {
  if (!esObjeto(valor)) return null;
  const v = valor;
  if (typeof v.slug !== "string" || !SLUG_RE.test(v.slug)) return null;
  if (!esTexto(v.nombre) || !esTexto(v.lugar)) return null;
  if (!esEntero(v.duracion_min, 1, 24 * 60)) return null;
  if (!esEntero(v.minimo, 1, MAX_PERSONAS) || !esEntero(v.maximo, v.minimo, MAX_PERSONAS)) return null;
  if (!esEntero(v.precio_adulto, 1, Number.MAX_SAFE_INTEGER)) return null;
  if (v.precio_menor !== null && !esEntero(v.precio_menor, 0, Number.MAX_SAFE_INTEGER)) return null;
  if (!esFecha(v.primera_fecha) || !esFecha(v.ultima_fecha)) return null;
  if (v.primera_fecha > v.ultima_fecha) return null;
  if (!Array.isArray(v.dias) || v.dias.length === 0) return null;
  if (!v.dias.every((dia) => esEntero(dia, 1, 7))) return null;
  const servicio: Servicio = {
    slug: v.slug,
    nombre: v.nombre,
    lugar: v.lugar,
    duracionMin: v.duracion_min,
    minimo: v.minimo,
    maximo: v.maximo,
    precioAdulto: v.precio_adulto,
    precioMenor: v.precio_menor,
    primeraFecha: v.primera_fecha,
    ultimaFecha: v.ultima_fecha,
    dias: v.dias as number[],
    condiciones: leerDocumento(v.condiciones),
    terminos: leerDocumento(v.terminos),
  };
  return tieneDias(servicio) ? servicio : null;
}

/** La agenda, o `null` si la respuesta no tiene su forma. Un servicio roto se salta; los demás quedan. */
export function leerAgenda(valor: unknown): Agenda | null {
  if (!esObjeto(valor) || valor.moneda !== "CLP" || !Array.isArray(valor.servicios)) return null;
  const servicios = valor.servicios
    .map(leerServicio)
    .filter((servicio): servicio is Servicio => servicio !== null);
  return { moneda: valor.moneda, servicios };
}

export function servicioDe(agenda: Agenda | null, slug: string): Servicio | null {
  return agenda?.servicios.find((servicio) => servicio.slug === slug) ?? null;
}

/** `https://<host del checkout>/agenda`, desde la URL de `/iniciar` que ya usa el carrito. */
export function agendaUrl(checkout: string | undefined): string | null {
  const iniciar = checkoutIniciarUrl(checkout);
  return iniciar === null ? null : new URL("/agenda", iniciar).toString();
}

type Deps = { fetch: typeof fetch; timeoutMs?: number };

/** Un GET simple: una cabecera propia dispararía un preflight, que `/agenda` no contesta. */
async function pedir(url: string, deps: Deps): Promise<Response> {
  return deps.fetch(url, {
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(deps.timeoutMs ?? TIMEOUT_MS),
  });
}

/** Los servicios que se venden, o `null` si no se pudo saber: no es lo mismo que «no se vende ninguno». */
export async function pedirAgenda(url: string, deps: Deps): Promise<Agenda | null> {
  try {
    const res = await pedir(url, deps);
    return res.ok ? leerAgenda(await res.json()) : null;
  } catch {
    return null;
  }
}

export type ResultadoHoras =
  | { tipo: "horas"; horas: string[] }
  /** `404`: ese servicio dejó de venderse. */
  | { tipo: "no_disponible" }
  /** Un error no es «no quedan horas». */
  | { tipo: "falla" };

/**
 * Las horas libres de un día. Una lista vacía es una respuesta: ese día no queda ninguna. Con una sola
 * hora imposible (`25:99`) la respuesta entera es una falla: no se sabe qué más viene mal.
 */
export async function pedirHoras(
  url: string,
  servicio: string,
  fecha: string,
  deps: Deps,
): Promise<ResultadoHoras> {
  try {
    const consulta = new URL(url);
    consulta.search = new URLSearchParams({ servicio, fecha }).toString();
    const res = await pedir(consulta.toString(), deps);
    if (res.status === 404) return { tipo: "no_disponible" };
    if (!res.ok) return { tipo: "falla" };
    const cuerpo: unknown = await res.json();
    if (!esObjeto(cuerpo) || !Array.isArray(cuerpo.horas) || !cuerpo.horas.every(esHora)) {
      return { tipo: "falla" };
    }
    return { tipo: "horas", horas: cuerpo.horas };
  } catch {
    return { tipo: "falla" };
  }
}

/** Lo último que se supo de las horas, siempre con el día al que pertenece. */
export type HorasPedidas = { tipo: "buscando"; fecha: string } | (ResultadoHoras & { fecha: string });

/** Las horas que se ofrecen en un día: solo las que se pidieron para ese día. */
export function horasDelDia(pedidas: HorasPedidas | null, fecha: string): string[] {
  return pedidas?.tipo === "horas" && pedidas.fecha === fecha ? pedidas.horas : [];
}

// --- Calendario -------------------------------------------------------------------

// Una fecha es un día del calendario, sin hora ni zona: se calcula en UTC de punta a punta para que
// el navegador de quien mira no la corra.
const utc = (fecha: string) => new Date(`${fecha}T00:00:00Z`);

const correrDias = (fecha: string, dias: number): string => {
  const dia = utc(fecha);
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
};

/** De 1 (lunes) a 7 (domingo), como `dias`. */
export const diaSemana = (fecha: string): number => utc(fecha).getUTCDay() || 7;

export function fechaReservable(servicio: Servicio, fecha: string): boolean {
  return (
    fecha >= servicio.primeraFecha &&
    fecha <= servicio.ultimaFecha &&
    servicio.dias.includes(diaSemana(fecha))
  );
}

/** Si queda algún día que elegir. Basta mirar una semana: `dias` se repite. */
function tieneDias(servicio: Servicio): boolean {
  return Array.from({ length: 7 }, (_, i) => correrDias(servicio.primeraFecha, i)).some((fecha) =>
    fechaReservable(servicio, fecha),
  );
}

/** Los días de un mes (`AAAA-MM`). */
export function diasDelMes(mes: string): string[] {
  const [anio, numero] = mes.split("-").map(Number);
  const cuantos = new Date(Date.UTC(anio, numero, 0)).getUTCDate();
  return Array.from({ length: cuantos }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
}

export function sumarMeses(mes: string, cuantos: number): string {
  const [anio, numero] = mes.split("-").map(Number);
  return new Date(Date.UTC(anio, numero - 1 + cuantos, 1)).toISOString().slice(0, 7);
}

const MINIMO_DE_DIAS = 5;

/** El mes con que abre el calendario: si al primero le quedan muy pocos días, el siguiente. */
export function mesInicial(servicio: Servicio): string {
  const primero = servicio.primeraFecha.slice(0, 7);
  const siguiente = sumarMeses(primero, 1);
  const hay = (mes: string) => diasDelMes(mes).filter((d) => fechaReservable(servicio, d)).length;
  return hay(primero) < MINIMO_DE_DIAS && hay(siguiente) > hay(primero) ? siguiente : primero;
}

/**
 * El día al que lleva una tecla en el calendario, o `null` si no mueve. Salta los días que no se
 * pueden elegir en la dirección del movimiento y nunca sale de lo reservable.
 */
export function moverDia(servicio: Servicio, desde: string, tecla: string): string | null {
  const lunes = diaSemana(desde) - 1;
  const saltos: Record<string, [number, number]> = {
    ArrowLeft: [-1, -1],
    ArrowRight: [1, 1],
    ArrowUp: [-7, -7],
    ArrowDown: [7, 7],
    Home: [-lunes, 1],
    End: [6 - lunes, -1],
    PageUp: [-28, -7],
    PageDown: [28, 7],
  };
  const salto = saltos[tecla];
  if (!salto) return null;
  const [primero, paso] = salto;
  let fecha = correrDias(desde, primero);
  while (fecha >= servicio.primeraFecha && fecha <= servicio.ultimaFecha) {
    if (fechaReservable(servicio, fecha)) return fecha;
    fecha = correrDias(fecha, paso);
  }
  return desde;
}

// --- Textos en pantalla -----------------------------------------------------------

const intl = (locale: string) => LOCALE_INTL[locale] ?? locale;
const conMayuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase() + texto.slice(1);

/** «sábado 9 de enero». */
export function formatoDia(fecha: string, locale: string): string {
  return new Intl.DateTimeFormat(intl(locale), {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  })
    .format(utc(fecha))
    .replace(locale === "es" ? "," : "", "");
}

/** «Enero de 2027». */
export function formatoMes(mes: string, locale: string): string {
  return conMayuscula(
    new Intl.DateTimeFormat(intl(locale), { timeZone: "UTC", month: "long", year: "numeric" }).format(
      utc(`${mes}-01`),
    ),
  );
}

/** Las piezas de la fecha para la entrada: «9», «Enero», «2027». */
export function partesDia(fecha: string, locale: string): { dia: string; mes: string; anio: string } {
  const mes = new Intl.DateTimeFormat(intl(locale), { timeZone: "UTC", month: "long" }).format(utc(fecha));
  return { dia: String(utc(fecha).getUTCDate()), mes: conMayuscula(mes), anio: fecha.slice(0, 4) };
}

/** Los siete días de la semana, de lunes a domingo, cortos y largos. */
export function nombresSemana(locale: string): { corto: string; largo: string }[] {
  // El 4 de enero de 2027 es lunes.
  const nombres = Array.from({ length: 7 }, (_, i) => {
    const dia = new Date(Date.UTC(2027, 0, 4 + i));
    const nombre = (weekday: "short" | "long") =>
      new Intl.DateTimeFormat(intl(locale), { timeZone: "UTC", weekday }).format(dia);
    return { corto: conMayuscula(nombre("short").replace(".", "")), largo: nombre("long") };
  });
  // Dos letras, salvo que se repitan: en portugués, quarta y quinta serían las dos «Qu».
  const letras = new Set(nombres.map(({ corto }) => corto.slice(0, 2))).size === 7 ? 2 : 3;
  return nombres.map(({ corto, largo }) => ({ corto: corto.slice(0, letras), largo }));
}

/**
 * Cuándo termina una reserva que parte a `hora`.
 *
 * Suma minutos de reloj, sin mirar la fecha, así que **vale mientras termine antes de la medianoche**: en
 * Chile el cambio de hora ocurre a las 24:00 de un sábado, y una reserva que la cruce ese día terminaría
 * una hora antes o después de lo que dice. Con partidas de 10:00 a 17:00 y tours de hasta 3 horas no se
 * alcanza. Es un texto de ayuda: el horario que vale es el del checkout.
 */
export function horaTermino(hora: string, duracionMin: number): string {
  const [horas, sueltos] = hora.split(":").map(Number);
  const minutos = (horas * 60 + sueltos + duracionMin) % (24 * 60);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${dos(Math.floor(minutos / 60))}:${dos(minutos % 60)}`;
}

/** La duración en horas y minutos sueltos: 150 → 2 y 30. */
export function partesDuracion(duracionMin: number): { horas: number; minutos: number } {
  return { horas: Math.floor(duracionMin / 60), minutos: duracionMin % 60 };
}

// --- Personas y total ---------------------------------------------------------------

export type Personas = { adultos: number; menores: number };

export const totalPersonas = ({ adultos, menores }: Personas): number => adultos + menores;

/** Orientativo: el que vale lo calcula el checkout. */
export function totalOrientativo(servicio: Servicio, { adultos, menores }: Personas): number {
  return adultos * servicio.precioAdulto + menores * (servicio.precioMenor ?? 0);
}

/**
 * Lleva las personas a lo que el servicio admite hoy: al menos un adulto, entre el mínimo y el máximo,
 * y sin menores si no los distingue. Se usa al abrir y cuando la agenda cambia con el formulario abierto.
 */
export function ajustarPersonas(servicio: Servicio, personas: Personas): Personas {
  const pedidos = servicio.precioMenor === null ? 0 : Math.max(personas.menores, 0);
  // Si el servicio dejó de distinguir menores, siguen viniendo: pasan a contarse como personas.
  const adultosPedidos =
    servicio.precioMenor === null ? totalPersonas(personas) : Math.max(personas.adultos, 1);
  const adultos = Math.min(Math.max(adultosPedidos, 1), servicio.maximo);
  const menores = Math.min(pedidos, servicio.maximo - adultos);
  return { adultos: Math.max(adultos, servicio.minimo - menores), menores };
}

/**
 * Si una agenda nueva cambia lo que la persona ya veía en su reserva: cuántas van, el total o el día. La
 * misma agenda leída de nuevo no es un cambio.
 */
export function cambiaLoElegido(antes: Servicio, ahora: Servicio, pedidas: Personas, fecha: string): boolean {
  const eran = ajustarPersonas(antes, pedidas);
  const son = ajustarPersonas(ahora, pedidas);
  return (
    eran.adultos !== son.adultos ||
    eran.menores !== son.menores ||
    totalOrientativo(antes, eran) !== totalOrientativo(ahora, son) ||
    (fecha !== "" && fechaReservable(antes, fecha) && !fechaReservable(ahora, fecha))
  );
}

/** Entre cuántas y cuántas puede ir ese tipo de persona, sin tocar a las demás y siempre con un adulto. */
export function limitesDe(
  servicio: Servicio,
  personas: Personas,
  quien: keyof Personas,
): { minimo: number; maximo: number } {
  const otros = quien === "adultos" ? personas.menores : personas.adultos;
  return {
    minimo: Math.max(servicio.minimo - otros, quien === "adultos" ? 1 : 0),
    maximo: servicio.maximo - otros,
  };
}

// --- Validación y armado ---------------------------------------------------------------

export type DatosReservaHora = {
  personas: Personas;
  fecha: string;
  hora: string;
  nombre: string;
  email: string;
  telefono: string;
  mensaje: string;
};

export type CampoReserva =
  | "personas"
  | "fecha"
  | "hora"
  | "nombre"
  | "email"
  | "telefono"
  | "mensaje";

export type CodigoCampo = "requerido" | "enlace" | "formato" | "muy_largo";

export type ErroresReserva = Partial<Record<CampoReserva, CodigoCampo>>;

export type CuerpoAgenda = {
  agenda: {
    servicio: string;
    fecha: string;
    hora: string;
    adultos: number;
    menores?: number;
    contacto: { nombre: string; email: string; telefono: string };
    mensaje?: string;
  };
};

/** Los largos cuentan puntos de código, como `char_length` en la base: un emoji es uno. */
const largo = (texto: string) => [...texto].length;

/** Guiones, puntos y paréntesis son la forma común de escribir un celular: pasan a espacios. */
export function normalizarTelefono(valor: string): string {
  return valor.replace(/[\s\-().]+/g, " ").trim();
}

/** El checkout rechaza por JSON un `\r\n` o una tabulación, que entran solos al pegar un texto. */
export function normalizarMensaje(valor: string): string {
  return valor.replace(/\r\n?/g, "\n").replace(/\t/g, " ").trim();
}

function errorNombre(valor: string): CodigoCampo | null {
  if (valor === "") return "requerido";
  if (ENLACE_RE.test(valor)) return "enlace";
  if (largo(valor) > 120) return "muy_largo";
  return largo(valor) >= 2 && !INVISIBLE_RE.test(valor) ? null : "formato";
}

function errorEmail(valor: string): CodigoCampo | null {
  if (valor === "") return "requerido";
  return largo(valor) <= 254 && !INVISIBLE_RE.test(valor) && EMAIL_RE.test(valor) ? null : "formato";
}

function errorTelefono(valor: string): CodigoCampo | null {
  if (valor === "") return "requerido";
  // Ocho espacios cumplen la expresión del checkout, pero no son un teléfono.
  return TELEFONO_RE.test(valor) && valor.replace(/\D/g, "").length >= 8 ? null : "formato";
}

function errorMensaje(valor: string): CodigoCampo | null {
  if (largo(valor) > MAX_MENSAJE) return "muy_largo";
  return MENSAJE_RE.test(valor) ? "formato" : null;
}

/** El orden de la pantalla: el foco va al primer campo con error. */
export const CAMPOS_EN_ORDEN: readonly CampoReserva[] = [
  "personas",
  "fecha",
  "hora",
  "nombre",
  "email",
  "telefono",
  "mensaje",
];

/** Valida igual que el checkout y arma el cuerpo. `horas` son las que se están ofreciendo. */
export function validarReservaHora(
  servicio: Servicio,
  datos: DatosReservaHora,
  horas: readonly string[],
): { ok: true; cuerpo: CuerpoAgenda } | { ok: false; errores: ErroresReserva } {
  const nombre = datos.nombre.trim();
  const email = datos.email.trim();
  const telefono = normalizarTelefono(datos.telefono);
  const mensaje = normalizarMensaje(datos.mensaje);
  const { adultos, menores } = datos.personas;
  const total = adultos + menores;

  const errores: ErroresReserva = {};
  const marcar = (campo: CampoReserva, error: CodigoCampo | null) => {
    if (error) errores[campo] = error;
  };
  const personasOk =
    Number.isInteger(adultos) &&
    Number.isInteger(menores) &&
    adultos >= 1 &&
    menores >= 0 &&
    (menores === 0 || servicio.precioMenor !== null) &&
    total >= servicio.minimo &&
    total <= servicio.maximo;
  marcar("personas", personasOk ? null : "formato");
  marcar("fecha", esFecha(datos.fecha) && fechaReservable(servicio, datos.fecha) ? null : "requerido");
  marcar("hora", horas.includes(datos.hora) ? null : "requerido");
  marcar("nombre", errorNombre(nombre));
  marcar("email", errorEmail(email));
  marcar("telefono", errorTelefono(telefono));
  marcar("mensaje", errorMensaje(mensaje));
  if (Object.keys(errores).length > 0) return { ok: false, errores };

  return {
    ok: true,
    cuerpo: {
      agenda: {
        servicio: servicio.slug,
        fecha: datos.fecha,
        hora: datos.hora,
        adultos,
        // Con `precio_menor: null` no se manda; un opcional se omite, nunca va en `null`.
        ...(servicio.precioMenor === null ? {} : { menores }),
        contacto: { nombre, email, telefono },
        ...(mensaje === "" ? {} : { mensaje }),
      },
    },
  };
}

// --- Envío ----------------------------------------------------------------------------

export type ResultadoReservaHora =
  | { ok: true; url: string }
  /** Otra persona tomó la hora: se vuelven a pedir las de ese día, sin borrar lo escrito. */
  | { ok: false; tipo: "hora" }
  /** El servicio cambió o dejó de venderse: se vuelven a pedir los servicios. */
  | { ok: false; tipo: "servicio" }
  | { ok: false; tipo: "personas" }
  | { ok: false; tipo: "campo"; campo: CampoReserva }
  | { ok: false; tipo: "respaldo" };

const CAMPO_DEL_CHECKOUT: Record<string, CampoReserva> = {
  fecha: "fecha",
  hora: "hora",
  adultos: "personas",
  "contacto.nombre": "nombre",
  "contacto.email": "email",
  "contacto.telefono": "telefono",
  mensaje: "mensaje",
};

/**
 * `POST /iniciar` con la reserva. `200` con `url` del mismo origen ⇒ a esa URL. `400` y `409` ⇒ algo
 * que la persona puede corregir. Todo lo demás (`404`, `429`, `5xx`, timeout, red, CORS) ⇒ respaldo por
 * WhatsApp o volver a intentar. Nunca reintenta solo: lo decide la persona. Intentarlo otra vez no toma la
 * hora dos veces, porque `/iniciar` no la aparta: queda guardada recién al pagar.
 */
export async function iniciarReservaHora(
  url: string,
  cuerpo: CuerpoAgenda,
  deps: Deps,
): Promise<ResultadoReservaHora> {
  try {
    const res = await postIniciar(url, cuerpo, deps);
    const datos: unknown = await res.json();
    if (res.ok) {
      const destino = esObjeto(datos) ? datos.url : undefined;
      return typeof destino === "string" && mismoOrigen(destino, url)
        ? { ok: true, url: destino }
        : { ok: false, tipo: "respaldo" };
    }
    const error = esObjeto(datos) ? datos.error : undefined;
    if (res.status === 409 && error === "hora_no_disponible") return { ok: false, tipo: "hora" };
    if (res.status === 409 && error === "servicio_no_disponible") return { ok: false, tipo: "servicio" };
    if (res.status === 400 && error === "personas_fuera_de_rango") return { ok: false, tipo: "personas" };
    if (res.status === 400 && error === "reserva_invalida") {
      const detalle = esObjeto(datos) && esObjeto(datos.detalle) ? datos.detalle : {};
      // El servicio ya no distingue menores.
      if (detalle.campo === "menores") return { ok: false, tipo: "servicio" };
      const campo = typeof detalle.campo === "string" ? CAMPO_DEL_CHECKOUT[detalle.campo] : undefined;
      if (campo) return { ok: false, tipo: "campo", campo };
    }
    return { ok: false, tipo: "respaldo" };
  } catch {
    return { ok: false, tipo: "respaldo" };
  }
}

export type DatosRespaldo = { servicio: string; fecha: string; hora: string; personas: number };

/** El respaldo nombra solo servicio, fecha, hora y personas: el tipo no deja pasarle nada más. */
export function urlRespaldoAgenda(
  base: string,
  plantilla: (datos: DatosRespaldo) => string,
  { servicio, fecha, hora, personas }: DatosRespaldo,
): string {
  return `${base}?text=${encodeURIComponent(plantilla({ servicio, fecha, hora, personas }))}`;
}
