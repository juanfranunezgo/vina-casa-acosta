import Image from "next/image";
import { ImageIcon } from "lucide-react";
import { rutaFoto } from "@/lib/fotosSustentabilidad";

type Props = {
  /** Nombre del lugar de la foto = nombre del archivo, sin extensión. */
  lugar: string;
  /** Qué muestra la foto. Es el alt de la foto y, sin foto, el texto del marco. */
  alt: string;
  sizes: string;
  className?: string;
};

/**
 * Foto con su marco. Con el archivo en `public/images/sustentabilidad/` se ve la
 * foto; sin él, una caja gris con la descripción, como una imagen que no cargó.
 * Los nombres de archivo están en `docs/FOTOS-SUSTENTABILIDAD.md`.
 */
export default function FotoLugar({ lugar, alt, sizes, className = "aspect-[4/3]" }: Props) {
  const src = rutaFoto(lugar);

  if (src) {
    return (
      <figure className={`relative overflow-hidden rounded-xl ambient-shadow ${className}`}>
        <Image src={src} alt={alt} fill loading="lazy" sizes={sizes} className="object-cover" />
      </figure>
    );
  }

  return (
    <figure
      role="img"
      aria-label={alt}
      data-foto-pendiente={lugar}
      className={`relative flex items-end overflow-hidden rounded-xl bg-surface-container ${className}`}
    >
      <ImageIcon aria-hidden="true" className="absolute left-4 top-4 size-5 text-outline" />
      <p aria-hidden="true" className="max-w-[36ch] p-4 font-body text-sm italic leading-snug text-on-surface-variant">
        {alt}
      </p>
    </figure>
  );
}
