# Handoff técnico — sitio Viña Casa Acosta

Estado real del proyecto para quien lo retome (persona o agente). `CLAUDE.md` explica el
stack y las convenciones; este archivo explica **en qué punto está**, qué no funciona
todavía y qué trampas ya se pagaron.

Última actualización: 2026-12-29.

---

## En una línea

El sitio está **completo como pieza visual y casi vacío como software**: 74 páginas SSG en
tres idiomas, sin backend propio y sin base de datos. Los dos formularios llegan al panel
de Afeleia de la viña, con aviso por correo. **El carrito cobra**: en producción está definida
`NEXT_PUBLIC_AFELEIA_CHECKOUT_URL` (`checkout.vinacasaacosta.cl`, verificado el 2026-09-25 en
la CSP del sitio publicado) y el cajón ofrece "Pagar" con Mercado Pago a través del
checkout de Afeleia; WhatsApp queda de respaldo. La ficha de vino muestra el sello "Pago
seguro con Mercado Pago" con esa misma condición (`components/CompraSegura.tsx`).

---

## Qué pasa hoy cuando alguien intenta contactar o comprar

Esto es lo primero que hay que saber, porque no se nota mirando la interfaz:

| Formulario | Qué hace realmente |
|---|---|
| Reserva de actividades (`components/ActivityReservationForm.tsx`) | Envía a la **puerta de formularios de Afeleia** (`reserva-actividad`). Al lado hay un botón de WhatsApp que sí funciona, y es la alternativa si el envío falla. |
| Contacto (`components/ContactForm.tsx`) | Envía a la **puerta de formularios de Afeleia** (`contacto`). Antes era un `mailto:` que se perdía si el visitante no tenía cliente de correo, y después Netlify Forms. |
| Carrito (`components/CartDrawer.tsx`) | Con `NEXT_PUBLIC_AFELEIA_CHECKOUT_URL` (definida en producción) ofrece **"Pagar"**: un POST al checkout de Afeleia, que cobra con Mercado Pago. Sin la variable, o si el checkout no responde, arma un mensaje de WhatsApp con el pedido. |

### Formularios — la puerta de Afeleia (desde 2026-09)

Los dos formularios mandan a `formularios-publico`, la puerta de formularios de Afeleia.
Afeleia guarda cada mensaje, lo muestra en el panel de la viña (Formularios, y quien
escribió en Clientes) y manda el aviso por correo. El contrato v1 está en el repo privado
de Afeleia (`supabase/functions/formularios-publico/README.md` y el capítulo 12 de
`docs/conexiones-web/manual-conexion.md`) y **no se copia acá**.

- `lib/afeleiaFormularios.ts` arma la URL con `NEXT_PUBLIC_AFELEIA_API_URL` y
  `NEXT_PUBLIC_AFELEIA_SITIO` —las del catálogo— y manda `{ campos, turnstile, trampa }`.
  Solo un `200` con `{ ok: true }` es un envío hecho; cualquier otra cosa deja el error con
  la alternativa (correo y WhatsApp en contacto, WhatsApp en reservas).
- **Cloudflare Turnstile**: cada envío pide un token (`components/TurnstileInvisible.tsx`,
  lógica en `lib/turnstile.ts`). Necesita `NEXT_PUBLIC_TURNSTILE_SITE_KEY` en el build (la
  clave **pública** del widget de Afeleia) y la CSP abre `https://challenges.cloudflare.com`
  en `script-src` y `frame-src`. No se ve salvo que Cloudflare pida marcar la casilla, y el
  script se carga recién con el primer foco dentro del formulario (o al enviar), no al
  abrir la página: quien solo mira una ficha no pasa por Cloudflare.
- **En producción la clave es obligatoria**: `scripts/formularios-validacion.mjs`, primer
  paso del `prebuild`, corta el build de `CONTEXT=production` si falta, tiene espacios o es
  una clave de prueba de Cloudflare. Netlify deja publicado el deploy anterior. En los
  previews y en local no corta.
- ⚠️ **Solo envía desde `vinacasaacosta.cl`.** El widget tiene cargados solo los dominios de
  producción, y la puerta exige el origen registrado del sitio: en un deploy preview o en
  `npm run dev` el formulario termina en el error. Se prueba en producción.
- Los nombres de campo importan: `nombre`, `email` y `telefono` son los que Afeleia usa
  para sumar el contacto y para el "Responder a" del aviso. Las claves son
  `^[a-z0-9_]{1,40}$` (una sola con guion es un 400 para todo el envío) y cada valor hasta
  5.000 caracteres (`maxLength` en los textos largos). Lo cuida
  `tests/formularios-afeleia.test.mjs`, que además fija los campos de cada formulario.
- La trampa (`botField`) viaja aparte, en `trampa`: si llega llena, Afeleia responde `200`
  y descarta el mensaje en silencio.
- Los correos de aviso se configuran en Afeleia, por formulario. **No salen de
  `lib/contact.ts`.**
- Desde el 2026-09-22 el formulario de **contacto** pide el celular, obligatorio, en el
  campo `telefono` —el mismo nombre que usa la reserva—. Acepta de 8 a 15 dígitos con
  espacios, guiones, paréntesis y "+"; lo cuida `tests/contacto-celular.test.mjs`, que
  compila el `pattern` con el flag `v` como lo hace el navegador.
- Antes iban a **Netlify Forms** (`public/__forms.html` y `lib/netlifyForms.ts`, ya
  borrados). Los envíos viejos siguen en el panel de Netlify, incluidos los del nombre
  anterior de la reserva, `reserva-tour`.

---

## Actividades — arquitectura (rama `feat/actividades-subpaginas`)

Cada actividad tiene página propia bajo su categoría:
`/actividades/{tours|talleres|experiencias}/{slug}`. Las tres URLs planas de tour
(`/actividades/tour-ombu` y hermanas) redirigen **308** desde `next.config.ts`; las URLs
padre de categoría redirigen **307**, a propósito: sus landings están planificadas y un
308 cacheado en los navegadores impediría estrenarlas.

**Agregar una actividad** cuesta un objeto en `data/activities.ts` y un bloque en
`activities.items` de **los tres** archivos de `messages/`. Nada más: ruta, sitemap,
submenú del navbar, menús de las tarjetas-puerta y JSON-LD se derivan de esos datos.

**Las tres tarjetas-puerta son una sola lista** (`categoryDoors`), y el menú que despliegan
es un solo componente (`components/CategoryMenu.tsx`). Están en dos páginas —el mosaico A4
del Inicio y la sección D3 del índice— y hasta el 2026-08-21 la lista vivía duplicada en las
dos: las de D3 desplegaban su categoría y las del Inicio llevaban a `/actividades`, o sea a
la página donde están estas mismas tarjetas. Si una puerta nueva se agrega, se agrega una vez.

**Las traducciones no son opcionales.** next-intl no falla cuando falta una clave:
`getMessageFallback` devuelve la ruta de la clave y la página se publica mostrando
`activities.items.pizzas.name` en pantalla. Pasó de verdad —tres portadas salieron así de
un build verde— y por eso existen `tests/actividades-i18n-parity.test.mjs` y
`tests/actividades-namespace-source.test.mjs`.

`tests/alias-hook.mjs` enseña a `node --test` el alias `@/` de tsconfig. Sin él, todo
módulo que use el alias solo se puede cubrir con un guard que lee su propio texto.

**Medición tras el hub de Vendimia:** build limpio, **112 páginas estáticas** (Turbopack las
genera en 805 ms con 15 workers). El sitemap emite **105 URLs**, 42 de ellas fichas de
actividad y 3 el hub. El costo por página resultó marginal, como se había estimado: el trabajo real
fue el copy en tres idiomas.

El catálogo son **14 actividades**: 3 tours, 3 talleres y 8 experiencias. Publican precio los
3 tours y —desde el 2026-08-21— los **3 talleres, a 39.900 por persona los tres**; las 8
experiencias siguen sin cifra, así que sus fichas salen en modo cotización. Publicar el
precio no es sólo un número en pantalla: la ficha pasa de "precio a consultar" a mostrarlo,
el formulario cambia de cotización a reserva y el JSON-LD estrena un `Offer`. El orden dentro
de cada categoría es el del catálogo del cliente y **se ve en pantalla** (bloque "otras
actividades de la misma categoría").

**Las 14 fichas están a un salto desde cualquier página** (plan 3). Medido sobre el HTML del
build, no en el navegador: `/es/contacto`, `/es/historia`, `/es/staff`, `/es/tienda` y
`/es/vinos` traen las 14; antes traían **cero**. Ninguna ficha queda sin enlaces entrantes.

El desplegable de Actividades que existía **nunca contó como enlazado interno**: se montaba
con `{activitiesMenuOpen && <panel/>}` y el estado arranca cerrado, así que sus enlaces no
llegaban al HTML servido. Es la trampa que da nombre a `tests/navegacion-enlaces-source.test.mjs`:
**los paneles se renderizan siempre y se ocultan con el atributo `hidden`**, nunca se montan
por estado. Se rompe sin síntoma visible — la interfaz sigue funcionando y el crawler deja de
ver los enlaces.

Ojo con `hidden`: aplica `display:none` desde la hoja del navegador y **cualquier clase de
display lo pisa**. El elemento que lo lleva no puede traer `flex`, `grid` ni `block`; la
grilla va en un hijo. El test también lo afirma.

**Copy sin validar por el cliente.** De cada actividad, el `intro` es texto del catálogo
verbatim; `name`, `description`, `tagline` y `closing` los escribimos nosotros porque el
catálogo no los trae. EN y PT, además, sin validación humana como el resto del sitio.

**Las actividades nuevas no llevan `highlights`.** Ese array lo lee un solo lugar
(`app/[locale]/actividades/page.tsx`, dentro de `tours.map`), así que escribirlo para las
otras once serían 90 strings en tres idiomas que nada renderiza. Se escriben cuando las
tarjetas del plan 3 los necesiten. Los de `pizzas` quedaron de antes y tampoco se muestran.

**Fotos:** el **Taller de mimbre** ya tiene material propio (2026-08-19): ocho fotos de un
taller real, una por ranura de la ficha —hero, bajada, tarjeta de reserva, galería de
cuatro y panel del formulario— y ninguna repetida. Entran por `photos` en
`data/activities.ts`, con los `alt` en los tres bundles bajo
`activities.items.mimbre.photos`; el pipeline es `npm run fotos:mimbre` (ver
[`FOTOS.md`](FOTOS.md)) y `tests/actividades-fotos.test.mjs` cruza archivo, `alt` y
proporción. La ficha aprendió a usarlas sola: sin `photos` sigue exactamente como estaba.

**Desde el 2026-09-29 tienen fotos propias nueve fichas más**: los tres talleres
(pizzas, pastas, ñoquis), los tres tours (Ombú, Berá, Carménère), Enólogo por un día,
Alpacas y el mimbre, que suma cinco de otro taller. Salen de `npm run fotos:actividades`
(una sola tabla para todas, ver [`FOTOS.md`](FOTOS.md)). Se publicó todo lo que mandó la
viña salvo las casi repetidas; lo que no cabe en las ranuras queda detrás de **"Ver más
fotos"** en la galería (`gallery.more`, mosaico en columnas dentro de
`components/ActivityGallery.tsx`). La viña autorizó las fotos con menores. Los tours ya no
usan fotos de Unsplash.

Siguen con la foto de su categoría (`pareja-columpio.webp`) Cosecha tu historia, Lágrimas
de invierno, Apicultura y Cena sensorial. Cuando llegue su material, es un bloque `photos`
más, sin tocar componentes.

**Anclas de categoría:** solo `tours` tiene en el índice una sección que lista su categoría,
así que es la única cuya miga lleva fragmento. Talleres no tiene sección y la que se llama
Experiencias son tres tarjetas-puerta donde no está ninguna de las ocho experiencias. La
regla vive en `CATEGORIES_WITH_INDEX_ANCHOR` (`data/activities.ts`) y la afirman las tres
superficies que llevan ese enlace —miga visible, `BreadcrumbList` y redirect de URL padre—
en `tests/actividades-anclas.test.mjs`. Cuando el plan 3 estrene las secciones, el test se
pone rojo hasta que la lista las reconozca.

**Tres cosas que preguntarle al cliente:**
- *Cena Sensorial* es la única actividad sin lista de contenidos: el catálogo habla de
  "cinco tiempos" y no los enumera. Su ficha sale sin bloque de detalle a propósito. Si
  llegan los cinco tiempos, entran como `program`.
- Los tres talleres de cocina declaran "Cocción en horno tradicional", incluido el de
  ñoquis, donde el plato se hierve. Se transcribió tal cual.
