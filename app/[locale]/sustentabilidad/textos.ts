import { createTranslator } from "next-intl";
import type { AppLocale } from "@/i18n/routing";

const diccionarios = {
  es: () => import("@/messages/sustentabilidad/es.json"),
  en: () => import("@/messages/sustentabilidad/en.json"),
  pt: () => import("@/messages/sustentabilidad/pt.json"),
} satisfies Record<AppLocale, () => Promise<{ default: typeof import("@/messages/sustentabilidad/es.json") }>>;

export async function textosSustentabilidad(locale: AppLocale) {
  const { default: messages } = await diccionarios[locale]();
  return createTranslator({ locale, messages });
}

export type Textos = Awaited<ReturnType<typeof textosSustentabilidad>>;
