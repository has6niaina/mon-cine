// ── Chapters written inside a video file ─────────────────────────────────────
// Many episodes and films carry named chapters ("Opening", "Générique"...).
// Only the few bytes that hold them are read, never the whole film.

const text = new TextDecoder();
export const view = async (file, start, end) => new DataView(await file.slice(start, end).arrayBuffer());

// ── MP4 / MOV: moov → udta → chpl ────────────────────────────────────────────
export async function* boxes(file, start, end) {
  let at = start;
  while (at + 8 <= end) {
    const head = await view(file, at, Math.min(at + 16, end));
    let size = head.getUint32(0);
    const type = text.decode(new Uint8Array(head.buffer, 4, 4));
    let header = 8;
    if (size === 1 && head.byteLength >= 16) {
      size = Number(head.getBigUint64(8));
      header = 16;
    } else if (size === 0) size = end - at;
    if (size < header) return;
    yield { type, start: at + header, end: Math.min(at + size, end) };
    at += size;
  }
}

export async function findBox(file, path, start = 0, end = file.size) {
  for await (const box of boxes(file, start, end)) {
    if (box.type !== path[0]) continue;
    return path.length === 1 ? box : findBox(file, path.slice(1), box.start, box.end);
  }
  return null;
}

async function mp4Chapters(file) {
  const box = await findBox(file, ["moov", "udta", "chpl"]);
  if (!box) return [];
  const d = await view(file, box.start, box.end);
  let at = d.getUint8(0) ? 8 : 4; // version 1 has four more bytes
  const count = d.getUint8(at++);
  const list = [];
  for (let i = 0; i < count && at + 9 <= d.byteLength; i++) {
    const start = Number(d.getBigUint64(at)) / 1e7;
    const length = d.getUint8(at + 8);
    list.push({ start, title: text.decode(new Uint8Array(d.buffer, at + 9, Math.min(length, d.byteLength - at - 9))) });
    at += 9 + length;
  }
  return list;
}

// ── Matroska / WebM: Segment → Chapters ──────────────────────────────────────
export const ID = {
  segment: 0x18538067, seekHead: 0x114d9b74, seek: 0x4dbb, seekId: 0x53ab, seekPosition: 0x53ac,
  cluster: 0x1f43b675, chapters: 0x1043a770, edition: 0x45b9, atom: 0xb6,
  start: 0x91, end: 0x92, display: 0x80, title: 0x85, hidden: 0x98,
};

function readVint(d, at, keepMarker) {
  if (at >= d.byteLength) return null;
  const first = d.getUint8(at);
  const length = Math.clz32(first) - 23;
  if (length > 8 || at + length > d.byteLength) return null;
  let value = keepMarker ? first : first & (0xff >> length);
  let unknown = !keepMarker && value === 0xff >> length;
  for (let i = 1; i < length; i++) {
    const b = d.getUint8(at + i);
    if (b !== 0xff) unknown = false;
    value = value * 256 + b;
  }
  return { value: unknown ? Infinity : value, length };
}

export function* elements(d, from = 0, to = d.byteLength) {
  let at = from;
  while (at < to) {
    const id = readVint(d, at, true);
    const size = id && readVint(d, at + id.length);
    if (!size) return;
    const start = at + id.length + size.length;
    yield { id: id.value, start, end: Math.min(start + size.value, to), size: size.value };
    at = start + size.value;
  }
}

export const uint = (d, e) => {
  let n = 0;
  for (let i = e.start; i < e.end; i++) n = n * 256 + d.getUint8(i);
  return n;
};

async function mkvChapters(file) {
  const head = await view(file, 0, Math.min(file.size, 65536));
  const segment = [...elements(head)].find((e) => e.id === ID.segment);
  if (!segment) return [];
  let at = null;
  let size = 0;
  for (const e of elements(head, segment.start)) {
    if (e.id === ID.cluster) break;
    if (e.id === ID.chapters) {
      at = e.start;
      size = e.size;
      break;
    }
    if (e.id !== ID.seekHead) continue;
    for (const s of elements(head, e.start, e.end)) {
      const parts = [...elements(head, s.start, s.end)];
      const id = parts.find((x) => x.id === ID.seekId);
      const position = parts.find((x) => x.id === ID.seekPosition);
      if (id && position && uint(head, id) === ID.chapters) {
        const where = segment.start + uint(head, position);
        const d = await view(file, where, Math.min(file.size, where + 16));
        const found = elements(d).next().value;
        if (found?.id === ID.chapters) {
          at = where + found.start;
          size = found.size;
        }
      }
    }
    if (at != null) break;
  }
  if (at == null || !(size < 4e6)) return [];
  const d = await view(file, at, Math.min(file.size, at + size));
  const list = [];
  for (const edition of elements(d)) {
    if (edition.id !== ID.edition) continue;
    for (const atom of elements(d, edition.start, edition.end)) {
      if (atom.id !== ID.atom) continue;
      const c = { start: 0, title: "" };
      let hidden = false;
      for (const e of elements(d, atom.start, atom.end)) {
        if (e.id === ID.start) c.start = uint(d, e) / 1e9;
        else if (e.id === ID.end) c.end = uint(d, e) / 1e9;
        else if (e.id === ID.hidden) hidden = uint(d, e) === 1;
        else if (e.id === ID.display && !c.title) {
          const title = [...elements(d, e.start, e.end)].find((x) => x.id === ID.title);
          if (title) c.title = text.decode(new Uint8Array(d.buffer, title.start, title.end - title.start));
        }
      }
      if (!hidden) list.push(c);
    }
    if (list.length) break; // the first edition is the one players use
  }
  return list;
}

/** [{ start, end?, title }] in seconds, in order. Empty when there are none. */
export async function readChapters(file) {
  try {
    const d = await view(file, 0, 12);
    if (d.byteLength < 12) return [];
    const list = d.getUint32(0) === 0x1a45dfa3 ? await mkvChapters(file) : await mp4Chapters(file);
    return list.sort((a, b) => a.start - b.start);
  } catch {
    return [];
  }
}

const plain = (title) =>
  title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const OPENING = /^(op|opening|intro|title sequence|titles?|main titles?|theme song|generique( de)?( debut| ouverture)|generique d ouverture)( \d+[a-z]?| credits| theme| sequence| song| titles?)*$/;
const ENDING = /^(ed|ending|outro|end|end credits?|closing credits?|credits?|generique( de)? fin)( \d+[a-z]?| credits?| theme| song)*$/;

/** The opening and closing credits named by the chapters. */
export function chapterTimings(chapters, duration) {
  const result = {};
  chapters.forEach((c, i) => {
    const endTime = Math.min(c.end || chapters[i + 1]?.start || duration, duration);
    const length = endTime - c.start;
    const name = plain(c.title);
    // "Générique" alone is the opening or the closing one: its place tells
    const alone = name === "generique";
    const early = c.start < duration / 2;
    if (!result.intro && (OPENING.test(name) || alone) && early && length >= 5 && length <= 300)
      result.intro = { startTime: c.start, endTime };
    else if (!result.outro && (ENDING.test(name) || alone) && !early && length >= 5)
      result.outro = { startTime: c.start, endTime };
  });
  return result;
}