- El catálogo da "3 horas + cierre" para *Cosecha tu historia*, que a la vez describe un
  ciclo completo de poda a embotellado. Se transcribió tal cual; probablemente sean las
  horas de cada jornada.

### Tours: página propia y reserva por hora (2026-12-29)

Los tres tours salieron de la ficha general. Tienen su ruta (`actividades/tours/[slug]`), una portada
que los reúne (`/actividades/tours`, que antes redirigía) y su reserva por hora contra la **agenda de
Afeleia**. El contrato es «Reservas por hora» del manual de conexión, en el repo privado.

- **Ningún precio, hora, mínimo, máximo ni fecha está en este repo.** Los da `GET /agenda` del
  checkout. El servidor la lee para el HTML (`lib/agendaServidor.ts`, con `revalidate = 60`) y el
  navegador la vuelve a pedir al abrir la página (`lib/agendaTienda.ts`), con una sola consulta a la vez.
  Con la agenda al día no se sondea. De ahí sale también el precio del índice, del JSON-LD y de
  `llms.txt`.
- **La agenda es el interruptor.** Si no trae el servicio, o el servidor no la pudo leer, la página se
  ve completa y ofrece WhatsApp, y el JSON-LD pasa de `Product` con oferta a `Service`. Cuando un
  servicio se marca «A la venta» en el panel, el selector aparece sin deploy al abrir o recargar la
  página. Un servicio sin ningún día elegible en su rango también queda en WhatsApp.
- **Una página que quedó abierta no se refresca sola**, a propósito: si cambiaron las horas, el día, las
  personas o el servicio, lo dicen la consulta de horas o `/iniciar`, y entonces se recarga la agenda. Si
  la nueva le cambia a la persona el día, cuántas van o el total, se le avisa junto al total
  (`cambiaLoElegido`). Mientras se envía, la hoja sigue con la agenda con que se envió.
- **Un alza de precio no se detecta así**: `/iniciar` no recibe el total. Con una página abierta desde
  antes del alza, la persona ve el total nuevo recién en el checkout, antes de pagar.
- **Una falla del navegador no le quita el formulario a nadie.** Con un `429`, un `503`, sin señal o
  pasado el plazo, sigue lo que trajo el servidor y se vuelve a pedir tres veces más (`REINTENTOS_MS`).
  Solo una respuesta buena sin el servicio lo apaga. Si falla `/iniciar`, quedan «Volver a intentar» y
  WhatsApp: reintentar no toma la hora dos veces, porque `/iniciar` no la aparta.
- **Una respuesta tardía nunca pinta otro día.** Mientras se envía, la hoja queda inerte, y cada lista de
  horas lleva su fecha (`horasDelDia`): si no es la del día elegido, no se ofrece.
- **La hora de término no mira la fecha** (`horaTermino`): vale mientras el tour termine antes de la
  medianoche, que es cuando cambia la hora en Chile.
- **Los servicios en Afeleia se llaman `ombu`, `bera` y `carmenere`**, igual que los slugs de
  `data/activities.ts`. Con otro nombre, el tour queda en WhatsApp.
- **`lib/agenda.ts` copia las reglas de `apps/checkout/src/lib/agenda-input.ts`** de Afeleia: si
  cambian allá, cambian acá. Varios rechazos del checkout salen sin CORS y la web no los puede leer.
- **Origen registrado:** el checkout solo contesta a los orígenes de la viña. En un deploy preview y en
  `localhost` el navegador no puede leer la agenda, así que se ve la versión de WhatsApp.
- **Datos de quien reserva:** viven en el estado del formulario y en el cuerpo del `POST`. No van a
  ninguna dirección, al almacenamiento del navegador ni al mensaje de WhatsApp.
- **Fotos y dibujos:** `npm run fotos:tours`, desde `_fuentes-fotos/tours/`. Las botellas son las fotos
  de estudio originales de la viña, recortadas sin retocar. **La galería tiene lugar para más:** una
  foto nueva en `photos.gallery.more` (`data/activities.ts`), con su `alt` en los tres idiomas, aparece sola.
- **La portada de los tours va a todo el ancho y sin puntas redondeadas** (Juan Francisco, 2026-12-29),
  como las otras del sitio. Los bloques de más abajo sí siguen redondeados.
- **`public/images/correos-tours/` no se toca:** son los dibujos de los correos de la reserva, que los
  piden por su enlace directo. Ni renombrar, ni mover, ni optimizar.
- **Trampa pagada:** la letra cobre de la entrada va en SVG. Con `background-clip: text`, Chrome la
  borra cuando la entrada gira.
- **Los tres botones de los correos** entraron al `Button`: variantes `tour` y `claro`, tamaño `pildora`.

**Pendiente:** validar con la viña los textos nuevos, y el inglés y el portugués con una persona. El
bloque «Planifica tu visita» del índice todavía dice horarios y un mínimo escritos a mano, que no son
los de la agenda.

### Reservas con anticipación y hora de Chile (PR #6, 2026-09-23)

- `minAdvanceDays` en `data/activities.ts`: el calendario del formulario no deja elegir
  antes de hoy + N. Hoy sólo el yoga, con 5 días. Si una actividad lo declara, su
  `reservationNote` tiene que decir el mismo número en los tres idiomas
  (`tests/reserva-anticipacion.test.mjs`).
- "Hoy" es el de Chile, no el UTC del navegador: `lib/fechaReserva.ts`. Antes, de noche
  el calendario de todas las actividades dejaba elegir el día anterior.
- La ficha rápida (Dd1) va en una columna en celular, y los botones del formulario son el
  `Button` primario + WhatsApp como enlace.

### Yoga entre Viñas — el contenido final de la viña (2026-09-24)

La viña mandó el contenido definitivo ("Contenido web de la experiencia Yoga entre Viñas",
septiembre 2026). Es la primera experiencia con **precio publicado** y la que estrenó
cuatro piezas de la ficha, todas activadas por dato — una ficha sin esos datos queda
exactamente como estaba:

