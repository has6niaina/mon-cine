// ── Downloading the free films ───────────────────────────────────────────────
// Only for the two sites whose films may be copied: Wikimedia Commons (public
// domain, and the open films of the Blender Foundation) and the public-domain
// films of the Internet Archive. The list shows the files that really exist on
// the site, with the type, the picture size and the weight the site gives.
import { useEffect, useState } from "react";
import { archiveCorsUrl, archiveFileUrl, BASE } from "./archive";

const COMMONS_API = "https://commons.wikimedia.org/w/api.php";

export const FORMATS = {
  mp4: "MP4",
  m4v: "MP4",
  webm: "WebM",
  ogv: "Ogg",
  ogg: "Ogg",
  mov: "MOV",
  mkv: "MKV",
  avi: "AVI",
  mpg: "MPEG",
  mpeg: "MPEG",
};
const extOf = (name) => (/\.([a-z0-9]+)$/i.exec(name || "")?.[1] || "").toLowerCase();
/** Formats every current browser and most players open. */
export const isEasyFormat = (format) => format === "MP4" || format === "WebM";

const safeName = (text) => text.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();

/** Picture sizes are named after their height, as everywhere else. */
export function qualityOf({ width, height }) {
  if (!height) return null;
  // A wide film cut to 1920×804 is still "1080p"
  const steps = [2160, 1440, 1080, 720, 480, 360, 240, 144];
  const lines = Math.max(height, Math.round(((width || 0) * 9) / 16));
  return `${steps.find((s) => lines >= s * 0.92) || height}p`;
}

const byQuality = (a, b) => (b.height || 0) - (a.height || 0) || (b.size || 0) - (a.size || 0);

/** The answer of the Commons API → the files offered for download. */
export function commonsFiles(json, film) {
  const info = json?.query?.pages?.[0]?.videoinfo?.[0];
  if (!info) return [];
  const list = (info.derivatives || [])
    .filter((d) => {
      const ext = extOf(d.src?.split("?")[0]);
      // Streaming playlists are not films, and that .mov copy has no sound
      return ["webm", "mp4", "ogv"].includes(ext) && !/mpeg4\.mov/.test(d.src);
    })
    .map((d) => ({
      id: d.src,
      source: "commons",
      url: d.src,
      format: FORMATS[extOf(d.src.split("?")[0])],
      width: Number(d.width) || null,
      height: Number(d.height) || null,
      original: !d.transcodekey,
      size: !d.transcodekey ? info.size : null,
      estimate: d.bandwidth && info.duration ? Math.round((d.bandwidth * info.duration) / 8) : null,
    }));
  if (info.url && !list.some((f) => f.original)) {
    list.push({
      id: info.url,
      source: "commons",
      url: info.url,
      format: FORMATS[extOf(film.file)] || extOf(film.file).toUpperCase(),
      width: info.width,
      height: info.height,
      original: true,
      size: info.size,
    });
  }
  return list.sort(byQuality);
}

/** The file list of an Archive item → the films offered for download. */
export function archiveFiles(json, id) {
  return (json?.result || [])
    .filter((f) => FORMATS[extOf(f.name)] && f.private !== "true" && Number(f.size) > 0)
    .map((f) => ({
      id: f.name,
      source: "archive",
      url: archiveFileUrl(id, f.name),
      cors: archiveCorsUrl(id, f.name),
      name: f.name.split("/").pop(),
      format: FORMATS[extOf(f.name)],
      width: Number(f.width) || null,
      height: Number(f.height) || null,
      original: f.source === "original",
      size: Number(f.size),
    }))
    .sort(byQuality);
}

/** The weight announced by the site. "gone" when the file is not there. */
async function weigh(file, signal) {
  try {
    const res = await fetch(file.url, { method: "HEAD", signal });
    if (res.status === 404 || res.status === 410) return { ...file, gone: true };
    const size = Number(res.headers.get("content-length"));
    return res.ok && size ? { ...file, size } : file;
  } catch (e) {
    if (e.name === "AbortError") throw e;
    return file;
  }
}

/** target: { kind: "url" | "archive", film } → files, best picture first. */
export async function listDownloads(target, signal) {
  if (target.kind === "archive") {
    const res = await fetch(`${BASE}/metadata/${encodeURIComponent(target.film.id)}/files`, { signal });
    if (!res.ok) throw new Error(`Internet Archive ${res.status}`);
    return archiveFiles(await res.json(), target.film.id);
  }
  const query = new URLSearchParams({
    action: "query",
    titles: `File:${target.film.file}`,
    prop: "videoinfo",
    viprop: "derivatives|size|mime|url",
    format: "json",
    formatversion: "2",
    origin: "*",
  });
  const res = await fetch(`${COMMONS_API}?${query}`, { signal });
  if (!res.ok) throw new Error(`Wikimedia Commons ${res.status}`);
  const files = commonsFiles(await res.json(), target.film);
  return (await Promise.all(files.map((f) => weigh(f, signal)))).filter((f) => !f.gone);
}

