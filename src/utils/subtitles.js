// ── Subtitles for the user's own files ───────────────────────────────────────

export const SUBTITLE_LANGUAGES = [
  { code: "fr", label: "Français" },
  { code: "en", label: "English" },
  { code: "mg", label: "Malagasy" },
  { code: "de", label: "Deutsch" },
  { code: "es", label: "Español" },
  { code: "it", label: "Italiano" },
  { code: "pt", label: "Português" },
  { code: "nl", label: "Nederlands" },
  { code: "pl", label: "Polski" },
  { code: "ru", label: "Русский" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
  { code: "zh", label: "中文" },
  { code: "ar", label: "العربية" },
  { code: "tr", label: "Türkçe" },
  { code: "sv", label: "Svenska" },
  { code: "da", label: "Dansk" },
  { code: "cs", label: "Čeština" },
  { code: "hu", label: "Magyar" },
];

const ALIASES = {
  fre: "fr", fra: "fr", french: "fr", vff: "fr", vf: "fr", vostfr: "fr",
  eng: "en", english: "en", ger: "de", deu: "de", german: "de",
  spa: "es", spanish: "es", ita: "it", italian: "it", por: "pt",
  dut: "nl", nld: "nl", pol: "pl", rus: "ru", jpn: "ja", kor: "ko",
  chi: "zh", zho: "zh", ara: "ar", tur: "tr", swe: "sv", dan: "da",
  cze: "cs", ces: "cs", hun: "hu", mlg: "mg",
};

export const isSubtitleName = (name) => /\.(srt|vtt)$/i.test(name);

/** "Film.2020.fr.srt" → "fr" (null when the name says nothing) */
export function langFromName(name) {
  const parts = name.toLowerCase().replace(/\.(srt|vtt)$/, "").split(/[.\s_-]+/);
  const known = new Set(SUBTITLE_LANGUAGES.map((l) => l.code));
  for (const p of parts.slice(1).reverse()) {
    if (known.has(p)) return p;
    if (ALIASES[p]) return ALIASES[p];
  }
  return null;
}

/** Browsers only read WebVTT, so SubRip is converted. */
export function toVtt(text) {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (/^WEBVTT/.test(clean)) return clean;
  return (
    "WEBVTT\n\n" +
    clean
      .replace(
        /(\d{1,2}:\d{2}:\d{2}),(\d{1,3})/g,
        (_, t, ms) => `${t.padStart(8, "0")}.${ms.padEnd(3, "0")}`,
      )
      .replace(/<\/?font[^>]*>/gi, "")
      .replace(/\{\\[^}]*\}/g, "")
  );
}

/** Decode UTF-8, or Windows-1252 for old files that are not valid UTF-8. */
export function decodeText(buffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

const labelOf = (lang) => SUBTITLE_LANGUAGES.find((l) => l.code === lang)?.label;

/**
 * A file of the user, or { url, lang } on a site → { url, label, lang } ready
 * for a <track>. Revoke url when done.
 */
export async function loadSubtitle(file) {
  if (!file.arrayBuffer) {
    const res = await fetch(file.url);
    const text = res.ok ? toVtt(await res.text()) : "";
    // An error of the site also comes as text
    if (!text.includes("-->")) throw new Error("no subtitles");
    return {
      url: URL.createObjectURL(new Blob([text], { type: "text/vtt" })),
      lang: file.lang,
      label: labelOf(file.lang) || file.lang,
    };
  }
  const vtt = toVtt(decodeText(await file.arrayBuffer()));
  const lang = langFromName(file.name);
  return {
    url: URL.createObjectURL(new Blob([vtt], { type: "text/vtt" })),
    lang: lang || "und",
    label: labelOf(lang) || file.name,
  };
}
