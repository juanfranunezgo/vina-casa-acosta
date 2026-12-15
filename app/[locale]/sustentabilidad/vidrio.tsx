import { ArrowDown, ArrowDownToLine, ArrowUpRight } from "lucide-react";
import Reveal from "@/components/Reveal";
import Button from "@/components/ui/Button";
import type { AppLocale } from "@/i18n/routing";
import {
  CERTIFICADOS_ID,
  entregas,
  fechaSustentabilidad,
  formatosSustentabilidad,
  puntos,
  resumenVidrio,
  VERALLIA_RECICLAJE_URL,
  VIDRIO_ID,
} from "@/data/sustentabilidad";
import FotoLugar from "./FotoLugar";
import type { Textos } from "./textos";
import styles from "./sustentabilidad.module.css";

export default function ReciclajeVidrio({ locale, t }: { locale: AppLocale; t: Textos }) {
  const registro = resumenVidrio(entregas);
  const numeros = new Intl.NumberFormat(formatosSustentabilidad[locale]);
  const toneladas = new Intl.NumberFormat(formatosSustentabilidad[locale], {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const primera = registro.entregas[0];
  const ultima = registro.entregas.at(-1);
  const peso = (kilos: number) => t("glass.kilos", { kilos: numeros.format(kilos) });

  return (
    <>
      <section
        id={VIDRIO_ID}
        aria-labelledby="vidrio-titulo"
        tabIndex={-1}
        className="scroll-mt-24 px-margin-mobile pb-section-gap pt-12 md:scroll-mt-44 md:px-margin-desktop md:pt-16"
      >
        <div className="mx-auto max-w-(--container-max)">
          <Reveal className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <FotoLugar
                lugar="vidrio-entrega"
                alt={t("glass.photoAlt")}
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
            </div>
            <div className="lg:col-span-6">
              <p className="mb-3 font-body text-label-sm uppercase tracking-widest text-wine-accent">{t("glass.tag")}</p>
              <h2 id="vidrio-titulo" className="font-display text-headline-h1-mobile leading-tight text-primary md:text-headline-h1">
                {t("glass.title")}
              </h2>
              <p className="mt-5 font-body text-body-md leading-relaxed text-on-surface-variant md:text-body-lg">
                {t("glass.intro")}
              </p>
              <p className="mt-4 font-body text-body-md leading-relaxed text-on-surface-variant">{t("glass.process")}</p>
            </div>
          </Reveal>

          <dl className="mt-12 grid grid-cols-1 gap-x-12 gap-y-6 sm:grid-cols-3 md:mt-20">
            <div className="border-t border-outline-variant pt-4">
              <dt className={styles.metricLabel}>{t("glass.indicators.kilos.label")}</dt>
              <dd className="mt-2">
                <Button
                  href={`#${CERTIFICADOS_ID}`}
                  variant="link"
                  multiline
                  className={styles.metricLink}
                  aria-label={`${peso(registro.kilos)} · ${t("glass.goToCertificates")}`}
                  iconRight={<ArrowDown className="size-4" />}
                >
                  <span className={styles.metricValue}>{peso(registro.kilos)}</span>
                </Button>
                <p className="mt-2 max-w-[40ch] font-body text-sm leading-relaxed text-on-surface-variant">
                  {t("glass.indicators.kilos.note")}
                </p>
              </dd>
            </div>
            <div className="border-t border-outline-variant pt-4">
              <dt className={styles.metricLabel}>{t("glass.indicators.savings.label")}</dt>
              <dd className="mt-2">
                <span className={styles.metricValue}>{t("glass.tons", { tons: toneladas.format(registro.materiasPrimas) })}</span>
                <p className="mt-2 max-w-[40ch] font-body text-sm leading-relaxed text-on-surface-variant">
                  {t("glass.indicators.savings.note")}
                </p>
              </dd>
            </div>
            <div className="border-t border-outline-variant pt-4">
              <dt className={styles.metricLabel}>{t("glass.indicators.points.label", { count: puntos.length })}</dt>
              <dd className="mt-2">
                <span className={styles.metricValue}>{numeros.format(puntos.length)}</span>
                <p className="mt-2 max-w-[40ch] font-body text-sm leading-relaxed text-on-surface-variant">
                  {t("glass.indicators.points.note")}
                </p>
              </dd>
            </div>
          </dl>
          <div className="mt-6 max-w-[72ch] space-y-2 font-body text-sm leading-relaxed text-on-surface-variant">
            {primera && ultima && (
              <p>{t("glass.period", {
                first: fechaSustentabilidad(primera.fecha, locale, false),
                last: fechaSustentabilidad(ultima.fecha, locale, false),
              })}</p>
            )}
            <p>
              {t("glass.method")}{" "}
              <a href={VERALLIA_RECICLAJE_URL} className="font-medium text-wine-accent underline underline-offset-4">
                {t("glass.source")}
              </a>.
            </p>
          </div>

          <Reveal className="mt-16 border-t border-outline-variant pt-10 md:mt-24">
            <div className="max-w-2xl">
              <h3 className="font-display text-headline-h1-mobile text-primary md:text-headline-h1">{t("glass.locationsTitle")}</h3>
              <p className="mt-4 font-body text-body-md leading-relaxed text-on-surface-variant md:text-body-lg">
                {t("glass.locationsIntro")}
              </p>
            </div>
            <ul role="list" className="mt-10 grid gap-x-10 gap-y-10 md:grid-cols-3">
              {puntos.map(({ id, mapa, materiales }) => {
                const name = t(`glass.locations.${id}.name`);
                return (
                  <li key={id}>
                    <FotoLugar
                      lugar={`punto-${id}`}
                      alt={t("glass.containerAlt", { place: name })}
                      sizes="(max-width: 768px) 100vw, 33vw"
                    />
                    <h4 className="mt-4 font-display text-xl text-primary">{name}</h4>
                    <p className="mt-1 font-body text-body-md text-on-surface-variant">{t(`glass.locations.${id}.note`)}</p>
                    {materiales && <p className="mt-1 font-body text-body-md text-on-surface-variant">{materiales[locale]}</p>}
                    {mapa && <Button href={mapa} variant="link" multiline>{t("glass.map", { place: name })}</Button>}
                  </li>
                );
              })}
            </ul>
          </Reveal>
        </div>
      </section>

      <section
        id={CERTIFICADOS_ID}
        aria-labelledby="certificados-titulo"
        tabIndex={-1}
        className="scroll-mt-24 bg-surface-container-low px-margin-mobile py-section-gap md:scroll-mt-44 md:px-margin-desktop"
      >
        <div className="mx-auto grid max-w-(--container-max) gap-x-16 gap-y-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h3 id="certificados-titulo" className="font-display text-headline-h1-mobile text-primary md:text-headline-h1">
              {t("glass.recordsTitle")}
            </h3>
            <p className="mt-4 font-body text-body-md leading-relaxed text-on-surface-variant">{t("glass.recordsIntro")}</p>
          </div>
          <div className="lg:col-span-8">
            <ul role="list" aria-label={t("glass.recordsCaption")} className={styles.ledger}>
              {registro.entregas.map(({ fecha, kilos, certificado }) => {
                const pdf = `/documentos/sustentabilidad/certificado-${certificado}.pdf`;
                return (
                  <li key={certificado} className={`${styles.row} ${styles.certificates}`}>
                    <time dateTime={fecha} className={styles.rowTitle}>{fechaSustentabilidad(fecha, locale)}</time>
                    <span className={styles.rowValue}>{peso(kilos)}</span>
                    <span className={styles.rowExtra}>
                      <a
                        href={pdf}
                        target="_blank"
                        rel="noopener"
                        className={styles.rowLink}
                        aria-label={t("glass.view", { number: certificado })}
                      >
                        {t("glass.certificate", { number: certificado })}
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </a>
                      <a
                        href={pdf}
                        download
                        className={styles.rowLink}
                        aria-label={t("glass.download", { number: certificado })}
                      >
                        {t("glass.downloadShort")}
                        <ArrowDownToLine className="size-3.5" aria-hidden="true" />
                      </a>
                    </span>
                  </li>
                );
              })}
              <li className={`${styles.row} ${styles.certificates} ${styles.total}`}>
                <span className={styles.rowTitle}>{t("glass.total")}</span>
                <span className={styles.rowValue}>{peso(registro.kilos)}</span>
              </li>
            </ul>
            <p className="mt-6 max-w-[72ch] font-body text-sm leading-relaxed text-on-surface-variant">{t("glass.joint")}</p>
            <p className="mt-4 max-w-[72ch] font-body text-body-md leading-relaxed text-on-surface">{t("glass.thanks")}</p>
          </div>
        </div>
      </section>
    </>
  );
}
