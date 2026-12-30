// ── Films in English first ───────────────────────────────────────────────────
// The app can be used in French, but its films, copies and trailers are looked
// for in English. These helpers read the many ways a language is written.

const ENGLISH = /^(en|eng|english)\b(?! ?sub)/;
// "Silent", "no speech", several languages: nothing against the film
const NEUTRAL = /^(zxx|und|mul|mis|none|n\/a|silent|no\b|multiple)/;

/** 0 = English, 1 = not said, or silent, 2 = another language or a dubbed copy */
export function languageRank(language) {
  const names = [].concat(language ?? []).map((l) => String(l).trim().toLowerCase()).filter(Boolean);
  if (names.some((l) => /\bdub/.test(l))) return 2;
  if (names.some((l) => ENGLISH.test(l))) return 0;
  if (!names.length || names.every((l) => NEUTRAL.test(l))) return 1;
  // "Russian with English subtitles": it can be followed
  if (names.some((l) => /\benglish\b/.test(l))) return 1;
  return 2;
}

const isEnglishTrack = (track) =>
  ENGLISH.test(String(track.language || "").toLowerCase()) ||
  (/^(|und)$/i.test(track.language || "") && /\b(english|anglais|vo)\b/i.test(track.label || ""));
// The director's voice over the film is not the film
const isExtra = (track) =>
  /comment|descri/i.test(track.label || "") || /commentary|description/i.test(track.kind || "");

/** Index of the English sound among [{ language, label, kind }], -1 if none. */
export function englishTrack(tracks) {
  const list = Array.from(tracks || []);
  const main = list.findIndex((t) => isEnglishTrack(t) && !isExtra(t));
  return main >= 0 ? main : list.findIndex(isEnglishTrack);
}

/** Can this browser change the sound of a file? Safari can, most others not. */
export const canPickAudio = () =>
  typeof HTMLMediaElement !== "undefined" && "audioTracks" in HTMLMediaElement.prototype;

/** Turn on the English sound of a video that has several. */
export function turnOnEnglishAudio(video) {
  const tracks = video?.audioTracks;
  if (!tracks || tracks.length < 2) return false;
  const wanted = englishTrack(tracks);
  if (wanted < 0) return false;
  // Never a moment without any sound: the new one first
  tracks[wanted].enabled = true;
  for (let i = 0; i < tracks.length; i++) if (i !== wanted) tracks[i].enabled = false;
  return true;
}
