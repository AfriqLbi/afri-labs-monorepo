import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import fr from "./fr.json";
import yo from "./yo.json";
import ig from "./ig.json";
import ru from "./ru.json";

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    fr: { translation: fr },
    yo: { translation: yo },
    ig: { translation: ig },
    ru: { translation: ru },
  },
  lng: (() => {
    try {
      return localStorage.getItem("labi_lang") ?? "en";
    } catch {
      return "en";
    }
  })(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

// Persist language choice
i18n.on("languageChanged", (lng) => {
  try {
    localStorage.setItem("labi_lang", lng);
  } catch {
    // ignore
  }
});

export default i18n;
