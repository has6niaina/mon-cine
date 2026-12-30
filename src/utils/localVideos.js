// ── The user's own video files ───────────────────────────────────────────────
// Files stay on the user's computer: nothing is uploaded. Chrome and Edge let a
// site remember a file or folder (File System Access API), so the list survives
// a restart. Firefox and Safari don't: there, files are opened for this visit.
import { useEffect, useState } from "react";
import { idb } from "./idb";
import { isVideoName, normaliseTitle, parseVideoName } from "./fileNames";
import { isSubtitleName } from "./subtitles";

export const canRememberFiles =
  typeof window !== "undefined" && "showOpenFilePicker" in window;

let videos = []; // [{ id, name, size, addedAt, parsed, link, handle?, folderId?, path?, subs? }]
const sessionFiles = new Map(); // id → { file, subs: File[] }
const folders = new Map(); // id → { id, name, handle }
const listeners = new Set();
let loaded = null;

export const listVideos = () => videos;
export const getVideo = (id) => videos.find((v) => v.id === id) || null;

function publish(next) {
  videos = next;
  listeners.forEach((fn) => fn(videos));
}

export function loadVideos() {
  if (!loaded) {
    loaded = (async () => {
      try {
        for (const f of await idb.all("folders")) folders.set(f.id, f);
        const stored = await idb.all("videos");
        const known = new Set(stored.map((v) => v.id));
        publish([...stored, ...videos.filter((v) => !known.has(v.id))]);
      } catch {
        // Private browsing without IndexedDB: the list lives in memory only
      }
    })();
  }
  return loaded;
}

export function useLocalVideos() {
  const [list, setList] = useState(videos);
  useEffect(() => {
    listeners.add(setList);
    setList(videos);
    loadVideos();
    return () => listeners.delete(setList);
  }, []);
  return list;
}

// Same name + size = same file, so progress and links survive a re-import
const videoId = (name, size) => `${name}|${size}`;

async function addEntries(entries) {
  await loadVideos();
  const byId = new Map(videos.map((v) => [v.id, v]));
  let added = 0;
  for (const e of entries) {
    const old = byId.get(e.id);
    if (!old) added++;
    const next = old ? { ...e, addedAt: old.addedAt, link: old.link } : e;
    byId.set(e.id, next);
    if (next.handle || next.folderId) {
      try {
        await idb.put("videos", next);
      } catch {}
    }
  }
  publish([...byId.values()]);
  return { added, total: entries.length, ids: entries.map((e) => e.id) };
}

const makeEntry = (file, extra) => ({
  id: videoId(file.name, file.size),
  name: file.name,
  size: file.size,
  addedAt: Date.now(),
  parsed: parseVideoName(file.name),
  link: null,
  ...extra,
});

const stem = (name) => name.replace(/\.[^.]+$/, "").toLowerCase();
const subsFor = (videoName, names) =>
  names.filter((n) => stem(n).startsWith(stem(videoName)));

/** Files from an <input>, or dropped on the page. Kept for this visit. */
export async function addFiles(fileList) {
  const files = [...fileList];
  const subs = files.filter((f) => isSubtitleName(f.name));
  const entries = files
    .filter((f) => isVideoName(f.name) || f.type.startsWith("video/"))
    .map((f) => {
      const wanted = subsFor(f.name, subs.map((s) => s.name));
      const entry = makeEntry(f, { session: true });
      sessionFiles.set(entry.id, {
        file: f,
        subs: subs.filter((s) => wanted.includes(s.name)),
      });
      return entry;
    });
  return addEntries(entries);
}

const isAbort = (e) => e?.name === "AbortError";

/** Native file picker (Chrome, Edge). Returns null when the user cancels. */
export async function pickFiles({ multiple = true } = {}) {
  try {
    const handles = await window.showOpenFilePicker({
      multiple,
      types: [
        {
          description: "Video",
          accept: {
            "video/*": [".mp4", ".m4v", ".webm", ".mkv", ".mov", ".ogv", ".avi", ".mpg", ".mpeg"],
          },
        },
      ],
    });
    const entries = [];
    for (const handle of handles) {
      entries.push(makeEntry(await handle.getFile(), { handle }));
    }
    return addEntries(entries);
  } catch (e) {
    if (isAbort(e)) return null;
    throw e;
  }
}

async function walk(dir, path, out, depth) {
  const files = [];
  for await (const h of dir.values()) {
    if (h.name.startsWith(".")) continue;
    if (h.kind === "directory") {
      if (depth < 5) await walk(h, [...path, h.name], out, depth + 1);
    } else files.push(h);
  }
  const subNames = files.map((f) => f.name).filter(isSubtitleName);
  for (const h of files) {
    if (!isVideoName(h.name)) continue;
    const file = await h.getFile();
    out.push({ file, path: [...path, h.name], subs: subsFor(h.name, subNames) });
  }
}

