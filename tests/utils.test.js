import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildQuery, cleanTitle, parseDocs, pickVideoFile, sameTitle, searchWords } from "../src/utils/archive";
import { pickProviders } from "../src/utils/api";
import { parseVideoName } from "../src/utils/fileNames";
import { fromHash, toHash } from "../src/utils/route";
import { decodeText, langFromName, toVtt } from "../src/utils/subtitles";
import en from "../src/locales/en.json";
import fr from "../src/locales/fr.json";

describe("file names", () => {
  it.each([
    ["Metropolis.1927.1080p.BluRay.mp4", "Metropolis", 1927, null, null],
    ["Ma.Serie.S01E03.Le.Titre.mkv", "Ma Serie", null, 1, 3],
    ["The Office (2005) - 2x04 - Title.mp4", "The Office", 2005, 2, 4],
    ["2012 (2009).mp4", "2012", 2009, null, null],
    ["Blade Runner 2049 (2017).mkv", "Blade Runner 2049", 2017, null, null],
    ["Le Voyage dans la Lune.webm", "Le Voyage dans la Lune", null, null, null],
    ["vacances 1080p.mov", "vacances", null, null, null],
  ])("%s", (name, title, year, season, episode) => {
    expect(parseVideoName(name)).toEqual({ title, year, season, episode });
  });
});

describe("subtitles", () => {
  it("converts SubRip to WebVTT", () => {
    const vtt = toVtt("\uFEFF1\r\n00:00:01,5 --> 00:00:02,250\r\n<font color=\"red\">Salut</font>\r\n");
    expect(vtt.startsWith("WEBVTT\n\n")).toBe(true);
    expect(vtt).toContain("00:00:01.500 --> 00:00:02.250\nSalut\n");
  });
  it("keeps WebVTT as it is", () => expect(toVtt("WEBVTT\n\nx")).toBe("WEBVTT\n\nx"));
  it("finds the language", () => {
    expect(langFromName("Film.2020.fr.srt")).toBe("fr");
    expect(langFromName("Film_eng.srt")).toBe("en");
    expect(langFromName("It.srt")).toBe(null);
  });
  it("reads old Windows files", () => {
    expect(decodeText(new Uint8Array([0xe9, 0x74, 0xe9]).buffer)).toBe("été");
    expect(decodeText(new TextEncoder().encode("été").buffer)).toBe("été");
  });
});

describe("Internet Archive", () => {
  it("always keeps the public-domain rules", () => {
    const q = buildQuery({ words: searchWords("x) OR collection:(anything"), genre: "silent", to: 2020 });
    expect(q).toContain("licenseurl:*publicdomain*");
    expect(q).toContain("year:[1890 TO 1963]");
    expect(q).toContain("title:(x AND collection AND anything)");
  });
  it("drops anything that is not declared public domain", () => {
    const doc = { identifier: "a", title: "A", year: "1920" };
    const pd = "http://creativecommons.org/publicdomain/mark/1.0/";
    const docs = [
      { ...doc, licenseurl: pd },
      { ...doc, identifier: "b", licenseurl: "http://creativecommons.org/licenses/by/3.0/" },
      { ...doc, identifier: "c", licenseurl: pd, year: 1999 },
      { ...doc, identifier: "d" },
    ];
    expect(parseDocs({ response: { docs } }).map((d) => d.id)).toEqual(["a"]);
  });
  it("compares titles", () => {
    expect(cleanTitle("Little Princess, The")).toBe("The Little Princess");
    expect(sameTitle("The General (1926)", "General")).toBe(true);
    expect(sameTitle("Nosferatu", "Nosferatu the Vampyre")).toBe(false);
    expect(sameTitle("", "")).toBe(false);
  });
  it("prefers the web MP4", () => {
    const f = (name, format, source, height) => ({ name, format, source, height });
    const files = [
      f("a.mpeg", "MPEG2", "original", "480"),
      f("a.ogv", "Ogg Video", "derivative", "400"),
      f("a_512kb.mp4", "512Kb MPEG4", "derivative", "240"),
      f("a.mp4", "h.264", "derivative", "480"),
    ];
    expect(pickVideoFile(files).name).toBe("a.mp4");
    expect(pickVideoFile(files.slice(0, 3)).name).toBe("a_512kb.mp4");
    expect(pickVideoFile(files.slice(0, 1))).toBe(null);
  });
});

describe("where to watch", () => {
  it("groups the services of one country", () => {
    const data = {
      results: {
        FR: {
          link: "https://www.themoviedb.org/movie/1/watch?locale=FR",
          rent: [{ provider_id: 2, display_priority: 9 }, { provider_id: 3, display_priority: 1 }],
          flatrate: [{ provider_id: 8 }],
        },
      },
    };
    const res = pickProviders(data, "FR");
    expect(res.groups.map((g) => g.kind)).toEqual(["flatrate", "rent"]);
    expect(res.groups[1].providers.map((p) => p.provider_id)).toEqual([3, 2]);
    expect(pickProviders(data, "MG")).toEqual({ link: null, groups: [] });
    expect(pickProviders(undefined, "FR").groups).toEqual([]);
  });
});

