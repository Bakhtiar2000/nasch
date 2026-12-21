"use client";

import { createContext, useContext } from "react";
import type { Locale } from "@/lib/i18n";
import type { Messages } from "@/lib/messages";

const Ctx = createContext<{ locale: Locale; t: Messages } | null>(null);

export function LocaleProvider({
  locale,
  messages,
  children,
}: {
  locale: Locale;
  messages: Messages;
  children: React.ReactNode;
}) {
  return (
    <Ctx.Provider value={{ locale, t: messages }}>{children}</Ctx.Provider>
  );
}

export function useLocale() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLocale outside LocaleProvider");
  return v;
}