/** What can be downloaded among the sources of a player: one entry per site. */
export function downloadTargets(sources) {
  const seen = new Set();
  return (sources || []).flatMap((s) => {
    if (s.kind !== "url" && s.kind !== "archive") return [];
    const key = s.kind === "url" ? s.film.file : s.film.id;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ key, kind: s.kind, label: s.label, note: s.kind === "archive" ? s.note : null, noteKey: s.downloadNoteKey || s.noteKey, noteValues: s.noteValues, film: s.film, page: s.page }];
  });
}

export const fileName = (title, file) =>
  file.source === "archive" && file.name
    ? safeName(file.name)
    : `${safeName([title, qualityOf(file)].filter(Boolean).join(" "))}.${extOf(file.url.split("?")[0])}`;

// ── Downloads under way ──────────────────────────────────────────────────────
// They live outside the components: closing the player or changing page must
// not stop them. Closing the tab does, so the browser asks first.
let jobs = []; // [{ id, name, received, total, status: "running" | "done" | "error", url? }]
const listeners = new Set();
const controllers = new Map();
let nextId = 1;

const publish = () => listeners.forEach((fn) => fn(jobs));
const patch = (id, changes) => {
  jobs = jobs.map((j) => (j.id === id ? { ...j, ...changes } : j));
  publish();
};
const warn = (e) => {
  e.preventDefault();
  e.returnValue = "";
};
function guard() {
  window.removeEventListener("beforeunload", warn);
  if (hasRunningDownload()) window.addEventListener("beforeunload", warn);
}

export const hasRunningDownload = () => jobs.some((j) => j.status === "running");

export function useDownloads() {
  const [list, setList] = useState(jobs);
  useEffect(() => {
    listeners.add(setList);
    setList(jobs);
    return () => listeners.delete(setList);
  }, []);
  return list;
}

export function dismissDownload(id) {
  controllers.get(id)?.abort();
  controllers.delete(id);
  jobs = jobs.filter((j) => j.id !== id);
  publish();
  guard();
}

const clickLink = (href, props) => {
  const a = document.createElement("a");
  Object.assign(a, { href, rel: "noreferrer", ...props });
  document.body.append(a);
  a.click();
  a.remove();
};

const canStream = () => typeof window !== "undefined" && "showSaveFilePicker" in window;
// Without a way to write to the disk as it arrives, the file must fit in memory
const MEMORY_LIMIT = 700e6;

const MIME = { MP4: "video/mp4", WebM: "video/webm", Ogg: "video/ogg", MOV: "video/quicktime", MKV: "video/x-matroska", AVI: "video/x-msvideo", MPEG: "video/mpeg" };

/**
 * Start a download. Must be called from a click.
 * @returns {Promise<"browser" | "running" | "open" | null>} who does the work:
 *   the browser's own download list, this app, a new tab, or nobody (cancelled)
 */
export async function startDownload(file, title) {
  const name = fileName(title, file);
  if (file.source === "commons") {
    // The site sends the file as an attachment when asked to
    clickLink(`${file.url}${file.url.includes("?") ? "&" : "?"}download`);
    return "browser";
  }

  let handle = null;
  if (canStream()) {
    try {
      handle = await window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: file.format, accept: { [MIME[file.format]]: [`.${extOf(name)}`] } }],
      });
    } catch (e) {
      if (e.name === "AbortError") return null;
    }
  }
  if (!handle && file.size > MEMORY_LIMIT) {
    clickLink(file.url, { target: "_blank" });
    return "open";
  }

  const id = nextId++;
  const controller = new AbortController();
  controllers.set(id, controller);
  jobs = [...jobs, { id, name, received: 0, total: file.size, status: "running" }];
  publish();
  guard();
  run({ id, file, name, handle, signal: controller.signal })
    .then(() => patch(id, { status: "done" }))
    .catch((e) => {
      if (e.name !== "AbortError") patch(id, { status: "error", url: file.url });
    })
    .finally(() => {
      controllers.delete(id);
      guard();
    });
  return "running";
}

async function run({ id, file, name, handle, signal }) {
  let out = null;
  try {
    const res = await fetch(file.cors, { signal });
    if (!res.ok || !res.body) throw new Error(String(res.status));
    out = handle ? await handle.createWritable() : null;
    const parts = [];
    const reader = res.body.getReader();
    let received = 0;
    let shown = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (out) await out.write(value);
      else parts.push(value);
      received += value.length;
      if (Date.now() - shown > 250) {
        shown = Date.now();
        patch(id, { received });
      }
    }
    // A cut connection must never pass for a finished film
    if (file.size && received !== file.size) throw new Error("incomplete");
    patch(id, { received });
    if (out) await out.close();
    else {
      const url = URL.createObjectURL(new Blob(parts, { type: MIME[file.format] }));
      clickLink(url, { download: name });
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  } catch (e) {
    await out?.abort?.().catch(() => {});
    // The picker already created an empty file
    await handle?.remove?.().catch(() => {});
    throw e;
  }
}
