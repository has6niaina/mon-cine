// Guess what a video file is from its name:
//   "Metropolis.1927.1080p.mp4"      → { title: "Metropolis", year: 1927 }
//   "Ma.Serie.S01E03.Le.Titre.mkv"   → { title: "Ma Serie", season: 1, episode: 3 }

const VIDEO_EXT = /\.(mp4|m4v|webm|mkv|mov|ogv|avi|mpg|mpeg|ts)$/i;
export const isVideoName = (name) => VIDEO_EXT.test(name) && !name.startsWith("._");

const NOISE =
  /\b(2160p|1080p|720p|480p|4k|uhd|hdr|bluray|blu-ray|brrip|bdrip|webrip|web-dl|web|dvdrip|dvd|x264|x265|h264|h265|hevc|aac|ac3|multi|truefrench|french|vostfr|vff|vf|remux|10bit)\b.*$/i;

const tidy = (s) =>
  s
    .replace(/[._]+/g, " ")
    .replace(/[[(]\s*[\])]?/g, " ")
    .replace(/[\])]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s-]+|[\s-]+$/g, "");

export function parseVideoName(fileName) {
  const base = fileName.replace(VIDEO_EXT, "");
  const ep =
    base.match(/^(.*?)[\s._-]*s(\d{1,2})[\s._-]*e(\d{1,3})/i) ||
    base.match(/^(.*?)[\s._-]+(\d{1,2})x(\d{2,3})\b/i);
  if (ep) {
    const y = ep[1].match(/^(.+?)[\s._([-]+((?:19|20)\d\d)[\s._)\]-]*$/);
    return {
      title: tidy(y ? y[1] : ep[1]) || tidy(base),
      year: y ? Number(y[2]) : null,
      season: Number(ep[2]),
      episode: Number(ep[3]),
    };
  }
  // The last plausible year that is not the very first word ("2012" is a film)
  const years = [...base.matchAll(/(?:^|[\s._([-])((?:18|19|20)\d\d)(?=$|[\s._)\]-])/g)];
  const y = years.filter((m) => m.index > 0).pop();
  const name = y ? base.slice(0, y.index) : base.replace(/[._]+/g, " ").replace(NOISE, "");
  return {
    title: tidy(name) || tidy(base),
    year: y ? Number(y[1]) : null,
    season: null,
    episode: null,
  };
}

export const normaliseTitle = (t) =>
  (t || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
