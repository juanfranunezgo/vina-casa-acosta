import Reveal from "@/components/Reveal";
import ShowMore from "@/components/ShowMore";
import type { AppLocale } from "@/i18n/routing";
import {
  ARBOLES_ID,
  fechaSustentabilidad,
  formatosSustentabilidad,
  nombreEspecie,
  plantaciones,
  resumenPlantaciones,
} from "@/data/sustentabilidad";
import FotoLugar from "./FotoLugar";
import type { Textos } from "./textos";
import styles from "./sustentabilidad.module.css";

export default function ArbolesNativos({ locale, t }: { locale: AppLocale; t: Textos }) {
  const resumen = resumenPlantaciones(plantaciones);
  const numeros = new Intl.NumberFormat(formatosSustentabilidad[locale]);
  const historial = [...plantaciones].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const primera = historial.findLast(({ tipo }) => tipo === "plantacion");

  return (
    <section
      id={ARBOLES_ID}
      aria-labelledby="arboles-titulo"
      tabIndex={-1}
      className="scroll-mt-24 px-margin-mobile py-section-gap md:scroll-mt-44 md:px-margin-desktop"
    >
      <div className="mx-auto max-w-(--container-max)">
        <Reveal className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="mb-3 font-body text-label-sm uppercase tracking-widest text-wine-accent">{t("trees.tag")}</p>
            <h2 id="arboles-titulo" className="font-display text-headline-h1-mobile leading-tight text-primary md:text-headline-h1">
              {t("trees.title")}
            </h2>
            <p className="mt-5 font-display text-xl leading-relaxed text-on-surface md:text-2xl">{t("trees.landscape")}</p>
            {primera && (
              <p className="mt-5 font-body text-body-md leading-relaxed text-on-surface-variant md:text-body-lg">
                {t("trees.start", { year: primera.fecha.slice(0, 4), count: numeros.format(primera.cantidad) })}
              </p>
            )}
            <p className="mt-3 font-body text-body-md leading-relaxed text-on-surface-variant md:text-body-lg">{t("trees.habitat")}</p>
            <p className="mt-3 font-body text-body-md leading-relaxed text-on-surface-variant">{t("trees.follow")}</p>
          </div>
          <div className="lg:col-span-6">
            <FotoLugar lugar="quillayes" alt={t("trees.photoAlt")} sizes="(max-width: 1024px) 100vw, 50vw" />
          </div>
        </Reveal>

        <div className="mt-14 grid items-start gap-x-16 gap-y-8 md:mt-20 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="border-t border-outline-variant pt-4">
            {primera && <p className={styles.metricLabel}>{t("trees.indicator", { year: primera.fecha.slice(0, 4) })}</p>}
            <p className={`mt-2 ${styles.metricValue}`}>{numeros.format(resumen.total)}</p>
            <p className="mt-3 max-w-[40ch] font-body text-sm leading-relaxed text-on-surface-variant">{t("trees.scope")}</p>
          </div>
          <div>
            <h3 className="font-display text-xl text-primary md:text-2xl">{t("trees.speciesTitle")}</h3>
            <ul role="list" className={`mt-4 ${styles.ledger}`}>
              {resumen.especies.map(({ nombre, cientifico, cantidad }) => (
                <li key={cientifico} className={styles.row}>
                  <span className={styles.rowTitle}>
                    {nombre[locale]}
                    <i className={styles.latin}>{cientifico}</i>
                  </span>
                  <span className={styles.rowValue}>{numeros.format(cantidad)}</span>
                </li>
              ))}
              <li className={`${styles.row} ${styles.total}`}>
                <span className={styles.rowTitle}>{t("trees.total")}</span>
                <span className={styles.rowValue}>{numeros.format(resumen.total)}</span>
              </li>
            </ul>
          </div>
        </div>

        <ShowMore id="historial-de-plantaciones" label={t("trees.records")} regionLabel={t("trees.records")}>
          <ul role="list" className="mx-auto mt-10 max-w-3xl">
            {historial.map(({ id, fecha, especie, cantidad, tipo, fotos = 0, evolucion, supervivientes }) => (
              <li key={id} className="grid grid-cols-[auto_1fr] gap-5 border-t border-outline-variant py-5 font-body text-body-md text-on-surface-variant">
                <time dateTime={fecha} className="pt-1 font-semibold text-wine-accent">{fechaSustentabilidad(fecha, locale)}</time>
                <div>
                  <h3 className="font-display text-xl text-primary">{nombreEspecie(especie, locale)}</h3>
                  <p className="mt-1">{t(tipo === "plantacion" ? "trees.record" : "trees.replacement", { count: cantidad })}</p>
                  {supervivientes !== undefined && <p>{t("trees.survivors", { count: supervivientes })}</p>}
                  {evolucion && <p className="mt-2">{evolucion[locale]}</p>}
                  {fotos > 0 && (
                    <ul role="list" className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {Array.from({ length: fotos }, (_, i) => (
                        <li key={i}>
                          <FotoLugar
                            lugar={`${id}-${i + 1}`}
                            alt={t("trees.recordPhotoAlt", { species: nombreEspecie(especie, locale), number: i + 1 })}
                            sizes="(max-width: 640px) 100vw, 320px"
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </ShowMore>
      </div>
    </section>
  );
}
