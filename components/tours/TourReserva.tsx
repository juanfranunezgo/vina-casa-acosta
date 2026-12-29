"use client";

import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { MessageCircle } from "lucide-react";
import Button from "@/components/ui/Button";
import {
  CAMPOS_EN_ORDEN,
  MAX_MENSAJE,
  ajustarPersonas,
  cambiaLoElegido,
  fechaReservable,
  formatoDia,
  horaTermino,
  horasDelDia,
  iniciarReservaHora,
  limitesDe,
  pedirHoras,
  totalOrientativo,
  totalPersonas,
  urlRespaldoAgenda,
  validarReservaHora,
  type CampoReserva,
  type ErroresReserva,
  type HorasPedidas,
  type Personas,
  type Servicio,
} from "@/lib/agenda";
import { pedirPorRed, recargarAgenda, urlAgenda, urlIniciar, useServicio } from "@/lib/agendaTienda";
import { CONTACT_WHATSAPP_URL } from "@/lib/contact";
import { FUENTE_TOURS } from "@/lib/fuenteTours";
import { PRIVACIDAD_PDF } from "@/lib/legal";
import { enlaceLegal } from "@/lib/vendimiaReserva";
import TourCalendario from "./TourCalendario";
import TourContador from "./TourContador";
import TourEntrada from "./TourEntrada";
import { useTextosServicio } from "./useTextosServicio";
import s from "./tours.module.css";

type Contacto = { nombre: string; email: string; telefono: string; mensaje: string };
/** Lo que el checkout contestó y la persona puede arreglar. */
type Aviso = { tipo: "hora"; hora: string } | { tipo: "cambio" } | null;
/** Mientras se envía, guarda el servicio con que se envió: la hoja no cambia hasta que llega la respuesta. */
type Envio = "quieto" | "respaldo" | { con: Servicio };

const SIN_CONTACTO: Contacto = { nombre: "", email: "", telefono: "", mensaje: "" };
const idCampo = (campo: CampoReserva) => `reserva-${campo}`;
const idError = (campo: CampoReserva) => `reserva-${campo}-error`;

const conMayuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase() + texto.slice(1);
const urlWhatsApp = (mensaje: string) => `${CONTACT_WHATSAPP_URL}?text=${encodeURIComponent(mensaje)}`;

function llevarA(elemento: HTMLElement | null) {
  elemento?.focus({ preventScroll: true });
  elemento?.scrollIntoView({ block: "center" });
}
const enfocar = (id: string) => llevarA(document.getElementById(id));

/** Una etapa de la barra: hecha, la que toca, o por venir. */
function Etapa({
  numero,
  avance,
  titulo,
  idTitulo,
  children,
}: {
  numero: number;
  avance: number;
  titulo: string;
  idTitulo: string;
  children: ReactNode;
}) {
  const estado = numero <= avance ? s.etapaHecha : numero === avance + 1 ? s.etapaActual : "";
  return (
    <li className={`${s.etapa} ${estado}`}>
      <span className={s.etapaNumero} aria-hidden="true">
        {numero}
      </span>
      <h3 id={idTitulo} tabIndex={-1} className={s.etapaTitulo}>
        {titulo}
      </h3>
      <div className={s.etapaCuerpo}>{children}</div>
    </li>
  );
}

/**
 * La reserva por hora de un tour: personas, día, hora y contacto en una sola hoja, con la entrada que se
 * escribe al lado. Todo lo que ofrece sale de la agenda de Afeleia; el pago ocurre en su checkout.
 *
 * Sin agenda —porque la viña no la ha abierto, o porque no contestó— la sección se ve completa y ofrece
 * WhatsApp. Los datos de quien reserva viven solo en este estado y en el cuerpo del envío.
 */
