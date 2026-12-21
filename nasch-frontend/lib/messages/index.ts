import { bn } from "./bn";
import { en } from "./en";
import type { Locale } from "../i18n";
import type { Messages } from "./en";

const all: Record<Locale, Messages> = { bn, en };
export const getMessages = (locale: Locale): Messages => all[locale];
export type { Messages };
