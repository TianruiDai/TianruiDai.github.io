"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Language } from "@/data/profile";

const LanguageContext = createContext<{
  language: Language;
  changeLanguage: (value: Language) => void;
} | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("zh");

  useEffect(() => {
    try {
      if (localStorage.getItem("language") === "en") setLanguage("en");
    } catch {
      // Language switching also works without storage.
    }
  }, []);

  function changeLanguage(value: Language) {
    setLanguage(value);
    try {
      localStorage.setItem("language", value);
    } catch {
      // Only remember the selection for this page.
    }
  }

  useEffect(() => {
    document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, changeLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const locale = useContext(LanguageContext);
  if (!locale) throw new Error("LanguageProvider is missing");
  return locale;
}