export default function TourReserva({
  slug,
  nombre,
  inicial,
  dibujo,
}: {
  slug: string;
  nombre: string;
  inicial: Servicio | null;
  /** El dibujo de la entrada, ya armado en el servidor. */
  dibujo: ReactNode;
}) {
  const { t: tTours, locale, precio } = useTextosServicio();
  const t = (clave: string, valores?: Record<string, string | number>) => tTours(`reserva.${clave}`, valores);
  const vigente = useServicio(slug, inicial);
  const [envio, setEnvio] = useState<Envio>("quieto");
  const pendiente = typeof envio === "object";
  const servicio = pendiente ? envio.con : vigente;

  const [pedidas, setPedidas] = useState<Personas>({ adultos: 0, menores: 0 });
  const [fechaElegida, setFechaElegida] = useState("");
  const [horaElegida, setHora] = useState("");
  const [pedidasHoras, setPedidasHoras] = useState<HorasPedidas | null>(null);
  const [contacto, setContacto] = useState<Contacto>(SIN_CONTACTO);
  const [errores, setErrores] = useState<ErroresReserva>({});
  const [aviso, setAviso] = useState<Aviso>(null);
  const [visto, setVisto] = useState(servicio);
  const enviando = useRef(false);
  const turno = useRef(0);
  const enPagina = useRef(true);

  useEffect(() => {
    enPagina.current = true;
    return () => {
      enPagina.current = false;
    };
  }, []);

  // Al volver con Atrás desde el checkout, el navegador puede restaurar la página tal cual.
  useEffect(() => {
    const alVolver = (evento: PageTransitionEvent) => {
      if (!evento.persisted) return;
      enviando.current = false;
      setEnvio("quieto");
    };
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, []);

  const habiaEmpezado =
    fechaElegida !== "" || pedidas.adultos > 0 || Object.values(contacto).some((valor) => valor.trim() !== "");

  // Llegó otra agenda con la página abierta: si le cambia algo a quien ya había empezado, se le dice.
  if (servicio && servicio !== visto) {
    setVisto(servicio);
    if (visto && habiaEmpezado && cambiaLoElegido(visto, servicio, pedidas, fechaElegida)) {
      setAviso({ tipo: "cambio" });
    }
  }

  const cabecera = (
    <header className={s.reservaCabecera}>
      <h2 className={s.titulo}>{t("titulo")}</h2>
      <p>{t("bajada")}</p>
    </header>
  );

  /** La reserva por WhatsApp, con una línea que dice por qué cuando no es lo de siempre. */
  const hojaWhatsApp = (motivo?: ReactNode) => (
    <div className={`${s.hoja} ${s.hojaWhatsApp}`}>
      {motivo}
      <h3>{t("sinAgenda.titulo")}</h3>
      <p>{t("sinAgenda.texto")}</p>
      <Button
        href={urlWhatsApp(t("sinAgenda.mensaje", { tour: nombre }))}
        variant="tour"
        size="pildora"
        multiline
        iconLeft={<MessageCircle className="h-5 w-5" />}
      >
        {t("sinAgenda.boton")}
      </Button>
    </div>
  );

  if (!servicio || !urlIniciar || !urlAgenda) {
    return (
      <section id="reserva" data-tour={slug} className={`${s.tour} ${s.reserva} ${s.sinAgenda} ${FUENTE_TOURS}`}>
        <div className={s.reservaLado}>
          {cabecera}
          <TourEntrada tour={nombre} dibujo={dibujo} quien="" fecha="" hora="" personas={null} />
        </div>
        {hojaWhatsApp(
          habiaEmpezado && (
            // El formulario que tenía el foco ya no está, y la página se acortó: se la lleva hasta aquí.
            <div ref={llevarA} tabIndex={-1} role="alert" className={s.avisoCaja}>
              {t("seApago")}
            </div>
          ),
        )}
      </section>
    );
  }

  const personas = ajustarPersonas(servicio, pedidas);
  // Si la agenda cambia con la página abierta, un día que ya no se atiende deja de estar elegido.
  const fecha = fechaElegida && fechaReservable(servicio, fechaElegida) ? fechaElegida : "";
  const libres = horasDelDia(pedidasHoras, fecha);
  // Una hora está elegida solo mientras se está ofreciendo para ese día.
  const hora = libres.includes(horaElegida) ? horaElegida : "";
  const estadoHoras = pedidasHoras?.fecha === fecha ? pedidasHoras.tipo : null;
  const dia = fecha ? formatoDia(fecha, locale) : "";
  const cuantos = totalPersonas(personas);
  const textoPersonas = t("cuantos", { cuantos });

  const conContacto =
    contacto.nombre.trim() !== "" && contacto.email.trim() !== "" && contacto.telefono.trim() !== "";
  const avance = !fecha ? 1 : !hora ? 2 : !conContacto ? 3 : 4;

  const limpiar = (...campos: CampoReserva[]) =>
    setErrores((previos) => {
      const quedan = { ...previos };
      for (const campo of campos) delete quedan[campo];
      return quedan;
    });

  const buscarHoras = async (deFecha: string) => {
    if (!urlAgenda) return;
    const mio = ++turno.current;
    setPedidasHoras({ tipo: "buscando", fecha: deFecha });
    const resultado = await pedirHoras(urlAgenda, slug, deFecha, pedirPorRed);
    // Si se pidió otra cosa mientras tanto, esta respuesta ya no es la que mira.
    if (mio !== turno.current) return;
    setPedidasHoras({ ...resultado, fecha: deFecha });
    if (resultado.tipo === "no_disponible") void recargarAgenda();
  };

  const elegirFecha = (elegida: string) => {
    setFechaElegida(elegida);
    setHora("");
    setAviso(null);
    setEnvio("quieto");
    limpiar("fecha", "hora");
    void buscarHoras(elegida);
  };

  const escribir = (campo: keyof Contacto, valor: string) => {
    setContacto((previo) => ({ ...previo, [campo]: valor }));
    limpiar(campo);
  };

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (enviando.current || !urlIniciar) return;

    const revision = validarReservaHora(servicio, { personas, fecha, hora, ...contacto }, libres);
    if (!revision.ok) {
      setErrores(revision.errores);
      const primero = CAMPOS_EN_ORDEN.find((campo) => revision.errores[campo]);
      if (primero) enfocar(idCampo(primero));
      return;
    }

    enviando.current = true;
    setErrores({});
    setAviso(null);
    setEnvio({ con: servicio });
    const resultado = await iniciarReservaHora(urlIniciar, revision.cuerpo, pedirPorRed);
    // Se fue a otra página del sitio mientras esperaba: no se la lleva al pago.
    if (!enPagina.current) return;
    if (resultado.ok) {
      // Sigue en «enviando» hasta que el navegador cambie de página.
      window.location.assign(resultado.url);
      return;
    }
    enviando.current = false;
    // `flushSync`: mientras envía, la hoja está inerte y no puede recibir el foco.
    if (resultado.tipo === "respaldo") {
      flushSync(() => setEnvio("respaldo"));
      enfocar("reserva-respaldo");
    } else if (resultado.tipo === "hora") {
      flushSync(() => {
        setEnvio("quieto");
        setAviso({ tipo: "hora", hora });
        setHora("");
      });
      void buscarHoras(fecha);
      enfocar("reserva-hora-titulo");
    } else if (resultado.tipo === "campo") {
      flushSync(() => {
        setEnvio("quieto");
        setErrores({ [resultado.campo]: "formato" });
      });
      enfocar(idCampo(resultado.campo));
    } else {
      // Cambió el servicio o cuántas personas admite: se vuelve a leer y se revisa.
      await recargarAgenda();
      flushSync(() => {
        setEnvio("quieto");
        setAviso({ tipo: "cambio" });
      });
      enfocar("reserva-cambio");
    }
  };

  const mensajeError = (campo: CampoReserva): string | null => {
    const codigo = errores[campo];
    if (!codigo) return null;
    if (campo === "personas" || campo === "fecha" || campo === "hora") return t(`errores.${campo}`);
    if (campo === "mensaje") return t(`errores.mensaje.${codigo}`, { max: MAX_MENSAJE });
    // El correo y el teléfono tienen dos mensajes: falta, o no está bien escrito.
    const variante = campo === "nombre" || codigo === "requerido" ? codigo : "formato";
    return t(`errores.${campo}.${variante}`);
  };
  const error = (campo: CampoReserva) => {
    const texto = mensajeError(campo);
    return texto ? (
      <p id={idError(campo)} className={s.error}>
        {texto}
      </p>
    ) : null;
  };
  const conError = (campo: CampoReserva) => ({
    "aria-invalid": errores[campo] ? (true as const) : undefined,
    "aria-describedby": errores[campo] ? idError(campo) : undefined,
  });

  const contador = (quien: keyof Personas, titulo: string, detalle: string) => (
    <TourContador
      key={quien}
      id={quien === "adultos" ? idCampo("personas") : "reserva-menores"}
      titulo={titulo}
      detalle={detalle}
      valor={personas[quien]}
      {...limitesDe(servicio, personas, quien)}
      onCambiar={(valor) => {
        setPedidas({ ...personas, [quien]: valor });
        limpiar("personas");
      }}
      quitar={t("quitar", { quien: titulo })}
      agregar={t("agregar", { quien: titulo })}
      describe={errores.personas ? idError("personas") : "reserva-personas-rango"}
      invalido={Boolean(errores.personas)}
    />
  );

  const precioAdulto = precio(servicio.precioAdulto);
  const limites = { minimo: servicio.minimo, maximo: servicio.maximo };
  const condiciones = servicio.condiciones && enlaceLegal(servicio.condiciones.url);
  const terminos = servicio.terminos && enlaceLegal(servicio.terminos.url);
  const documentos = [
    // La viña puede tener un solo documento para las dos cosas: entonces va un solo enlace.
    ...(condiciones && condiciones === terminos
      ? [{ texto: t("terminosYCondiciones"), url: terminos }]
      : [
          { texto: t("condiciones"), url: condiciones },
          { texto: t("terminos"), url: terminos },
        ]),
    { texto: t("privacidad"), url: PRIVACIDAD_PDF },
  ].filter((documento): documento is { texto: string; url: string } => Boolean(documento.url));

  return (
    <section id="reserva" data-tour={slug} className={`${s.tour} ${s.reserva} ${FUENTE_TOURS}`}>
      <div className={s.reservaLado}>
        {cabecera}
        <TourEntrada
          tour={nombre}
          dibujo={dibujo}
          quien={contacto.nombre.trim()}
          fecha={fecha}
          hora={hora}
          personas={textoPersonas}
        />
      </div>

      {/* Sin JavaScript no hay agenda que mirar ni cómo enviar: en vez de un formulario muerto, WhatsApp. */}
      <noscript>
        <style>{"#reserva form { display: none }"}</style>
        {hojaWhatsApp(<div className={s.avisoCaja}>{t("sinJavascript")}</div>)}
      </noscript>

      <form className={s.hoja} onSubmit={enviar} noValidate>
        {/* Mientras se envía no se cambia nada: la respuesta tiene que ser la de lo que se está viendo. */}
        <ol inert={pendiente} className={s.etapas}>
          <Etapa numero={1} avance={avance} titulo={t("personasTitulo")} idTitulo="reserva-personas-titulo">
            {servicio.precioMenor === null ? (
              contador("adultos", t("personas"), t("cadaUna", { precio: precioAdulto }))
            ) : (
              <>
                {contador("adultos", t("adultos"), t("cadaUno", { precio: precioAdulto }))}
                {contador(
                  "menores",
                  t("menores"),
                  servicio.precioMenor === 0
                    ? t("sinCosto")
                    : t("cadaUno", { precio: precio(servicio.precioMenor) }),
                )}
              </>
            )}
            <p id="reserva-personas-rango" className={`${s.nota} mt-2.5`}>
              {t(servicio.precioMenor === null ? "rango" : "rangoConMenores", limites)}
            </p>
            {error("personas")}
          </Etapa>

          <Etapa numero={2} avance={avance} titulo={t("diaTitulo")} idTitulo="reserva-fecha-titulo">
            <TourCalendario
              servicio={servicio}
              fecha={fecha}
              onElegir={elegirFecha}
              id={idCampo("fecha")}
              errorId={errores.fecha ? idError("fecha") : undefined}
            />
            {error("fecha")}
            <p className={`${s.nota} mt-2.5`}>
              {tTours.rich("reserva.antes", {
                enlace: (texto) => (
                  <a href={urlWhatsApp(t("antesMensaje", { tour: nombre }))} target="_blank" rel="noopener noreferrer">
                    {texto}
                  </a>
                ),
              })}
            </p>
          </Etapa>

          <Etapa numero={3} avance={avance} titulo={t("horaTitulo")} idTitulo="reserva-hora-titulo">
            {aviso?.tipo === "hora" && (
              <p role="alert" className={`${s.avisoCaja} mb-2.5`}>
                {t("horaTomada", { hora: aviso.hora })}
              </p>
            )}
            <p role="status" className="sr-only">
              {!fecha
                ? ""
                : estadoHoras === "buscando"
                  ? t("buscandoHoras")
                  : libres.length > 0
                    ? t("horasListas", { cuantas: libres.length, dia })
                    : ""}
            </p>
            <div
              id={idCampo("hora")}
              tabIndex={-1}
              role="radiogroup"
              aria-labelledby="reserva-hora-titulo"
              {...conError("hora")}
              className={s.horas}
            >
              {!fecha && <p className={`${s.nota} ${s.ancho}`}>{t("eligeDia")}</p>}
              {fecha &&
                estadoHoras === "buscando" &&
                [0, 1, 2].map((i) => <span key={i} className={s.hueso} aria-hidden="true" />)}
              {libres.map((opcion) => (
                <label key={opcion} className={s.hora}>
                  <input
                    type="radio"
                    name="hora"
                    value={opcion}
                    checked={hora === opcion}
                    onChange={() => {
                      setHora(opcion);
                      setAviso(null);
                      setEnvio("quieto");
                      limpiar("hora");
                    }}
                  />
                  <span>
                    {opcion}
                    <small>{t("hasta", { hora: horaTermino(opcion, servicio.duracionMin) })}</small>
                  </span>
                </label>
              ))}
              {fecha && estadoHoras === "horas" && libres.length === 0 && (
                <p role="status" className={`${s.avisoCaja} ${s.ancho}`}>
                  {t("sinHoras", { dia })}
                </p>
              )}
              {fecha && (estadoHoras === "falla" || estadoHoras === "no_disponible") && (
                <div role="alert" className={`${s.avisoCaja} ${s.ancho} flex flex-wrap items-center gap-x-5 gap-y-1`}>
                  <span>{t("horasFalla")}</span>
                  <button type="button" className={`${s.enlace} min-h-11 cursor-pointer`} onClick={() => void buscarHoras(fecha)}>
                    {t("reintentar")}
                  </button>
                  <a
                    className={`${s.enlace} inline-flex min-h-11 items-center`}
                    href={urlWhatsApp(t("sinAgenda.mensaje", { tour: nombre }))}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t("sinAgenda.boton")}
                  </a>
                </div>
              )}
            </div>
            {error("hora")}
          </Etapa>

          <Etapa numero={4} avance={avance} titulo={t("contactoTitulo")} idTitulo="reserva-contacto-titulo">
            <div className={s.campos}>
              <div className={s.ancho}>
                <label htmlFor={idCampo("nombre")}>{t("nombre")}</label>
                <input
                  id={idCampo("nombre")}
                  autoComplete="name"
                  required
                  value={contacto.nombre}
                  onChange={(e) => escribir("nombre", e.target.value)}
                  {...conError("nombre")}
                />
                {error("nombre")}
              </div>
              <div>
                <label htmlFor={idCampo("email")}>{t("correo")}</label>
                <input
                  id={idCampo("email")}
                  type="email"
                  autoComplete="email"
                  required
                  value={contacto.email}
                  onChange={(e) => escribir("email", e.target.value)}
                  {...conError("email")}
                  aria-describedby={errores.email ? idError("email") : "reserva-email-ayuda"}
                />
                {!errores.email && (
                  <p id="reserva-email-ayuda" className={s.nota}>
                    {t("correoAyuda")}
                  </p>
                )}
                {error("email")}
              </div>
              <div>
                <label htmlFor={idCampo("telefono")}>{t("telefono")}</label>
                <input
                  id={idCampo("telefono")}
                  type="tel"
                  autoComplete="tel"
                  required
                  placeholder="+56 9"
                  value={contacto.telefono}
                  onChange={(e) => escribir("telefono", e.target.value)}
                  {...conError("telefono")}
                />
                {error("telefono")}
              </div>
              <div className={s.ancho}>
                <label htmlFor={idCampo("mensaje")}>{t("mensaje")}</label>
                <textarea
                  id={idCampo("mensaje")}
                  value={contacto.mensaje}
                  onChange={(e) => escribir("mensaje", e.target.value)}
                  {...conError("mensaje")}
                />
                {error("mensaje")}
              </div>
            </div>
          </Etapa>
        </ol>

        {/* Junto al total, que es donde se ve lo que cambió y desde donde se sigue. */}
        {aviso?.tipo === "cambio" && (
          <p id="reserva-cambio" tabIndex={-1} role="alert" className={`${s.avisoCaja} mt-6`}>
            {t("cambio")}
          </p>
        )}
        <div className={s.total}>
          <div>
            <span className={s.nota}>
              {personas.menores > 0 ? t("cuantosConMenores", personas) : textoPersonas}
            </span>
            <strong className={s.monto}>{precio(totalOrientativo(servicio, personas))}</strong>
            <span className={`${s.nota} block`}>
              {!fecha
                ? t("faltaDia")
                : !hora
                  ? t("faltaHora", { dia: conMayuscula(dia) })
                  : t("cuando", {
                      dia: conMayuscula(dia),
                      hora,
                      termino: horaTermino(hora, servicio.duracionMin),
                    })}
            </span>
            <span className={`${s.nota} block`}>{servicio.lugar}</span>
          </div>
          {envio === "respaldo" && (
            <div id="reserva-respaldo" tabIndex={-1} role="alert" className={`${s.avisoCaja} ${s.respaldo}`}>
              <strong>{t("respaldo.titulo")}</strong>
              {t("respaldo.texto")}
            </div>
          )}
          {/* El de enviar es siempre el mismo botón: al volver a intentar, el foco no se pierde. */}
          <div className={s.botones}>
            <Button
              type="submit"
              variant="tour"
              size="pildora"
              multiline
              loading={pendiente}
              aria-disabled={pendiente}
            >
              {pendiente ? t("abriendo") : envio === "respaldo" ? t("reintentar") : t("continuar")}
            </Button>
            {envio === "respaldo" && (
              <Button
                href={urlRespaldoAgenda(CONTACT_WHATSAPP_URL, (datos) => t("respaldo.mensaje", datos), {
                  servicio: nombre,
                  fecha: dia,
                  hora,
                  personas: cuantos,
                })}
                variant="tour"
                size="pildora"
                multiline
                target="_blank"
                rel="noopener noreferrer"
                iconLeft={<MessageCircle className="h-5 w-5" />}
              >
                {t("respaldo.boton")}
              </Button>
            )}
          </div>
          <div className={s.legal}>
            <p>{t("nota")}</p>
            <ul>
              {documentos.map(({ texto, url }) => (
                <li key={texto}>
                  <a className={s.enlace} href={url} target="_blank" rel="noopener noreferrer">
                    {texto}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </form>
    </section>
  );
}
