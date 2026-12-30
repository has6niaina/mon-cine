import { afterEach, describe, expect, it, vi } from "vitest";
import { FREE_FILMS } from "../src/data/freeFilms";
import { withLanguage } from "../src/utils/api";
import { buildQuery, findFilm } from "../src/utils/archive";
import { readAudioTracks } from "../src/utils/audioTracks";
import { filmSources } from "../src/utils/freeFilms";
import { englishTrack, languageRank, turnOnEnglishAudio } from "../src/utils/language";
import { fetchTrailer, pickTrailer } from "../src/utils/trailers";

afterEach(() => vi.unstubAllGlobals());
const answer = (json) => ({ ok: true, status: 200, json: async () => json });

describe("films in English", () => {
  it("reads the languages written on the Internet Archive", () => {
    for (const l of ["English", "english", "eng", "en-US", ["eng", "fre"], "English Titlecards"]) expect(languageRank(l)).toBe(0);
    for (const l of [undefined, "", "None", "silent English", "Russian, with English subtitles.", "English subtitles"])
      expect(languageRank(l)).toBe(1);
    for (const l of ["French", "fre", "English Dubbing", "English (dubbed)", "French & Russian"]) expect(languageRank(l)).toBe(2);
  });

  it("lists English copies first and dubbed ones last", async () => {
    const doc = (identifier, language) => ({ identifier, language, title: "Metropolis", year: 1927, licenseurl: "publicdomain" });
    vi.stubGlobal("fetch", async () =>
      answer({ response: { docs: [doc("a", "French"), doc("b"), doc("c", "English Dubbing"), doc("d", "eng")] } }),
    );
    const found = await findFilm({ titles: ["Metropolis"], year: 1927 });
    expect(found.map((f) => f.id)).toEqual(["d", "b", "a", "c"]);
  });

  it("leaves foreign copies out of the browsing page only", () => {
    expect(buildQuery({ foreign: false })).toContain("-language:(dub");
    expect(buildQuery({})).not.toContain("language:");
  });

  it("asks TMDB for the English trailer, then for the one of the pages", async () => {
    expect(withLanguage("/movie/1/videos?language=en-US")).toBe("/movie/1/videos?language=en-US");
    const v = (key, more) => ({ key, site: "YouTube", type: "Trailer", ...more });
    expect(pickTrailer([v("a", { type: "Clip" }), v("b"), v("c", { official: true })]).key).toBe("c");
    expect(pickTrailer([v("x", { site: "Vimeo" })])).toBeNull();
    const asked = [];
    vi.stubGlobal("fetch", async (url) => {
      asked.push(url);
      return answer({ results: /movie\/8\/.*en-US/.test(url) || /movie\/9\/.*language=en-US/.test(url) === false ? [v("found")] : [] });
    });
    expect(await fetchTrailer("movie", 8, "k")).toBe("found");
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("/movie/8/videos?language=en-US");
  });

  it("offers an English copy or English subtitles for the German films", () => {
    const by = (t) => filmSources(FREE_FILMS.find((f) => f.title === t));
    const nosferatu = by("Nosferatu");
    expect(nosferatu[0].id).toBe("commons-english");
    expect(nosferatu[0].src).toContain("/0/02/Nosferatu_(1922%2C_English_titles_1947).webm");
    expect(nosferatu[0].subtitles).toBeUndefined();
    const caligari = by("The Cabinet of Dr. Caligari");
    expect(caligari.map((s) => s.id)).toEqual(["commons-480", "commons-full", "commons-english"]);
    expect(caligari[0].subtitles[0].url).toContain("lang=en");
    expect(by("Charade").every((s) => !s.subtitles && !s.noteKey)).toBe(true);
  });

  it("turns on the English sound, not the commentary", () => {
    const tracks = [
      { language: "fr", label: "", enabled: true },
      { language: "en", label: "Director's commentary", enabled: false },
      { language: "en", label: "", enabled: false },
    ];
    expect(turnOnEnglishAudio({ audioTracks: tracks })).toBe(true);
    expect(tracks.map((t) => t.enabled)).toEqual([false, false, true]);
    expect(turnOnEnglishAudio({})).toBe(false);
    expect(englishTrack([{ language: "fra" }, { language: "ger" }])).toBe(-1);
  });

  it("does not trip over a file it cannot read", async () => {
    expect(await readAudioTracks(new Blob(["nothing here at all"]))).toEqual([]);
  });
});