- **`priceExcludesVAT`** — `priceCLP` es neto: la ficha dice "$39.900 + IVA" en el hero
  y en la tarjeta, y el `Offer` del JSON-LD lleva `valueAddedTaxIncluded: false`. Sin
  la marca, la ficha no afirma nada sobre el IVA, porque el cliente no lo dijo. Hasta
  el 25-09 era `priceNetCLP` ($47.481 IVA incluido + "Empresas y agencias: $39.900 +
  IVA" en chico); la viña pidió un solo precio, el neto. **Pendiente de preguntar:** los
  talleres cuestan 39.900, la misma cifra que el yoga; no sabemos si ese precio lleva IVA.
- **`schedule`** — programa con horario: minutos y tono de cada etapa en `data/`, título,
  texto y carta en messages. La ficha dibuja una regla proporcional de la mañana
  (`components/ActivitySchedule.tsx`); los tonos van del agua al vino con colores de la
  paleta. Las etapas tienen que sumar `durationISO`. Una etapa puede traer su carta
  (`components/ActivityMenu.tsx`).
- **`faq`** en messages → sección Dd6b (`components/ActivityFaq.tsx`), con `<details>`
  nativo y sin `FAQPage`. Una línea en blanco (`\n\n`) dentro de una respuesta la parte
  en dos párrafos.
- **`bookingFields`** — campos extra del formulario: `eleccion` (el rótulo sale de
  `items.{slug}.form.choice*`) y `restricciones`. Van a Afeleia con esos nombres; las
  demás actividades los mandan vacíos. Hubo
  una segunda fecha (`segundaFecha` → `fecha2`) que la viña sacó el 25-09.
- **`heroBooking`** — precio y botones también en el hero. Sólo el yoga, por decisión de
  Juan Francisco: el documento lo pedía para esta ficha.

Textos opcionales por actividad, todos preguntados con `has`: `eyebrow`, `introMore`,
`metaDescription`, `cta`, `priceNote`, `conditions` (se suman a las de siempre) y
`form.{title,subtitle,waIntro}`. `closing` pasó a ser opcional: el yoga no lo trae.

Del documento **no** se publicaron dos párrafos que repetían, casi palabra por palabra, lo
que ya dice el programa ("Texto detallado de la degustación" y "Alternativa en caso de
clima adverso": la lluvia ya está en la etapa del yoga, en las condiciones y en las
preguntas). Tampoco hay fotos del yoga todavía: la ficha sigue con las de categoría.
El nombre en EN y PT ("Yoga among the Vines", "Yoga entre Vinhedos") es traducción
nuestra, sin validar.

### Yoga: fotos y SEO local (2026-09-24)

- **Fotos reales** (`npm run fotos:yoga`, detalle en [`FOTOS.md`](FOTOS.md)). Llegaron
  por WhatsApp a 960px: el hero en escritorio se ve blando. Pedirle a la viña los
  originales y volver a correr el script.
- `heroPosition` (`data/activities.ts`): `object-position` del hero, para cuando el
  centro de la foto cae bajo el título en escritorio.
- **SEO local**, pedido de Juan Francisco ("yoga cerca de San Fernando"). El
  autocompletado de Google en Chile confirma "yoga rancagua", "yoga san fernando" y
  "yoga en san vicente de tagua tagua"; "yoga en viña" lo domina Viña del Mar. Van al
  título ("Yoga entre Viñas cerca de Rancagua y San Fernando"), a la descripción, a
  una pregunta nueva ("¿Dónde queda Viña Casa Acosta?", con la dirección) y al `alt`
  del hero. `metaKeywords` va como etiqueta `keywords` sólo en esta ficha, porque se
  pidió; Google no la usa.
- **Distancias:** para San Fernando las fuentes no coinciden (23 a 40 minutos), así
  que la página dice "cerca de San Fernando" sin minutos. Los "40 minutos de
  Rancagua" son los que el sitio ya publicaba con el texto de la viña.
- Las preguntas frecuentes son `<h3>` dentro del `<summary>`, bajo el `<h2>`. El
  `Product` del JSON-LD declara las ocho fotos y la meta descripción.
- **Encabezados globales fuera.** Pie, carrito y capa de +18 sumaban cinco `<h2>` a
  todas las páginas ("Visítanos", "Actividades", "La viña", "Tu selección", "¿Eres
  mayor de 18 años?") y el carrito un `<h3>` por vino. Ahora son `<p>` con el mismo
  estilo; los diálogos conservan su nombre por `aria-label` / `aria-labelledby`.
  `tests/encabezados-globales.test.mjs` impide que vuelvan. Era el punto 3 del
  diagnóstico SEO del 2026-09-22.
- `photos.*.position` (`object-position` por ranura): la usa el panel del formulario
  del yoga, con la foto del grupo en el brunch entera y corrida hacia las caras.

### Rediseño de la ficha (2026-09-24, pedido de Juan Francisco)

Sobre referencias de Quorum Legal, para que la ficha deje de verse plana. Aplica a las
catorce fichas (es la misma plantilla):

- **Ficha rápida** — tarjeta blanca flotante debajo del hero, ya no montada sobre la
  foto (`-mt-14`). Lleva `relative z-10` porque sin posición la sección siguiente le
  pinta encima la sombra. El aviso de reservas se parte en la raya (`splitNote`): el
  dato destacado y la aclaración debajo.
- **`components/ui/IconBadge.tsx`** — el único fondo de ícono del sitio: círculo vino
  sólido con degradado, ícono blanco. Reemplazó al círculo vino al 10% en la ficha, el
  índice de actividades y los números de `ActivityProgram`.
  `tests/icon-badge-source.test.mjs` falla si alguien vuelve a escribir el círculo
  teñido a mano.
- **`components/ActivitySectionNav.tsx`** — la píldora de secciones, pegada bajo el
  navbar al bajar (celular y escritorio) con scroll-spy y una pastilla que se desliza.
  El `sticky` necesita que la página envuelva desde la intro hasta la reserva en un
  `div` con fondo blanco; si la ficha gana una sección, va dentro de ese `div` y se
  suma a `items`. La altura del navbar (88/96px) está escrita en el componente y en
  `ActivitiesTabs`; si el navbar cambia, cambian los dos. Las secciones usan
  `scroll-mt-40 md:scroll-mt-44` para que el ancla no quede debajo de la píldora.
- **Preguntas** — tarjetas con sombra, "Expandir todo" y apertura animada en CSS
  (`.faq-item` en `globals.css`, sólo donde el navegador soporta `interpolate-size`).
- **Se fue la caja "¿Cuándo se hace?"** (`SeasonStrip`, borrado). En las tres
  actividades de temporada los meses pasan a las condiciones con `lib/temporada.ts`
  (`tests/temporada.test.mjs`).
- **Orden bajo el hero:** migas centradas → píldora → ficha rápida (sin bordes, flota
  por la sombra) → intro. El hero va centrado y sin antetítulo.
- **Tipografía:** Caslon sólo en títulos y en la cita de la intro; lo demás en sans con
  negrita. Los destacados van en messages como `**frase**` y los dibuja `Emphasis`;
  `tests/enfasis.test.mjs` exige que cierren y que las preguntas del yoga destaquen lo
  mismo en los tres idiomas. Donde el texto se usa fuera de pantalla (WhatsApp,
  metadatos) hay que pasarlo por `sinEnfasis`.
- **Plus Jakarta Sans sólo en las fichas** (la letra de Quorum): la página redefine
  `--font-body` en cada bloque de primer nivel (`FUENTE_FICHA`), no en un envoltorio,
  porque el Navbar busca el hero como `main > section`. `tests/ficha-tipografia`.
- **Todo el sitio en blanco**: `--color-background` y `--color-surface` pasaron de
  #FBF9F8 a #FFFFFF, y las bandas grises de página a `bg-surface`. `CollectionBand`
  perdió `altBackground`.
- **Trampa pagada:** un cambio de valor dentro de `@theme` en `globals.css` **no** llega
  al servidor de desarrollo aunque se reinicie: la caché en disco de Turbopack
  (`.next/dev`) sigue sirviendo el CSS viejo. Borrar `.next/dev` y levantar de nuevo.
  El build de producción no tiene el problema.

## Hub de Vendimia (`/actividades/vendimia`)

Existe desde el 2026-08-16. Es una **página informativa**, no una ficha: cuenta qué es la
vendimia, dibuja el ciclo de la vid —las cinco etapas salen del propio catálogo, de las
inclusiones de *Cosecha tu historia*— y recién después ofrece la jornada *corta, pisa y
celebra*, que por eso **no tiene ficha propia**: dos páginas nuestras compitiendo por la
misma búsqueda es peor que una.

**Rediseño para reservar (2026-11-22).** La página dejó el registro de almanaque: abre con una entrada (fechas, precio y reservar), sigue con qué es la vendimia y el short como invitación, los seis momentos del día, los datos prácticos, galería, reserva y preguntas. Vendimia va en el menú principal. La barra de reserva reemplaza a la píldora de secciones. **El short** está en `data/vendimiaVideo.ts`. Tiene restricción de edad y YouTube no lo reproduce en otros sitios, así que hoy el botón lo abre en YouTube. Al quitar la restricción en YouTube Studio, `VENDIMIA_SHORT_EMBEBIBLE` pasa a `true` y la CSP abre el reproductor sola. El ciclo de la vid (Dv3) salió de la página; sus textos siguen en `messages` y `VineyardYear` queda sin uso.

**La venta está apagada por defecto.** Para abrirla: crear el evento en Afeleia, definir `NEXT_PUBLIC_VENDIMIA_RESERVAS=abierta` en Netlify y hacer un deploy nuevo. Sin esa variable, aunque el evento exista, la página solo ofrece la consulta.

**Adultos y menores (2026-11-26).** Pedido de la viña: no se puede reservar sin un adulto, y cada adulto trae hasta `MENORES_POR_ADULTO` (2) menores de cualquier edad, también los de 0 a 5 (decidido con la viña). La regla vive en `revisarAcompanantes` (`lib/vendimiaReserva.ts`): deja sumar menores en cualquier orden, pero frena Continuar diciendo cuántos adultos faltan, y vuelve a revisarse antes del `POST`. Bajo Continuar va «¿Necesitas ayuda? Contáctanos», un WhatsApp con un texto fijo sin datos de la reserva. **Afeleia no la revisa**: quien arme la llamada a mano se la salta. Los nombres de las entradas («Adultos», «Niños») los pone el panel; la web agrega la edad debajo a partir de `edad_min` y `edad_max`.

**La portada trae las fechas desde el servidor (2026-12-29).** Antes la página salía con «Avísame de la
próxima fecha» y las fechas aparecían recién cuando el navegador leía el catálogo: parecía que no
quedaban cupos. Ahora el servidor entrega el evento (`getEventoVendimia`, `EventoVendimiaInicial`) y el
navegador solo lo actualiza. Con la venta abierta, «Avísame…» aparece únicamente si el catálogo trae su
lista de eventos y no hay ninguna vendimia: una falla, o la clave `eventos` escondida por un corte, dejan
lo del servidor o un «Reservar» a secas (`eventoVisible`).

Las respuestas del navegador se ordenan en `crearTiendaEvento` (`lib/eventoVendimia.ts`): una pedida antes
no reemplaza a una pedida después; si la primera contradice al servidor se pregunta otra vez sin caché
antes de decir «Avísame…»; y el refresco tras un rechazo del checkout también se entera de que la vendimia
se despublicó. A quien la estaba reservando no se le quita el formulario: queda con las fechas cerradas.

⚠️ **Pendiente antes de fines de abril de 2027.** Afeleia nunca manda `eventos: []`: cuando no hay eventos
omite la clave, y para la web eso es «no se sabe». Pasada la última fecha, con
`NEXT_PUBLIC_VENDIMIA_RESERVAS=abierta`, el botón dirá «Reservar» y no «Avísame de la próxima fecha». Por
lo mismo, **para cerrar la venta de urgencia se cierran las fechas en el panel; no se despublica el
evento**: despublicarlo no la apaga en la web.

**Reservas pagadas desde la Vendimia 2027 (2026-11-22).** Dv7 lee `catalogo.eventos`, pide los datos y hace `POST /iniciar` con `{ reserva }`; el checkout de Afeleia
revisa y cobra. Fechas, rangos, precios y cupos **no se escriben en este repo**. Sin la clave
`eventos` (o sin `NEXT_PUBLIC_AFELEIA_CHECKOUT_URL`) la página sigue con la consulta de
temporada. Las reglas de `lib/vendimiaReserva.ts` son copia de
`apps/checkout/src/lib/reservation-input.ts` de Afeleia: si cambian allá, cambian acá, porque
esos errores salen sin CORS y la web no los puede leer. Una restricción alimentaria solo viaja
en el cuerpo del `POST`. El único dato de calendario propio es `VENDIMIA_MONTHS`, y
`tests/vendimia-hub.test.mjs` falla si aparece un `$` o un día concreto en los mensajes.

Por lo mismo el structured data va como `WebPage` + `BreadcrumbList` y no como `Event` ni
`Product`: el primero exige `startDate` y el segundo un precio.

`VENDIMIA_HUB` sigue siendo el interruptor: si vuelve a `null`, la página desaparece del
mega-menú, de la banda del índice y del sitemap a la vez. Antes esa constante existía pero
**ninguna superficie la leía** — el handoff afirmaba lo contrario.

El formulario estrena un **tercer modo, `temporada`**, y no es cosmético: nadie pide una
cotización de una jornada que se repite todos los años. En ese modo el formulario dice
"guarda tu lugar para la próxima fecha", **no muestra el campo de fecha** —no hay día que
elegir todavía— y manda `tipo=temporada` a Netlify, así la viña distingue ese lead del que
pide precio. Los otros dos modos (`reserva`, `cotizacion`) quedaron igual.

Va además **sin `minPeople`**, que pasó a ser opcional en `ActivityReservationForm`: el campo
arranca vacío y no muestra la ayuda "desde N personas". Poner 1 para rellenar el hueco habría
afirmado un mínimo que el cliente no dio.

Su hero es la única foto propia de una actividad que no es tour: aérea del grupo en el
viñedo, servida en tres anchos WebP. Sin encuadre vertical a propósito y con el `sizes` en
`vh` — el detalle y las mediciones están en [`FOTOS.md`](FOTOS.md).

**Todas las fotos de la página salen de material real** (ocho de ellas, de una vendimia de
verdad, desde el 2026-08-18 — ver más abajo). No hay stock ni fotos de otras actividades
haciéndose pasar por vendimia; los `alt` describen lo que se ve y el del asado —la única
prestada que queda, de la galería de contacto— no afirma que sea de una vendimia. Por eso
**el hub no usa `GalleryPlaceholder`**: su galería tiene fotos de verdad, y el placeholder
de marcos vacíos se quedó solo en las 14 fichas.

**Ritmo visual:** el resto del sitio es claro y parejo, y esta página alterna — las dos
secciones de contexto (qué es la vendimia, el ciclo de la vid) van en penumbra sobre
`--color-primary`, con las fotos grandes encima, y vuelve a la luz para la jornada, la
galería y el formulario. Son los mismos tokens del sistema con otra intensidad, no una
paleta nueva.

**Fotos propias desde el 2026-08-18.** Llegaron ocho de una vendimia real y desplazaron a
casi todas las prestadas: el tríptico vertical de Dv2 (mosto, racimo en la mano, pisoneo)
reemplazó la única foto apaisada, Dv4 pasó a ser un carrusel —el mismo `CollectionPhotos`
de las bandas de /vinos, con el desayuno primero y el asado segundo—, la galería de Dv6
cambió sus tres verticales por gente cosechando, y Dv7 estrena la gamela roja al pie de la
parra. De la aérea sólo queda en pie `vendimia-grupo`, la apertura de la galería.

**Tanda del fotógrafo, 2026-09-22.** Nueve fotos más. La 32 entró al carrusel de Dv4
(ahora desayuno · cosecha · asado) y el resto a Dv6, que pasó a **filas de una sola
proporción** declaradas en `data/vendimiaGallery.ts` —fuera de la página para que
`tests/vendimia-galeria.test.mjs` las pueda leer— con una parte visible y el resto detrás
de **"Ver más fotos"** (`components/ShowMore.tsx`: el bloque viene en el HTML con `hidden`,
el botón sólo abre y pasa el foco al bloque). El recorte `vendimia-grupo` de la aérea dejó
de usarse: sigue versionado y generándose, pero ninguna página lo pide. Dos de las fotos
muestran niños con la cara visible (`vendimia-despalillado`, `vendimia-pisoneo-ninos`):
**la viña confirmó el 2026-09-22 que tiene la autorización de los padres**. Lo mismo vale
para la niña de `vendimia-foto-grupal-cerca`: Juan Francisco lo confirmó el 2026-11-22. Si algún día
hay que sacarlas, se quitan de su fila y de `VENDIMIA_FOTOS` en `data/vendimiaGallery.ts`;
el test avisa si una queda declarada sin usar.

`CollectionPhotos` acepta ahora `alt` como arreglo, una por foto. En /vinos todas las fotos
de una banda son la misma colección y un `alt` común alcanza; acá son dos escenas distintas
y prestarle a una el texto de la otra le describiría a quien no ve algo que no está en
pantalla. Las medidas, los anclajes de recorte y las dos trampas (orientación EXIF y el
`object-position` de Dv7) están en [`FOTOS.md`](FOTOS.md).

**Lo que le falta:** fechas y precio de la próxima temporada, y la validación del copy, que
en ES es nuestro salvo el programa y el ciclo, y en EN/PT no lo vio una persona — los ocho
`alt` nuevos entran en esa misma deuda.

**Pendiente tras el plan 3:**
- **Las tarjetas del mosaico `A4` (home) siguen sin selector.** Las de `D3` (índice) sí lo
  tienen. Convertir las de la home exige que `HomeActivitiesShowcase` ramifique sus dos rutas
  de render, y ese componente ya está en 328 líneas mezclando filtros, mosaico y banner — el
  spec dice explícitamente no refactorizarlo en este trabajo. Sus tarjetas de experiencia sí
  dejaron de apuntar al ancla `#experiencias`, que no lista la categoría. No es un agujero de
  enlazado: el mega-menú está en la home igual que en el resto del sitio.
- **`ActivitiesTabs` sigue con sus tres pestañas escritas a mano**, sin Talleres. Se resuelve
  con la reestructuración del índice, que el cliente no aprobó.

**Detalle de UI anotado, sin resolver:** en una ficha de experiencia se apilan tres
encabezados antes del contenido —"¿Qué incluye?" → "Durante la experiencia disfrutarás de:"
→ "Programa de la jornada"— donde en un taller son dos. El tercero lo trae
`ActivityProgram`. No es incorrecto, pero sobra un nivel.

---

## Catálogo — qué manda el panel y qué manda el repo

Desde la Etapa D (M3, 2026-08-27) el sitio **no tiene ninguna lista de valores escrita a
mano que gobierne el catálogo**. Las líneas, los tipos, las cepas, los grupos de cepa, los
niveles y los campos de la ficha técnica los publica Afeleia en `definiciones_atributos`, y
el sitio se dibuja con eso. Antes, esas listas vivían en `data/wines.ts` y **validaban**: una
línea creada en el panel no existía para la web, y la ficha técnica cargada en el panel no
se dibujaba en ninguna parte.

### La frontera, que es la regla que hay que entender

| Vive en el panel | Vive en el repo |
|---|---|
| Descripción, notas de cata, maridajes, ficha técnica, precio, stock, foto | Fotos de ambiente de cada colección (`lineMeta`), anclas de URL (`lineSlugs`), secuencia editorial (`collectionLines`) |
| Los valores admitidos de cada atributo | El **vocabulario de la plantilla**: «Tinto», «Composición», «Ficha técnica», traducido en los tres idiomas |
| | **Medallas y puntajes** de cada vino (`data/medallas.ts`): el panel no tiene dónde guardarlos — ver más abajo |

**El contenido del cliente ya no pasa por next-intl** (regla R1 del founder). La consecuencia
está aceptada y es visible: un visitante en inglés o portugués ve esos textos en español
hasta que el panel tenga módulo de traducciones. Lo que sí se traduce son las etiquetas del
sitio, y ahí la traducción curada gana; si no existe, se muestra la etiqueta publicada — pero
**nunca una clave de i18n cruda**, que es lo que `labelOr` y `translatedOr` existen para
evitar.

**Única excepción reconocida, y queda como deuda:** el copy de marca de las seis colecciones
(`vinos.lineDescriptions.*`) sigue en el repo. Afeleia hoy no tiene dónde guardarlo: las
líneas son *valores de un atributo*, no entidades con contenido propio. Cerrarlo exige un
módulo de colecciones, fuera del alcance del M3.

### El invariante que sostiene `/vinos`

> **Todo producto del catálogo aparece en `/vinos`, en `/tienda` y en `/vinos/<slug>`,
> cualesquiera sean sus atributos.**

Las bandas de `/vinos` solo existen para las seis líneas curadas, porque necesitan activos de
diseño que la API no puede tener. Un producto de una línea desconocida —o **sin línea, que es
como nace en el panel**— cae en la sección «Otros vinos», que solo se dibuja cuando tiene
algo que mostrar. La regla es `winesOutsideLines` en `lib/afeleia/contract.ts` y está fijada
por test, incluido el caso `line === undefined`.

### Qué URLs anuncia el sitemap, y cuáles no

`app/sitemap.ts` arma las fichas de producto **con el catálogo publicado**, no con la lista de
`data/wines.ts`. Hasta la Etapa E esa lista era la fuente: un producto cargado en el panel
tenía página —`generateStaticParams` sí lee el catálogo— pero no entraba al listado que lee
Google. Existía y era invisible; y al revés, un vino retirado del panel seguía anunciándose
mientras estuviera escrito en el repo.

Las reglas viven en `lib/sitemap.ts`, aparte de la página, porque `lib/afeleia/catalog.ts`
importa React y el snapshot y `node --test` no puede cargarlo. Son tres:

1. **Categoría.** Se anuncian los productos que `/vinos` muestra: la categoría `vinos` y los
   que **no declaran ninguna** (`excludingOtherCategories`, la misma puerta de `a8d34b8`). Los
   que no son vino tienen ficha viva en `/vinos/<slug>` pero **no se anuncian**: su dirección
   definitiva es una decisión abierta del cliente, y una URL que Google ya indexó no se mueve
   sin arrastrar una redirección para siempre. Anunciarla hoy sería tomar esa decisión sin
   tomarla. ⚠️ **El sitemap no impide que se indexen**: `/tienda` las enlaza y el crawler sigue
   enlaces. Cerrar esa puerta —`noindex` hasta que tengan sección propia— va con la etapa que
   decida sus URLs.
2. **Slug.** El `slug` lo escribe el cliente en el panel y el contrato solo exige que sea un
   string no vacío. Lo que no sea un segmento de URL (`../`, espacios, `?`, `#`, `%`, `//`, una
   URL entera) **no se anuncia**, y el descarte se grita en el log del build. Es una lista de
   permitidos —letras de cualquier alfabeto, dígitos y la puntuación que un segmento admite:
   `- . _ ~ ! $ ' ( ) * + , ; = @`— porque con una de prohibidos cada carácter que nadie previó
   es un agujero. La lista creció en la tercera ronda de review: `vino!casa` y `vino(casa)` son
   slugs que el panel acepta, que la ruta sirve con 200 y que el canonical anuncia, y quedaban
   afuera — *existe y Google no lo ve* otra vez, con otro disfraz. Lo que **sigue afuera** es
   `& < > "`, y no por estética: Next serializa el sitemap **sin escapar XML**, así que un `&`
   en un slug no degrada una URL, invalida el archivo entero y el crawler lo descarta completo.
   De los cuatro, el único que llega hasta el serializador es el `&` —a `< > "` los
   percent-codifica `new URL()` antes—, y eso ahora lo comprueba un test que serializa con el
   serializador real de Next, en vez de afirmarlo en un comentario. Las tildes y la eñe entran,
   **incluida la eñe descompuesta** (`n` + tilde combinante, que es lo que produce un pegado
   desde macOS): sin `\p{M}` en la lista, ese producto quedaba afuera y el mensaje de error
   mostraba un slug que se lee perfecto. Un slug de más de 200 caracteres también se descarta.
   Un slug envenenado **no rompe el build**: se descarta y el sitio se despliega.
3. **Tope.** 50.000 URLs es el máximo del estándar y pasarlo invalida el archivo entero, así
   que el exceso se corta —por ruta, nunca dejando una página anunciada en dos idiomas de
   tres— y se avisa. Hoy el sitio va por 105 URLs (13 productos, medido en el preview). Cuando esto se acerque al tope, la salida es
   `generateSitemaps()`.

El sitemap se revalida cada 60 segundos, igual que las fichas que anuncia: sin eso quedaría
congelado en el build y un producto nuevo tendría ficha viva y URL ausente hasta el próximo
deploy, que es el mismo bug con otro disfraz. Sigue **sin `lastmod`**: el contrato v1 no
publica `updated_at` por producto y `generado_en` es cuándo se armó el catálogo entero, no
cuándo cambió esa ficha. Un `lastmod` falso es peor que ninguno.

### Modo degradado: qué pasa cuando Afeleia no responde

Hay **cuatro puertas** que mandan el sitio a servir su copia local, y todas terminan en la
misma función (`degraded` en `lib/afeleia/catalog.ts`): la API no contesta o tarda más de 10
segundos, responde un HTTP no-ok, responde algo que no cumple el contrato, o responde el
catálogo **de otro sitio**. Esa última se agregó tras la review: una respuesta ajena publicaría
nombres y precios de otro cliente, y el catálogo propio de ayer le gana al ajeno de hoy.

Y una quinta puerta, un escalón más abajo: **el snapshot committeado también se comprueba
contra el sitio configurado** antes de servirse. Si es de otro cliente, el runtime sirve el
catálogo **vacío** en vez del ajeno. Es la asimetría deliberada de siempre —frenar donde hay
red de contención (el build), degradar donde no la hay (el visitante)—, aplicada al caso que la
tercera ronda de review encontró abierto.

Tres reglas que conviene no «arreglar»:

1. **Un bloque de definiciones malformado NO invalida el catálogo.** `sanitizeDefinitions`
   devuelve `[]` y el sitio sigue sirviendo la API. Las definiciones son una mejora; los
   productos son el producto. Si un bloque roto empujara al sitio a modo snapshot, un error
   en la parte menos importante de la respuesta dejaría la tienda entera con precios viejos.
2. **`optionsFor` es el único lugar donde se razona el modo degradado de las listas.** Sin
   definiciones —un snapshot viejo— cae a las listas de `data/wines.ts`. Esas listas quedaron
   degradadas de *autoridad de validación* a *fallback y fuente de siembra del importador*:
   **no se agregan valores nuevos ahí**, un valor nuevo se crea en el panel.
3. **El snapshot committeado se valida antes de servirse.** Uno corrupto se sirve como
   catálogo vacío y ruidoso, en vez de reventar `generateStaticParams` y con eso el build:
   vacío se arregla, caído no.

### El snapshot se refresca solo; qué puede y qué no puede frenar un deploy

`prebuild` (`scripts/catalogo-snapshot-build.mjs`) consulta la API antes de cada `next build`
y reescribe `data/catalogo-fallback.json`. La regla de fondo no cambió: **una caída de Afeleia
no puede impedir desplegar** —sería convertir una caída en dos—. Lo que sí cambió, tras la
segunda ronda de review, es que hay **dos estados que ya no pasan en verde**, porque no son
caídas:

| Situación | Qué hace el prebuild | Por qué |
|---|---|---|
| La API no contesta, tarda, responde mal o responde de otro sitio | avisa y **construye** con el snapshot committeado | es exactamente para lo que existe el fallback |
| El catálogo llega **vacío** y es válido | lo escribe y **avisa** nombrando cuántos había | si el cliente despublicó todo, la tienda vacía es la verdad; el snapshot viejo publicaría inventario retirado |
| No queda **nada servible** (API caída *y* snapshot corrupto) | **falla el build** (salida 1) | Netlify despliega atómico: si el build falla, el deploy anterior sigue publicado **con sus productos**. Construir igual reemplazaba el sitio bueno por una tienda vacía |
| El snapshot es de **otro sitio** | **falla el build** (salida 1) | tercera ronda de review: un snapshot coherente y sellado con `sitio: "bodega-ajena"` construía 77 páginas y publicaba `/es/vinos/producto-ajeno`, en verde. Publicar el catálogo de otro cliente es peor que no desplegar |
| El sello **contradice** al snapshot, después de intentar reparar | **falla el build** (salida 1) | alguien tocó la última línea de defensa fuera del protocolo: no se sabe qué catálogo se estaría desplegando |
| El sello **falta** | **construye** y grita | el sello es un control de *procedencia*, no de servibilidad: el snapshot ya pasó el contrato y el dueño. Frenar acá convertiría una caída —o un archivo borrado— en un deploy imposible |
| La **configuración** es inválida (variable vacía, con espacios, a medias, URL que no es URL, URL con query/fragmento/credenciales) | **falla el build** (salida 1) | no es una caída: con esa configuración el sitio queda degradado *para siempre* y en verde |
| Faltan **las dos** variables en un build de despliegue (`CONTEXT`/`NETLIFY` presentes) | **falla el build** (salida 1) | además de dejar el sitio degradado para siempre, sin sitio configurado **ninguna de las cuatro capas puede comprobar de quién es el catálogo**: la puerta del tenant se apaga entera por la vía más fácil de dejar abierta. En local, sin contexto de deploy, sigue siendo válido: es el clon sin `.env.local` |

Las escotillas son `AFELEIA_PERMITIR_SIN_CATALOGO=1` (construye con la tienda vacía) y
`AFELEIA_PERMITIR_PAR_A_MEDIAS=1` (construye con el par que hay). Las dos dejan el motivo
escrito en el log: son decisiones operativas deliberadas, no defaults.

**El prebuild mira la misma configuración que `next build`.** `next build` carga `.env.local`
y `.env`; el prebuild corría antes, en otro proceso, y solo veía las variables del shell — así
que en una máquina con `.env.local` apuntando a otro slug el prebuild decía «sin API/SITIO» y
dejaba pasar, y el runtime, que sí lee el archivo, se encontraba con un snapshot que no era de
su sitio. Ahora carga los mismos archivos con el cargador de Next (`@next/env`). En Netlify no
cambia nada: ahí las variables son de entorno y no hay `.env*` en el repo. El generador
(`npm run catalogo:snapshot`) los carga también, y eso no es cosmética: el mensaje de error del
prebuild recomienda correrlo, y sin esa línea ese comando fallaba con «faltan datos de
conexión» en la máquina de cualquiera que tuviera su configuración en `.env.local` — la quinta
capa mirando otra cosa que las otras cuatro. Las banderas `--url` y `--sitio` siguen ganando.
⚠️ **Efecto local:**
si tu `.env.local` apunta a un slug distinto del que trae `data/catalogo-fallback.json`
—`afeleia-demo` contra `vina-casa-acosta`, por ejemplo— `npm run build` ahora **se detiene y lo
dice**, en vez de construir una tienda vacía en verde.

**La URL de la API es una BASE.** El endpoint lo compone `catalogEndpointFor` modificando
`pathname` con `URL`, y lo usan el runtime *y* el generador — antes cada uno lo pegaba con
texto, y una base con query (`…/functions/v1?token=x`) producía
`/functions/v1?token=x/catalogo-publico?sitio=…`: el path metido dentro del query, el sitio
degradado y el build en verde. Query, fragmento y credenciales se rechazan en el prebuild, con
el motivo escrito.

**El dueño del catálogo se comprueba en las cuatro capas** (`isOwnCatalog`, una sola función):
la respuesta viva, la respuesta que el generador acepta, el snapshot que el prebuild deja
desplegar y el snapshot que el runtime sirve. Estaba escrita dos veces y por eso faltaba en las
otras dos, que son justamente las que leen el **archivo** — el que se despliega.

**El par snapshot + sello.** Son dos archivos que describen una sola cosa y el sistema de
archivos no sabe reemplazar dos de una vez: matar el proceso entre los dos `rename` dejaba un
snapshot nuevo con un sello viejo —y el mensaje afirmaba que «el snapshot committeado quedó
intacto», que era falso—. La ventana no se puede cerrar; lo que se hace es que un par a medias
sea siempre **detectable y reparable**: respaldo a disco antes de tocar nada, verificación del
par contra el disco después de escribir, y el respaldo se retira recién cuando cierra. Si el
proceso muere en el medio, el respaldo queda y **el prebuild de la corrida siguiente repara
antes de que el build lea nada**. El protocolo vive en `scripts/catalogo-integridad.mjs`
(`estadoDelPar`, `respaldarPar`, `recuperarPar`, `confirmarPar`) y `data/*.bak` está ignorado.

Dos cosas más, de la tercera ronda:

- **Un solo escritor por checkout** (`conElParTomado`). El protocolo sobrevivía a que el
  proceso muriera, pero no a que hubiera **dos**: dos generadores intercalados dejaban el
  snapshot de uno con el sello del otro, *sin respaldos* —el segundo los retiraba al confirmar,
  porque para él todo había salido bien— y el build en verde. La secuencia entera (respaldar,
  escribir, sellar, verificar, confirmar) corre con un candado de archivo; el `fetch` queda
  afuera, para que una API lenta no bloquee al que quiere reparar. Quien no lo consigue **no
  refresca**, no se cuelga: un refresco que no sale es una molestia, un build colgado es un
  despliegue perdido.

  **La primera versión del candado tenía adentro el bug que venía a cerrar**, y lo encontró la
  revisión siguiente: `open(wx)` crea el archivo vacío y escribe el dueño después, así que había
  un instante en que el candado existía sin contenido; el que llegaba segundo lo leía vacío, no
  lo podía parsear, lo tomaba por abandonado y se lo robaba a un dueño vivo — dos escritores
  adentro. Las tres reglas que lo cierran, y que conviene no «simplificar»:

  1. el candado se **publica con `link()`**: cuando el nombre aparece, el dueño ya está escrito;
  2. un candado **ilegible no se roba por ilegible** — se juzga por la edad del archivo, porque
     un candado a medias puede ser alguien publicando el suyo ahora mismo;
  3. sacarlo **se verifica**: devolver «lo saqué» sin haberlo sacado convertía la espera en un
     bucle apretado —medido, un core al 100 % durante los 20 segundos— y dejaba el par
     bloqueado para siempre si el archivo no se podía borrar.

  El candado también se saca cuando su dueño ya no existe (`kill(pid, 0)`, con el pid validado
  porque en Linux `kill(0)` y `kill(-1)` son selectores de grupo) o cuando lleva más de un
  minuto abandonado: sin eso, un generador muerto con `SIGKILL` bloqueaba el par.

- **Una reparación fallida no consume el respaldo.** `restaurarPar` devolvía el error y el
  `.bak` se borraba igual, así que el único camino de vuelta se gastaba en el intento que
  falló. Ahora se confirma **solo** si la restauración cerró (`repararDesdeRespaldo`).

**Cuánto puede tardar el paso.** El techo del `spawnSync` del generador son 45 s, y **no es el
techo del paso**: se le suman las tres tomas de candado de este script (5 s cada una), así que
el techo real es ~60 s. El generador, a su vez, espera el candado 10 s como mucho, para que sus
15 s de `fetch` más la espera entren en los 45 s con los que el wrapper lo corta.

**Cuántas veces se le pregunta a una API caída.** Next cachea las respuestas pero no los
fallos, así que cada página y cada worker volvían a intentar: **53 intentos medidos** en un
build que sano hace **una sola consulta**. Con cien sitios conectados, una caída de Afeleia se
convertía en miles de intentos de sus propios clientes contra el servicio ya caído. Ahora el
fallo se recuerda por proceso y por la misma ventana del ISR (`createOutageMemo`), **y las
lecturas simultáneas comparten la consulta en vuelo** (`consultaEnCurso`, single-flight).

Las dos mitades hacen falta y la tercera ronda mostró por qué: recordar el *resultado* no
contiene una ráfaga, porque durante la ráfaga todavía no hay resultado — 30 rutas simultáneas
contra una API que tarda y corta abrían **30 conexiones**, todas leyendo la memoria antes de
que el primer fallo llegara a escribirla. Medido después del arreglo, con la misma API:
**6 conexiones en un build entero** (1 del prebuild + 5 de los 15 workers, 113 páginas), y
**1 conexión por ventana de 60 s** en `next start` con 30 rutas pedidas a la vez. La serie
completa es 53 → 22 → 6.

**Dónde paga cada mitad, dicho con precisión**, porque el número de `next start` puede leerse
de más: los workers del build son procesos largos que renderizan muchas rutas en paralelo, y
ahí el vuelo único es lo que corta la ráfaga. El runtime de producción es OpenNext sobre
funciones de Netlify, donde cada instancia atiende un request por vez: ahí el vuelo único
casi nunca dispara y lo que protege es la memoria de caída (y no hay deduplicación entre
instancias — eso sería un artefacto publicado por Afeleia, y es decisión de la etapa de la
«cañería instalable»). El otro mérito, que no se ve en el conteo de conexiones: sin vuelo
único, el lock por clave de `fetch` de Next serializa la ráfaga y el último render espera
*n × timeout*; con vuelo único espera **un** timeout.

El vencimiento de esa memoria usa un **reloj monotónico** (`performance.now()`): con
`Date.now()`, un salto del reloj hacia atrás —NTP, una VM que se despierta— estiraba la ventana
y dejaba al sitio sirviendo el snapshot después de que Afeleia había vuelto.

El HTML publica
`<meta name="afeleia-catalogo" content="api|snapshot" data-generado="…" data-sitio="…" data-productos="…">`.
Con origen y fecha se afirma **desde afuera, sin logs y sin acceso a la base**, «este sitio
lleva N días sirviendo una copia vieja»; con el sitio y la cantidad se detectan las dos fallas
que eso no alcanza a describir: un sitio sirviendo el catálogo de **otro cliente** y un sitio
que **se quedó sin productos**. Los cuatro datos salen de una sola lectura, para que el meta no
pueda contradecirse. Falta todavía el **monitor externo** que lea eso cada 5–10 minutos y
alerte: es un servicio aparte, no cabe en este repo, y está pendiente.

### Rebajas: precio anterior tachado y «−N %» (2026-10-03)

El catálogo v1 publica dos claves opcionales por producto, `precio_anterior` y
`descuento_porcentaje`, que viajan **las dos o ninguna**. La web las lee con `readSale`
(`lib/afeleia/contract.ts`) y las dibuja con `components/PrecioProducto.tsx` en los dos lugares
donde se ve el precio de un vino: la tarjeta de `/tienda` y la ficha `/vinos/<slug>`.

Reglas que conviene no «arreglar»:

1. **Hay rebaja solo si** vienen las dos claves, las dos son números, `precio_anterior` es mayor
   que `precio` y `descuento_porcentaje` es un entero de 1 a 99. Cualquier otra cosa —una sola
   clave, un texto, un 0, un 100— es «sin rebaja» y el precio se dibuja como siempre. Una rebaja
   mal formada **no invalida el catálogo**: es la misma asimetría que las definiciones.
2. **El porcentaje no se calcula acá.** Se muestra el que publica Afeleia.
3. **`precio` sigue siendo lo que se cobra.** El carrito, el paso al checkout y el JSON-LD leen
   solo `precio`; la rebaja no les llega.
4. **Sin las claves no se dibuja nada.** Por eso este cambio pudo salir antes de que Afeleia
   publicara la función.

Un cambio de precio hecho en el panel tarda en verse lo que dure la caché: la función guarda 60
segundos, más el CDN y los 60 segundos del sitio.

#### Regenerar el respaldo después de tocar una rebaja

Hay **dos copias** del respaldo y conviene no confundirlas:

- **La desplegada.** El prebuild la refresca contra la API en cada build de Netlify. O sea que
  el respaldo que sirve el sitio publicado es el catálogo **del momento del último deploy**.
- **La committeada** (`data/catalogo-fallback.json` y su sello
  `data/catalogo-fallback.integrity.json`). Es el piso: lo que se usa si el build no logra
  consultar la API, y lo que se ve en un clon local sin `.env.local`. Nadie la actualiza sola.

**Cuándo:** una vez después de que Afeleia publique la función con las dos claves, y **cada vez
que se ponga o se quite una rebaja**. Si no, el día que el sitio caiga al respaldo muestra
precios viejos. El caso que duele es el de una rebaja que se **quitó**: el respaldo sigue
mostrando el precio rebajado y el tachado, y el checkout cobra el precio normal. Al revés —una
rebaja nueva que el respaldo no conoce— el sitio muestra el precio de antes y se cobra menos.

**Cómo:**

```bash
# 1. Con .env.local apuntando a la API y al sitio reales (o con --url y --sitio):
npm run catalogo:snapshot

# 2. Mirar qué cambió. Con una rebaja puesta tienen que aparecer las dos claves:
git diff --stat data/
grep -c precio_anterior data/catalogo-fallback.json

# 3. El respaldo y su sello tienen que cerrar, y cada rebaja tiene que poder dibujarse:
npm test
```

Después se commitean **los dos archivos** de `data/` juntos y se mergea a `main`. Ese deploy de
producción refresca además la copia desplegada. El archivo no se edita a mano: el sello dejaría
de cerrar y el prebuild frena el deploy.

Si lo único que hace falta es refrescar la copia desplegada —se quitó una rebaja y no hay nada
que mergear— alcanza con un deploy nuevo desde Netlify (*Deploys → Trigger deploy*), que vuelve
a correr el prebuild. Cuesta los 15 créditos de cualquier deploy de producción y **no** actualiza
la copia committeada.

Para comprobar del lado de Afeleia que una rebaja viaja, el verificador de ese repo acepta
`--rebaja <slug>`.

### Correcciones de contenido de Damián (2026-10-12)

Cuatro pedidos de la viña, llegados por Juan Francisco el mismo día:

- **"Berá Rosa" → "Berá Rosé"** en la recepción del Tour Carmenere. Era un error de tipeo y
  estaba en los tres idiomas.
- **La bajada del Tour Berá** pasó de "Degustación premium y vino directo desde la barrica"
  a "Una experiencia más profunda, con vino directo desde la barrica". Ojo: esa bajada es
  también la meta descripción y la descripción del JSON-LD de la ficha (sólo el yoga trae
  una propia), así que cambió en los tres lugares.
- **Lo que incluye cada taller** (`includes` de pizzas, pastas y ñoquis). Hasta ese día los
  tres compartían la misma lista genérica; los ñoquis y las pastas decían "cocción en horno
  tradicional", copiado de las pizzas. Ahora cada uno tiene la suya: ocho, nueve y diez
  puntos. La frase "Durante la experiencia disfrutarás de:" ya existía como rótulo común.
- **Preguntas frecuentes en el hub de Vendimia** (Dv6b): diez, en `activities.vendimia.faq`,
  con el componente de las fichas y antes de la consulta.

**Una respuesta no se publicó como llegó.** La de "¿Cómo puedo reservar y pagar?" decía que,
publicada la fecha, se reserva "en esta página mediante el botón Reservar y pagar", con pago
en línea y correo de confirmación. El hub hoy no tiene precio, botón ni pago: tiene un
formulario para dejar los datos. **Desde el 2026-11-22 la vendimia se vende en línea** y la
pregunta volvió a ser "¿Cómo puedo reservar y pagar?", con la respuesta del flujo real.

El español de los cuatro es el texto de la viña. **Inglés y portugués son traducción
nuestra**, sin validar, como el resto.

### La píldora de secciones, abajo en celular (2026-10-12)

Pedido de Juan Francisco: "dejar la sub nav en la parte de abajo del celular para que no
estorbe donde va la vista", y "que quede lo menos ancha posible". Pegada bajo el navbar,
entre los dos se llevaban 150 px de los 812 de la pantalla, arriba, que es donde se lee.

- **En celular (`< md`) va fija abajo**, centrada, a 12 px del borde más la zona segura del
  teléfono (`env(safe-area-inset-bottom)`). **En escritorio sigue pegada bajo el navbar.**
  Es el mismo componente (`components/ActivitySectionNav.tsx`), así que vale para las
  catorce fichas y para la vendimia.
- **Se esconde sola** al pasar el formulario: mide el `div` que la contiene (de la
  introducción a la reserva) y deja de verse cuando ese bloque sale de la pantalla. Nace
  visible desde el servidor, así que sin JavaScript no queda escondida.
- **El carrito flotante sube** mientras la píldora está a la vista: los dos viven abajo y la
  píldora, centrada, quedaba debajo del círculo. La píldora marca `data-subnav-abajo` y
  `globals.css` mueve `[data-cart-fab]` con `body:has(…)`. No se usa un atributo en
  `<html>` porque React lo borra al re-renderizar el layout (trampa ya anotada abajo).
- **Más angosta en celular**: menos relleno entre rótulos. Mide 294 px en español, 302 en
  portugués y 256 en inglés, sobre 375.
- **El salto a una sección** (`scroll-mt`) en celular bajó a 24: ya no hay píldora arriba
  que esquivar. En escritorio sigue en 44.
- **La vendimia la estrena**: Detalle · Galería · Preguntas · Reserva, de Dv2 a Dv7. Y sus
  migas dejaron la foto: van bajo el hero, centradas, como en las fichas.

### El año en el título de la vendimia (2026-10-12)

Pedido de Juan Francisco, para que el hub aparezca cuando alguien busca la vendimia del año:
el título pasó de "Vendimia: corta, pisa y celebra" a **"Vive la Vendimia 2027 en el Valle
del Cachapoal"**, y la descripción nombra San Vicente de Tagua Tagua.

- **El año no está escrito en ninguna parte.** Va como `{year}` en los mensajes y lo pone la
  página con `anioDeTemporada(VENDIMIA_MONTHS)` (`lib/temporada.ts`): el de este año hasta
  que termina mayo, y el siguiente desde junio, mirado en hora de Chile. Un año escrito a
  mano queda viejo sin que nadie lo vea.
- **Se lee también en la página**, no sólo en Google: el dato de temporada de Dv2 dice
  "Abril · Mayo 2027". El título de un resultado que la página no respalda es justo lo que
  Google reescribe.
- **La página se regenera sola** (cada 60 segundos desde el 2026-12-29, como las que leen el
  catálogo). Sin eso seguiría diciendo el año viejo hasta el siguiente deploy.
- **Sigue sin publicar una fecha exacta**: el año de la temporada no es un día. Los tests
  del hub exigen que el bloque de mensajes no traiga ningún año escrito.
- Con la marca, el título mide 66 caracteres en español: Google corta cerca de los 60 y lo
  que se pierde es el final de "Viña Casa Acosta", no la frase.
- **Lo que más le falta a esta página no es el título**: las tres URL de vendimia del sitio
  antiguo (`/vendimia/`, `/events/vendimia-2/`, `/events/vendimia-abril/`) siguen
  redirigiendo a la portada. Ver `MIGRACION-CASAACOSTA.md`.

### La foto borrosa mientras carga (2026-10-12)

Pedido de Juan Francisco: "en celular, cuando pongo el sitio o cambio la página, donde va
la foto queda un gris feo". **Ese gris no era un color del sitio**: era el fondo blanco de
la página bajo el velo oscuro que lleva cada portada para que el texto se lea, durante lo
que tarda en bajar la foto (100 a 290 KB en celular; uno o dos segundos con datos móviles,
y otra vez en cada cambio de página).

- **Qué se ve ahora:** una miniatura muy chica de la misma foto, estirada hasta cubrir la
  portada. Viaja dentro del HTML como data URI, así que está desde el primer pintado sin
  pedir nada a la red; la foto real se pinta encima cuando termina de bajar.
- **Dónde:** las siete portadas en `<picture>` (inicio, historia, vinos, actividades,
  vendimia, contacto, staff), la capa de +18 y la portada de cada ficha de actividad.
- **Cómo, en las portadas:** `<FotoBorrosa />` (`components/FotoBorrosa.tsx`) justo **antes**
  del `<picture>` de la foto, con **las mismas clases** que la foto real menos su zoom de
  entrada — si el encuadre difiere, la imagen salta al enfocarse. Trae sus dos encuadres
  con el mismo corte de proporción (3:4) que la portada. No lleva `filter: blur`: el
  navegador ya suaviza una imagen estirada cincuenta veces, y el filtro sobre una portada
  a pantalla completa cuesta GPU.
- **Cómo, en las fichas de actividad:** `placeholder="blur"` + `blurDataURL` de
  `next/image`, que ahí sí se usa. Sin miniatura cae a `"empty"`: `blur` sin
  `blurDataURL` es un error de Next.
- **La capa de +18 es de cliente** y recibe sus dos miniaturas por props desde el layout.
  Importar `lib/fotoBorrosa.ts` en un componente de cliente mete el mapa entero en el
  JavaScript del navegador: sólo se usa desde el servidor.
- **Las miniaturas** salen de `npm run fotos:borrosas` (ver [`FOTOS.md`](FOTOS.md)): hay que
  correrlo al cambiar o sumar una foto de portada. El peso es de unos 300 bytes por página.
- **Lo que se descartó:** una pantalla de carga con logo (esconde el sitio hasta que todo
  baja y perjudica el LCP) y pintar el contenedor de un color oscuro (sigue siendo un bloque
  plano que salta a la foto).
- **No cubre** las fotos de más abajo en cada página (galerías, tarjetas): cargan diferidas
  y no fueron parte del pedido.

### Mercado Pago en una banda y el fondo neutro de las botellas (2026-10-12)

Dos pedidos de Juan Francisco al revisar la tienda publicada:

- **"Me da TOC cómo se ve el símbolo de Mercado Pago."** El logo iba pegado a la frase "Pago
  seguro con", a la altura del texto: la marca son dos renglones al lado de uno, y a 22 px
  quedaba chica y desalineada. Mandó de referencia una banda gris con el texto a un lado y
  el logo al otro, y así quedó (`BandaMercadoPago` en `components/CompraSegura.tsx`), en
  la tienda (F1) y en la tarjeta de compra de la ficha (Cd1). El logo se dibuja a 37 px de
  alto (30 en celular). **Se copió la forma, no el texto**: la referencia decía "hasta 6
  cuotas sin interés", que depende de la cuenta de Mercado Pago de la viña y nadie
  confirmó. El texto es "Compra en línea con **pago seguro**" (`securePaymentBanner`, con
  la negrita marcada en el mensaje) y la nota de siempre. `tests/vino-ficha.test.mjs` falla
  si alguien suma cuotas o intereses al texto sin sacar ese guard a propósito.
- **"¿Por qué se ven medio rosadas las tarjetas?"** Porque el fondo de las fotos de botella
  usaba las superficies M3 de la paleta (`#f6f3f2` → `#f0eded`), que llevan un punto de
  rojo y al lado del blanco puro se leen rosadas. Pasó a dos grises sin tinte
  (`--color-neutro-claro` `#f7f7f7` y `--color-neutro` `#efefef`) en la tienda, en
  `/vinos` y en la ficha.
- **"Yo creo que podríamos cambiar el color rosa de fondo."** Con los fondos ya grises, el
  rosado que quedaba era el de las **sombras**: todas las tarjetas del sitio flotaban sobre
  una sombra teñida de vino (`rgba(74,14,14,…)`), y una sombra de color sobre blanco deja un
  halo de ese color. Pasaron a `rgba(27,28,28,…)` —el `on-surface` de la paleta, de la misma
  luminosidad, así que pesan igual— **en todo el sitio**: 25 lugares, entre ellos
  `.ambient-shadow` y `.ambient-shadow-lg`, las tarjetas de tienda, ficha de vino y fichas
  de actividad, y la sombra bajo cada botella. **La regla que queda: una sombra vino sólo va
  bajo un elemento vino** (botones, `IconBadge`, la pastilla prendida de un filtro), donde
  se lee como reflejo del elemento. La cuida `tests/sombras-neutras.test.mjs`.

En local la banda no se ve: `.env.local` no define `NEXT_PUBLIC_AFELEIA_CHECKOUT_URL`. Para
revisarla se usó un `.env.development.local` con la URL de preview de `.env.example`.

### Medallas y puntajes (2026-10-12)

La viña mandó sus premios en la carpeta `Premios/` de la tanda "Fotos Taller Web": nueve
medallas distintas (Catador Oro 2020, 2021, 2022, 2023 y 2025 · Carmenère al Mundo Oro 2022 ·
La CAV 90, 91 y 93) repartidas en diez vinos. Sin premios: Estación Francia Tannat y los dos
Yaráy Guá.

- **En la tarjeta va una sola** —tienda (F2) y `/vinos` (C2)—, de 28 px, abajo a la derecha de
  la foto (nacieron de 56; Juan Francisco las pidió "a la mitad"). **La ficha (Cd1) las muestra todas** bajo «Premios y puntajes», cada una con su texto,
  y repite la de la tarjeta sobre el panel de la botella. Pedido de Juan Francisco: "una en la
  imagen principal y las otras en el detalle".
- **Todo sale de `data/medallas.ts`**: qué medallas existen y cuáles lleva cada vino, por
  `slug`. **El orden manda**: la primera de la lista es la de la tarjeta. Se ordenaron con las
  de oro primero, de la más reciente a la más antigua, y después los puntajes de mayor a menor.
- **No viene del panel**, y es deuda reconocida igual que el copy de las colecciones: Afeleia
  no tiene campo de premios. Sumar o quitar una medalla es un cambio de código. Si el panel
  renombra el `slug` de un vino, su medalla deja de verse sin que nada falle en producción;
  `tests/medallas.test.mjs` lo detecta contra el respaldo del catálogo.
- **Una medalla nueva** son cuatro pasos: el PNG en `_fuentes-fotos/medallas/<id>.png`, el id en
  la lista de `scripts/optimize-medallas.mjs`, `npm run fotos:medallas`, y la entrada en
  `data/medallas.ts`. El test falla si falta la imagen, si el id no está en el script o si
  una medalla queda sin vino.
- **Los textos** («Medalla de Oro», «{puntos} puntos», el título del bloque) están en
  `vinos.medallas` en los tres idiomas; el nombre del concurso es un nombre propio y no se
  traduce. La viña no mandó el año de los puntajes de La CAV: no se muestra.
- **La ficha marca lo que lista**: los mismos textos van como `award` en el `Product` del
  JSON-LD (`lib/wineJsonLd.ts`). Sin premios no se emite la propiedad.
- **Sin validar con la viña**: a qué cosecha corresponde cada premio. Las medallas se
  muestran por vino, no por añada, que es como llegaron.

### Deterioro conocido: las fotos del modo degradado

El snapshot reapunta cada foto a `public/vinos/<archivo>` **solo si ese archivo existe
committeado**; si no, conserva la URL de Storage y avisa. Los 13 vinos originales los sembró
el importador con nombres por slug (`bera.png`) y tienen su copia local. **Un producto creado
desde el panel no la tiene** —su foto se llama con un timestamp— así que en modo degradado
esa imagen se le pide al mismo host que se acaba de caer.

Medido el 2026-08-27: 13 de 14 productos con copia local; el único sin ella es el creado desde
el panel. No rompe la página —el resto se dibuja igual— pero **el número empeora solo** a
medida que el cliente cargue productos, y el aviso del generador se pierde en el log de un
build que nadie lee. Cerrarlo de verdad implicaría bajar las fotos al repo en cada snapshot,
que es un cambio más grande y con binarios de por medio.

### Topes conocidos

La API corta en **1000 productos** y **200 definiciones** por sitio, y registra un evento al
truncar. El sitio, por su lado, **carga el catálogo entero en cada render**: hoy son 18 KB con
14 productos (~1,2 KB por producto), o sea que el tope de la API proyecta ~1,15 MB por
respuesta. Para esta viña sobra; paginar exigiría subir el contrato a v2 y no es algo que este
repo pueda decidir solo.

---

## Lo que falta para producción

**Decisiones abiertas del cliente (2026-08-20):**

- El aviso de consumo moderado dejó de estar permanente en pantalla cuando se rehizo el pie
  (ver más arriba). Falta confirmar si vuelve a la línea de cierre.
- La foto de la capa de +18 usa un recorte vertical de 1125px de ancho, bajo el ideal de
  ≥1440 para un teléfono a DPR 3, porque sale del master horizontal. Se resuelve con una
  toma vertical propia, si llega.
- `/tienda` es la última página con encabezado de sólo texto. `/contacto` estrenó hero el
  2026-08-21 con la foto de la mesa larga de noche (`actividades/eventos.jpg`), que **ya se
  usa como card de Eventos en A4 y D4**: es su tercera aparición y sale de que no hay
  original suelto para esta página. El master mide 2000px, así que el candidato de
  escritorio llega a 1920 y el recorte vertical a 750 — bajo el ideal para un teléfono a
  DPR 3. Con una toma propia (o el original del letrero de entrada, que sería el motivo más
  fiel para esta página) se agrega a `_fuentes-fotos/` y se regenera con
  `npm run foto:heros`, sin tocar la página.

**Infraestructura de SEO:**
- ~~No hay `app/sitemap.ts` ni `app/robots.ts`~~ → hechos. El sitemap emite 69 URLs
  (23 rutas × 3 locales) con el set completo de hreflang + `x-default`, y sale de `data/`,
  así que agregar un vino o un tour lo incluye solo. Va **sin `lastmod`** a propósito: no
  existe fecha real de modificación y estampar la hora del build entrena a Google a ignorar
  el campo. Cuando el catálogo traiga `updated_at` desde Afeleia, se agrega.
- ~~`metadataBase` y `SITE_URL` apuntan al dominio de preview de Vercel~~ → resuelto:
  ambos leen `lib/siteUrl.ts`. **Falta definir `NEXT_PUBLIC_SITE_URL =
  https://vinacasaacosta.cl` en Netlify y redeployar** — sin eso los canonical siguen
  saliendo con el dominio `*.netlify.app`.
- ~~Canonical roto en todo el sitio~~ → resuelto. Las 78 páginas declaraban **la home**
  como su canónica (solo `/actividades` estaba bien): `alternates` vivía en el layout y se
  hereda entero, así que toda ruta que no lo redeclarara heredaba el de la portada. Google
  lo lee como "indexá una sola página". Ahora cada ruta lo declara con `alternatesFor()`
  de `lib/alternates.ts` y el layout ya **no** lo trae — si una ruta nueva se olvida, queda
  sin canonical (Google se auto-canonicaliza) en vez de apuntar mal.
- ~~`/tienda` no tiene metadata: es `"use client"`~~ → tiene su `layout.tsx` con el
  canonical. **Sigue faltando la clave `metadata.tienda`** en `messages/*.json`: hasta que
  exista, hereda el title y la description genéricos del sitio. Es copy y necesita
  validación del cliente, por eso no se inventó.
- Las fichas de vino y tour ya emiten su propio Open Graph (antes compartir un vino por
  WhatsApp mostraba el título y la foto genéricos del sitio). Ojo: `tour-ombu` y
  `tour-bera` todavía usan fotos de Unsplash como `og:image`.
- ~~JSON-LD solo en `/vinos` (`ItemList`)~~ → las cinco páginas principales (inicio,
  historia, vinos, actividades, contacto) emiten un `@graph` con la viña como
  `["Winery","LocalBusiness"]` — NAP, horario, coordenadas y `sameAs` — más el tipo de
  página que corresponde (`WebSite`, `AboutPage`, `CollectionPage`, `ContactPage`). Los
  tours de `/actividades` van como `Product` + `Offer` con precio, porque el precio se ve
  en la grilla. Todo en `lib/siteJsonLd.ts`.
  - Las **coordenadas** salen del propio listado de Google del negocio (el link del
    footer resuelve a `@-34.465133,-71.009675`), no de un geocode adivinado.
  - **Sin `aggregateRating`**: no hay reseñas propias publicadas y copiar las de Google
    sería marcado falso. **Con `availability: InStock`** en las ofertas de tours: el campo
    describe la oferta —el tour se vende hoy, con su precio a la vista—, no el cupo de una
    fecha ni el mínimo de personas. Sin precio no hay oferta, y tampoco `availability`.
  - **Sin `BreadcrumbList`**, y es a propósito: no existe un breadcrumb visible en
    ninguna página. Google pide que el schema refleje un rastro que el usuario ve. Si se
    agrega esa UI, el schema se suma en una línea.
  - **Sin `SearchAction`** en `WebSite`: el sitio no tiene buscador.
- Falta todavía `Product` + `offers` en la **ficha individual** de cada vino. Los precios
  ya son reales, así que es la pieza con más retorno comercial que queda pendiente.
- ~~Dos helpers para escapar el JSON-LD~~ → unificado al mergear `main`. Quedó
  `serializeJsonLd()` de `lib/jsonLd.ts`, y **el único emisor sancionado es
  `<JsonLd data={...} />`** (`components/JsonLd.tsx`). El `jsonLdHtml()` que traía la rama
  de SEO se borró y sus cinco bloques pasaron por el componente. No volver a escribir
  `application/ld+json` a mano: `tests/json-ld-source.test.mjs` falla si aparece en
  cualquier archivo que no sea `JsonLd.tsx`.
- ~~Deriva de NAP entre el footer y `/contacto`~~ → resuelto: el footer dice "O'Higgins" y
  trae el horario vigente en los tres idiomas, igual que `/contacto` y que el
  `OpeningHoursSpecification` del schema. **Horario vigente desde el 2026-08-19:**
  lunes a viernes de 08:00 a 16:30, sábados de 08:00 a 12:00 y de 13:00 a 17:00 (el
  sábado se confirma por teléfono). Se fue la excepción del jueves. El sábado va en
  **dos** bloques de schema y no en uno corrido de 08:00 a 17:00: el corte de mediodía
  existe, y declararlo seguido promete una hora en que no hay nadie.
- ~~`app/[locale]/vinos/page.tsx` pide `quality={84}`~~ → ya no: la página no declara
  `quality` en ninguna imagen y el build del 2026-08-20 no emite el warning. La lista de
  `next.config.ts` sigue siendo `[65, 70, 75, 85, 95]`.

**Catálogo:** los 13 precios reales llegaron el 2026-08-03 y están aplicados en el repo
(`data/wines.ts` y `data/catalogo-fallback.json`), pero **falta cargarlos en el panel de
Afeleia**: desde el M3 el precio sale de `producto.precio` de la API
(`lib/afeleia/catalog.ts`), así que mientras la API responda el visitante sigue viendo los
precios inventados de la demo. Ojo con el orden al hacerlo: el respaldo de hoy está editado
a mano y `npm run catalogo:snapshot` lo sobrescribe con lo que diga el panel. La lista y su
mapeo a cada producto están en
[`../CONTENT_BRIEF.md`](../CONTENT_BRIEF.md#2-texto-de-cada-vino).

**Tienda — compra mínima:** desde el 2026-08-17 el pedido no se puede cerrar con menos de
**6 botellas**, sumando todo el carrito (seis etiquetas distintas cumplen). El número es
`MIN_BOTTLES` en `lib/cart.ts` — está ahí, y no en el cajón, porque es una regla del
negocio y cualquier superficie que la anuncie tiene que leer el mismo valor. Las líneas
agotadas no cuentan, igual que no suman al total estimado. **Pendiente:** hoy la regla
sólo se descubre al abrir el carrito; falta anunciarla en la tienda y en la ficha de cada
vino (una cadena nueva en tres idiomas) para que nadie llegue al cierre con la sorpresa.

**El consentimiento cubre dos documentos desde el 2026-08-21.** La casilla decía "He leído y
acepto la Política de Privacidad" y ahora dice **"Acepto los términos y condiciones y estoy
de acuerdo con las políticas de privacidad"**, con los dos PDF enlazados (`TERMINOS_PDF` y
`PRIVACIDAD_PDF` en `lib/legal.ts`). El envío pasó a llevar **dos** campos de versión
—`terminos` y `privacidad`—, para que el registro diga qué política y qué términos se
aceptaron. El texto en inglés y portugués es traducción de trabajo, como
el resto del copy EN/PT: falta validación humana.

**Legal (actualizado 2026-08-18):** el footer enlaza **tres documentos**, todos en
`public/documentos/` y **sólo en español**: `politica-de-privacidad.pdf` (v1.1),
`politica-de-cookies.pdf` (v1.2) y `terminos-y-condiciones.pdf` (v1.0), los tres con
vigencia 16-08-2026. El mapa `documentosLegales` de `Footer.tsx` es la única fuente: un
idioma sin archivo propio deja su etiqueta como texto, y `tests/legal-docs-source.test.mjs`
falla si un enlace apunta a un PDF que no está en `public/` — el modo de falla real, porque
un renombre no se ve en pantalla y devuelve un 404 donde debía estar la política.

Tres cosas que los documentos afirman y el sitio todavía no hace, anotadas para no
descubrirlas en una fiscalización:

- La política de cookies describe el **flujo de pago con Checkout Pro de Mercado Pago**
  (cookie de "pedido en curso" incluida) como configuración vigente. Hoy el carrito deriva
  a WhatsApp y no existe ese flujo.
- Declara una **cookie propia de idioma**. next-intl lleva el locale en la URL
  (`localePrefix: "always"`) y el sitio no escribe esa cookie.
- Su tabla de tecnologías es una **lista cerrada** (idioma · pedido · carrito · Mercado
  Pago). Cualquier cosa nueva que se guarde en el navegador —la marca del gate de +18, por
  ejemplo— pide una fila más en una v1.3.

El aviso de consumo moderado **sí existe** en los tres idiomas: es `ageGate.legal` ("Bebe con
moderación · Prohibida la venta de alcohol a menores de 18 años · Ley N° 19.925"), al pie de la
tarjeta de +18, y la tienda repite el suyo en `tienda.disclaimer`. Vivía además en el pie como
`footer.disclaimer`, que **se quitó el 2026-08-19** junto con el rework del pie: hoy el aviso no
está permanente en pantalla, y quien ya confirmó su edad no lo vuelve a ver en 30 días.
**Pendiente de confirmar con el cliente** si vuelve a la línea de cierre del pie.

**Verificación de edad (+18) desde el 2026-08-18** — `components/AgeGate.tsx`, montada en el
layout, sobre todas las páginas y recordada 30 días en `localStorage`. Lo que hay que saber
antes de tocarla:

- **Es una capa encima del HTML servido, no un reemplazo.** El contenido de las 112 páginas
  sigue completo en el DOM y no existe ninguna ruta `/edad`. Si alguien la convierte en un
  redirect o en un `display:none` sobre `<main>`, el sitio deja de ser indexable.
- **Quién decide que se vea.** El servidor no sabe si este visitante ya confirmó, así que la
  capa se sirve siempre y arranca oculta por CSS; un script inline del layout marca
  `<html data-age-gate="pendiente">` antes del primer pintado cuando no hay confirmación
  vigente. Montarla al hidratar mostraría la página entera primero, y ocultarla al hidratar
  la haría parpadear a quien ya confirmó.
- **El componente lee ese atributo con `useSyncExternalStore`**, no con un `setState` en un
  efecto: el dato vive fuera de React y el render del servidor tiene que decir "pendiente"
  para que el marcado exista. La regla `react-hooks/set-state-in-effect` rechaza lo otro.
- **Sin JavaScript no aparece**, a propósito: sus botones lo necesitan y mostrarla dejaría el
  sitio bloqueado sin salida.
- **Es una foto a sangre, no una tarjeta (2026-08-20).** Pasó por las dos formas el mismo
  día: la tarjeta dejaba la foto como miniatura de 320px y ponía tres líneas de texto al
  lado, y al comparar con Montes y Viña Santa Cruz —donde la foto es la pantalla— se vio
  que sobraba texto y faltaba imagen. Hoy la capa es la foto de los racimos con hojas
  moradas (`public/images/edad/uvas-*`, entra por `npm run foto:heros`), con el mismo
  `<picture>` de dirección de arte que los heros, dos velos medidos para que la foto se
  siga viendo, y encima sólo el logo, el idioma, la pregunta y dos botones. **Se eliminó
  `ageGate.body`** —el párrafo que explicaba la ley— en los tres bundles: lo dice la línea
  legal en una frase.
- **El selector de idioma vive dentro de la capa desde el 2026-08-20.** La pregunta llega
  antes que el sitio, así que el selector del navbar todavía no se puede tocar: quien entraba
  por `/en` tenía que confirmar su edad en español. Usa la variante `gate` de
  `LanguageSwitcher` —la `mobile` son tres botones también, pero pintados para el panel oscuro
  del menú— y el foco inicial apunta a `[data-age-gate-principal]`, para que el teclado
  empiece contestando la pregunta y no eligiendo idioma.

**Consentimiento de privacidad en los formularios**, misma fecha: `components/PrivacyConsent.tsx`
es una casilla `required` —no un botón deshabilitado, que no explica qué falta— y viaja como
campo `privacidad` con la **edición aceptada** (`PRIVACIDAD_VERSION` de `lib/legal.ts`, hoy
"v1.1 (16-08-2026)"), para que el registro diga qué se aceptó y no sólo que se aceptó. En
`en` y `pt` enlaza el PDF en español y la etiqueta lo advierte: es lo contrario de la regla
del footer, y la diferencia es que ahí se *ofrece* un documento y acá se *pide aceptarlo*.

Que los dos formularios sigan mandando `terminos` y `privacidad`, y montando la casilla, lo
cuida `tests/formularios-afeleia.test.mjs`.

Historia previa:

**Legal:** Términos y Condiciones **sí existe** desde el 2026-08-17:
`public/documentos/terminos-y-condiciones.pdf` (v1.0, vigencia 16-08-2026), enlazado desde
el footer **sólo en español** — en `/en` y `/pt` la etiqueta sigue siendo texto, porque
enlazar un documento que el visitante no puede leer promete algo que no se cumple; el mapa
de idiomas está en `Footer.tsx`. El nombre del archivo es estable a propósito: una v1.1 lo
reemplaza sin tocar el enlace. **Pendiente:** el propio documento dice que esta edición es
"para publicación y adaptación web", y un PDF enlazado desde el pie es ilegible para Google
y para los buscadores de IA — falta la página `/terminos` con el texto, y lo mismo vale hoy
para privacidad y cookies. **Mapa de Sitio** sigue sin existir (texto sin enlace, a
propósito). La **verificación de edad** tampoco existe todavía: es lo que falta para cerrar
la Ley 19.925, que el aviso del footer ya cubre en su otra mitad.

**Medición:** cero analítica instalada.

**Assets:** las botellas de `public/vinos/` son 500×500 y se ven blandas en la ficha, salvo
**Lajau Betúm Yú y Estación Francia Tannat**, reemplazadas el 2026-08-17 por masters HD de
1000×1000 que pesan lo mismo que las viejas (84 y 96 KB). Sus fuentes sí están en el disco
(`_fuentes-fotos/`, fuera del repo) y las procesa `npm run fotos:botellas`: recorta la
transparencia, escala por la botella real y la centra en un cuadrado con el 94% del alto,
que es la proporción medida sobre las botellas ya publicadas. Para las once restantes
alcanza con poner su fuente en esa carpeta y sumar dos líneas a la lista del script. Los
originales de las fotos ya optimizadas **no están en el disco** (los tiene el cliente en su
respaldo en la nube): hasta que se repongan no se puede regenerar nada salvo el hero de la
home, cuyo master de desktop sí está versionado. Los `.webp` están todos versionados, así
que el sitio funciona. Qué archivo espera cada script está en [`FOTOS.md`](FOTOS.md).

**i18n:** el copy EN/PT lo tradujo un agente y **nunca lo validó una persona**. Lo agregado
el 2026-08-17 entra en la misma deuda, con una distinción útil para quien revise: los puntos
nuevos de las tarjetas de tour son **recortes** de oraciones ya traducidas en el mismo
archivo (`includes` → "Copa de bienvenida Berá Rosé"), mientras que las tres líneas de
degustación (`3 wines: reserva and blend`, `Degustação de toda a coleção`…), el aviso de
grupo bajo el mínimo y el de compra mínima son **redacción nueva**. Ese segundo grupo es el
que hay que leer con ojo.

---

## Trampas técnicas ya pagadas (no repetirlas)

- **El navbar decide su color con una lista de rutas escrita a mano.** `hasDarkHero` en
  `components/Navbar.tsx` enumera las páginas que abren con foto a sangre; sobre ellas el
  header va transparente con texto claro. Staff estrenó hero el 2026-08-20 y no se agregó a
  la lista: quedó texto oscuro sobre una foto oscura, invisible hasta que el scroll volvía
  opaco el header. **Cuando una página estrena o pierde su hero full-bleed, esa lista se
  toca en el mismo commit.**
- **El texto de los heros va centrado en el alto de la pantalla, así que la longitud de la
  bajada mueve el título.** Una bajada de una línea deja el bloque 32px más corto que una de
  dos, y el título 16px más abajo — se nota al cambiar de página. Staff reserva la segunda
  línea (`minHeight: "3.2em"`) para calzar con Historia y Vinos. Si alguna de esas dos pasa
  a una sola línea, el desalineado vuelve al revés; la solución de fondo es anclar el texto
  por arriba en los tres, y está pendiente.
- **`npx prettier` no es seguro en este repo**: no hay configuración, así que corre a 80
  columnas y el código está escrito a ~100. Formatear un archivo al pasar reescribe decenas
  de líneas ajenas al cambio. Se formatea a mano.

- **Caché de imágenes**: si se reemplaza una foto manteniendo el nombre, el navegador y el
  optimizador de Next siguen sirviendo la vieja. Convención: sufijo `-vN` en el archivo
  (ver el encabezado de `scripts/optimize-fotos.mjs`).
  - **Las botellas son la excepción y hay que saberlo antes de desplegar.** No pueden
    versionar el nombre: el catálogo apunta a `/vinos/<slug>.png` y esa ruta llega por la
    red desde el panel de Afeleia, así que renombrar acá deja la ficha sin foto en
    producción. Las dos reemplazadas el 2026-08-17 (Betúm Yú y Estación Francia Tannat)
    **necesitan purgado de caché en Netlify** en el primer deploy que las lleve.
- **Un color nuevo en `@theme` no aparece hasta reiniciar el dev server.** Agregar un
  `--color-*` a `app/globals.css` y usar su utilidad (`bg-*`) en un componente compila sin
  error, la clase queda en el DOM y el elemento sale **transparente**: Turbopack no rehace
  el CSS de Tailwind ante un cambio de `@theme`, así que ni la variable ni la utilidad
  existen en la hoja servida. No es un error de nombre ni de sintaxis — se diagnostica
  pidiendo el `.css` del build y buscando el token ahí. Se arregla reiniciando
  `npm run dev`. Editar un color que ya existe sí se recarga solo; el que no aparece es el
  token nuevo. Verificado el 2026-08-19.
  **Y a veces ni reiniciando** (2026-10-12, visto dos veces el mismo día): cuando
  `globals.css` lo escribe un script junto con varios `.tsx`, el dev server puede quedarse
  sirviendo la hoja anterior. La primera vez faltaban dos tokens nuevos de `@theme` y
  siguieron faltando después de reiniciar (la caché de Turbopack vive en disco, en
  `.next/dev/cache`); la segunda, `.ambient-shadow` siguió saliendo con el color viejo
  diez minutos después de cambiado. Las dos se arreglaron **volviendo a guardar
  `globals.css`** con cualquier cambio de contenido. Se diagnostica igual que arriba:
  pidiendo el `.css` servido y buscando ahí el valor. No afecta a `next build`.
- **Un atributo puesto a mano en `<html>` no es estado durable: React lo borra al
  re-renderizar el layout.** Cambiar de idioma con `router.replace` vuelve a pintar
  `<html lang>` y se lleva por delante el `data-age-gate="pendiente"` que había dejado el
  script inline — y el script no vuelve a correr, porque la navegación es del cliente. Medido
  el 2026-08-20 al poner el selector de idioma dentro de la capa de +18: la capa desaparecía y
  el sitio quedaba entero a la vista con `localStorage` vacío, o sea un bypass silencioso de
  la verificación de edad. `AgeGate` repone el atributo en un efecto mientras la capa deba
  verse, y `hayQuePreguntar()` dejó de creerle sólo a él: relee `localStorage`, que es el dato
  duro. `tests/age-gate-source.test.mjs` cuida las dos mitades.
- **Tailwind v4 gira con la propiedad `rotate`, no con `transform`**: `rotate-180` compila
  a `rotate: 180deg`. Al depurar, `getComputedStyle(el).transform` dice `"none"` aunque el
  icono esté dado vuelta — cuesta una hora dar por rota una utilidad que funciona. Medir
  `.rotate`. (Y no medir nunca durante el recambio de CSS del HMR: recargar y medir en frío.)
- **Tailwind v4 descarta la opacidad sobre `currentColor`**: `bg-current/15` compila a
  `background-color: currentColor`, sin el 15%. Para tintes que heredan color, usar tokens
  explícitos por estado.
- **RSC**: no se pueden pasar funciones de un server component a uno cliente. Las etiquetas
  del carrusel de colecciones se pasan como array de strings ya traducidos.
- **Un botón con el texto largo deja la página con scroll horizontal en celular.** `Button`
  lleva `whitespace-nowrap`: si el texto no cabe en la columna (327 px en un celular de
  375), no se parte, empuja el ancho de la página entera. Pasó en la vendimia el 2026-10-12
  con "Inscríbete, ven a vivir la vendimia en Casa Acosta" (478 px): la página medía 502.
  **Salida: la prop `multiline`** (`components/ui/buttonClasses.ts`), que deja partir el
  texto y limita el botón al ancho de su contenedor. Ojo con los otros idiomas: el texto en
  portugués suele ser más largo que el español. Se mide con
  `document.documentElement.scrollWidth > clientWidth` a 375 px.
- **`npm run build` borra `.next`** y deja zombi al dev server (EBUSY / 500 en rutas). Bajar
  el dev, buildear, y recién ahí volver a levantarlo.
- **SVG**: `fill="none"` y `stroke` van como **atributos del `<path>`**, no solo en CSS. Un
  error de compilación que dejó el CSS sin cargar rellenó de negro toda la curva del
  timeline de Historia.
- **Headers en Netlify**: los `[[headers]]` de `netlify.toml` solo llegan a los archivos
  estáticos. Las páginas las sirve el handler de Next y se los saltan — verificado con
  `curl -I` en producción. Los headers que deban valer para el HTML van en la función
  `headers()` de `next.config.ts`.
- **La CSP puede tumbar una sección sin romper nada.** El mapa de `/contacto` estuvo caído
  con el iframe perfecto: la CSP de `next.config.ts` llevaba `frame-src 'none'` y el
  navegador bloqueaba el marco, dejando a la vista el esqueleto de `MapEmbed`. No falla el
  build, no falla ningún test de render y la única señal es una línea en la consola del
  visitante (`Framing 'https://maps.google.com/' violates …`). Dos detalles al arreglarlo:
  la directiva se evalúa **también en cada redirección** —el embed salta a `google.com` y
  después a `www.google.com`, así que van los tres orígenes—, y el `frame-src` es sólo del
  documento que embebe: lo que el iframe cargue adentro lo rige la CSP de Google, no ésta.
  `tests/map-embed-source.test.mjs` falla si el origen del embed sale de la lista.
- Al iterar CSS conviene hard refresh (Ctrl+Shift+R).

---

## Deploy

El hosting se movió **de Vercel a Netlify** (2026-08-01) por dos razones: el plan Hobby de
Vercel prohíbe el uso comercial —y este sitio va a vender— y el proyecto de Vercel estaba
conectado a un repo distinto (`web-casa-acosta`) del que recibía los push
(`vina-casa-acosta`), así que el push nunca disparó deploy.

En Netlify el proyecto queda conectado al repo correcto: push a `main` → producción, push a
otra rama → deploy preview gratis. El adaptador de Next (OpenNext) lo instala Netlify solo;
la config está en `netlify.toml` y la URL pública sale del entorno (`lib/siteUrl.ts`).

**Lo que hay que saber del plan Free:** 300 créditos al mes, límite duro. Cada deploy de
producción son 15; el ancho de banda, 20 por GB; los previews, cero. Si se agotan, el sitio
queda en `Site not available` hasta el ciclo siguiente. Conviene mergear a `main` por tandas.

Guía completa —crear el proyecto, dominio propio, apagar Vercel, troubleshooting— en
[`DEPLOY-NETLIFY.md`](DEPLOY-NETLIFY.md).

---

## Proyecto hermano: el panel interno de pedidos

En `vina-casa-acosta/app/` (repositorio **distinto**, no se toca desde acá) vive la app
interna de logística de la viña: Express + Supabase + Resend, con dos frontends React
(vendedores y empaquetadores). Modela pedidos con estados `pendiente → en_preparacion →
listo → entregado`, retiro o despacho, código de retiro y bloqueo transaccional para que dos
empaquetadores no tomen el mismo pedido.

**Importa para la fase de pagos**: cuando la tienda web cobre de verdad, el pedido debería
entrar en ese sistema, no en uno nuevo. Su tabla `pedidos` ya cubre casi todo lo que
necesita una venta web; le faltan campos de pago (el ID del pago del proveedor, con índice
único, es lo que evita que un reintento de webhook duplique el pedido) y un origen para
distinguir la venta web de la de un vendedor.

---

## Documentos relacionados

- [`DEPLOY-NETLIFY.md`](DEPLOY-NETLIFY.md) — la migración a Netlify paso a paso y el deploy
  del día a día.
- [`NOMENCLATURA.md`](NOMENCLATURA.md) — el contrato de IDs de sección (A5, C2f, Dd6…).
  Se actualiza **antes** de tocar el código.
- [`reglas-frontend-nextjs.md`](reglas-frontend-nextjs.md) — reglas de semántica,
  accesibilidad, SEO y rendimiento que aplican a todo componente nuevo.
- [`../CONTENT_BRIEF.md`](../CONTENT_BRIEF.md) — brief de contenido.
- [`superpowers/plans/`](superpowers/plans/) y [`superpowers/specs/`](superpowers/specs/) —
  diseños y planes de sesiones anteriores.

Las bitácoras de sesión (`SESION-*.md`) y los briefs para el cliente viven en `web/`, fuera
del repositorio, porque contienen decisiones y material internos y **este repo es público**.
