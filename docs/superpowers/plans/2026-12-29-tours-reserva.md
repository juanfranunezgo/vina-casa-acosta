# Tours: páginas nuevas con reserva por hora

Diseño aprobado por Juan Francisco el 2026-12-29: la dirección A de la maqueta (la escena negra con el dibujo
en grande, la entrada que se escribe sola y la reserva en cuatro pasos).

## Qué cambia para quien visita

- `/actividades/tours/ombu`, `/bera` y `/carmenere` pasan al diseño nuevo, en los tres idiomas. Las
  direcciones no cambian y los enlaces `#reserva` siguen funcionando.
- En cada tour se eligen personas, día y hora, se dejan los datos y se pasa al pago.
- Si la agenda no está o algo falla, la página se ve completa y ofrece WhatsApp.
- El formulario de solicitud de hoy sale de los tres tours. Las demás actividades lo siguen usando.
- Talleres, experiencias, Vendimia y el resto del sitio quedan igual.

**Opcional: portada de los tres tours** en `/actividades/tours`, que hoy redirige a Actividades. Si va, el
menú, el pie, las migas y el mapa del sitio apuntan ahí. Recomendada: suma poco trabajo y es la página que se
puede compartir cuando alguien todavía no elige.

## Decisiones

1. **Precio, mínimo, máximo, fechas y horas salen de Afeleia.** Se borran de `data/activities.ts` el precio y
   el mínimo de los tres tours. El servidor pide `GET /agenda` al generar la página y la renueva cada
   60 segundos, como el catálogo de vinos; el navegador la vuelve a pedir al abrir. Con eso el precio sigue en
   el HTML, en los datos para Google, en el índice de Actividades y en `llms.txt`. Sin agenda no se muestra
   precio, y Google recibe un servicio sin oferta, como ya pasa con las experiencias.
2. **La agenda es el interruptor.** Sin servicios activos en Afeleia, WhatsApp. Cuando en el panel se marca «A
   la venta», el selector aparece al abrir o recargar la página, sin otro deploy.
3. **Los servicios se cargan en Afeleia como `ombu`, `bera` y `carmenere`,** las mismas palabras de la
   dirección. No se pueden cambiar después.
4. **Las reglas de los campos son copia de `apps/checkout/src/lib/agenda-input.ts`** de Afeleia, porque varios
   rechazos del checkout no se pueden leer desde el navegador. Un test fija cada límite.
5. **Nada de datos de quien reserva** en la dirección, en el almacenamiento del navegador, en la analítica ni
   en el mensaje de WhatsApp: ese lleva solo tour, día, hora y personas.
6. **Ruta propia para los tours** (`app/[locale]/actividades/tours/[slug]`). La ficha general ya tiene 991
   líneas, y así las letras nuevas se cargan solo en los tours.

## Pasos

1. **Lógica, con sus pruebas primero.** `lib/agenda.ts`: leer la agenda e ignorar lo que no conoce, calendario,
   total orientativo, validación, cuerpo del envío, cada error y el mensaje de respaldo. Reutiliza
   `lib/checkout.ts` y `enlaceLegal`.
2. **Dibujos y fotos** livianos, con su script (`npm run fotos:tours`). Meta: menos de 200 KB para lo que se ve
   al abrir en celular.
3. **La página:** escena, recorrido, vinos, datos prácticos, fotos, otros tours y cierre. Textos en `es`, `en`
   y `pt`.
4. **La reserva:** pasos, calendario con teclado, entrada, barra en celular y estados (cargando, sin horas,
   hora tomada, sin agenda, falla).
5. **Google e índice:** título, descripción, migas, JSON-LD, sitemap, `llms.txt` y el índice de Actividades.
6. **Portada**, si se aprueba.
7. **Revisión:** tests, lint, tipos y build por la cola del PC; capturas de 320 a 1440 px; teclado, lector de
   pantalla, contraste y «reducir movimiento»; velocidad en celular.
8. **Prueba contra `rada`** con un proxy local: pedir horas, reservar hasta llegar al checkout sin pagar, y el
   respaldo con el checkout apagado. Como mucho dos reservas, con datos inventados.
9. **`docs/HANDOFF.md` y `docs/NOMENCLATURA.md`** al día, y el PR hacia `main` con el preview. No se fusiona.

## Lo que el preview no puede mostrar

El checkout no acepta los previews de Netlify ni `localhost`, así que ahí la página se ve en su versión de
WhatsApp. El selector va en capturas y en la prueba local.

## Cómo se sabe que está bien

- Los tests fallan si alguien escribe un precio, una hora o un mínimo de un tour en el código o en los textos.
- Una hora tomada mientras se llenan los datos se avisa, se pide otra y no se borra nada.
- `404`, `429`, `503`, respuesta que no es JSON, lista vacía y sin red terminan en WhatsApp o en su aviso, nunca
  en un selector a medias.
- Con `precio_menor` en `null` se pregunta solo «Personas», y `menores` no se envía.
- La página no salta mientras carga la agenda.
