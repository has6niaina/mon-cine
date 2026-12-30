import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { APP_NAME } from "./config";
import { storage, STORAGE_KEYS } from "./utils/storage";
import en from "./locales/en.json";
import fr from "./locales/fr.json";

// To add a language: create src/locales/<code>.json and add it here twice.
// The label is shown in its own language and is intentionally not translated.
export const UI_LANGUAGES = [
  { value: "fr", label: "Français" },
  { value: "en", label: "English" },
];

const SUPPORTED = UI_LANGUAGES.map((l) => l.value);

/** Resolve the stored preference ("system" or a language code) to a supported code. */
export function resolveLanguage(pref) {
  if (!pref) return "en";
  const wanted =
    pref === "system"
      ? (navigator.language || "en").split("-")[0].toLowerCase()
      : pref;
  return SUPPORTED.includes(wanted) ? wanted : "en";
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fr: { translation: fr } },
  lng: resolveLanguage(storage.get(STORAGE_KEYS.UI_LANG)),
  fallbackLng: "en",
  returnEmptyString: false, // untranslated (empty) strings fall back to English
  interpolation: {
    escapeValue: false, // React already escapes
    defaultVariables: { app: APP_NAME },
  },
});

// Keep <html lang> in sync (helps spellcheck, hyphenation, screen readers)
document.documentElement.lang = i18n.language;
i18n.on("languageChanged", (lng) => {
  document.documentElement.lang = lng;
});

export default i18n;
