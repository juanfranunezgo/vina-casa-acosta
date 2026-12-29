import Image from "next/image";
import type { TourSlug } from "@/data/tours";
import s from "./tours.module.css";

type Props = {
  slug: TourSlug;
  /** En la entrada va el ombú en tinta negra; sobre lo oscuro, el claro. Los otros dos sirven para ambos. */
  tinta?: boolean;
  /** Cuánto mide en pantalla, para que `next/image` no mande de más. */
  sizes: string;
  /** Solo el de la portada: es parte de lo primero que se ve. */
  prioridad?: boolean;
};

/**
 * El dibujo de la etiqueta de cada tour: el ombú, el ñandú del Berá y el letrero «Estación Francia» con
 * su queltehue. Es decorativo: el nombre del tour va siempre escrito al lado.
 */
export default function TourDibujo({ slug, tinta = false, sizes, prioridad = false }: Props) {
  const comun = { sizes, preload: prioridad, loading: prioridad ? undefined : "lazy" } as const;
  if (slug === "carmenere") {
    return (
      <div className={s.cruz}>
        <Image {...comun} alt="" src="/images/tours/queltehue.webp" width={234} height={420} sizes="130px" className={s.ave} />
        <Image {...comun} alt="" src="/images/tours/carmenere.webp" width={1227} height={1000} className={s.letrero} />
        <span className={s.poste} />
      </div>
    );
  }
  if (slug === "bera") {
    return <Image {...comun} alt="" src="/images/tours/bera.webp" width={635} height={1300} />;
  }
  return tinta ? (
    <Image {...comun} alt="" src="/images/tours/ombu-tinta.webp" width={444} height={520} />
  ) : (
    <Image {...comun} alt="" src="/images/tours/ombu-claro.webp" width={939} height={1100} />
  );
}
