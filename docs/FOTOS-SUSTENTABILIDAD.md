# Fotos de /sustentabilidad

Cada foto de la página es un "lugar" con nombre. Mientras no exista el archivo, la
página muestra una caja gris con la descripción de la foto. Para llenarla: subir la
foto a `public/images/sustentabilidad/` con el nombre de la tabla (`.webp` o `.jpg`,
horizontal, mínimo 1600 px de ancho). No hay que tocar código.

| Archivo | Qué foto va |
|---|---|
| `vidrio-entrega` | Los contenedores, la recolección o el equipo haciendo una entrega de vidrio. |
| `punto-megaahorro` | El contenedor de vidrio en el supermercado Megaahorro (Rastrojos). |
| `punto-jr` | El contenedor de vidrio en el supermercado JR. |
| `punto-dehesa` | El contenedor de vidrio en la Villa La Dehesa. |
| `quillayes` | La plantación de quillayes o los árboles ya plantados en la viña. |
| `quillay-2025-1`, `quillay-2025-2` | Fotos de la plantación de 2025, dentro de "Ver nuestras plantaciones". |

Para una plantación nueva, en `data/sustentabilidad.ts` se agrega el registro con su
`id` y la cantidad de fotos (`fotos: 3`): los lugares se buscan como `<id>-1`, `<id>-2`…
