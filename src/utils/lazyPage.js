// ── Pages loaded on demand ───────────────────────────────────────────────────
// Each page of the app is a file of its own. When one does not arrive (cut
// connection, version replaced while the tab was open, wrong copy kept by the
// browser), Safari says "Importing a module script failed" and never asks for
// it again before a reload. The app then fetches fresh copies of its files and
// reloads by itself, once. If that is not enough, the error screen says so.
import { lazy } from "react";
import { STORAGE_PREFIX } from "../config";
import { hasRunningDownload } from "./downloads";

const KEY = STORAGE_PREFIX + "pageReload";
const GUARD = 60e3;

/** Is this the browser saying that a file of the app did not load? */
export const isLoadError = (error) =>
  /importing a module script failed|dynamically imported module|unable to preload css|module script|not a valid javascript mime type/i.test(
    error?.message || "",
  );

/** True once, then false for a minute: this is what stops a reload loop. */
export function mayReload(store, now = Date.now()) {
  try {
    if (now - Number(store.getItem(KEY) || 0) < GUARD) return false;
    store.setItem(KEY, String(now));
    return Number(store.getItem(KEY)) === now;
  } catch {
    return false; // nowhere to remember the reload: never risk a loop
  }
}

const NAMES = /[\w-]+-[\w-]{8}\.(?:js|css)/g;

/**
 * Replace the copies the browser keeps of the app's own files, wrong ones
 * included: a plain reload may reuse them.
 */
export async function refreshFiles(home = new URL("./", window.location.href.split("#")[0]), signal) {
  const get = async (path) => (await fetch(new URL(path, home), { cache: "reload", signal })).text();
  const done = new Set();
  let todo = (await get("")).match(NAMES) || [];
  // index.html names the first files, and these name the others
  while (todo.length) {
    todo.forEach((name) => done.add(name));
    const texts = await Promise.all(todo.map((name) => get(`assets/${name}`).catch(() => "")));
    todo = [...new Set(texts.flatMap((text) => text.match(NAMES) || []))].filter((name) => !done.has(name));
  }
  return done.size;
}

async function restart() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  await refreshFiles(undefined, controller.signal).catch(() => {});
  clearTimeout(timer);
  window.location.reload();
}

export async function loadPage(load, { reload = restart, store = window.sessionStorage, wait = 700 } = {}) {
  try {
    return await load().catch(async (error) => {
      if (!isLoadError(error)) throw error;
      // A short cut of the connection: a second try is often enough
      await new Promise((resolve) => setTimeout(resolve, wait));
      return load();
    });
  } catch (error) {
    const useful = isLoadError(error) && navigator.onLine !== false && !hasRunningDownload();
    if (!useful || !mayReload(store)) throw error;
    reload();
    return new Promise(() => {}); // the spinner stays until the page restarts
  }
}

/** The "Reload" button of the error screen. */
export const reloadApp = restart;

export const lazyPage = (load) => lazy(() => loadPage(load));
