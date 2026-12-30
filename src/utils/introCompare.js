// ── Finding the opening credits by comparing episodes ────────────────────────
// Episodes of a season share the same opening. When the user has two of them,
// the pictures that come back in both, one after the other, are the opening.
// Everything happens in the browser, on the user's own files.
import { idb } from "./idb";

export const STEP = 0.5; // one picture every half second
const CHUNK = 120; // seconds looked at between two comparisons
const LIMIT = 600; // openings start within the first ten minutes
const W = 9;
const H = 8;
const CELL = 8; // each of the 72 greys is the mean of 8 × 8 points

/** 9 × 8 grey picture → 64 bits telling where it gets lighter. null = flat. */
export function hashFrame(grey) {
  let sum = 0;
  let square = 0;
  for (const v of grey) {
    sum += v;
    square += v * v;
  }
  const mean = sum / grey.length;
  // Black, white or plain pictures look alike in every film
  if (square / grey.length - mean * mean < 40) return null;
  let hi = 0;
  let lo = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W - 1; x++) {
      // Two points: less than that is noise left by the compression
      const bit = grey[y * W + x] > grey[y * W + x + 1] + 2 ? 1 : 0;
      if (y < 4) hi = (hi << 1) | bit;
      else lo = (lo << 1) | bit;
    }
  return [hi | 0, lo | 0];
}

/** RGBA picture of (W × CELL) by (H × CELL) points → 9 × 8 greys. */
export function shrink(data) {
  const grey = new Array(W * H).fill(0);
  for (let i = 0; i < data.length; i += 4) {
    const point = i / 4;
    const x = Math.floor((point % (W * CELL)) / CELL);
    const y = Math.floor(point / (W * CELL * CELL));
    grey[y * W + x] += (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / (CELL * CELL);
  }
  return grey;
}

const ones = (n) => {
  n -= (n >>> 1) & 0x55555555;
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};
const apart = (a, b) => ones(a[0] ^ b[0]) + ones(a[1] ^ b[1]);

/**
 * Longest stretch of `a` found again in `b`, both sampled every STEP seconds.
 * @returns {{ start: number, end: number } | null} seconds, in `a`
 */
export function commonPart(a, b, { min = 15, max = 150, near = 10 } = {}) {
  const gap = 2 / STEP; // a title card may differ for two seconds
  let best = null;
  for (let shift = -a.length + 1; shift < b.length; shift++) {
    let first = -1;
    let last = -1;
    let hits = 0;
    const close = () => {
      const length = (last - first + 1) * STEP;
      if (first >= 0 && length >= min && length <= max && hits / (last - first + 1) >= 0.6 && (!best || hits > best.hits)) {
        // A still picture held for a long time proves nothing
        let changes = 0;
        for (let i = first + 1; i <= last; i++) if (a[i] && a[i - 1] && apart(a[i], a[i - 1]) > near) changes++;
        if (changes >= 4) best = { hits, first, last };
      }
      first = last = -1;
      hits = 0;
    };
    const from = Math.max(0, -shift);
    const to = Math.min(a.length, b.length - shift);
    for (let i = from; i < to; i++) {
      const x = a[i];
      const y = b[i + shift];
      if (x && y && apart(x, y) <= near) {
        if (first < 0) first = i;
        last = i;
        hits++;
      } else if (first >= 0 && i - last > gap) close();
    }
    close();
  }
  return best && { start: best.first * STEP, end: (best.last + 1) * STEP };
}

const once = (target, ok, signal) =>
  new Promise((resolve, reject) => {
    const done = (fn) => (e) => {
      clearTimeout(timer);
      target.removeEventListener(ok, yes);
      target.removeEventListener("error", no);
      signal.removeEventListener("abort", no);
      fn(e);
    };
    const yes = done(resolve);
    const no = done(() => reject(new Error("unreadable")));
    const timer = setTimeout(no, 15000);
    target.addEventListener(ok, yes);
    target.addEventListener("error", no);
    signal.addEventListener("abort", no);
  });

/** Reads the pictures of a file little by little, in a video nobody sees. */
class Sampler {
  constructor(id, file, signal) {
    Object.assign(this, { id, file, signal, hashes: [], ended: false });
  }
  async open() {
    const saved = await idb.get("misc", `frames_${this.id}`).catch(() => null);
    if (saved?.step === STEP) {
      this.hashes = saved.hashes;
      this.ended = saved.ended;
    }
  }
  async start() {
    const v = (this.video = document.createElement("video"));
    v.muted = true;
    v.preload = "auto";
    this.url = URL.createObjectURL(this.file);
    v.src = this.url;
    // In the page but out of sight: some browsers do not decode a video that is not in it
    v.className = "frame-sampler";
    v.setAttribute("aria-hidden", "true");
    document.body.append(v);
    await once(v, "loadeddata", this.signal);
    const canvas = document.createElement("canvas");
    canvas.width = W * CELL;
    canvas.height = H * CELL;
    this.pen = canvas.getContext("2d", { willReadFrequently: true });
  }
  async until(seconds) {
    if (this.ended || this.hashes.length * STEP >= seconds) return;
    if (!this.video) await this.start();
    const end = Math.min(seconds, this.video.duration);
    for (let at = this.hashes.length * STEP; at < end; at += STEP) {
      const wait = once(this.video, "seeked", this.signal);
      this.video.currentTime = Math.min(at + STEP / 2, this.video.duration);
      await wait;
      this.pen.drawImage(this.video, 0, 0, W * CELL, H * CELL);
      this.hashes.push(hashFrame(shrink(this.pen.getImageData(0, 0, W * CELL, H * CELL).data)));
    }
    if (end < seconds) this.ended = true;
    idb.put("misc", { id: `frames_${this.id}`, step: STEP, hashes: this.hashes, ended: this.ended }).catch(() => {});
  }
  close() {
    if (!this.video) return;
    this.video.removeAttribute("src");
    this.video.load();
    this.video.remove();
    URL.revokeObjectURL(this.url);
  }
}

/**
 * current, other: { id, file } - two episodes of the same season.
 * @returns {Promise<{ startTime, endTime } | null>}
 */
export async function compareEpisodes(current, other, duration, signal) {
  const a = new Sampler(current.id, current.file, signal);
  const b = new Sampler(other.id, other.file, signal);
  // Nothing past the middle: closing credits come back in every episode too
  const limit = Math.min(LIMIT, duration / 2);
  try {
    await Promise.all([a.open(), b.open()]);
    for (let to = Math.min(CHUNK, limit); ; to = Math.min(to + CHUNK, limit)) {
      await a.until(to);
      await b.until(to);
      if (signal.aborted) return null;
      const seen = Math.ceil(to / STEP);
      const found = commonPart(a.hashes.slice(0, seen), b.hashes.slice(0, seen));
      // A stretch cut by the end of what was read is looked at again, longer
      const whole = found && (to >= limit || found.end < to - 3);
      if (whole) return { startTime: found.start, endTime: found.end };
      if (to >= limit) return null;
    }
  } catch {
    return null;
  } finally {
    a.close();
    b.close();
  }
}