describe("addresses", () => {
  it.each([
    ["home", null, "#/"],
    ["history", null, "#/library"],
    ["movie", { id: 5 }, "#/movie/5"],
    ["tv", { id: 5 }, "#/tv/5"],
    ["tv", { id: 5, season: 0, episode: 2 }, "#/tv/5/0/2"],
  ])("%s", (page, selected, hash) => {
    expect(toHash(page, selected)).toBe(hash);
    if (page !== "home") {
      const back = fromHash(hash);
      expect(back.page).toBe(page);
      if (selected) expect(back.selected).toMatchObject(selected);
    }
  });
  it("ignores unknown addresses", () => {
    expect(fromHash("#/movie/abc")).toBe(null);
    expect(fromHash("#/nope")).toBe(null);
    expect(fromHash("")).toBe(null);
  });
});

describe("backup", () => {
  beforeEach(() => {
    const data = new Map();
    // Enough of localStorage for storage.js
    vi.stubGlobal(
      "localStorage",
      new Proxy(
        {
          getItem: (k) => data.get(k) ?? null,
          setItem: (k, v) => data.set(k, String(v)),
          removeItem: (k) => data.delete(k),
        },
        {},
      ),
    );
  });
  it("restores a desktop backup and never exports the token", async () => {
    const { collectBackupData, isBackupDue, restoreBackupData } = await import("../src/utils/backup");
    const { storage } = await import("../src/utils/storage");
    storage.set("apikey", "secret");
    const n = restoreBackupData({
      saved: { movie_1: { id: 1, media_type: "movie", title: "A" } },
      history: "broken",
      progress: { movie_1: 40 },
      startPage: "downloads",
      theme: "mocha",
      apikey: "other",
      playerSource: "whatever",
    });
    expect(n).toBe(4);
    const out = collectBackupData();
    expect(out).toEqual({
      saved: { movie_1: { id: 1, media_type: "movie", title: "A" } },
      progress: { movie_1: 40 },
      startPage: "videos",
      theme: "mocha",
    });
    expect(storage.get("apikey")).toBe("secret");
    expect(() => restoreBackupData([])).toThrow();
    const day = 86400000;
    expect(isBackupDue({ enabled: true, frequency: "weekly", lastRun: 0 }, 1)).toBe(true);
    expect(isBackupDue({ enabled: true, frequency: "weekly", lastRun: day }, 3 * day)).toBe(false);
    expect(isBackupDue({ enabled: false, frequency: "daily", lastRun: null })).toBe(false);
  });
});

describe("free films", () => {
  it("builds Commons addresses, lightest copy first", async () => {
    const { FREE_FILMS } = await import("../src/data/freeFilms");
    const { filmSources } = await import("../src/utils/freeFilms");
    const by = (t) => FREE_FILMS.find((f) => f.title === t);
    const [small, full] = filmSources(by("Charade"));
    expect(small.src).toMatch(
      /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/transcoded\/\w\/\w\w\/Charade_.*\.480p\.vp9\.webm$/,
    );
    expect(full.src).not.toContain("transcoded");
    // The original of Sintel is an old Ogg file: only its WebM copy is offered
    expect(filmSources(by("Sintel"))).toHaveLength(1);
    expect(new Set(FREE_FILMS.map((f) => f.file)).size).toBe(FREE_FILMS.length);
  });
  it("recognises a film, and never another one with the same title", async () => {
    const { findFreeFilm } = await import("../src/utils/freeFilms");
    const find = (title, year, runtime) => findFreeFilm({ id: 1, titles: [title], year, runtime })?.title;
    expect(find("La Nuit des morts-vivants", "1968")).toBe("Night of the Living Dead");
    expect(find("Nosferatu", "2024")).toBeUndefined();
    expect(find("Thor: Ragnarok", "2017")).toBeUndefined();
    expect(find("Spring", "2019", 8)).toBe("Spring");
    expect(find("Spring", "2019", 95)).toBeUndefined();
    expect(find("Spring", "2019")).toBeUndefined();
  });
});

describe("home layout", () => {
  it("puts a new row in its usual place in a saved order", async () => {
    const data = new Map([["moncine_homeRowOrder", JSON.stringify(["topRated", "continue", "trendingTV"])]]);
    vi.stubGlobal("localStorage", { getItem: (k) => data.get(k) ?? null });
    const { loadHomeLayout } = await import("../src/utils/homeLayout");
    const { order } = loadHomeLayout();
    expect(order.indexOf("freeFilms")).toBe(order.indexOf("continue") + 1);
    expect(new Set(order).size).toBe(6);
  });
});

describe("translations", () => {
  const flat = (o, p = "") =>
    Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[p + k, v]] : flat(v, p + k + ".")));
  it("has the same texts and variables in both languages", () => {
    const a = Object.fromEntries(flat(en));
    const b = Object.fromEntries(flat(fr));
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
    const vars = (s) => (s.match(/\{\{\w+\}\}|<\/?\w+\/?>/g) || []).sort();
    for (const k in a) {
      expect(vars(b[k]), k).toEqual(vars(a[k]));
      expect(b[k].trim(), k).not.toBe("");
    }
  });
});
