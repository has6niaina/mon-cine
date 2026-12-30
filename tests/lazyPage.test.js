import { afterEach, describe, expect, it, vi } from "vitest";
import { isLoadError, loadPage, mayReload, refreshFiles } from "../src/utils/lazyPage";

const memory = () => {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
};
const missing = () => Promise.reject(new TypeError("Importing a module script failed."));

afterEach(() => vi.unstubAllGlobals());

describe("a page file that does not load", () => {
  it("is recognized in every browser", () => {
    for (const message of [
      "Importing a module script failed.",
      "'text/html' is not a valid JavaScript MIME type.",
      "Failed to fetch dynamically imported module: https://x/a.js",
      "error loading dynamically imported module: https://x/a.js",
      "Unable to preload CSS for /assets/a.css",
    ])
      expect(isLoadError(new Error(message))).toBe(true);
    expect(isLoadError(new Error("x is not a function"))).toBe(false);
  });

  it("is asked for a second time before anything else", async () => {
    const load = vi.fn(missing).mockImplementationOnce(missing).mockImplementationOnce(() => Promise.resolve("page"));
    const reload = vi.fn();
    await expect(loadPage(load, { reload, store: memory(), wait: 0 })).resolves.toBe("page");
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads the app once, then shows the error", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    const store = memory();
    const reload = vi.fn();
    loadPage(missing, { reload, store, wait: 0 });
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    await expect(loadPage(missing, { reload, store, wait: 0 })).rejects.toThrow("module script");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload offline, nor for another error", async () => {
    const reload = vi.fn();
    vi.stubGlobal("navigator", { onLine: false });
    await expect(loadPage(missing, { reload, store: memory(), wait: 0 })).rejects.toThrow();
    vi.stubGlobal("navigator", { onLine: true });
    await expect(loadPage(() => Promise.reject(new Error("bug")), { reload, store: memory(), wait: 0 })).rejects.toThrow("bug");
    expect(reload).not.toHaveBeenCalled();
  });

  it("waits a minute between two reloads and never risks a loop", () => {
    const store = memory();
    expect(mayReload(store, 1e6)).toBe(true);
    expect(mayReload(store, 1e6 + 59e3)).toBe(false);
    expect(mayReload(store, 1e6 + 61e3)).toBe(true);
    expect(mayReload({ getItem: () => null, setItem: () => { throw new Error("full"); } })).toBe(false);
  });

  it("asks the site again for every file, past the browser's copies", async () => {
    const files = { "": 'src="./assets/index-AAAAAAAA.js"', "assets/index-AAAAAAAA.js": 'import("./HomePage-BBBBBBBB.js")', "assets/HomePage-BBBBBBBB.js": "" };
    const fetched = [];
    vi.stubGlobal("fetch", async (url, { cache }) => {
      const path = String(url).replace("https://x/app/", "");
      fetched.push([path, cache]);
      return { text: async () => files[path] };
    });
    expect(await refreshFiles(new URL("https://x/app/"))).toBe(2);
    expect(fetched).toEqual(Object.keys(files).map((path) => [path, "reload"]));
  });
});
