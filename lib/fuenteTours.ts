import { Bodoni_Moda, Mona_Sans, Pinyon_Script } from "next/font/google";

/**
 * Las letras de los tours: las mismas de los correos de la reserva. Mona Sans en toda la página;
 * Pinyon Script y Bodoni Moda solo en la entrada, así que no se precargan.
 *
 * Como en `lib/fuenteFicha.ts`, va en cada bloque de primer nivel y no en un envoltorio: el Navbar busca
 * la portada como `main > section`.
 */
const mona = Mona_Sans({ variable: "--font-mona", subsets: ["latin"], display: "swap" });
const pinyon = Pinyon_Script({
  variable: "--font-pinyon",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  preload: false,
});
const bodoni = Bodoni_Moda({
  variable: "--font-bodoni",
  subsets: ["latin"],
  weight: "500",
  display: "swap",
  preload: false,
});

export const FUENTE_TOURS = `${mona.variable} ${pinyon.variable} ${bodoni.variable} font-body [--font-body:var(--font-mona)]`;