/** Native folder picker (Chrome, Edge). Returns null when the user cancels. */
export async function pickFolder() {
  try {
    const handle = await window.showDirectoryPicker({ mode: "read" });
    await loadVideos();
    let folder = null;
    for (const f of folders.values()) {
      if (await f.handle.isSameEntry(handle)) folder = f;
    }
    if (!folder) {
      folder = { id: `${Date.now()}_${handle.name}`, name: handle.name, handle };
      folders.set(folder.id, folder);
      await idb.put("folders", folder);
    }
    const found = [];
    await walk(handle, [], found, 0);
    return addEntries(
      found.map(({ file, path, subs }) =>
        makeEntry(file, { folderId: folder.id, path, subs }),
      ),
    );
  } catch (e) {
    if (isAbort(e)) return null;
    throw e;
  }
}

async function ensureRead(handle) {
  const opts = { mode: "read" };
  if ((await handle.queryPermission?.(opts)) === "granted") return true;
  return (await handle.requestPermission?.(opts)) === "granted";
}

/**
 * Open a listed video. Must be called from a click: the browser may ask the
 * user to allow access again after a restart.
 * @returns {Promise<{ file: File, subs: File[] }>} rejects with .code
 *   "denied" | "missing" | "session"
 */
export async function openVideo(entry) {
  const fail = (code) => Object.assign(new Error(code), { code });
  const session = sessionFiles.get(entry.id);
  if (session) return session;
  if (entry.session) throw fail("session");
  try {
    if (entry.folderId) {
      const folder = folders.get(entry.folderId);
      if (!folder) throw fail("missing");
      if (!(await ensureRead(folder.handle))) throw fail("denied");
      let dir = folder.handle;
      for (const part of entry.path.slice(0, -1)) dir = await dir.getDirectoryHandle(part);
      const file = await (await dir.getFileHandle(entry.path.at(-1))).getFile();
      const subs = [];
      for (const name of entry.subs || []) {
        try {
          subs.push(await (await dir.getFileHandle(name)).getFile());
        } catch {}
      }
      return { file, subs };
    }
    if (!(await ensureRead(entry.handle))) throw fail("denied");
    return { file: await entry.handle.getFile(), subs: [] };
  } catch (e) {
    if (e.code && typeof e.code === "string") throw e;
    throw fail(e?.name === "NotAllowedError" ? "denied" : "missing");
  }
}

/** The file of a listed video when no question to the user is needed, else null. */
export async function openVideoQuietly(entry) {
  if (!sessionFiles.has(entry.id)) {
    const handle = entry.folderId ? folders.get(entry.folderId)?.handle : entry.handle;
    if (!handle) return null;
    if (handle.queryPermission && (await handle.queryPermission({ mode: "read" })) !== "granted") return null;
  }
  return openVideo(entry).then(
    ({ file }) => file,
    () => null,
  );
}

async function update(id, changes) {
  const next = videos.map((v) => (v.id === id ? { ...v, ...changes } : v));
  publish(next);
  const v = next.find((x) => x.id === id);
  if (v && (v.handle || v.folderId)) {
    try {
      await idb.put("videos", v);
    } catch {}
  }
}

/** Attach a file to a film or an episode. link = null detaches it. */
export async function linkVideo(id, link) {
  // One file per title: the newest choice replaces the previous one
  const same = (l) =>
    l && link && ["type", "id", "season", "episode"].every((k) => l[k] === link[k]);
  for (const v of videos) if (v.id !== id && same(v.link)) await update(v.id, { link: null });
  await update(id, { link });
}

/** Take a video off the list. The file itself is never touched. */
export async function removeVideo(id) {
  sessionFiles.delete(id);
  publish(videos.filter((v) => v.id !== id));
  try {
    await idb.delete("misc", `frames_${id}`);
    await idb.delete("videos", id);
  } catch {}
}

export async function forgetAllVideos() {
  sessionFiles.clear();
  folders.clear();
  publish([]);
  await idb.clear();
}

/** Progress/watched key of a file: the film's or episode's own when linked. */
export function progressKeyOf(video) {
  const l = video.link;
  if (!l) return `file_${video.id}`;
  return l.type === "tv" ? `tv_${l.id}_s${l.season}e${l.episode}` : `movie_${l.id}`;
}

/**
 * The user's file for a film or an episode: an explicit link first, else a
 * file whose name matches the title (and the year for films, when it has one).
 */
export function findVideo(list, { type, id, titles, year, season, episode }) {
  const linked = list.find(
    (v) =>
      v.link?.type === type &&
      v.link.id === id &&
      (type === "movie" || (v.link.season === season && v.link.episode === episode)),
  );
  if (linked) return linked;
  const names = new Set(titles.filter(Boolean).map(normaliseTitle));
  return (
    list.find((v) => {
      if (v.link || !names.has(normaliseTitle(v.parsed.title))) return false;
      if (type === "tv") return v.parsed.season === season && v.parsed.episode === episode;
      if (v.parsed.season != null) return false;
      return !v.parsed.year || !year || Math.abs(v.parsed.year - Number(year)) <= 1;
    }) || null
  );
}
