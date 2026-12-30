// ── The sound tracks written in a video file ─────────────────────────────────
// Most browsers play the first one and never say that there are others. Reading
// the file tells the user that the English one exists.
import { boxes, elements, findBox, ID, uint, view } from "./chapters";

const text = new TextDecoder();

async function mp4Tracks(file) {
  const moov = await findBox(file, ["moov"]);
  if (!moov) return [];
  const list = [];
  for await (const trak of boxes(file, moov.start, moov.end)) {
    if (trak.type !== "trak") continue;
    const hdlr = await findBox(file, ["mdia", "hdlr"], trak.start, trak.end);
    const mdhd = await findBox(file, ["mdia", "mdhd"], trak.start, trak.end);
    if (!hdlr || !mdhd) continue;
    const kind = await view(file, hdlr.start + 8, hdlr.start + 12);
    if (text.decode(kind) !== "soun") continue;
    const d = await view(file, mdhd.start, mdhd.end);
    const packed = d.getUint16(d.getUint8(0) ? 32 : 20);
    const language = [10, 5, 0].map((s) => String.fromCharCode(((packed >> s) & 31) + 96)).join("");
    list.push({ language, label: "" });
  }
  return list;
}

const TRACKS = { tracks: 0x1654ae6b, entry: 0xae, type: 0x83, language: 0x22b59c, bcp47: 0x22b59d, name: 0x536e };

async function mkvTracks(file) {
  const d = await view(file, 0, Math.min(file.size, 262144));
  const segment = [...elements(d)].find((e) => e.id === ID.segment);
  if (!segment) return [];
  const string = (e) => text.decode(new Uint8Array(d.buffer, e.start, e.end - e.start)).replace(/\0+$/, "");
  const list = [];
  for (const e of elements(d, segment.start)) {
    if (e.id === ID.cluster) break;
    if (e.id !== TRACKS.tracks) continue;
    for (const entry of elements(d, e.start, e.end)) {
      if (entry.id !== TRACKS.entry) continue;
      // The format says that a track without a language is in English, but
      // most files that leave it out simply do not know
      const track = { language: "und", label: "" };
      let audio = false;
      for (const x of elements(d, entry.start, entry.end)) {
        if (x.id === TRACKS.type) audio = uint(d, x) === 2;
        else if (x.id === TRACKS.language && track.language === "und") track.language = string(x);
        else if (x.id === TRACKS.bcp47) track.language = string(x);
        else if (x.id === TRACKS.name) track.label = string(x);
      }
      if (audio) list.push(track);
    }
    break;
  }
  return list;
}

/** [{ language, label }] in the order of the file. Empty when unknown. */
export async function readAudioTracks(file) {
  try {
    const d = await view(file, 0, 12);
    if (d.byteLength < 12) return [];
    return d.getUint32(0) === 0x1a45dfa3 ? await mkvTracks(file) : await mp4Tracks(file);
  } catch {
    return [];
  }
}
